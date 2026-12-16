export type UserRole = 'admin' | 'user';

export type ModuleKey =
  | 'dashboard'
  | 'schedule'
  | 'patients'
  | 'statistics'
  | 'education'
  | 'prescriptions'
  | 'test-results'
  | 'chats'
  | 'billing'
  | 'payments'
  | 'documents'
  | 'settings'
  | 'admin';

export type SearchScope = 'patients' | 'education' | 'prescriptions' | 'test-results';

export interface User {
  id: number;
  uid: string;
  full_name: string;
  email: string;
  role: UserRole;
  specialty?: string | null;
  phone?: string | null;
  email_verified: boolean;
  account_status: 'pending' | 'active' | 'suspended';
  subscription_status: string;
  is_active: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface AdminStats {
  total_users: number;
  verified_users: number;
  unverified_users: number;
  active_users: number;
  suspended_users: number;
}

export interface SecurityEvent {
  id: number;
  user_id?: number | null;
  email?: string | null;
  event_type: string;
  ip_address?: string | null;
  details: string;
  created_at: string;
}

export interface Patient {
  id: number;
  patient_code: string;
  full_name: string;
  date_of_birth?: string | null;
  gender?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  blood_group?: string | null;
  allergies?: string | null;
  medical_notes?: string | null;
  insurance_provider?: string | null;
  insurance_policy_no?: string | null;
  created_at: string;
}

export interface Appointment {
  id: number;
  appointment_code: string;
  patient_id: number;
  patient_name?: string;
  patient_code?: string;
  doctor_id?: number | null;
  doctor_name: string;
  visit_type: 'In-clinic' | 'Telemedicine' | 'Routine Check-Up' | 'Follow-up' | 'Emergency';
  scheduled_at: string;
  duration_minutes: number;
  status: 'Scheduled' | 'Checked-in' | 'Completed' | 'Cancelled';
  notes?: string | null;
  billed?: boolean;
  created_at: string;
}

export interface InvoiceItem {
  id?: number;
  description: string;
  category?: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export interface Invoice {
  id: number;
  invoice_number: string;
  patient_id: number;
  patient_name?: string;
  patient_code?: string;
  appointment_id?: number | null;
  billing_type: 'Telemedicine' | 'In-clinic' | 'Insurance';
  recipient: string;
  send_date: string;
  due_date?: string | null;
  subtotal: number;
  discount_percent: number;
  discount_amount: number;
  tax_percent: number;
  tax_amount: number;
  grand_total: number;
  paid_amount: number;
  balance_due: number;
  status: 'Draft' | 'Sent' | 'Requested' | 'Partial' | 'Paid' | 'Overdue' | 'Cancelled';
  notes?: string | null;
  items: InvoiceItem[];
  created_at: string;
}

export interface Payment {
  id: number;
  receipt_number: string;
  invoice_id: number;
  invoice_number?: string;
  patient_id: number;
  patient_name?: string;
  amount: number;
  method: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Insurance';
  reference_no?: string | null;
  is_refund: boolean;
  notes?: string | null;
  paid_at: string;
}

export interface PrescriptionMedicine {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
}

export interface Prescription {
  id: number;
  rx_number: string;
  patient_id: number;
  patient_name?: string;
  patient_code?: string;
  doctor_name: string;
  diagnosis: string;
  medicines: PrescriptionMedicine[];
  notes?: string | null;
  prescribed_at: string;
}

export interface TestResult {
  id: number;
  test_code: string;
  patient_id: number;
  patient_name?: string;
  patient_code?: string;
  test_name: string;
  category: string;
  result_summary: string;
  status: 'Pending' | 'Completed' | 'Reviewed';
  file_name?: string | null;
  file_path?: string | null;
  tested_at: string;
}

export interface EducationArticle {
  id: number;
  title: string;
  category: string;
  summary: string;
  content: string;
  author_name: string;
  is_bookmarked: boolean;
  created_at: string;
}

export interface CommunicationLog {
  id: number;
  patient_id: number;
  patient_name?: string;
  patient_phone?: string;
  channel: 'Phone Call' | 'SMS' | 'Chat' | 'Video Call' | 'Email';
  direction: 'Inbound' | 'Outbound';
  duration_seconds?: number | null;
  summary: string;
  staff_name: string;
  logged_at: string;
}

export interface ClinicDocument {
  id: number;
  title: string;
  folder: string;
  patient_id?: number | null;
  patient_name?: string | null;
  file_name: string;
  file_type: string;
  file_size: number;
  file_path: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ClinicSettings {
  id: number;
  clinic_name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website?: string | null;
  tax_id?: string | null;
  currency_code: string;
  currency_symbol: string;
  default_tax_percent: number;
  invoice_prefix: string;
  invoice_footer: string;
  logo_url?: string | null;
}

export interface AuditLog {
  id: number;
  username: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details: string;
  created_at: string;
}

export interface DashboardSummary {
  total_revenue: number;
  payments_received: number;
  payments_requested: number;
  non_insurance_payments: number;
  pending_balance: number;
  todays_appointments_count: number;
  total_patients_count: number;
  received_trend: number;
  requested_trend: number;
  non_insurance_trend: number;
  waiting_for_bills: Appointment[];
  latest_transactions: Payment[];
  revenue_series: { label: string; received: number; requested: number; non_insurance: number }[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
