import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  Phone,
  Mail,
  Shield,
  Users,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { Appointment, Invoice, Patient, Prescription, TestResult } from '../types';
import { ConfirmDialog, EmptyState, Modal, Pagination, StatusBadge } from '../components/ui/DesignSystem';

interface PatientsPageProps {
  globalSearch: string;
  currencySymbol: string;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onRefreshDashboard: () => void;
}

interface PatientProfileData {
  patient: Patient;
  appointments: Appointment[];
  invoices: Invoice[];
  prescriptions: Prescription[];
  test_results: TestResult[];
}

export const PatientsPage: React.FC<PatientsPageProps> = ({
  globalSearch,
  currencySymbol,
  onNotify,
  onRefreshDashboard,
}) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState(globalSearch);
  const [genderFilter, setGenderFilter] = useState('All');
  const [insuranceFilter, setInsuranceFilter] = useState('All');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Patient | null>(null);
  const [profileData, setProfileData] = useState<PatientProfileData | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    date_of_birth: '',
    gender: 'Female',
    phone: '',
    email: '',
    address: '',
    blood_group: 'O+',
    allergies: '',
    medical_notes: '',
    insurance_provider: 'Self-Pay',
    insurance_policy_no: '',
  });

  const loadPatients = async (q?: string) => {
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : '';
      const data = await api.get<Patient[]>(`/patients${qs}`);
      setPatients(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load patients');
    }
  };

  useEffect(() => {
    setSearch(globalSearch);
    loadPatients(globalSearch);
  }, [globalSearch]);

  const sorted = useMemo(() => {
    const filtered = patients.filter((p) => {
      if (genderFilter !== 'All' && (p.gender || '') !== genderFilter) return false;
      if (insuranceFilter === 'Self-Pay' && (p.insurance_provider || 'Self-Pay') !== 'Self-Pay') return false;
      if (insuranceFilter === 'Insured' && (p.insurance_provider || 'Self-Pay') === 'Self-Pay') return false;
      if (!search.trim()) return true;
      const s = search.toLowerCase();
      return (
        p.full_name.toLowerCase().includes(s) ||
        p.patient_code.toLowerCase().includes(s) ||
        p.phone.toLowerCase().includes(s) ||
        (p.email || '').toLowerCase().includes(s)
      );
    });
    return [...filtered].sort((a, b) =>
      sortAsc ? a.full_name.localeCompare(b.full_name) : b.full_name.localeCompare(a.full_name)
    );
  }, [patients, search, genderFilter, insuranceFilter, sortAsc]);

  const hasActiveFilters =
    search.trim() !== '' || genderFilter !== 'All' || insuranceFilter !== 'All';

  const resetFilters = () => {
    setSearch('');
    setGenderFilter('All');
    setInsuranceFilter('All');
    setSortAsc(true);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openAdd = () => {
    setEditing(null);
    setForm({
      full_name: '',
      date_of_birth: '',
      gender: 'Female',
      phone: '',
      email: '',
      address: '',
      blood_group: 'O+',
      allergies: '',
      medical_notes: '',
      insurance_provider: 'Self-Pay',
      insurance_policy_no: '',
    });
    setFormOpen(true);
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm({
      full_name: p.full_name,
      date_of_birth: p.date_of_birth || '',
      gender: p.gender || 'Female',
      phone: p.phone,
      email: p.email || '',
      address: p.address || '',
      blood_group: p.blood_group || 'O+',
      allergies: p.allergies || '',
      medical_notes: p.medical_notes || '',
      insurance_provider: p.insurance_provider || 'Self-Pay',
      insurance_policy_no: p.insurance_policy_no || '',
    });
    setFormOpen(true);
  };

  const openProfile = async (p: Patient) => {
    try {
      const data = await api.get<PatientProfileData>(`/patients/${p.id}/profile`);
      setProfileData(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load profile');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/patients/${editing.id}`, form);
        onNotify('success', `Updated patient ${form.full_name}`);
      } else {
        await api.post('/patients', form);
        onNotify('success', `Added patient ${form.full_name}`);
      }
      setFormOpen(false);
      await loadPatients(search);
      onRefreshDashboard();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save patient');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.del(`/patients/${deleteTarget.id}`);
      onNotify('success', `Deleted patient ${deleteTarget.full_name}`);
      setDeleteTarget(null);
      await loadPatients(search);
      onRefreshDashboard();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete patient');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Patients Directory</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Manage patient profiles, insurance details, medical records, visits, and billing history
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-clinic-charcoal"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> Add Patient
        </button>
      </div>

      {/* Filter & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-clinic-surface p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-clinic-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, patient ID, phone, or email..."
            className="w-full rounded-full bg-white py-2 pl-10 pr-8 text-xs font-medium focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              aria-label="Clear patient search"
              className="absolute right-2.5 top-2 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by gender"
          value={genderFilter}
          onChange={(e) => {
            setGenderFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-clinic-black"
        >
          <option value="All">All Genders</option>
          <option value="Female">Female</option>
          <option value="Male">Male</option>
          <option value="Other">Other</option>
        </select>

        <select
          aria-label="Filter by insurance"
          value={insuranceFilter}
          onChange={(e) => {
            setInsuranceFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-clinic-black"
        >
          <option value="All">All Payers</option>
          <option value="Self-Pay">Self-Pay Only</option>
          <option value="Insured">Insured Only</option>
        </select>

        <button
          type="button"
          onClick={() => setSortAsc((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft"
        >
          <ArrowUpDown className="h-3.5 w-3.5" /> Sort {sortAsc ? 'A–Z' : 'Z–A'}
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft"
          >
            Clear filters
          </button>
        )}

        <span className="text-xs font-medium text-clinic-muted">
          Showing {sorted.length} of {patients.length}
        </span>
      </div>

      {paginated.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No patients found"
          description="Add a new patient record or clear your active search and filters."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full bg-white px-5 py-2 text-xs font-semibold text-clinic-black"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={openAdd}
                className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white"
              >
                Add Patient
              </button>
            </div>
          }
        />
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto rounded-3xl bg-clinic-surface p-2">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="text-clinic-muted">
                  <th className="px-4 py-3 font-medium">Patient ID</th>
                  <th className="px-4 py-3 font-medium">Full Name</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Blood / Gender</th>
                  <th className="px-4 py-3 font-medium">Insurance</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-clinic-border/60">
                {paginated.map((p) => (
                  <tr key={p.id} className="transition hover:bg-white/60">
                    <td className="px-4 py-3 font-bold text-clinic-black">{p.patient_code}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-clinic-black">{p.full_name}</div>
                      <div className="text-[11px] text-clinic-muted">{p.date_of_birth || 'DOB not set'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 font-medium"><Phone className="h-3 w-3" /> {p.phone}</div>
                      {p.email && <div className="flex items-center gap-1 text-[11px] text-clinic-muted"><Mail className="h-3 w-3" /> {p.email}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-clinic-pinkSoft px-2.5 py-0.5 font-bold text-clinic-black">
                        {p.blood_group || 'N/A'}
                      </span>
                      <span className="ml-2 text-clinic-muted">{p.gender}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{p.insurance_provider || 'Self-Pay'}</div>
                      {p.insurance_policy_no && <div className="text-[11px] text-clinic-muted">#{p.insurance_policy_no}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          title="View Full Profile"
                          onClick={() => openProfile(p)}
                          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-clinic-pinkSoft"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Edit Patient"
                          onClick={() => openEdit(p)}
                          className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-clinic-blueSoft"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Patient"
                          onClick={() => setDeleteTarget(p)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {paginated.map((p) => (
              <div key={p.id} className="rounded-2xl bg-clinic-surface p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-clinic-black">{p.full_name}</div>
                    <div className="text-xs text-clinic-muted">{p.patient_code} · {p.phone}</div>
                  </div>
                  <span className="rounded-full bg-clinic-pink px-2.5 py-0.5 text-xs font-bold">{p.blood_group || 'N/A'}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => openProfile(p)} className="rounded-full bg-clinic-black px-3 py-1 text-xs font-semibold text-white">Profile</button>
                  <button type="button" onClick={() => openEdit(p)} className="rounded-full bg-white px-3 py-1 text-xs font-semibold">Edit</button>
                  <button type="button" onClick={() => setDeleteTarget(p)} className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">Delete</button>
                </div>
              </div>
            ))}
          </div>

          <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Patient · ${editing.patient_code}` : 'Register New Patient'}
        subtitle="Patient ID is auto-generated upon saving"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name *</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Phone *</label>
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Date of Birth</label>
              <input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Gender</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Blood Group</label>
              <select value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((b) => <option key={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Insurance Provider</label>
              <input value={form.insurance_provider} onChange={(e) => setForm({ ...form, insurance_provider: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Policy Number</label>
              <input value={form.insurance_policy_no} onChange={(e) => setForm({ ...form, insurance_policy_no: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Allergies</label>
            <input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Medical History / Notes</label>
            <textarea rows={2} value={form.medical_notes} onChange={(e) => setForm({ ...form, medical_notes: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">
              {saving ? 'Saving...' : 'Save Patient'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Patient Full Profile Modal */}
      <Modal
        open={Boolean(profileData)}
        onClose={() => setProfileData(null)}
        title={profileData ? `${profileData.patient.full_name} (${profileData.patient.patient_code})` : ''}
        subtitle={profileData ? `${profileData.patient.phone} · ${profileData.patient.email || 'No email'}` : ''}
        maxWidth="max-w-3xl"
      >
        {profileData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-clinic-pinkSoft p-3.5">
                <div className="font-semibold text-clinic-muted">Blood &amp; Allergies</div>
                <div className="mt-1 text-sm font-bold">{profileData.patient.blood_group || 'N/A'}</div>
                <div className="mt-0.5 text-clinic-charcoal">Allergies: {profileData.patient.allergies || 'None'}</div>
              </div>
              <div className="rounded-2xl bg-clinic-blueSoft p-3.5">
                <div className="flex items-center gap-1 font-semibold text-clinic-muted"><Shield className="h-3.5 w-3.5" /> Insurance</div>
                <div className="mt-1 text-sm font-bold">{profileData.patient.insurance_provider || 'Self-Pay'}</div>
                <div className="mt-0.5 text-clinic-charcoal">Policy: {profileData.patient.insurance_policy_no || 'N/A'}</div>
              </div>
              <div className="rounded-2xl bg-clinic-yellowSoft p-3.5">
                <div className="font-semibold text-clinic-muted">Clinical Summary</div>
                <div className="mt-1 text-clinic-charcoal">{profileData.patient.medical_notes || 'No medical notes recorded.'}</div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-bold text-clinic-black">Visit History ({profileData.appointments.length})</h4>
              <div className="space-y-1.5">
                {profileData.appointments.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between rounded-xl bg-clinic-surface px-3 py-2">
                    <span><strong>{a.appointment_code}</strong> · {a.visit_type} with {a.doctor_name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-clinic-muted">{new Date(a.scheduled_at).toLocaleString()}</span>
                      <StatusBadge status={a.status} />
                    </div>
                  </div>
                ))}
                {profileData.appointments.length === 0 && <p className="text-clinic-muted">No appointments recorded.</p>}
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-bold text-clinic-black">Billing History ({profileData.invoices.length})</h4>
              <div className="space-y-1.5">
                {profileData.invoices.map((inv) => (
                  <div key={inv.id} className="flex flex-wrap items-center justify-between rounded-xl bg-clinic-surface px-3 py-2">
                    <span><strong>{inv.invoice_number}</strong> · {inv.billing_type}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{currencySymbol}{inv.grand_total.toFixed(2)}</span>
                      <StatusBadge status={inv.status} />
                    </div>
                  </div>
                ))}
                {profileData.invoices.length === 0 && <p className="text-clinic-muted">No invoices yet.</p>}
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-bold text-clinic-black">Prescriptions ({profileData.prescriptions.length}) &amp; Lab Tests ({profileData.test_results.length})</h4>
              <div className="space-y-1.5">
                {profileData.prescriptions.map((rx) => (
                  <div key={rx.id} className="rounded-xl bg-clinic-surface px-3 py-2">
                    <strong>{rx.rx_number}</strong> · {rx.diagnosis} ({rx.doctor_name})
                  </div>
                ))}
                {profileData.test_results.map((t) => (
                  <div key={t.id} className="rounded-xl bg-clinic-surface px-3 py-2">
                    <strong>{t.test_code}</strong> · {t.test_name}: {t.result_summary}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Patient Record"
        message={`Are you sure you want to permanently delete ${deleteTarget?.full_name} (${deleteTarget?.patient_code}) and all linked visits/invoices?`}
        confirmLabel="Delete Patient"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
};
