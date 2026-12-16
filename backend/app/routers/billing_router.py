from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import (
    Appointment,
    ClinicSettings,
    Invoice,
    InvoiceItem,
    Patient,
    Payment,
    User,
)
from app.schemas.schemas import (
    InvoiceCreate,
    InvoiceOut,
    InvoiceUpdate,
    PaymentCreate,
    PaymentOut,
)
from app.services.billing_service import (
    compute_invoice_totals,
    generate_invoice_number,
    generate_receipt_number,
    log_audit,
    refresh_invoice_payment_state,
)
from app.services.pdf_excel_service import (
    build_financial_report_excel,
    build_financial_report_pdf,
    build_invoice_pdf,
)
from app.services.seed_service import ensure_user_clinic_settings

router = APIRouter(tags=["Billing, Invoices, Payments & Reports"])


def _serialize_invoice(inv: Invoice) -> InvoiceOut:
    return InvoiceOut(
        id=inv.id,
        invoice_number=inv.invoice_number,
        patient_id=inv.patient_id,
        patient_name=inv.patient.full_name if inv.patient else "",
        patient_code=inv.patient.patient_code if inv.patient else "",
        appointment_id=inv.appointment_id,
        billing_type=inv.billing_type,
        recipient=inv.recipient,
        send_date=inv.send_date,
        due_date=inv.due_date,
        subtotal=inv.subtotal,
        discount_percent=inv.discount_percent,
        discount_amount=inv.discount_amount,
        tax_percent=inv.tax_percent,
        tax_amount=inv.tax_amount,
        grand_total=inv.grand_total,
        paid_amount=inv.paid_amount,
        balance_due=inv.balance_due,
        status=inv.status,
        notes=inv.notes,
        items=inv.items,
        created_at=inv.created_at,
    )


@router.get("/invoices", response_model=List[InvoiceOut])
def list_invoices(
    billing_type: Optional[str] = None,
    status_filter: Optional[str] = None,
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient), joinedload(Invoice.items))
        .filter(Invoice.owner_user_id == current_user.id)
    )
    if billing_type and billing_type != "All":
        q = q.filter(Invoice.billing_type == billing_type)
    if status_filter and status_filter != "All":
        q = q.filter(Invoice.status == status_filter)
    if patient_id:
        q = q.filter(Invoice.patient_id == patient_id)
    rows = q.order_by(Invoice.send_date.desc()).all()
    return [_serialize_invoice(inv) for inv in rows]


@router.get("/invoices/{invoice_id}", response_model=InvoiceOut)
def get_invoice(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inv = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient), joinedload(Invoice.items))
        .filter(Invoice.id == invoice_id, Invoice.owner_user_id == current_user.id)
        .first()
    )
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    return _serialize_invoice(inv)


@router.post("/invoices", response_model=InvoiceOut, status_code=status.HTTP_201_CREATED)
def create_invoice(
    payload: InvoiceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == payload.patient_id, Patient.owner_user_id == current_user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    clinic = ensure_user_clinic_settings(db, current_user)
    prefix = clinic.invoice_prefix if clinic else "#"
    inv_num = generate_invoice_number(db, current_user.id, prefix=prefix)

    items_raw = [i.model_dump() for i in payload.items]
    sub, disc, tax, grand, bal, comp_items = compute_invoice_totals(
        items_raw, payload.discount_percent, payload.tax_percent
    )

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    inv = Invoice(
        owner_user_id=current_user.id,
        invoice_number=inv_num,
        patient_id=payload.patient_id,
        appointment_id=payload.appointment_id,
        billing_type=payload.billing_type,
        recipient=payload.recipient.strip(),
        send_date=payload.send_date or now,
        due_date=payload.due_date,
        subtotal=sub,
        discount_percent=payload.discount_percent,
        discount_amount=disc,
        tax_percent=payload.tax_percent,
        tax_amount=tax,
        grand_total=grand,
        paid_amount=0.0,
        balance_due=bal,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(inv)
    db.flush()

    for ci in comp_items:
        db.add(InvoiceItem(invoice_id=inv.id, **ci))

    if payload.appointment_id:
        appt = (
            db.query(Appointment)
            .filter(Appointment.id == payload.appointment_id, Appointment.owner_user_id == current_user.id)
            .first()
        )
        if appt:
            appt.billed = True

    log_audit(db, current_user.email, "CREATE_INVOICE", "Invoice", inv_num, f"Created invoice {inv_num} for {patient.full_name} ({grand:.2f})", owner_user_id=current_user.id)
    db.commit()
    inv = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient), joinedload(Invoice.items))
        .filter(Invoice.id == inv.id, Invoice.owner_user_id == current_user.id)
        .first()
    )
    return _serialize_invoice(inv)


@router.put("/invoices/{invoice_id}", response_model=InvoiceOut)
def update_invoice(
    invoice_id: int,
    payload: InvoiceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inv = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient), joinedload(Invoice.items), joinedload(Invoice.payments))
        .filter(Invoice.id == invoice_id, Invoice.owner_user_id == current_user.id)
        .first()
    )
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")

    if payload.billing_type is not None:
        inv.billing_type = payload.billing_type
    if payload.recipient is not None:
        inv.recipient = payload.recipient.strip()
    if payload.due_date is not None:
        inv.due_date = payload.due_date
    if payload.notes is not None:
        inv.notes = payload.notes
    if payload.status is not None:
        inv.status = payload.status

    disc_pct = payload.discount_percent if payload.discount_percent is not None else inv.discount_percent
    tax_pct = payload.tax_percent if payload.tax_percent is not None else inv.tax_percent

    if payload.items is not None:
        if len(payload.items) == 0:
            raise HTTPException(status_code=400, detail="Invoice must contain at least one service item.")
        for old in list(inv.items):
            db.delete(old)
        db.flush()
        items_raw = [i.model_dump() for i in payload.items]
    else:
        items_raw = [
            {
                "description": it.description,
                "category": it.category,
                "quantity": it.quantity,
                "unit_price": it.unit_price,
            }
            for it in inv.items
        ]

    sub, disc, tax, grand, _, comp_items = compute_invoice_totals(
        items_raw, disc_pct, tax_pct, inv.paid_amount
    )
    inv.subtotal = sub
    inv.discount_percent = disc_pct
    inv.discount_amount = disc
    inv.tax_percent = tax_pct
    inv.tax_amount = tax
    inv.grand_total = grand

    if payload.items is not None:
        for ci in comp_items:
            db.add(InvoiceItem(invoice_id=inv.id, **ci))

    db.flush()
    db.refresh(inv)
    refresh_invoice_payment_state(inv)

    log_audit(db, current_user.email, "UPDATE_INVOICE", "Invoice", inv.invoice_number, f"Updated invoice {inv.invoice_number} (Total: {grand:.2f})", owner_user_id=current_user.id)
    db.commit()
    inv = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient), joinedload(Invoice.items))
        .filter(Invoice.id == inv.id, Invoice.owner_user_id == current_user.id)
        .first()
    )
    return _serialize_invoice(inv)


@router.delete("/invoices/{invoice_id}")
def delete_invoice(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inv = db.query(Invoice).filter(Invoice.id == invoice_id, Invoice.owner_user_id == current_user.id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    num = inv.invoice_number
    db.delete(inv)
    log_audit(db, current_user.email, "DELETE_INVOICE", "Invoice", num, f"Deleted invoice {num}", owner_user_id=current_user.id)
    db.commit()
    return {"message": "Invoice deleted"}


@router.get("/invoices/{invoice_id}/pdf")
def export_invoice_pdf(
    invoice_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inv = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient), joinedload(Invoice.items))
        .filter(Invoice.id == invoice_id, Invoice.owner_user_id == current_user.id)
        .first()
    )
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    clinic = ensure_user_clinic_settings(db, current_user)
    pdf_bytes = build_invoice_pdf(inv, inv.patient, clinic)
    safe_name = inv.invoice_number.replace("#", "INV-")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )


# --- PAYMENTS ---
@router.get("/payments", response_model=List[PaymentOut])
def list_payments(
    method: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    uid = current_user.id
    q = db.query(Payment).filter(Payment.owner_user_id == uid)
    if method and method != "All":
        q = q.filter(Payment.method == method)
    rows = q.order_by(Payment.paid_at.desc()).all()
    p_map = {p.id: p.full_name for p in db.query(Patient).filter(Patient.owner_user_id == uid).all()}
    i_map = {i.id: i.invoice_number for i in db.query(Invoice).filter(Invoice.owner_user_id == uid).all()}
    return [
        PaymentOut(
            id=r.id,
            receipt_number=r.receipt_number,
            invoice_id=r.invoice_id,
            invoice_number=i_map.get(r.invoice_id, ""),
            patient_id=r.patient_id,
            patient_name=p_map.get(r.patient_id, ""),
            amount=r.amount,
            method=r.method,
            reference_no=r.reference_no,
            is_refund=r.is_refund,
            notes=r.notes,
            paid_at=r.paid_at,
        )
        for r in rows
    ]


@router.post("/payments", response_model=PaymentOut, status_code=status.HTTP_201_CREATED)
def record_payment(
    payload: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inv = (
        db.query(Invoice)
        .options(joinedload(Invoice.payments), joinedload(Invoice.patient))
        .filter(Invoice.id == payload.invoice_id, Invoice.owner_user_id == current_user.id)
        .first()
    )
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    if inv.status == "Cancelled":
        raise HTTPException(status_code=400, detail="Cannot record payment against a cancelled invoice.")

    if not payload.is_refund:
        if inv.balance_due <= 0.01:
            raise HTTPException(status_code=400, detail="This invoice is already paid in full.")
        if payload.amount > inv.balance_due + 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"Payment amount ({payload.amount:.2f}) exceeds remaining balance ({inv.balance_due:.2f}).",
            )
    else:
        if payload.amount > inv.paid_amount + 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"Refund amount ({payload.amount:.2f}) exceeds total paid ({inv.paid_amount:.2f}).",
            )

    recent_cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=20)
    dup = (
        db.query(Payment)
        .filter(
            Payment.owner_user_id == current_user.id,
            Payment.invoice_id == inv.id,
            Payment.amount == payload.amount,
            Payment.method == payload.method,
            Payment.is_refund == payload.is_refund,
            Payment.paid_at >= recent_cutoff,
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=409,
            detail="Duplicate payment detected within 20 seconds. Please check payment history.",
        )

    rcp = generate_receipt_number(db, current_user.id)
    payment = Payment(
        owner_user_id=current_user.id,
        receipt_number=rcp,
        invoice_id=inv.id,
        patient_id=inv.patient_id,
        amount=round(payload.amount, 2),
        method=payload.method,
        reference_no=payload.reference_no,
        is_refund=payload.is_refund,
        notes=payload.notes,
    )
    db.add(payment)
    db.flush()
    db.refresh(inv)
    refresh_invoice_payment_state(inv)

    action_name = "RECORD_REFUND" if payload.is_refund else "RECORD_PAYMENT"
    log_audit(
        db,
        current_user.email,
        action_name,
        "Payment",
        rcp,
        f"{'Refunded' if payload.is_refund else 'Received'} {payload.amount:.2f} via {payload.method} for {inv.invoice_number}",
        owner_user_id=current_user.id,
    )
    db.commit()
    db.refresh(payment)

    return PaymentOut(
        id=payment.id,
        receipt_number=payment.receipt_number,
        invoice_id=payment.invoice_id,
        invoice_number=inv.invoice_number,
        patient_id=payment.patient_id,
        patient_name=inv.patient.full_name if inv.patient else "",
        amount=payment.amount,
        method=payment.method,
        reference_no=payment.reference_no,
        is_refund=payment.is_refund,
        notes=payment.notes,
        paid_at=payment.paid_at,
    )


# --- STATISTICS & REPORTS ---
@router.get("/reports/overview")
def get_reports_overview(
    granularity: str = "monthly",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    uid = current_user.id
    invoices = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient))
        .filter(Invoice.owner_user_id == uid, Invoice.status != "Cancelled")
        .all()
    )
    payments = db.query(Payment).filter(Payment.owner_user_id == uid).all()

    total_billed = round(sum(i.grand_total for i in invoices), 2)
    total_collected = round(sum(i.paid_amount for i in invoices), 2)
    outstanding_balance = round(sum(i.balance_due for i in invoices), 2)

    series_map: dict[str, dict] = {}
    for inv in sorted(invoices, key=lambda x: x.send_date):
        if granularity == "daily":
            key = inv.send_date.strftime("%Y-%m-%d")
        elif granularity == "weekly":
            iso = inv.send_date.isocalendar()
            key = f"{iso.year}-W{iso.week:02d}"
        elif granularity == "annual":
            key = inv.send_date.strftime("%Y")
        else:
            key = inv.send_date.strftime("%Y-%m")
        if key not in series_map:
            series_map[key] = {"period": key, "billed": 0.0, "collected": 0.0, "outstanding": 0.0}
        series_map[key]["billed"] = round(series_map[key]["billed"] + inv.grand_total, 2)
        series_map[key]["collected"] = round(series_map[key]["collected"] + inv.paid_amount, 2)
        series_map[key]["outstanding"] = round(series_map[key]["outstanding"] + inv.balance_due, 2)

    method_totals: dict[str, float] = {}
    for p in payments:
        delta = -p.amount if p.is_refund else p.amount
        method_totals[p.method] = round(method_totals.get(p.method, 0.0) + delta, 2)

    outstanding_list = [
        {
            "invoice_id": i.id,
            "invoice_number": i.invoice_number,
            "patient_name": i.patient.full_name if i.patient else "",
            "billing_type": i.billing_type,
            "grand_total": i.grand_total,
            "balance_due": i.balance_due,
            "due_date": i.due_date,
            "status": i.status,
        }
        for i in invoices
        if i.balance_due > 0.01
    ]

    return {
        "total_billed": total_billed,
        "total_collected": total_collected,
        "outstanding_balance": outstanding_balance,
        "total_invoices": len(invoices),
        "total_patients": db.query(Patient).filter(Patient.owner_user_id == uid).count(),
        "revenue_series": list(series_map.values()),
        "payment_methods": [{"method": k, "amount": v} for k, v in method_totals.items()],
        "outstanding_invoices": outstanding_list,
    }


@router.get("/reports/export/pdf")
def export_report_pdf(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoices = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient))
        .filter(Invoice.owner_user_id == current_user.id, Invoice.status != "Cancelled")
        .order_by(Invoice.send_date.desc())
        .all()
    )
    clinic = ensure_user_clinic_settings(db, current_user)
    pdf_bytes = build_financial_report_pdf(invoices, clinic)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="Clinic_Financial_Report.pdf"'},
    )


@router.get("/reports/export/excel")
def export_report_excel(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoices = (
        db.query(Invoice)
        .options(joinedload(Invoice.patient))
        .filter(Invoice.owner_user_id == current_user.id, Invoice.status != "Cancelled")
        .order_by(Invoice.send_date.desc())
        .all()
    )
    clinic = ensure_user_clinic_settings(db, current_user)
    xlsx_bytes = build_financial_report_excel(invoices, clinic)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="Clinic_Billing_Report.xlsx"'},
    )
