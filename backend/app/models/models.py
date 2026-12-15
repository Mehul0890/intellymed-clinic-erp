from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(32), nullable=False, default="receptionist")  # admin | doctor | receptionist
    specialty = Column(String(120), nullable=True)
    phone = Column(String(40), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Patient(Base):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    patient_code = Column(String(32), unique=True, nullable=False, index=True)
    full_name = Column(String(140), nullable=False, index=True)
    date_of_birth = Column(String(32), nullable=True)
    gender = Column(String(24), nullable=True)
    phone = Column(String(40), nullable=False)
    email = Column(String(160), nullable=True)
    address = Column(Text, nullable=True)
    blood_group = Column(String(16), nullable=True)
    allergies = Column(Text, nullable=True)
    medical_notes = Column(Text, nullable=True)
    insurance_provider = Column(String(140), nullable=True)
    insurance_policy_no = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    appointments = relationship("Appointment", back_populates="patient", cascade="all, delete-orphan")
    invoices = relationship("Invoice", back_populates="patient", cascade="all, delete-orphan")
    prescriptions = relationship("Prescription", back_populates="patient", cascade="all, delete-orphan")
    test_results = relationship("TestResult", back_populates="patient", cascade="all, delete-orphan")
    communications = relationship("CommunicationLog", back_populates="patient", cascade="all, delete-orphan")


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(Integer, primary_key=True, index=True)
    appointment_code = Column(String(32), unique=True, nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    doctor_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    doctor_name = Column(String(120), nullable=False)
    visit_type = Column(String(48), nullable=False, default="Routine Check-Up")
    scheduled_at = Column(DateTime, nullable=False, index=True)
    duration_minutes = Column(Integer, default=30, nullable=False)
    status = Column(String(32), default="Scheduled", nullable=False)  # Scheduled | Checked-in | Completed | Cancelled
    notes = Column(Text, nullable=True)
    billed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="appointments")


class Invoice(Base):
    __tablename__ = "invoices"

    id = Column(Integer, primary_key=True, index=True)
    invoice_number = Column(String(40), unique=True, nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id = Column(Integer, ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True)
    billing_type = Column(String(32), nullable=False, default="In-clinic")  # Telemedicine | In-clinic | Insurance
    recipient = Column(String(180), nullable=False)
    send_date = Column(DateTime, default=utcnow, nullable=False)
    due_date = Column(DateTime, nullable=True)
    subtotal = Column(Float, default=0.0, nullable=False)
    discount_percent = Column(Float, default=0.0, nullable=False)
    discount_amount = Column(Float, default=0.0, nullable=False)
    tax_percent = Column(Float, default=0.0, nullable=False)
    tax_amount = Column(Float, default=0.0, nullable=False)
    grand_total = Column(Float, default=0.0, nullable=False)
    paid_amount = Column(Float, default=0.0, nullable=False)
    balance_due = Column(Float, default=0.0, nullable=False)
    status = Column(String(32), default="Requested", nullable=False)  # Draft | Sent | Requested | Partial | Paid | Overdue | Cancelled
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="invoices")
    items = relationship("InvoiceItem", back_populates="invoice", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="invoice", cascade="all, delete-orphan")


class InvoiceItem(Base):
    __tablename__ = "invoice_items"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True)
    description = Column(String(240), nullable=False)
    category = Column(String(64), nullable=True)
    quantity = Column(Float, default=1.0, nullable=False)
    unit_price = Column(Float, default=0.0, nullable=False)
    total = Column(Float, default=0.0, nullable=False)

    invoice = relationship("Invoice", back_populates="items")


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    receipt_number = Column(String(40), unique=True, nullable=False, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    method = Column(String(32), nullable=False)  # Cash | UPI | Card | Bank Transfer | Insurance
    reference_no = Column(String(80), nullable=True)
    is_refund = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)
    paid_at = Column(DateTime, default=utcnow, nullable=False)

    invoice = relationship("Invoice", back_populates="payments")


class Prescription(Base):
    __tablename__ = "prescriptions"

    id = Column(Integer, primary_key=True, index=True)
    rx_number = Column(String(40), unique=True, nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    doctor_name = Column(String(120), nullable=False)
    diagnosis = Column(String(240), nullable=False)
    medicines_json = Column(Text, nullable=False)
    notes = Column(Text, nullable=True)
    prescribed_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="prescriptions")


class TestResult(Base):
    __tablename__ = "test_results"

    id = Column(Integer, primary_key=True, index=True)
    test_code = Column(String(40), unique=True, nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    test_name = Column(String(180), nullable=False)
    category = Column(String(80), nullable=False, default="Laboratory")
    result_summary = Column(Text, nullable=False)
    status = Column(String(32), default="Completed", nullable=False)
    file_name = Column(String(255), nullable=True)
    file_path = Column(String(500), nullable=True)
    tested_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="test_results")


class EducationArticle(Base):
    __tablename__ = "education_articles"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(240), nullable=False)
    category = Column(String(80), nullable=False)
    summary = Column(Text, nullable=False)
    content = Column(Text, nullable=False)
    author_name = Column(String(120), nullable=False)
    is_bookmarked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class CommunicationLog(Base):
    __tablename__ = "communication_logs"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(32), nullable=False)  # Phone Call | SMS | Chat | Video Call | Email
    direction = Column(String(24), nullable=False, default="Outbound")
    duration_seconds = Column(Integer, nullable=True)
    summary = Column(Text, nullable=False)
    staff_name = Column(String(120), nullable=False)
    logged_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="communications")


class ClinicDocument(Base):
    __tablename__ = "clinic_documents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    folder = Column(String(80), nullable=False, default="General")
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="SET NULL"), nullable=True)
    file_name = Column(String(255), nullable=False)
    file_type = Column(String(80), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    file_path = Column(String(500), nullable=False)
    uploaded_by = Column(String(120), nullable=False)
    uploaded_at = Column(DateTime, default=utcnow, nullable=False)


class ClinicSettings(Base):
    __tablename__ = "clinic_settings"

    id = Column(Integer, primary_key=True, index=True)
    clinic_name = Column(String(160), nullable=False, default="IntellyMed Clinic")
    tagline = Column(String(240), nullable=False, default="Modern Patient Care & Smart Clinic Billing")
    address = Column(Text, nullable=False, default="420 Careview Medical Plaza, Suite 300, Austin, TX 78701")
    phone = Column(String(40), nullable=False, default="+1 (512) 555-0194")
    email = Column(String(160), nullable=False, default="billing@intellymed.clinic")
    website = Column(String(160), nullable=True, default="https://intellymed.clinic")
    tax_id = Column(String(80), nullable=True, default="TIN-84-2910452")
    currency_code = Column(String(12), nullable=False, default="USD")
    currency_symbol = Column(String(8), nullable=False, default="$")
    default_tax_percent = Column(Float, nullable=False, default=5.0)
    invoice_prefix = Column(String(16), nullable=False, default="#")
    invoice_footer = Column(Text, nullable=False, default="Thank you for choosing IntellyMed Clinic. Please settle invoices before the due date.")
    logo_url = Column(String(500), nullable=True)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), nullable=False)
    action = Column(String(80), nullable=False)
    entity_type = Column(String(64), nullable=False)
    entity_id = Column(String(64), nullable=True)
    details = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
