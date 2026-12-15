import random
from typing import Iterable, Tuple
from sqlalchemy.orm import Session
from app.models.models import AuditLog, Invoice, InvoiceItem, Patient, Appointment, Payment, Prescription, TestResult


def log_audit(
    db: Session,
    username: str,
    action: str,
    entity_type: str,
    entity_id: str | None,
    details: str,
) -> None:
    entry = AuditLog(
        username=username,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details,
    )
    db.add(entry)


def generate_patient_code(db: Session) -> str:
    last = db.query(Patient).order_by(Patient.id.desc()).first()
    next_num = (last.id + 1001) if last else 1001
    code = f"PAT-{next_num}"
    while db.query(Patient).filter(Patient.patient_code == code).first():
        next_num += 1
        code = f"PAT-{next_num}"
    return code


def generate_appointment_code(db: Session) -> str:
    last = db.query(Appointment).order_by(Appointment.id.desc()).first()
    next_num = (last.id + 11) if last else 11
    code = f"12{chr(65 + (next_num % 26))}{chr(65 + ((next_num * 3) % 26))}"
    while db.query(Appointment).filter(Appointment.appointment_code == code).first():
        code = f"APT-{random.randint(1000, 9999)}"
    return code


def generate_invoice_number(db: Session, prefix: str = "#") -> str:
    base = 3586900 + (db.query(Invoice).count() + 1)
    num = f"{prefix}{base}"
    while db.query(Invoice).filter(Invoice.invoice_number == num).first():
        base += 1
        num = f"{prefix}{base}"
    return num


def generate_receipt_number(db: Session) -> str:
    base = 700100 + (db.query(Payment).count() + 1)
    num = f"RCP-{base}"
    while db.query(Payment).filter(Payment.receipt_number == num).first():
        base += 1
        num = f"RCP-{base}"
    return num


def generate_rx_number(db: Session) -> str:
    base = 4001 + (db.query(Prescription).count() + 1)
    num = f"RX-{base}"
    while db.query(Prescription).filter(Prescription.rx_number == num).first():
        base += 1
        num = f"RX-{base}"
    return num


def generate_test_code(db: Session) -> str:
    base = 9001 + (db.query(TestResult).count() + 1)
    num = f"LAB-{base}"
    while db.query(TestResult).filter(TestResult.test_code == num).first():
        base += 1
        num = f"LAB-{base}"
    return num


def compute_invoice_totals(
    items: Iterable[dict],
    discount_percent: float,
    tax_percent: float,
    paid_amount: float = 0.0,
) -> Tuple[float, float, float, float, float, list]:
    """Compute authoritative invoice totals from line items."""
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
    """Recalculate paid_amount, balance_due, and status from payment rows."""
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
