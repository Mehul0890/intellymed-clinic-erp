import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.models import (
    Appointment,
    AuditLog,
    ClinicSettings,
    CommunicationLog,
    EducationArticle,
    Invoice,
    InvoiceItem,
    Patient,
    Payment,
    Prescription,
    TestResult,
    User,
)
from app.services.billing_service import compute_invoice_totals, refresh_invoice_payment_state


def seed_database_if_empty(db: Session) -> None:
    if db.query(User).count() > 0:
        return

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # 1. Users (Admin, Doctor, Receptionist)
    admin_user = User(
        username="admin",
        full_name="Dr. Elena Vance",
        email="admin@intellymed.clinic",
        password_hash=hash_password("admin123"),
        role="admin",
        specialty="Medical Director",
        phone="+1 (512) 555-0101",
    )
    doctor_user = User(
        username="dr.olivia",
        full_name="Dr. Olivia Bennett",
        email="olivia@intellymed.clinic",
        password_hash=hash_password("doctor123"),
        role="doctor",
        specialty="Internal Medicine",
        phone="+1 (512) 555-0102",
    )
    doctor2_user = User(
        username="dr.marcus",
        full_name="Dr. Marcus Sterling",
        email="marcus@intellymed.clinic",
        password_hash=hash_password("doctor123"),
        role="doctor",
        specialty="Cardiology & Telehealth",
        phone="+1 (512) 555-0103",
    )
    reception_user = User(
        username="reception",
        full_name="Clara Morales",
        email="desk@intellymed.clinic",
        password_hash=hash_password("staff123"),
        role="receptionist",
        specialty="Front Desk & Billing",
        phone="+1 (512) 555-0104",
    )
    db.add_all([admin_user, doctor_user, doctor2_user, reception_user])

    # 2. Clinic Settings
    clinic = ClinicSettings(
        clinic_name="IntellyMed Clinic",
        tagline="Modern Patient Care & Smart Clinic Billing",
        address="420 Careview Medical Plaza, Suite 300, Austin, TX 78701",
        phone="+1 (512) 555-0194",
        email="billing@intellymed.clinic",
        website="https://intellymed.clinic",
        tax_id="TIN-84-2910452",
        currency_code="USD",
        currency_symbol="$",
        default_tax_percent=5.0,
        invoice_prefix="#",
        invoice_footer="Thank you for choosing IntellyMed Clinic. Questions? Call +1 (512) 555-0194.",
    )
    db.add(clinic)
    db.flush()

    # 3. Patients
    patients_data = [
        Patient(
            patient_code="PAT-1001",
            full_name="Samantha Williams",
            date_of_birth="1991-04-12",
            gender="Female",
            phone="+1 (512) 555-0141",
            email="samantha.w@example.com",
            address="1804 Oak Ridge Ave, Austin, TX",
            blood_group="O+",
            allergies="Penicillin",
            medical_notes="Annual wellness screening & blood pressure monitoring.",
            insurance_provider="Self-Pay",
            insurance_policy_no=None,
        ),
        Patient(
            patient_code="PAT-1002",
            full_name="Amy White",
            date_of_birth="1987-09-23",
            gender="Female",
            phone="+1 (512) 555-0142",
            email="amy.white@example.com",
            address="912 Barton Creek Blvd, Austin, TX",
            blood_group="A+",
            allergies="None reported",
            medical_notes="Telehealth migraine management follow-up.",
            insurance_provider="GEICO Health",
            insurance_policy_no="123324",
        ),
        Patient(
            patient_code="PAT-1003",
            full_name="Rachel Mayers",
            date_of_birth="1984-11-05",
            gender="Female",
            phone="+1 (512) 555-0143",
            email="rachel.m@example.com",
            address="331 Congress Ave, Austin, TX",
            blood_group="B+",
            allergies="Sulfa drugs",
            medical_notes="Endocrinology & thyroid panel follow-up.",
            insurance_provider="American Family Insurance",
            insurance_policy_no="123456",
        ),
        Patient(
            patient_code="PAT-1004",
            full_name="Tyler Young",
            date_of_birth="1995-02-18",
            gender="Male",
            phone="+1 (512) 555-0144",
            email="tyler.young@example.com",
            address="4510 South Lamar, Austin, TX",
            blood_group="AB+",
            allergies="None",
            medical_notes="Sports physical & orthopedic clearance.",
            insurance_provider="American Family Insurance",
            insurance_policy_no="123456",
        ),
        Patient(
            patient_code="PAT-1005",
            full_name="Daniel Brooks",
            date_of_birth="1976-07-30",
            gender="Male",
            phone="+1 (512) 555-0145",
            email="d.brooks@example.com",
            address="7700 Burnet Rd, Austin, TX",
            blood_group="O-",
            allergies="Latex",
            medical_notes="Hypertension & lipid panel quarterly check.",
            insurance_provider="BlueCross Shield",
            insurance_policy_no="BCS-884210",
        ),
    ]
    db.add_all(patients_data)
    db.flush()

    p1, p2, p3, p4, p5 = patients_data

    # 4. Appointments (2 unbilled today for "Waiting for bills", plus completed/upcoming)
    appts = [
        Appointment(
            appointment_code="12KL",
            patient_id=p1.id,
            doctor_id=doctor_user.id,
            doctor_name=doctor_user.full_name,
            visit_type="Routine Check-Up",
            scheduled_at=now.replace(hour=9, minute=15, second=0, microsecond=0),
            duration_minutes=30,
            status="Completed",
            notes="Vitals stable; routine metabolic panel ordered.",
            billed=False,
        ),
        Appointment(
            appointment_code="12OO",
            patient_id=p2.id,
            doctor_id=doctor2_user.id,
            doctor_name=doctor2_user.full_name,
            visit_type="Telemedicine",
            scheduled_at=now.replace(hour=9, minute=45, second=0, microsecond=0),
            duration_minutes=25,
            status="Completed",
            notes="Video consultation for migraine prophylaxis.",
            billed=False,
        ),
        Appointment(
            appointment_code="14RM",
            patient_id=p3.id,
            doctor_id=doctor_user.id,
            doctor_name=doctor_user.full_name,
            visit_type="Telemedicine",
            scheduled_at=now - timedelta(days=1),
            duration_minutes=30,
            status="Completed",
            notes="Discussed thyroid lab trends.",
            billed=True,
        ),
        Appointment(
            appointment_code="15TY",
            patient_id=p4.id,
            doctor_id=doctor2_user.id,
            doctor_name=doctor2_user.full_name,
            visit_type="In-clinic",
            scheduled_at=now + timedelta(hours=3),
            duration_minutes=45,
            status="Scheduled",
            notes="Knee mobility follow-up.",
            billed=False,
        ),
        Appointment(
            appointment_code="16DB",
            patient_id=p5.id,
            doctor_id=doctor_user.id,
            doctor_name=doctor_user.full_name,
            visit_type="In-clinic",
            scheduled_at=now + timedelta(days=1, hours=2),
            duration_minutes=30,
            status="Scheduled",
            notes="Quarterly cardiac review.",
            billed=False,
        ),
    ]
    db.add_all(appts)
    db.flush()

    # 5. Invoices + Line Items + Payments
    def create_seeded_invoice(
        inv_num: str,
        patient: Patient,
        b_type: str,
        recipient: str,
        days_ago: int,
        due_days: int | None,
        status: str,
        items_raw: list[dict],
        payments_raw: list[dict],
    ):
        sub, disc, tax, grand, bal, comp_items = compute_invoice_totals(items_raw, 0.0, 5.0)
        send_dt = now - timedelta(days=days_ago)
        due_dt = (send_dt + timedelta(days=due_days)) if due_days is not None else None
        inv = Invoice(
            invoice_number=inv_num,
            patient_id=patient.id,
            billing_type=b_type,
            recipient=recipient,
            send_date=send_dt,
            due_date=due_dt,
            subtotal=sub,
            discount_percent=0.0,
            discount_amount=disc,
            tax_percent=5.0,
            tax_amount=tax,
            grand_total=grand,
            paid_amount=0.0,
            balance_due=bal,
            status=status,
            notes="Standard clinical encounter billing.",
            created_at=send_dt,
        )
        db.add(inv)
        db.flush()
        for ci in comp_items:
            db.add(InvoiceItem(invoice_id=inv.id, **ci))
        for p in payments_raw:
            pay = Payment(
                receipt_number=p["receipt"],
                invoice_id=inv.id,
                patient_id=patient.id,
                amount=p["amount"] if p["amount"] is not None else grand,
                method=p["method"],
                reference_no=p.get("ref"),
                is_refund=False,
                notes=p.get("notes", "Settled at clinic"),
                paid_at=now - timedelta(minutes=p.get("mins_ago", 60)),
            )
            db.add(pay)
        db.flush()
        db.refresh(inv)
        refresh_invoice_payment_state(inv)

    create_seeded_invoice(
        "#3586895",
        p2,
        "Insurance",
        "123324 GEICO Health",
        days_ago=0,
        due_days=14,
        status="Paid",
        items_raw=[
            {"description": "Specialist Telehealth Evaluation", "category": "Telemedicine", "quantity": 1, "unit_price": 320.0},
            {"description": "Diagnostic Review Fee", "category": "Diagnostics", "quantity": 1, "unit_price": 221.49},
        ],
        payments_raw=[{"receipt": "RCP-700101", "amount": None, "method": "Insurance", "ref": "GEICO ***5684", "mins_ago": 15}],
    )
    create_seeded_invoice(
        "#1244657",
        p1,
        "In-clinic",
        "Samantha Williams",
        days_ago=1,
        due_days=None,
        status="Paid",
        items_raw=[
            {"description": "Comprehensive Metabolic Panel", "category": "Lab", "quantity": 1, "unit_price": 243.24},
            {"description": "In-Clinic Physician Visit", "category": "Consultation", "quantity": 1, "unit_price": 200.0},
        ],
        payments_raw=[{"receipt": "RCP-700102", "amount": None, "method": "Card", "ref": "VISA ***4567", "mins_ago": 28}],
    )
    create_seeded_invoice(
        "#5476856",
        p3,
        "Telemedicine",
        "123456 American Family Insurance",
        days_ago=1,
        due_days=14,
        status="Requested",
        items_raw=[
            {"description": "Endocrinology Video Consultation", "category": "Telemedicine", "quantity": 1, "unit_price": 329.19},
        ],
        payments_raw=[],
    )
    create_seeded_invoice(
        "#5476857",
        p4,
        "In-clinic",
        "123456 American Family Insurance",
        days_ago=2,
        due_days=None,
        status="Paid",
        items_raw=[
            {"description": "Orthopedic Clearance Exam", "category": "Consultation", "quantity": 1, "unit_price": 210.0},
            {"description": "Digital X-Ray Imaging", "category": "Radiology", "quantity": 1, "unit_price": 119.19},
        ],
        payments_raw=[{"receipt": "RCP-700103", "amount": None, "method": "UPI", "ref": "UPI-883410", "mins_ago": 180}],
    )
    create_seeded_invoice(
        "#5476858",
        p5,
        "In-clinic",
        "Daniel Brooks (Self-Pay)",
        days_ago=3,
        due_days=10,
        status="Partial",
        items_raw=[
            {"description": "Cardiac ECG & Lipid Panel", "category": "Diagnostics", "quantity": 1, "unit_price": 450.0},
            {"description": "Cardiology Consultation", "category": "Consultation", "quantity": 1, "unit_price": 250.0},
        ],
        payments_raw=[{"receipt": "RCP-700104", "amount": 350.0, "method": "Cash", "ref": "DESK-09", "mins_ago": 420}],
    )
    create_seeded_invoice(
        "#5476859",
        p2,
        "Insurance",
        "123324 GEICO Health",
        days_ago=4,
        due_days=14,
        status="Sent",
        items_raw=[
            {"description": "Neurology Referral & Care Plan", "category": "Consultation", "quantity": 1, "unit_price": 329.19},
        ],
        payments_raw=[],
    )

    # 6. Prescriptions
    db.add_all(
        [
            Prescription(
                rx_number="RX-4001",
                patient_id=p2.id,
                doctor_name=doctor2_user.full_name,
                diagnosis="Chronic Migraine without Aura",
                medicines_json=json.dumps(
                    [
                        {
                            "name": "Sumatriptan 50mg",
                            "dosage": "50 mg",
                            "frequency": "As needed at onset",
                            "duration": "30 days",
                            "instructions": "Max 2 tablets in 24 hours",
                        },
                        {
                            "name": "Magnesium Glycinate",
                            "dosage": "400 mg",
                            "frequency": "Once daily at bedtime",
                            "duration": "60 days",
                            "instructions": "Take with water",
                        },
                    ]
                ),
                notes="Maintain hydration and sleep diary.",
                prescribed_at=now - timedelta(days=1),
            ),
            Prescription(
                rx_number="RX-4002",
                patient_id=p5.id,
                doctor_name=doctor_user.full_name,
                diagnosis="Essential Hypertension (Stage 1)",
                medicines_json=json.dumps(
                    [
                        {
                            "name": "Lisinopril 10mg",
                            "dosage": "10 mg",
                            "frequency": "Once every morning",
                            "duration": "90 days",
                            "instructions": "Monitor home BP twice weekly",
                        }
                    ]
                ),
                notes="Low-sodium diet recommended.",
                prescribed_at=now - timedelta(days=3),
            ),
        ]
    )

    # 7. Test Results
    db.add_all(
        [
            TestResult(
                test_code="LAB-9001",
                patient_id=p1.id,
                test_name="Comprehensive Metabolic Panel (CMP)",
                category="Blood Chemistry",
                result_summary="Glucose 88 mg/dL, Electrolytes & Renal markers within normal limits.",
                status="Reviewed",
                tested_at=now - timedelta(days=1),
            ),
            TestResult(
                test_code="LAB-9002",
                patient_id=p5.id,
                test_name="12-Lead Resting ECG & Lipid Profile",
                category="Cardiology",
                result_summary="Normal sinus rhythm (72 bpm). LDL 118 mg/dL — borderline optimal.",
                status="Completed",
                tested_at=now - timedelta(days=2),
            ),
        ]
    )

    # 8. Education Articles
    db.add_all(
        [
            EducationArticle(
                title="Managing Blood Pressure Naturally Alongside Medication",
                category="Cardiology",
                summary="Evidence-based DASH diet, sodium targets, and home monitoring routines for patients.",
                content=(
                    "Maintaining consistent blood pressure requires pairing prescribed antihypertensives "
                    "with daily lifestyle habits: limit sodium under 1,500–2,000 mg/day, aim for 150 minutes "
                    "of moderate brisk walking per week, and record morning seated readings using a validated cuff."
                ),
                author_name=doctor_user.full_name,
                is_bookmarked=True,
            ),
            EducationArticle(
                title="Preparing for Your Telemedicine Video Consultation",
                category="Telehealth",
                summary="Quick checklist for lighting, vitals tracking, and medication lists before joining a call.",
                content=(
                    "Before your scheduled video visit, check your camera and microphone, sit in a quiet "
                    "well-lit space, and have your recent blood pressure, temperature, and active medication bottles ready."
                ),
                author_name=doctor2_user.full_name,
                is_bookmarked=False,
            ),
            EducationArticle(
                title="Understanding Your Clinic Invoice & Insurance Copays",
                category="Billing Guide",
                summary="How itemized procedure codes, deductibles, and insurance adjustments appear on bills.",
                content=(
                    "Clinic invoices separate consultation fees, diagnostics, and applicable tax. When billed "
                    "to insurance, remaining patient responsibility appears as Balance Due once the claim settles."
                ),
                author_name="Clara Morales",
                is_bookmarked=True,
            ),
        ]
    )

    # 9. Communication Logs
    db.add_all(
        [
            CommunicationLog(
                patient_id=p2.id,
                channel="Video Call",
                direction="Outbound",
                duration_seconds=1340,
                summary="Completed neurology telehealth follow-up and confirmed pharmacy address.",
                staff_name=doctor2_user.full_name,
                logged_at=now - timedelta(hours=3),
            ),
            CommunicationLog(
                patient_id=p3.id,
                channel="Phone Call",
                direction="Inbound",
                duration_seconds=245,
                summary="Patient confirmed American Family Insurance policy #123456 for claim submission.",
                staff_name=reception_user.full_name,
                logged_at=now - timedelta(hours=6),
            ),
        ]
    )

    # 10. Initial Audit Log
    db.add(
        AuditLog(
            username="system",
            action="DATABASE_SEEDED",
            entity_type="System",
            entity_id=None,
            details="Initialized IntellyMed Clinic ERP with demo clinical and billing records.",
        )
    )
    db.commit()
