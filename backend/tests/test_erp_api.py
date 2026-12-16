import os
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

_tmp_dir = tempfile.mkdtemp(prefix="intellymed_sec_qa_")
os.environ["TESTING"] = "1"
os.environ["CLINIC_DATA_DIR"] = _tmp_dir
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir, 'test_clinic_v2.db').as_posix()}"
os.environ["SECRET_KEY"] = "qa-only-test-secret-key-not-used-in-production-987654321"
os.environ["ADMIN_EMAIL"] = "owner-admin@clinic-qa.local"
os.environ["ADMIN_PASSWORD"] = "Str0ngAdm!nPass99"
os.environ["ADMIN_FULL_NAME"] = "Clinic Owner Admin"

from fastapi.testclient import TestClient  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.rate_limit import rate_limiter  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import OtpChallenge  # noqa: E402
from app.services.email_service import clear_test_outbox, get_test_outbox  # noqa: E402


def _latest_otp_for(email: str) -> str:
    for msg in reversed(get_test_outbox()):
        if msg["to"].lower() == email.lower() and msg["otp"]:
            return msg["otp"]
    raise AssertionError(f"No OTP captured for {email}")


def test_complete_auth_isolation_admin_and_erp_flows():
    rate_limiter.clear()
    clear_test_outbox()

    with TestClient(app) as client:
        # 1. Health & security headers
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.headers.get("X-Content-Type-Options") == "nosniff"
        assert health.headers.get("X-Frame-Options") == "DENY"

        # 2. Signup flow + validation + duplicate prevention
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
        otp_a = _latest_otp_for(email_a)
        assert len(otp_a) == 6 and otp_a.isdigit()

        # Unverified user cannot log in
        unverified_login = client.post("/api/auth/login", json={"email": email_a, "password": pass_a})
        assert unverified_login.status_code == 403

        # Resend cooldown check (60s)
        cooldown_res = client.post("/api/auth/resend-otp", json={"email": email_a, "purpose": "signup"})
        assert cooldown_res.status_code == 429

        # Incorrect OTP attempt tracking
        wrong_otp = "000000" if otp_a != "000000" else "999999"
        bad_otp = client.post("/api/auth/verify-otp", json={"email": email_a, "otp": wrong_otp})
        assert bad_otp.status_code == 400
        assert "attempt(s) remaining" in bad_otp.json()["detail"]

        # Expired OTP rejection test
        db = SessionLocal()
        try:
            ch = db.query(OtpChallenge).filter(OtpChallenge.email == email_a, OtpChallenge.used_at.is_(None)).first()
            assert ch is not None
            ch.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=10)
            ch.created_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=120)
            db.commit()
        finally:
            db.close()

        exp_res = client.post("/api/auth/verify-otp", json={"email": email_a, "otp": otp_a})
        assert exp_res.status_code == 400
        assert "expired" in exp_res.json()["detail"].lower()

        # Resend OTP after cooldown window succeeds and activates on correct OTP
        resend_ok = client.post("/api/auth/resend-otp", json={"email": email_a, "purpose": "signup"})
        assert resend_ok.status_code == 200
        otp_a2 = _latest_otp_for(email_a)

        verify_ok = client.post("/api/auth/verify-otp", json={"email": email_a, "otp": otp_a2})
        assert verify_ok.status_code == 200

        # Duplicate email registration blocked once verified
        dup_signup = client.post(
            "/api/auth/signup",
            json={"full_name": "Dup", "email": email_a, "password": pass_a, "confirm_password": pass_a},
        )
        assert dup_signup.status_code == 409

        # 3. Login + HttpOnly refresh cookie + Clean Empty Dashboard
        wrong_login = client.post("/api/auth/login", json={"email": email_a, "password": "WrongPassword1!"})
        assert wrong_login.status_code == 401

        login_a = client.post("/api/auth/login", json={"email": email_a, "password": pass_a})
        assert login_a.status_code == 200, login_a.text
        token_a = login_a.json()["access_token"]
        assert login_a.json()["user"]["role"] == "user"
        assert "password_hash" not in login_a.json()["user"]
        hdr_a = {"Authorization": f"Bearer {token_a}"}

        # Refresh session works via HttpOnly cookie
        refresh_res = client.post("/api/auth/refresh")
        assert refresh_res.status_code == 200
        token_a = refresh_res.json()["access_token"]
        hdr_a = {"Authorization": f"Bearer {token_a}"}

        # Clean initially empty dashboard (zero fabricated analytics)
        dash_empty = client.get("/api/dashboard/summary?date_range=week", headers=hdr_a).json()
        assert dash_empty["total_revenue"] == 0
        assert dash_empty["total_patients_count"] == 0
        assert dash_empty["todays_appointments_count"] == 0
        assert dash_empty["waiting_for_bills"] == []
        assert dash_empty["latest_transactions"] == []

        # 4. Real user activity -> real analytics & ERP CRUD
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
        # 200 - 20 = 180 + 9 = 189.0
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
        assert dash_real["payments_requested"] == 100.0

        # PDF, Prescription, Test Result, Education, Comms, Docs, Reports
        assert client.get(f"/api/invoices/{inv_id}/pdf", headers=hdr_a).content.startswith(b"%PDF-")
        rx_res = client.post(
            "/api/prescriptions",
            json={
                "patient_id": pid,
                "doctor_name": "Dr. Alice Morgan",
                "diagnosis": "Migraine",
                "medicines": [{"name": "Ibuprofen", "dosage": "400mg", "frequency": "PRN", "duration": "5d"}],
            },
            headers=hdr_a,
        )
        assert rx_res.status_code == 201
        assert client.get(f"/api/prescriptions/{rx_res.json()['id']}/pdf", headers=hdr_a).content.startswith(b"%PDF-")
        assert client.get("/api/reports/export/excel", headers=hdr_a).content.startswith(b"PK")

        # 5. Strict User Data Isolation (User B cannot access User A's records)
        email_b = "dr.bob@example.com"
        pass_b = "BobStr0ng!2"
        assert client.post(
            "/api/auth/signup",
            json={"full_name": "Dr. Bob Lee", "email": email_b, "password": pass_b, "confirm_password": pass_b},
        ).status_code == 201
        assert client.post("/api/auth/verify-otp", json={"email": email_b, "otp": _latest_otp_for(email_b)}).status_code == 200
        login_b = client.post("/api/auth/login", json={"email": email_b, "password": pass_b})
        assert login_b.status_code == 200
        hdr_b = {"Authorization": f"Bearer {login_b.json()['access_token']}"}

        assert client.get("/api/patients", headers=hdr_b).json() == []
        assert client.get("/api/invoices", headers=hdr_b).json() == []
        assert client.get(f"/api/patients/{pid}/profile", headers=hdr_b).status_code == 404
        assert client.get(f"/api/invoices/{inv_id}", headers=hdr_b).status_code == 404
        assert client.delete(f"/api/patients/{pid}", headers=hdr_b).status_code == 404

        # 6. Non-admin cannot access Admin Panel APIs
        assert client.get("/api/admin/stats", headers=hdr_b).status_code == 403
        assert client.get("/api/admin/users", headers=hdr_b).status_code == 403
        assert client.get("/api/admin/security-events", headers=hdr_b).status_code == 403

        # 7. Forgot Password + Reset OTP + Session Invalidation
        # Non-enumerating response for unknown email
        unknown_fp = client.post("/api/auth/forgot-password", json={"email": "nobody-unknown@example.com"})
        assert unknown_fp.status_code == 200

        fp_res = client.post("/api/auth/forgot-password", json={"email": email_a})
        assert fp_res.status_code == 200
        reset_otp = _latest_otp_for(email_a)

        verify_reset = client.post("/api/auth/verify-reset-otp", json={"email": email_a, "otp": reset_otp})
        assert verify_reset.status_code == 200
        reset_tok = verify_reset.json()["reset_token"]

        # OTP reuse blocked
        assert client.post("/api/auth/verify-reset-otp", json={"email": email_a, "otp": reset_otp}).status_code == 400

        new_pass_a = "AliceNewStr0ng!9"
        reset_done = client.post(
            "/api/auth/reset-password",
            json={"reset_token": reset_tok, "new_password": new_pass_a, "confirm_password": new_pass_a},
        )
        assert reset_done.status_code == 200

        # Old token_a is immediately invalidated because token_version incremented
        assert client.get("/api/auth/me", headers=hdr_a).status_code == 401

        # Login with new password works
        relogin_a = client.post("/api/auth/login", json={"email": email_a, "password": new_pass_a})
        assert relogin_a.status_code == 200
        new_hdr_a = {"Authorization": f"Bearer {relogin_a.json()['access_token']}"}
        user_a_id = relogin_a.json()["user"]["id"]

        # 8. Admin Panel & Account Suspension / Activation
        admin_login = client.post(
            "/api/auth/login",
            json={"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]},
        )
        assert admin_login.status_code == 200
        admin_hdr = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        stats = client.get("/api/admin/stats", headers=admin_hdr).json()
        assert stats["total_users"] >= 3
        assert stats["verified_users"] >= 3

        users_list = client.get("/api/admin/users?q=alice", headers=admin_hdr).json()
        assert len(users_list) == 1
        assert "password_hash" not in users_list[0]

        csv_export = client.get("/api/admin/users/export", headers=admin_hdr)
        assert csv_export.status_code == 200
        assert "dr.alice@example.com" in csv_export.text
        assert "pbkdf2_sha256" not in csv_export.text

        # Admin suspends User A -> User A's active token immediately rejected
        susp = client.patch(
            f"/api/admin/users/{user_a_id}/status",
            json={"account_status": "suspended"},
            headers=admin_hdr,
        )
        assert susp.status_code == 200
        assert client.get("/api/auth/me", headers=new_hdr_a).status_code == 401

        # Admin reactivates User A
        react = client.patch(
            f"/api/admin/users/{user_a_id}/status",
            json={"account_status": "active"},
            headers=admin_hdr,
        )
        assert react.status_code == 200
        assert client.post("/api/auth/login", json={"email": email_a, "password": new_pass_a}).status_code == 200

        sec_events = client.get("/api/admin/security-events", headers=admin_hdr).json()
        assert len(sec_events) > 0
