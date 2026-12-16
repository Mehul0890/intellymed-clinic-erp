import uuid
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
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    uid = Column(String(36), unique=True, nullable=False, default=lambda: str(uuid.uuid4()), index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, nullable=False, index=True)
    password_hash = Column(String(256), nullable=False)
    role = Column(String(32), nullable=False, default="user")  # user | admin
    specialty = Column(String(120), nullable=True)
    phone = Column(String(40), nullable=True)
    email_verified = Column(Boolean, default=False, nullable=False)
    account_status = Column(String(24), default="pending", nullable=False)  # pending | active | suspended
    subscription_status = Column(String(24), default="free", nullable=False)  # free | trial | pro
    is_active = Column(Boolean, default=True, nullable=False)
    token_version = Column(Integer, default=1, nullable=False)
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class OtpChallenge(Base):
    __tablename__ = "otp_challenges"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(160), nullable=False, index=True)
    purpose = Column(String(32), nullable=False, index=True)  # signup | reset_password
    otp_hash = Column(String(128), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    max_attempts = Column(Integer, default=5, nullable=False)
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class RefreshSession(Base):
    __tablename__ = "refresh_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    user_agent = Column(String(255), nullable=True)
    ip_address = Column(String(64), nullable=True)
    expires_at = Column(DateTime, nullable=False)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class SecurityEvent(Base):
    __tablename__ = "security_events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    email = Column(String(160), nullable=True, index=True)
    event_type = Column(String(64), nullable=False, index=True)
    ip_address = Column(String(64), nullable=True)
    details = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class Patient(Base):
    __tablename__ = "patients"
    __table_args__ = (UniqueConstraint("owner_user_id", "patient_code", name="uq_owner_patient_code"),)

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_code = Column(String(32), nullable=False, index=True)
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
    __table_args__ = (UniqueConstraint("owner_user_id", "appointment_code", name="uq_owner_appt_code"),)

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_code = Column(String(32), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    doctor_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    doctor_name = Column(String(120), nullable=False)
    visit_type = Column(String(48), nullable=False, default="Routine Check-Up")
    scheduled_at = Column(DateTime, nullable=False, index=True)
    duration_minutes = Column(Integer, default=30, nullable=False)
    status = Column(String(32), default="Scheduled", nullable=False)
    notes = Column(Text, nullable=True)
    billed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="appointments")


class Invoice(Base):
    __tablename__ = "invoices"
    __table_args__ = (UniqueConstraint("owner_user_id", "invoice_number", name="uq_owner_invoice_number"),)

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    invoice_number = Column(String(40), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id = Column(Integer, ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True)
    billing_type = Column(String(32), nullable=False, default="In-clinic")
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
    status = Column(String(32), default="Requested", nullable=False)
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
    __table_args__ = (UniqueConstraint("owner_user_id", "receipt_number", name="uq_owner_receipt_number"),)

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    receipt_number = Column(String(40), nullable=False, index=True)
    invoice_id = Column(Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    method = Column(String(32), nullable=False)
    reference_no = Column(String(80), nullable=True)
    is_refund = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)
    paid_at = Column(DateTime, default=utcnow, nullable=False)

    invoice = relationship("Invoice", back_populates="payments")


class Prescription(Base):
    __tablename__ = "prescriptions"
    __table_args__ = (UniqueConstraint("owner_user_id", "rx_number", name="uq_owner_rx_number"),)

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    rx_number = Column(String(40), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    doctor_name = Column(String(120), nullable=False)
    diagnosis = Column(String(240), nullable=False)
    medicines_json = Column(Text, nullable=False)
    notes = Column(Text, nullable=True)
    prescribed_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="prescriptions")


class TestResult(Base):
    __tablename__ = "test_results"
    __table_args__ = (UniqueConstraint("owner_user_id", "test_code", name="uq_owner_test_code"),)

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    test_code = Column(String(40), nullable=False, index=True)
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
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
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
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(32), nullable=False)
    direction = Column(String(24), nullable=False, default="Outbound")
    duration_seconds = Column(Integer, nullable=True)
    summary = Column(Text, nullable=False)
    staff_name = Column(String(120), nullable=False)
    logged_at = Column(DateTime, default=utcnow, nullable=False)

    patient = relationship("Patient", back_populates="communications")


class ClinicDocument(Base):
    __tablename__ = "clinic_documents"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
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
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    clinic_name = Column(String(160), nullable=False, default="IntellyMed Clinic")
    tagline = Column(String(240), nullable=False, default="Modern Patient Care & Smart Clinic Billing")
    address = Column(Text, nullable=False, default="")
    phone = Column(String(40), nullable=False, default="")
    email = Column(String(160), nullable=False, default="")
    website = Column(String(160), nullable=True, default="")
    tax_id = Column(String(80), nullable=True, default="")
    currency_code = Column(String(12), nullable=False, default="USD")
    currency_symbol = Column(String(8), nullable=False, default="$")
    default_tax_percent = Column(Float, nullable=False, default=0.0)
    invoice_prefix = Column(String(16), nullable=False, default="#")
    invoice_footer = Column(Text, nullable=False, default="Thank you for choosing IntellyMed Clinic.")
    logo_url = Column(String(500), nullable=True)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    username = Column(String(160), nullable=False)
    action = Column(String(80), nullable=False)
    entity_type = Column(String(64), nullable=False)
    entity_id = Column(String(64), nullable=True)
    details = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
