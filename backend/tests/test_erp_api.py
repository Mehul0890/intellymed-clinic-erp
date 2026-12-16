import os
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

_tmp_dir = tempfile.mkdtemp(prefix="intellymed_no_otp_qa_")
os.environ["TESTING"] = "1"
os.environ["CLINIC_DATA_DIR"] = _tmp_dir
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir, 'test_clinic_v3.db').as_posix()}"
os.environ["SECRET_KEY"] = "qa-only-test-secret-key-not-used-in-production-987654321"
os.environ["ADMIN_EMAIL"] = "owner-admin@clinic-qa.local"
os.environ["ADMIN_PASSWORD"] = "Str0ngAdm!nPass99"
os.environ["ADMIN_FULL_NAME"] = "Clinic Owner Admin"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.rate_limit import rate_limiter  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import PasswordResetToken, User  # noqa: E402
from app.services.email_service import clear_test_outbox, get_test_outbox  # noqa: E402
from app.services.seed_service import migrate_existing_users  # noqa: E402


def _latest_reset_token_for(email: str) -> str:
    for msg in reversed(get_test_outbox()):
        if msg["to"].lower() == email.lower() and msg.get("reset_url"):
            parsed = urlparse(msg["reset_url"])
            return parse_qs(parsed.query)["reset_token"][0]
    raise AssertionError(f"No reset link captured for {email}")


def test_instant_signup_login_reset_link_isolation_and_admin():
    rate_limiter.clear()
    clear_test_outbox()

    with TestClient(app) as client:
        # 1. Health & security headers
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.headers.get("X-Content-Type-Options") == "nosniff"
        assert health.headers.get("X-Frame-Options") == "DENY"

        # 2. Verify removed OTP endpoints no longer exist
        assert client.post("/api/auth/verify-otp", json={}).status_code == 404
        assert client.post("/api/auth/resend-otp", json={}).status_code == 404
        assert client.post("/api/auth/verify-reset-otp", json={}).status_code == 404

        # 3. Instant Signup (NO OTP, immediate login session, zero email dependency)
        email_a = "dr.alice@example.com"
        pass_a = "AliceStr0ng!1"

        bad_pw = client.post(
            "/api/auth/signup",
            json={"full_name": "Alice", "email": email_a, "password": "weak", "confirm_password": "weak"},
        )
        assert bad_pw.status_code in (400, 422)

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
        assert get_test_outbox() == []  # No signup email/OTP sent
        token_a = signup_res.json()["access_token"]
        assert signup_res.json()["user"]["role"] == "user"
        assert signup_res.json()["user"]["account_status"] == "active"
        assert "password_hash" not in signup_res.json()["user"]
        hdr_a = {"Authorization": f"Bearer {token_a}"}

        # Duplicate email registration blocked
        dup_signup = client.post(
            "/api/auth/signup",
            json={"full_name": "Dup", "email": email_a, "password": pass_a, "confirm_password": pass_a},
        )
        assert dup_signup.status_code == 409

        # 4. Login + Refresh + Clean Empty Dashboard
        assert client.post("/api/auth/login", json={"email": email_a, "password": "WrongPassword1!"}).status_code == 401
        login_a = client.post("/api/auth/login", json={"email": email_a, "password": pass_a})
        assert login_a.status_code == 200
        token_a = login_a.json()["access_token"]
        hdr_a = {"Authorization": f"Bearer {token_a}"}

        refresh_res = client.post("/api/auth/refresh")
        assert refresh_res.status_code == 200
        token_a = refresh_res.json()["access_token"]
        hdr_a = {"Authorization": f"Bearer {token_a}"}

        dash_empty = client.get("/api/dashboard/summary?date_range=week", headers=hdr_a).json()
        assert dash_empty["total_revenue"] == 0
        assert dash_empty["total_patients_count"] == 0
        assert dash_empty["todays_appointments_count"] == 0

        # 5. Real user activity -> real analytics & ERP CRUD
        p_res = client.post(
            "/api/patients",
            json={"full_name": "Alice Patient One", "phone": "+1 555-0100", "gender": "Female"},
            headers=hdr_a,
        )
        assert p_res.status_code == 201
        pid = p_res.json()["id"]

        appt_res = client.post(
            "/api/appointments",
            json={
                "patient_id": pid,
                "doctor_name": "Dr. Alice Morgan",
                "visit_type": "In-clinic",
                "scheduled_at": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(),
                "duration_minutes": 30,
                "status": "Completed",
            },
            headers=hdr_a,
        )
        assert appt_res.status_code == 201

        inv_res = client.post(
            "/api/invoices",
            json={
                "patient_id": pid,
                "appointment_id": appt_res.json()["id"],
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

        pay_res = client.post(
            "/api/payments",
            json={"invoice_id": inv_id, "amount": 89.0, "method": "UPI"},
            headers=hdr_a,
        )
        assert pay_res.status_code == 201

        dash_real = client.get("/api/dashboard/summary?date_range=week", headers=hdr_a).json()
        assert dash_real["total_patients_count"] == 1
        assert dash_real["total_revenue"] == 189.0
        assert dash_real["payments_received"] == 89.0

        assert client.get(f"/api/invoices/{inv_id}/pdf", headers=hdr_a).content.startswith(b"%PDF-")

        # 6. Strict User Data Isolation
        email_b = "dr.bob@example.com"
        pass_b = "BobStr0ng!2"
        signup_b = client.post(
            "/api/auth/signup",
            json={"full_name": "Dr. Bob Lee", "email": email_b, "password": pass_b, "confirm_password": pass_b},
        )
        assert signup_b.status_code == 201
        hdr_b = {"Authorization": f"Bearer {signup_b.json()['access_token']}"}

        assert client.get("/api/patients", headers=hdr_b).json() == []
        assert client.get(f"/api/patients/{pid}/profile", headers=hdr_b).status_code == 404
        assert client.get(f"/api/invoices/{inv_id}", headers=hdr_b).status_code == 404
        assert client.delete(f"/api/patients/{pid}", headers=hdr_b).status_code == 404

        # Non-admin blocked from Admin Panel
        assert client.get("/api/admin/stats", headers=hdr_b).status_code == 403
        assert client.get("/api/admin/users", headers=hdr_b).status_code == 403

        # 7. Forgot Password via Email Reset Link (NO OTP)
        unknown_fp = client.post("/api/auth/forgot-password", json={"email": "nobody-unknown@example.com"})
        assert unknown_fp.status_code == 200

        fp_res = client.post("/api/auth/forgot-password", json={"email": email_a})
        assert fp_res.status_code == 200
        reset_tok = _latest_reset_token_for(email_a)

        val_ok = client.get(f"/api/auth/reset-password/validate?token={reset_tok}")
        assert val_ok.status_code == 200 and val_ok.json()["valid"] is True

        new_pass_a = "AliceNewStr0ng!9"
        reset_done = client.post(
            "/api/auth/reset-password",
            json={"reset_token": reset_tok, "new_password": new_pass_a, "confirm_password": new_pass_a},
        )
        assert reset_done.status_code == 200

        # Reset link cannot be reused and old token_a is invalidated
        assert client.get(f"/api/auth/reset-password/validate?token={reset_tok}").status_code == 400
        assert client.post(
            "/api/auth/reset-password",
            json={"reset_token": reset_tok, "new_password": new_pass_a, "confirm_password": new_pass_a},
        ).status_code == 400
        assert client.get("/api/auth/me", headers=hdr_a).status_code == 401

        # Expired reset link rejected
        fp_res2 = client.post("/api/auth/forgot-password", json={"email": email_a})
        assert fp_res2.status_code == 200
        exp_tok = _latest_reset_token_for(email_a)
        db = SessionLocal()
        try:
            row = db.query(PasswordResetToken).filter(PasswordResetToken.used_at.is_(None)).first()
            row.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1)
            db.commit()
        finally:
            db.close()
        assert client.get(f"/api/auth/reset-password/validate?token={exp_tok}").status_code == 400

        # Login with new password succeeds
        relogin_a = client.post("/api/auth/login", json={"email": email_a, "password": new_pass_a})
        assert relogin_a.status_code == 200
        new_hdr_a = {"Authorization": f"Bearer {relogin_a.json()['access_token']}"}
        user_a_id = relogin_a.json()["user"]["id"]

        # 8. Safe migration of legacy pending accounts without touching passwords
        db = SessionLocal()
        try:
            legacy = User(
                username="legacy-pending@example.com",
                full_name="Legacy Pending User",
                email="legacy-pending@example.com",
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
        assert client.post("/api/auth/login", json={"email": "legacy-pending@example.com", "password": "LegacyPass1!"}).status_code == 200

        # 9. Admin Panel & Account Suspension / Activation
        admin_login = client.post(
            "/api/auth/login",
            json={"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]},
        )
        assert admin_login.status_code == 200
        admin_hdr = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        stats = client.get("/api/admin/stats", headers=admin_hdr).json()
        assert stats["total_users"] >= 4

        users_list = client.get("/api/admin/users?q=alice", headers=admin_hdr).json()
        assert len(users_list) == 1
        assert "password_hash" not in users_list[0]

        csv_export = client.get("/api/admin/users/export", headers=admin_hdr)
        assert csv_export.status_code == 200
        assert "dr.alice@example.com" in csv_export.text
        assert "pbkdf2_sha256" not in csv_export.text

        assert client.patch(
            f"/api/admin/users/{user_a_id}/status",
            json={"account_status": "suspended"},
            headers=admin_hdr,
        ).status_code == 200
        assert client.get("/api/auth/me", headers=new_hdr_a).status_code == 401

        assert client.patch(
            f"/api/admin/users/{user_a_id}/status",
            json={"account_status": "active"},
            headers=admin_hdr,
        ).status_code == 200
        assert client.post("/api/auth/login", json={"email": email_a, "password": new_pass_a}).status_code == 200
