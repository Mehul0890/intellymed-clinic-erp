from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Appointment, Invoice, Patient, Payment, Prescription, TestResult, User
from app.schemas.schemas import (
    AppointmentCreate,
    AppointmentOut,
    AppointmentUpdate,
    PatientCreate,
    PatientOut,
    PatientUpdate,
)
from app.services.billing_service import (
    generate_appointment_code,
    generate_patient_code,
    log_audit,
)

router = APIRouter(tags=["Dashboard, Patients & Appointments"])


def _date_cutoff(range_key: str) -> Optional[datetime]:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if range_key == "today":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    if range_key == "week":
        return now - timedelta(days=7)
    if range_key == "month":
        return now - timedelta(days=30)
    if range_key == "year":
        return now - timedelta(days=365)
    return None


@router.get("/dashboard/summary")
def get_dashboard_summary(
    date_range: str = Query(default="week"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    uid = current_user.id
    cutoff = _date_cutoff(date_range)
    inv_q = db.query(Invoice).filter(Invoice.owner_user_id == uid, Invoice.status != "Cancelled")
    if cutoff:
        inv_q = inv_q.filter(Invoice.send_date >= cutoff)
    invoices = inv_q.all()

    payments_received = round(sum(i.paid_amount for i in invoices), 2)
    payments_requested = round(
        sum(i.balance_due for i in invoices if i.status in ("Requested", "Sent", "Partial", "Overdue")),
        2,
    )
    non_insurance_payments = round(
        sum(i.paid_amount for i in invoices if i.billing_type != "Insurance"),
        2,
    )
    total_revenue = round(sum(i.grand_total for i in invoices), 2)
    pending_balance = round(sum(i.balance_due for i in invoices), 2)

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = today_start + timedelta(days=1)

    todays_appointments_count = (
        db.query(Appointment)
        .filter(
            Appointment.owner_user_id == uid,
            Appointment.scheduled_at >= today_start,
            Appointment.scheduled_at < today_end,
            Appointment.status != "Cancelled",
        )
        .count()
    )
    total_patients_count = db.query(Patient).filter(Patient.owner_user_id == uid).count()

    waiting_appts = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient))
        .filter(
            Appointment.owner_user_id == uid,
            Appointment.billed == False,
            Appointment.status != "Cancelled",
        )
        .order_by(Appointment.scheduled_at.asc())
        .limit(6)
        .all()
    )
    waiting_out = [
        {
            "id": a.id,
            "appointment_code": a.appointment_code,
            "patient_id": a.patient_id,
            "patient_name": a.patient.full_name if a.patient else "",
            "patient_code": a.patient.patient_code if a.patient else "",
            "doctor_id": a.doctor_id,
            "doctor_name": a.doctor_name,
            "visit_type": a.visit_type,
            "scheduled_at": a.scheduled_at,
            "duration_minutes": a.duration_minutes,
            "status": a.status,
            "notes": a.notes,
            "billed": a.billed,
            "created_at": a.created_at,
        }
        for a in waiting_appts
    ]

    latest_payments = (
        db.query(Payment)
        .filter(Payment.owner_user_id == uid)
        .order_by(Payment.paid_at.desc())
        .limit(6)
        .all()
    )
    patient_map = {
        p.id: p.full_name for p in db.query(Patient).filter(Patient.owner_user_id == uid).all()
    }
    inv_map = {
        i.id: i.invoice_number for i in db.query(Invoice).filter(Invoice.owner_user_id == uid).all()
    }

    latest_out = [
        {
            "id": p.id,
            "receipt_number": p.receipt_number,
            "invoice_id": p.invoice_id,
            "invoice_number": inv_map.get(p.invoice_id, ""),
            "patient_id": p.patient_id,
            "patient_name": patient_map.get(p.patient_id, ""),
            "amount": p.amount,
            "method": p.method,
            "reference_no": p.reference_no,
            "is_refund": p.is_refund,
            "notes": p.notes,
            "paid_at": p.paid_at,
        }
        for p in latest_payments
    ]

    # Real ratios computed solely from user's actual records (0 when empty)
    received_ratio = int(round((payments_received / max(total_revenue, 1)) * 100)) if total_revenue > 0 else 0
    requested_ratio = -int(round((payments_requested / max(total_revenue, 1)) * 100)) if payments_requested > 0 else 0
    non_ins_ratio = int(round((non_insurance_payments / max(payments_received, 1)) * 100)) if payments_received > 0 else 0

    buckets: dict[str, dict] = {}
    for inv in sorted(invoices, key=lambda x: x.send_date):
        lbl = inv.send_date.strftime("%b %d")
        if lbl not in buckets:
            buckets[lbl] = {"label": lbl, "received": 0.0, "requested": 0.0, "non_insurance": 0.0}
        buckets[lbl]["received"] = round(buckets[lbl]["received"] + inv.paid_amount, 2)
        buckets[lbl]["requested"] = round(buckets[lbl]["requested"] + inv.balance_due, 2)
        if inv.billing_type != "Insurance":
            buckets[lbl]["non_insurance"] = round(buckets[lbl]["non_insurance"] + inv.paid_amount, 2)

    return {
        "total_revenue": total_revenue,
        "payments_received": payments_received,
        "payments_requested": payments_requested,
        "non_insurance_payments": non_insurance_payments,
        "pending_balance": pending_balance,
        "todays_appointments_count": todays_appointments_count,
        "total_patients_count": total_patients_count,
        "received_trend": received_ratio,
        "requested_trend": requested_ratio,
        "non_insurance_trend": non_ins_ratio,
        "waiting_for_bills": waiting_out,
        "latest_transactions": latest_out,
        "revenue_series": list(buckets.values()),
    }


# --- PATIENTS ---
@router.get("/patients", response_model=List[PatientOut])
def list_patients(
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Patient).filter(Patient.owner_user_id == current_user.id)
    if search and search.strip():
        s = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Patient.full_name.ilike(s),
                Patient.patient_code.ilike(s),
                Patient.phone.ilike(s),
                Patient.email.ilike(s),
                Patient.insurance_provider.ilike(s),
            )
        )
    return q.order_by(Patient.created_at.desc()).all()


@router.post("/patients", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    code = generate_patient_code(db, current_user.id)
    patient = Patient(owner_user_id=current_user.id, patient_code=code, **payload.model_dump())
    db.add(patient)
    db.flush()
    log_audit(db, current_user.email, "CREATE_PATIENT", "Patient", code, f"Added patient {patient.full_name}", owner_user_id=current_user.id)
    db.commit()
    db.refresh(patient)
    return patient


@router.get("/patients/{patient_id}/profile")
def get_patient_profile(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    appointments = (
        db.query(Appointment)
        .filter(Appointment.patient_id == patient_id, Appointment.owner_user_id == current_user.id)
        .order_by(Appointment.scheduled_at.desc())
        .all()
    )
    invoices = (
        db.query(Invoice)
        .options(joinedload(Invoice.items))
        .filter(Invoice.patient_id == patient_id, Invoice.owner_user_id == current_user.id)
        .order_by(Invoice.send_date.desc())
        .all()
    )
    prescriptions = (
        db.query(Prescription)
        .filter(Prescription.patient_id == patient_id, Prescription.owner_user_id == current_user.id)
        .order_by(Prescription.prescribed_at.desc())
        .all()
    )
    tests = (
        db.query(TestResult)
        .filter(TestResult.patient_id == patient_id, TestResult.owner_user_id == current_user.id)
        .order_by(TestResult.tested_at.desc())
        .all()
    )

    return {
        "patient": PatientOut.model_validate(patient),
        "appointments": appointments,
        "invoices": invoices,
        "prescriptions": prescriptions,
        "test_results": tests,
    }


@router.put("/patients/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(patient, k, v)
    log_audit(db, current_user.email, "UPDATE_PATIENT", "Patient", patient.patient_code, f"Updated patient {patient.full_name}", owner_user_id=current_user.id)
    db.commit()
    db.refresh(patient)
    return patient


@router.delete("/patients/{patient_id}")
def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")
    name, code = patient.full_name, patient.patient_code
    db.delete(patient)
    log_audit(db, current_user.email, "DELETE_PATIENT", "Patient", code, f"Deleted patient {name}", owner_user_id=current_user.id)
    db.commit()
    return {"message": "Patient deleted"}


# --- APPOINTMENTS ---
@router.get("/appointments", response_model=List[AppointmentOut])
def list_appointments(
    status_filter: Optional[str] = None,
    date_str: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Appointment).options(joinedload(Appointment.patient)).filter(Appointment.owner_user_id == current_user.id)
    if status_filter and status_filter != "All":
        q = q.filter(Appointment.status == status_filter)
    if date_str:
        try:
            day = datetime.strptime(date_str, "%Y-%m-%d")
            q = q.filter(Appointment.scheduled_at >= day, Appointment.scheduled_at < day + timedelta(days=1))
        except ValueError:
            pass
    rows = q.order_by(Appointment.scheduled_at.asc()).all()
    return [
        AppointmentOut(
            id=a.id,
            appointment_code=a.appointment_code,
            patient_id=a.patient_id,
            patient_name=a.patient.full_name if a.patient else "",
            patient_code=a.patient.patient_code if a.patient else "",
            doctor_id=a.doctor_id,
            doctor_name=a.doctor_name,
            visit_type=a.visit_type,
            scheduled_at=a.scheduled_at,
            duration_minutes=a.duration_minutes,
            status=a.status,
            notes=a.notes,
            billed=a.billed,
            created_at=a.created_at,
        )
        for a in rows
    ]


@router.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
def create_appointment(
    payload: AppointmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Selected patient not found.")
    code = generate_appointment_code(db, current_user.id)
    appt = Appointment(owner_user_id=current_user.id, appointment_code=code, **payload.model_dump())
    db.add(appt)
    db.flush()
    log_audit(db, current_user.email, "CREATE_APPOINTMENT", "Appointment", code, f"Booked {patient.full_name} with {appt.doctor_name}", owner_user_id=current_user.id)
    db.commit()
    db.refresh(appt)
    return AppointmentOut(
        id=appt.id,
        appointment_code=appt.appointment_code,
        patient_id=appt.patient_id,
        patient_name=patient.full_name,
        patient_code=patient.patient_code,
        doctor_id=appt.doctor_id,
        doctor_name=appt.doctor_name,
        visit_type=appt.visit_type,
        scheduled_at=appt.scheduled_at,
        duration_minutes=appt.duration_minutes,
        status=appt.status,
        notes=appt.notes,
        billed=appt.billed,
        created_at=appt.created_at,
    )


@router.put("/appointments/{appointment_id}", response_model=AppointmentOut)
def update_appointment(
    appointment_id: int,
    payload: AppointmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appt = (
        db.query(Appointment)
        .options(joinedload(Appointment.patient))
        .filter(Appointment.id == appointment_id, Appointment.owner_user_id == current_user.id)
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    data = payload.model_dump(exclude_unset=True)
    if "patient_id" in data:
        p_check = db.query(Patient).filter(Patient.id == data["patient_id"], Patient.owner_user_id == current_user.id).first()
        if not p_check:
            raise HTTPException(status_code=404, detail="Selected patient not found.")
    for k, v in data.items():
        setattr(appt, k, v)
    log_audit(db, current_user.email, "UPDATE_APPOINTMENT", "Appointment", appt.appointment_code, f"Updated status/details ({appt.status})", owner_user_id=current_user.id)
    db.commit()
    db.refresh(appt)
    patient = db.query(Patient).filter(Patient.id == appt.patient_id, Patient.owner_user_id == current_user.id).first()
    return AppointmentOut(
        id=appt.id,
        appointment_code=appt.appointment_code,
        patient_id=appt.patient_id,
        patient_name=patient.full_name if patient else "",
        patient_code=patient.patient_code if patient else "",
        doctor_id=appt.doctor_id,
        doctor_name=appt.doctor_name,
        visit_type=appt.visit_type,
        scheduled_at=appt.scheduled_at,
        duration_minutes=appt.duration_minutes,
        status=appt.status,
        notes=appt.notes,
        billed=appt.billed,
        created_at=appt.created_at,
    )


@router.delete("/appointments/{appointment_id}")
def delete_appointment(
    appointment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id, Appointment.owner_user_id == current_user.id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    code = appt.appointment_code
    db.delete(appt)
    log_audit(db, current_user.email, "DELETE_APPOINTMENT", "Appointment", code, f"Deleted appointment {code}", owner_user_id=current_user.id)
    db.commit()
    return {"message": "Appointment deleted"}
