from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


def _clean_email(v: str) -> str:
    val = v.strip().lower()
    if "@" not in val or "." not in val.split("@")[-1]:
        raise ValueError("Please enter a valid email address.")
    return val


# --- Auth & Users ---
class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _clean_email(v)


class VerifyOtpRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    otp: str = Field(..., pattern=r"^\d{6}$")

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _clean_email(v)


class ResendOtpRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    purpose: str = Field(default="signup", pattern="^(signup|reset_password)$")

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _clean_email(v)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _clean_email(v)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _clean_email(v)


class VerifyResetOtpResponse(BaseModel):
    reset_token: str
    message: str


class ResetPasswordRequest(BaseModel):
    reset_token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


class UserOut(BaseModel):
    id: int
    uid: str
    full_name: str
    email: str
    role: str
    specialty: Optional[str] = None
    phone: Optional[str] = None
    email_verified: bool
    account_status: str
    subscription_status: str
    is_active: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AdminUserStatusUpdate(BaseModel):
    account_status: str = Field(..., pattern="^(active|suspended)$")


class SecurityEventOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    email: Optional[str] = None
    event_type: str
    ip_address: Optional[str] = None
    details: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Patients ---
class PatientBase(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=140)
    date_of_birth: Optional[str] = None
    gender: Optional[str] = None
    phone: str = Field(..., min_length=5, max_length=40)
    email: Optional[str] = None
    address: Optional[str] = None
    blood_group: Optional[str] = None
    allergies: Optional[str] = None
    medical_notes: Optional[str] = None
    insurance_provider: Optional[str] = None
    insurance_policy_no: Optional[str] = None


class PatientCreate(PatientBase):
    pass


class PatientUpdate(BaseModel):
    full_name: Optional[str] = None
    date_of_birth: Optional[str] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    blood_group: Optional[str] = None
    allergies: Optional[str] = None
    medical_notes: Optional[str] = None
    insurance_provider: Optional[str] = None
    insurance_policy_no: Optional[str] = None


class PatientOut(PatientBase):
    id: int
    patient_code: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Appointments ---
class AppointmentBase(BaseModel):
    patient_id: int
    doctor_id: Optional[int] = None
    doctor_name: str = Field(..., min_length=2, max_length=120)
    visit_type: str = "Routine Check-Up"
    scheduled_at: datetime
    duration_minutes: int = Field(default=30, ge=5, le=240)
    status: str = Field(default="Scheduled", pattern="^(Scheduled|Checked-in|Completed|Cancelled)$")
    notes: Optional[str] = None


class AppointmentCreate(AppointmentBase):
    pass


class AppointmentUpdate(BaseModel):
    patient_id: Optional[int] = None
    doctor_id: Optional[int] = None
    doctor_name: Optional[str] = None
    visit_type: Optional[str] = None
    scheduled_at: Optional[datetime] = None
    duration_minutes: Optional[int] = None
    status: Optional[str] = Field(default=None, pattern="^(Scheduled|Checked-in|Completed|Cancelled)$")
    notes: Optional[str] = None
    billed: Optional[bool] = None


class AppointmentOut(AppointmentBase):
    id: int
    appointment_code: str
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    billed: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Invoices & Items ---
class InvoiceItemIn(BaseModel):
    description: str = Field(..., min_length=1, max_length=240)
    category: Optional[str] = "Consultation"
    quantity: float = Field(default=1.0, gt=0)
    unit_price: float = Field(default=0.0, ge=0)


class InvoiceItemOut(InvoiceItemIn):
    id: int
    total: float

    model_config = ConfigDict(from_attributes=True)


class InvoiceCreate(BaseModel):
    patient_id: int
    appointment_id: Optional[int] = None
    billing_type: str = Field(default="In-clinic", pattern="^(Telemedicine|In-clinic|Insurance)$")
    recipient: str = Field(..., min_length=2, max_length=180)
    send_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    discount_percent: float = Field(default=0.0, ge=0, le=100)
    tax_percent: float = Field(default=5.0, ge=0, le=50)
    status: str = Field(default="Requested", pattern="^(Draft|Sent|Requested|Partial|Paid|Overdue|Cancelled)$")
    notes: Optional[str] = None
    items: List[InvoiceItemIn] = Field(..., min_length=1)


class InvoiceUpdate(BaseModel):
    billing_type: Optional[str] = Field(default=None, pattern="^(Telemedicine|In-clinic|Insurance)$")
    recipient: Optional[str] = None
    due_date: Optional[datetime] = None
    discount_percent: Optional[float] = Field(default=None, ge=0, le=100)
    tax_percent: Optional[float] = Field(default=None, ge=0, le=50)
    status: Optional[str] = Field(default=None, pattern="^(Draft|Sent|Requested|Partial|Paid|Overdue|Cancelled)$")
    notes: Optional[str] = None
    items: Optional[List[InvoiceItemIn]] = None


class InvoiceOut(BaseModel):
    id: int
    invoice_number: str
    patient_id: int
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    appointment_id: Optional[int] = None
    billing_type: str
    recipient: str
    send_date: datetime
    due_date: Optional[datetime] = None
    subtotal: float
    discount_percent: float
    discount_amount: float
    tax_percent: float
    tax_amount: float
    grand_total: float
    paid_amount: float
    balance_due: float
    status: str
    notes: Optional[str] = None
    items: List[InvoiceItemOut] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Payments ---
class PaymentCreate(BaseModel):
    invoice_id: int
    amount: float = Field(..., gt=0)
    method: str = Field(default="Cash", pattern="^(Cash|UPI|Card|Bank Transfer|Insurance)$")
    reference_no: Optional[str] = None
    is_refund: bool = False
    notes: Optional[str] = None


class PaymentOut(BaseModel):
    id: int
    receipt_number: str
    invoice_id: int
    invoice_number: Optional[str] = None
    patient_id: int
    patient_name: Optional[str] = None
    amount: float
    method: str
    reference_no: Optional[str] = None
    is_refund: bool
    notes: Optional[str] = None
    paid_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Prescriptions ---
class MedicineItem(BaseModel):
    name: str = Field(..., min_length=1)
    dosage: str = Field(..., min_length=1)
    frequency: str = Field(..., min_length=1)
    duration: str = Field(..., min_length=1)
    instructions: Optional[str] = ""


class PrescriptionCreate(BaseModel):
    patient_id: int
    doctor_name: str
    diagnosis: str
    medicines: List[MedicineItem] = Field(..., min_length=1)
    notes: Optional[str] = None


class PrescriptionOut(BaseModel):
    id: int
    rx_number: str
    patient_id: int
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    doctor_name: str
    diagnosis: str
    medicines: List[MedicineItem]
    notes: Optional[str] = None
    prescribed_at: datetime


# --- Test Results ---
class TestResultOut(BaseModel):
    id: int
    test_code: str
    patient_id: int
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    test_name: str
    category: str
    result_summary: str
    status: str
    file_name: Optional[str] = None
    file_path: Optional[str] = None
    tested_at: datetime


# --- Education ---
class EducationCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=240)
    category: str = Field(..., min_length=2, max_length=80)
    summary: str = Field(..., min_length=5)
    content: str = Field(..., min_length=10)
    author_name: Optional[str] = None


class EducationUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    summary: Optional[str] = None
    content: Optional[str] = None
    is_bookmarked: Optional[bool] = None


class EducationOut(BaseModel):
    id: int
    title: str
    category: str
    summary: str
    content: str
    author_name: str
    is_bookmarked: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Communications ---
class CommunicationCreate(BaseModel):
    patient_id: int
    channel: str = Field(default="Phone Call", pattern="^(Phone Call|SMS|Chat|Video Call|Email)$")
    direction: str = Field(default="Outbound", pattern="^(Inbound|Outbound)$")
    duration_seconds: Optional[int] = Field(default=None, ge=0)
    summary: str = Field(..., min_length=2)


class CommunicationOut(BaseModel):
    id: int
    patient_id: int
    patient_name: Optional[str] = None
    patient_phone: Optional[str] = None
    channel: str
    direction: str
    duration_seconds: Optional[int] = None
    summary: str
    staff_name: str
    logged_at: datetime


# --- Documents ---
class DocumentOut(BaseModel):
    id: int
    title: str
    folder: str
    patient_id: Optional[int] = None
    patient_name: Optional[str] = None
    file_name: str
    file_type: str
    file_size: int
    file_path: str
    uploaded_by: str
    uploaded_at: datetime


# --- Settings ---
class SettingsUpdate(BaseModel):
    clinic_name: Optional[str] = None
    tagline: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    tax_id: Optional[str] = None
    currency_code: Optional[str] = None
    currency_symbol: Optional[str] = None
    default_tax_percent: Optional[float] = Field(default=None, ge=0, le=50)
    invoice_prefix: Optional[str] = None
    invoice_footer: Optional[str] = None


class SettingsOut(BaseModel):
    id: int
    clinic_name: str
    tagline: str
    address: str
    phone: str
    email: str
    website: Optional[str] = None
    tax_id: Optional[str] = None
    currency_code: str
    currency_symbol: str
    default_tax_percent: float
    invoice_prefix: str
    invoice_footer: str
    logo_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AuditLogOut(BaseModel):
    id: int
    username: str
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
