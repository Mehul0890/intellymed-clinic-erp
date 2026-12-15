import os
import tempfile
from pathlib import Path

# Use an isolated temporary data directory for automated QA tests
_tmp_dir = tempfile.mkdtemp(prefix="intellymed_qa_")
os.environ["CLINIC_DATA_DIR"] = _tmp_dir
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir, 'test_clinic.db').as_posix()}"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def _auth_header(client: TestClient, username: str, password: str) -> dict:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_full_erp_end_to_end():
    with TestClient(app) as client:
        # 1. Health check
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        # 2. Authentication & RBAC
        bad_login = client.post("/api/auth/login", json={"username": "admin", "password": "wrong"})
        assert bad_login.status_code == 401

        admin_hdr = _auth_header(client, "admin", "admin123")
        recep_hdr = _auth_header(client, "reception", "staff123")

        assert client.get("/api/users", headers=recep_hdr).status_code == 403
        assert client.get("/api/users", headers=admin_hdr).status_code == 200
        assert client.get("/api/audit-logs", headers=admin_hdr).status_code == 200

        # 3. Dashboard initial seeded metrics
        dash = client.get("/api/dashboard/summary?date_range=all", headers=admin_hdr)
        assert dash.status_code == 200
        dash_json = dash.json()
        assert dash_json["total_patients_count"] >= 5
        assert dash_json["total_revenue"] > 0

        # 4. Patient CRUD & Profile
        p_res = client.post(
            "/api/patients",
            json={
                "full_name": "QA Test Patient",
                "phone": "+1 555-9999",
                "email": "qa@example.com",
                "gender": "Female",
                "blood_group": "A+",
                "insurance_provider": "Aetna",
                "insurance_policy_no": "AET-778",
            },
            headers=recep_hdr,
        )
        assert p_res.status_code == 201, p_res.text
        patient = p_res.json()
        assert patient["patient_code"].startswith("PAT-")
        pid = patient["id"]

        p_edit = client.put(f"/api/patients/{pid}", json={"phone": "+1 555-8888"}, headers=recep_hdr)
        assert p_edit.status_code == 200
        assert p_edit.json()["phone"] == "+1 555-8888"

        p_search = client.get("/api/patients?search=QA Test", headers=recep_hdr)
        assert any(p["id"] == pid for p in p_search.json())

        # 5. Appointment booking & edit
        a_res = client.post(
            "/api/appointments",
            json={
                "patient_id": pid,
                "doctor_name": "Dr. Olivia Bennett",
                "visit_type": "In-clinic",
                "scheduled_at": "2026-12-15T11:30:00",
                "duration_minutes": 30,
                "status": "Scheduled",
                "notes": "QA Consultation",
            },
            headers=recep_hdr,
        )
        assert a_res.status_code == 201
        appt = a_res.json()

        # 6. Billing & Invoice Calculations (discount 10%, tax 5%)
        inv_res = client.post(
            "/api/invoices",
            json={
                "patient_id": pid,
                "appointment_id": appt["id"],
                "billing_type": "In-clinic",
                "recipient": "QA Test Patient",
                "discount_percent": 10.0,
                "tax_percent": 5.0,
                "status": "Requested",
                "items": [
                    {"description": "Consultation", "category": "Consult", "quantity": 1, "unit_price": 200.0},
                    {"description": "Blood Test", "category": "Lab", "quantity": 2, "unit_price": 50.0},
                ],
            },
            headers=recep_hdr,
        )
        assert inv_res.status_code == 201, inv_res.text
        inv = inv_res.json()
        # Subtotal = 300.00; Discount 10% = 30.00; Taxable = 270.00; Tax 5% = 13.50; Grand = 283.50
        assert inv["subtotal"] == 300.0
        assert inv["discount_amount"] == 30.0
        assert inv["tax_amount"] == 13.5
        assert inv["grand_total"] == 283.5
        assert inv["balance_due"] == 283.5

        # PDF export check
        pdf_res = client.get(f"/api/invoices/{inv['id']}/pdf", headers=recep_hdr)
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF-")

        # 7. Payment Management (Partial -> Duplicate block -> Overpay block -> Full -> Refund)
        pay1 = client.post(
            "/api/payments",
            json={"invoice_id": inv["id"], "amount": 100.0, "method": "UPI", "reference_no": "UPI-123"},
            headers=recep_hdr,
        )
        assert pay1.status_code == 201
        inv_after1 = client.get(f"/api/invoices/{inv['id']}", headers=recep_hdr).json()
        assert inv_after1["status"] == "Partial"
        assert inv_after1["balance_due"] == 183.5

        # Duplicate payment protection
        dup = client.post(
            "/api/payments",
            json={"invoice_id": inv["id"], "amount": 100.0, "method": "UPI", "reference_no": "UPI-123"},
            headers=recep_hdr,
        )
        assert dup.status_code == 409

        # Overpayment protection
        overpay = client.post(
            "/api/payments",
            json={"invoice_id": inv["id"], "amount": 500.0, "method": "Card"},
            headers=recep_hdr,
        )
        assert overpay.status_code == 400

        # Settle remaining balance
        pay2 = client.post(
            "/api/payments",
            json={"invoice_id": inv["id"], "amount": 183.5, "method": "Cash"},
            headers=recep_hdr,
        )
        assert pay2.status_code == 201
        inv_paid = client.get(f"/api/invoices/{inv['id']}", headers=recep_hdr).json()
        assert inv_paid["status"] == "Paid"
        assert inv_paid["balance_due"] == 0.0

        # Refund partial
        ref = client.post(
            "/api/payments",
            json={"invoice_id": inv["id"], "amount": 33.5, "method": "Cash", "is_refund": True},
            headers=recep_hdr,
        )
        assert ref.status_code == 201
        inv_ref = client.get(f"/api/invoices/{inv['id']}", headers=recep_hdr).json()
        assert inv_ref["status"] == "Partial"
        assert inv_ref["balance_due"] == 33.5

        # 8. Prescriptions + PDF
        rx_res = client.post(
            "/api/prescriptions",
            json={
                "patient_id": pid,
                "doctor_name": "Dr. Olivia Bennett",
                "diagnosis": "Seasonal Allergy",
                "medicines": [
                    {"name": "Cetirizine", "dosage": "10mg", "frequency": "Once nightly", "duration": "10 days", "instructions": "Before sleep"}
                ],
            },
            headers=admin_hdr,
        )
        assert rx_res.status_code == 201
        rx_pdf = client.get(f"/api/prescriptions/{rx_res.json()['id']}/pdf", headers=admin_hdr)
        assert rx_pdf.status_code == 200
        assert rx_pdf.content.startswith(b"%PDF-")

        # 9. Test Results + File upload/download
        tr_res = client.post(
            "/api/test-results",
            data={
                "patient_id": str(pid),
                "test_name": "CBC Panel",
                "category": "Laboratory",
                "result_summary": "All values within normal range.",
                "status": "Completed",
            },
            files={"file": ("cbc_report.txt", b"WBC 6.2, RBC 4.8", "text/plain")},
            headers=admin_hdr,
        )
        assert tr_res.status_code == 201
        tr_dl = client.get(f"/api/test-results/{tr_res.json()['id']}/download", headers=admin_hdr)
        assert tr_dl.status_code == 200
        assert b"WBC 6.2" in tr_dl.content

        # 10. Education, Communications & Documents
        edu_res = client.post(
            "/api/education",
            json={"title": "QA Guide", "category": "General", "summary": "Test summary", "content": "Detailed article content for clinic patients."},
            headers=admin_hdr,
        )
        assert edu_res.status_code == 201

        comm_res = client.post(
            "/api/communications",
            json={"patient_id": pid, "channel": "Phone Call", "direction": "Outbound", "duration_seconds": 120, "summary": "Confirmed appointment"},
            headers=recep_hdr,
        )
        assert comm_res.status_code == 201

        doc_res = client.post(
            "/api/documents",
            data={"title": "Signed Consent", "folder": "Consent Forms", "patient_id": str(pid)},
            files={"file": ("consent.txt", b"Signed by patient", "text/plain")},
            headers=recep_hdr,
        )
        assert doc_res.status_code == 201
        assert client.get(f"/api/documents/{doc_res.json()['id']}/download", headers=recep_hdr).status_code == 200

        # 11. Reports PDF & Excel
        rep_overview = client.get("/api/reports/overview?granularity=monthly", headers=admin_hdr)
        assert rep_overview.status_code == 200
        rep_pdf = client.get("/api/reports/export/pdf", headers=admin_hdr)
        assert rep_pdf.status_code == 200 and rep_pdf.content.startswith(b"%PDF-")
        rep_xlsx = client.get("/api/reports/export/excel", headers=admin_hdr)
        assert rep_xlsx.status_code == 200 and rep_xlsx.content.startswith(b"PK")

        # 12. Settings & Database Backup
        set_upd = client.put("/api/settings", json={"default_tax_percent": 7.5}, headers=admin_hdr)
        assert set_upd.status_code == 200
        assert set_upd.json()["default_tax_percent"] == 7.5

        bkp = client.post("/api/settings/backup", headers=admin_hdr)
        assert bkp.status_code == 200
        assert bkp.content.startswith(b"SQLite format 3")

        # 13. Patient profile & delete cleanup
        prof = client.get(f"/api/patients/{pid}/profile", headers=admin_hdr)
        assert prof.status_code == 200
        assert len(prof.json()["invoices"]) == 1

        del_p = client.delete(f"/api/patients/{pid}", headers=admin_hdr)
        assert del_p.status_code == 200
