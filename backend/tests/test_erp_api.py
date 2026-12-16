import os
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

_tmp_dir = tempfile.mkdtemp(prefix="intellymed_persist_qa_")
os.environ["TESTING"] = "1"
os.environ["CLINIC_DATA_DIR"] = _tmp_dir
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir, 'test_clinic_persist.db').as_posix()}"
os.environ["SECRET_KEY"] = "qa-only-test-secret-key-not-used-in-production-987654321"
os.environ["ADMIN_EMAIL"] = "owner-admin@clinic-qa.local"
os.environ["ADMIN_PASSWORD"] = "Str0ngAdm!nPass99"
os.environ["ADMIN_FULL_NAME"] = "Clinic Owner Admin"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.rate_limit import rate_limiter  # noqa: E402
from app.core.security import REFRESH_COOKIE_NAME, hash_password, hash_token  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import PasswordResetToken, RefreshSession, User  # noqa: E402
from app.services.email_service import clear_test_outbox, get_test_outbox  # noqa: E402
from app.services.seed_service import migrate_existing_users  # noqa: E402


def _latest_reset_token_for(email: str) -> str:
    for msg in reversed(get_test_outbox()):
        if msg["to"].lower() == email.lower() and msg.get("reset_url"):
            parsed = urlparse(msg["reset_url"])
            return parse_qs(parsed.query)["reset_token"][0]
    raise AssertionError(f"No reset link captured for {email}")


def test_12_auth_session_persistence_and_isolation_scenarios():
    rate_limiter.clear()
    clear_test_outbox()

    email_a = "dr.alice@example.com"
    pass_a = "AliceStr0ng!1"

    with TestClient(app) as client:
        # 1 & 2. New user signup -> automatic session & immediate dashboard access
        signup_res = client.post(
            "/api/auth/signup",
            json={
                "full_name": "Dr. Alice Morgan",
                "email": email_a,
                "password": pass_a,
                "confirm_password": pass_a,
            },
        )
        assert signup_res.status_code == 201, signup_res.text
        token_a = signup_res.json()["access_token"]
        cookie_v1 = client.cookies.get(REFRESH_COOKIE_NAME)
        assert cookie_v1 is not None
        hdr_a = {"Authorization": f"Bearer {token_a}"}

        dash_empty = client.get("/api/dashboard/summary?date_range=week", headers=hdr_a).json()
        assert dash_empty["total_revenue"] == 0
        assert dash_empty["total_patients_count"] == 0

        # Save real clinic work to persistent database
        p_res = client.post(
            "/api/patients",
            json={"full_name": "Alice Patient One", "phone": "+1 555-0100", "gender": "Female"},
            headers=hdr_a,
        )
        assert p_res.status_code == 201
        pid = p_res.json()["id"]

        inv_res = client.post(
            "/api/invoices",
            json={
                "patient_id": pid,
                "billing_type": "In-clinic",
                "recipient": "Alice Patient One",
                "discount_percent": 10.0,
                "tax_percent": 5.0,
                "status": "Requested",
                "items": [{"description": "Consultation", "category": "Consult", "quantity": 1, "unit_price": 200.0}],
            },
            headers=hdr_a,
        )
        assert inv_res.status_code == 201
        inv_id = inv_res.json()["id"]
        assert inv_res.json()["grand_total"] == 189.0

        # 3. Dashboard refresh (simulates page reload clearing in-memory JS token; restores via HttpOnly cookie)
        ref_res = client.post("/api/auth/refresh")
        assert ref_res.status_code == 200
        cookie_v2 = client.cookies.get(REFRESH_COOKIE_NAME)
        assert cookie_v2 and cookie_v2 != cookie_v1

        # Concurrent multi-tab refresh grace window: old cookie_v1 within 20s does NOT break session
        with TestClient(app) as tab2_client:
            tab2_client.cookies.set(REFRESH_COOKIE_NAME, cookie_v1, domain="testserver.local", path="/api")
            grace_res = tab2_client.post("/api/auth/refresh")
            assert grace_res.status_code == 200

    # 4. Browser close & reopen (brand new TestClient carrying persisted 30-day refresh cookie)
    with TestClient(app) as reopened_client:
        reopened_client.cookies.set(REFRESH_COOKIE_NAME, cookie_v2, domain="testserver.local", path="/api")
        reopen_ref = reopened_client.post("/api/auth/refresh")
        assert reopen_ref.status_code == 200
        cookie_v3 = reopened_client.cookies.get(REFRESH_COOKIE_NAME, domain="testserver.local", path="/api")
        hdr_reopen = {"Authorization": f"Bearer {reopen_ref.json()['access_token']}"}
        restored_dash = reopened_client.get("/api/dashboard/summary?date_range=all", headers=hdr_reopen).json()
        assert restored_dash["total_patients_count"] == 1
        assert restored_dash["total_revenue"] == 189.0

        # 5, 6, 7. Session persistence after 1 day, 10 days, and 29 days (< 30 day policy)
        for days_elapsed in (1, 10, 29):
            cur_cookie = reopened_client.cookies.get(REFRESH_COOKIE_NAME, domain="testserver.local", path="/api")
            db = SessionLocal()
            try:
                sess = db.query(RefreshSession).filter(RefreshSession.token_hash == hash_token(cur_cookie)).first()
                assert sess is not None
                sess.created_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days_elapsed)
                sess.expires_at = sess.created_at + timedelta(days=30)
                db.commit()
            finally:
                db.close()

            day_ref = reopened_client.post("/api/auth/refresh")
            assert day_ref.status_code == 200, f"Refresh failed at day {days_elapsed}"
            hdr_day = {"Authorization": f"Bearer {day_ref.json()['access_token']}"}
            day_dash = reopened_client.get("/api/dashboard/summary?date_range=all", headers=hdr_day).json()
            assert day_dash["total_patients_count"] == 1
            assert day_dash["total_revenue"] == 189.0

        # 8. Expired session handling (> 30 days)
        cur_cookie = reopened_client.cookies.get(REFRESH_COOKIE_NAME, domain="testserver.local", path="/api")
        db = SessionLocal()
        try:
            sess = db.query(RefreshSession).filter(RefreshSession.token_hash == hash_token(cur_cookie)).first()
            sess.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=5)
            db.commit()
        finally:
            db.close()
        expired_ref = reopened_client.post("/api/auth/refresh")
        assert expired_ref.status_code == 401

        # 9. Invalid password handling & subsequent valid login
        assert reopened_client.post("/api/auth/login", json={"email": email_a, "password": "WrongPassword1!"}).status_code == 401

        # Mixed-case email normalization check on login
        relogin = reopened_client.post("/api/auth/login", json={"email": "Dr.Alice@Example.com", "password": pass_a})
        assert relogin.status_code == 200
        hdr_relogin = {"Authorization": f"Bearer {relogin.json()['access_token']}"}

        # 10 & 11. Logout -> refresh blocked -> Login again -> all saved work restored
        assert reopened_client.post("/api/auth/logout").status_code == 200
        assert reopened_client.post("/api/auth/refresh").status_code == 401

        login_again = reopened_client.post("/api/auth/login", json={"email": email_a, "password": pass_a})
        assert login_again.status_code == 200
        hdr_again = {"Authorization": f"Bearer {login_again.json()['access_token']}"}
        patients_after = reopened_client.get("/api/patients", headers=hdr_again).json()
        assert len(patients_after) == 1 and patients_after[0]["full_name"] == "Alice Patient One"
        invoices_after = reopened_client.get("/api/invoices", headers=hdr_again).json()
        assert len(invoices_after) == 1 and invoices_after[0]["grand_total"] == 189.0

        # 12. Second user account isolation + Admin access check
        email_b = "dr.bob@example.com"
        pass_b = "BobStr0ng!2"
        signup_b = reopened_client.post(
            "/api/auth/signup",
            json={"full_name": "Dr. Bob Lee", "email": email_b, "password": pass_b, "confirm_password": pass_b},
        )
        assert signup_b.status_code == 201
        hdr_b = {"Authorization": f"Bearer {signup_b.json()['access_token']}"}
        assert reopened_client.get("/api/patients", headers=hdr_b).json() == []
        assert reopened_client.get(f"/api/patients/{pid}/profile", headers=hdr_b).status_code == 404
        assert reopened_client.get(f"/api/invoices/{inv_id}", headers=hdr_b).status_code == 404
        assert reopened_client.get("/api/admin/stats", headers=hdr_b).status_code == 403

        # Forgot password via reset link + Admin check
        assert reopened_client.post("/api/auth/forgot-password", json={"email": email_a}).status_code == 200
        reset_tok = _latest_reset_token_for(email_a)
        assert reopened_client.get(f"/api/auth/reset-password/validate?token={reset_tok}").status_code == 200
        new_pass_a = "AliceNewStr0ng!9"
        assert reopened_client.post(
            "/api/auth/reset-password",
            json={"reset_token": reset_tok, "new_password": new_pass_a, "confirm_password": new_pass_a},
        ).status_code == 200
        assert reopened_client.get("/api/auth/me", headers=hdr_again).status_code == 401
        assert reopened_client.post("/api/auth/login", json={"email": email_a, "password": new_pass_a}).status_code == 200

        # Legacy pending user migration check
        db = SessionLocal()
        try:
            legacy = User(
                username="legacy-user@example.com",
                full_name="Legacy User",
                email="legacy-user@example.com",
                password_hash=hash_password("LegacyPass1!"),
                role="user",
                email_verified=False,
                account_status="pending",
                is_active=True,
            )
            db.add(legacy)
            db.commit()
            migrate_existing_users(db)
        finally:
            db.close()
        assert reopened_client.post("/api/auth/login", json={"email": "legacy-user@example.com", "password": "LegacyPass1!"}).status_code == 200

        # Admin verification
        admin_login = reopened_client.post(
            "/api/auth/login",
            json={"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]},
        )
        assert admin_login.status_code == 200
        admin_hdr = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        assert reopened_client.get("/api/admin/stats", headers=admin_hdr).json()["total_users"] >= 4
