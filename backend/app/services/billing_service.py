import random
from typing import Iterable, Optional, Tuple
from sqlalchemy.orm import Session
from app.models.models import (
    Appointment,
    AuditLog,
    Invoice,
    Patient,
    Payment,
    Prescription,
    SecurityEvent,
    TestResult,
)


def log_audit(
    db: Session,
    username: str,
    action: str,
    entity_type: str,
    entity_id: Optional[str],
    details: str,
    owner_user_id: Optional[int] = None,
) -> None:
    entry = AuditLog(
        owner_user_id=owner_user_id,
        username=username,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details,
    )
    db.add(entry)


def log_security_event(
    db: Session,
    event_type: str,
    details: str,
    user_id: Optional[int] = None,
    email: Optional[str] = None,
    ip_address: Optional[str] = None,
) -> None:
    db.add(
        SecurityEvent(
            user_id=user_id,
            email=email,
            event_type=event_type,
            ip_address=ip_address,
            details=details,
        )
    )


def generate_patient_code(db: Session, owner_user_id: int) -> str:
    count = db.query(Patient).filter(Patient.owner_user_id == owner_user_id).count()
    next_num = count + 1001
    code = f"PAT-{next_num}"
    while db.query(Patient).filter(Patient.owner_user_id == owner_user_id, Patient.patient_code == code).first():
        next_num += 1
        code = f"PAT-{next_num}"
    return code


def generate_appointment_code(db: Session, owner_user_id: int) -> str:
    count = db.query(Appointment).filter(Appointment.owner_user_id == owner_user_id).count()
    next_num = count + 11
    code = f"APT-{next_num}"
    while db.query(Appointment).filter(Appointment.owner_user_id == owner_user_id, Appointment.appointment_code == code).first():
        code = f"APT-{random.randint(1000, 9999)}"
    return code


def generate_invoice_number(db: Session, owner_user_id: int, prefix: str = "#") -> str:
    base = 100001 + db.query(Invoice).filter(Invoice.owner_user_id == owner_user_id).count()
    num = f"{prefix}{base}"
    while db.query(Invoice).filter(Invoice.owner_user_id == owner_user_id, Invoice.invoice_number == num).first():
        base += 1
        num = f"{prefix}{base}"
    return num


def generate_receipt_number(db: Session, owner_user_id: int) -> str:
    base = 700101 + db.query(Payment).filter(Payment.owner_user_id == owner_user_id).count()
    num = f"RCP-{base}"
    while db.query(Payment).filter(Payment.owner_user_id == owner_user_id, Payment.receipt_number == num).first():
        base += 1
        num = f"RCP-{base}"
    return num


def generate_rx_number(db: Session, owner_user_id: int) -> str:
    base = 4001 + db.query(Prescription).filter(Prescription.owner_user_id == owner_user_id).count()
    num = f"RX-{base}"
    while db.query(Prescription).filter(Prescription.owner_user_id == owner_user_id, Prescription.rx_number == num).first():
        base += 1
        num = f"RX-{base}"
    return num


def generate_test_code(db: Session, owner_user_id: int) -> str:
    base = 9001 + db.query(TestResult).filter(TestResult.owner_user_id == owner_user_id).count()
    num = f"LAB-{base}"
    while db.query(TestResult).filter(TestResult.owner_user_id == owner_user_id, TestResult.test_code == num).first():
        base += 1
        num = f"LAB-{base}"
    return num


def compute_invoice_totals(
    items: Iterable[dict],
    discount_percent: float,
    tax_percent: float,
    paid_amount: float = 0.0,
) -> Tuple[float, float, float, float, float, list]:
    subtotal = 0.0
    computed_items = []
    for item in items:
        qty = round(float(item["quantity"]), 2)
        unit = round(float(item["unit_price"]), 2)
        line_total = round(qty * unit, 2)
        subtotal += line_total
        computed_items.append(
            {
                "description": item["description"].strip(),
                "category": (item.get("category") or "General").strip(),
                "quantity": qty,
                "unit_price": unit,
                "total": line_total,
            }
        )
    subtotal = round(subtotal, 2)
    discount_amount = round(subtotal * (float(discount_percent) / 100.0), 2)
    taxable = max(0.0, subtotal - discount_amount)
    tax_amount = round(taxable * (float(tax_percent) / 100.0), 2)
    grand_total = round(taxable + tax_amount, 2)
    balance_due = round(max(0.0, grand_total - float(paid_amount)), 2)
    return subtotal, discount_amount, tax_amount, grand_total, balance_due, computed_items


def refresh_invoice_payment_state(invoice: Invoice) -> None:
    net_paid = 0.0
    for p in invoice.payments:
        if p.is_refund:
            net_paid -= float(p.amount)
        else:
            net_paid += float(p.amount)
    net_paid = round(max(0.0, net_paid), 2)
    invoice.paid_amount = net_paid
    invoice.balance_due = round(max(0.0, float(invoice.grand_total) - net_paid), 2)

    if invoice.status == "Cancelled":
        return
    if invoice.balance_due <= 0.01 and invoice.grand_total > 0:
        invoice.balance_due = 0.0
        invoice.status = "Paid"
    elif net_paid > 0:
        invoice.status = "Partial"
    elif invoice.status == "Paid" and net_paid == 0:
        invoice.status = "Requested"
