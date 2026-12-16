import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus, Clock, Edit3, XCircle, Receipt } from 'lucide-react';
import { api } from '../services/api';
import { Appointment, Patient, User } from '../types';
import { ConfirmDialog, EmptyState, Modal, StatusBadge } from '../components/ui/DesignSystem';

interface SchedulePageProps {
  patients: Patient[];
  doctors: User[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onBillAppointment: (appt: Appointment) => void;
  onRefreshDashboard: () => void;
}

export const SchedulePage: React.FC<SchedulePageProps> = ({
  patients,
  doctors,
  onNotify,
  onBillAppointment,
  onRefreshDashboard,
}) => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    patient_id: 0,
    doctor_name: '',
    visit_type: 'Routine Check-Up',
    scheduled_date: new Date().toISOString().slice(0, 10),
    scheduled_time: '10:00',
    duration_minutes: 30,
    status: 'Scheduled',
    notes: '',
  });

  const loadAppointments = async () => {
    try {
      const data = await api.get<Appointment[]>('/appointments');
      setAppointments(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load appointments');
    }
  };

  useEffect(() => {
    loadAppointments();
  }, []);

  const filtered = useMemo(() => {
    return appointments.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (dateFilter && !a.scheduled_at.startsWith(dateFilter)) return false;
      return true;
    });
  }, [appointments, statusFilter, dateFilter]);

  const openBook = () => {
    setEditing(null);
    setForm({
      patient_id: patients[0]?.id || 0,
      doctor_name: doctors[0]?.full_name || '',
      visit_type: 'Routine Check-Up',
      scheduled_date: new Date().toISOString().slice(0, 10),
      scheduled_time: '10:30',
      duration_minutes: 30,
      status: 'Scheduled',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (a: Appointment) => {
    setEditing(a);
    setForm({
      patient_id: a.patient_id,
      doctor_name: a.doctor_name,
      visit_type: a.visit_type,
      scheduled_date: a.scheduled_at.slice(0, 10),
      scheduled_time: a.scheduled_at.slice(11, 16),
      duration_minutes: a.duration_minutes,
      status: a.status,
      notes: a.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const doc = doctors.find((d) => d.full_name === form.doctor_name);
      const payload = {
        patient_id: Number(form.patient_id),
        doctor_id: doc?.id || null,
        doctor_name: form.doctor_name,
        visit_type: form.visit_type,
        scheduled_at: `${form.scheduled_date}T${form.scheduled_time}:00`,
        duration_minutes: Number(form.duration_minutes),
        status: form.status,
        notes: form.notes,
      };
      if (editing) {
        await api.put(`/appointments/${editing.id}`, payload);
        onNotify('success', 'Appointment updated');
      } else {
        await api.post('/appointments', payload);
        onNotify('success', 'Appointment booked');
      }
      setModalOpen(false);
      await loadAppointments();
      onRefreshDashboard();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save appointment');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelAppointment = async () => {
    if (!cancelTarget) return;
    setSaving(true);
    try {
      await api.put(`/appointments/${cancelTarget.id}`, { status: 'Cancelled' });
      onNotify('success', `Cancelled appointment ${cancelTarget.appointment_code}`);
      setCancelTarget(null);
      await loadAppointments();
      onRefreshDashboard();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to cancel');
    } finally {
      setSaving(false);
    }
  };

  const updateStatusQuick = async (a: Appointment, newStatus: string) => {
    try {
      await api.put(`/appointments/${a.id}`, { status: newStatus });
      onNotify('success', `Marked ${a.appointment_code} as ${newStatus}`);
      await loadAppointments();
      onRefreshDashboard();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Status update failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Schedule &amp; Appointments</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Book consultations, manage doctor calendars, track check-ins, and trigger visit billing
          </p>
        </div>
        <button
          type="button"
          onClick={openBook}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> Book Appointment
        </button>
      </div>

      {/* Calendar Date & Status Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-clinic-surface p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Scheduled', 'Checked-in', 'Completed', 'Cancelled'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === s ? 'bg-clinic-black text-white' : 'bg-white text-clinic-charcoal'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black focus:outline-none"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-clinic-muted hover:text-clinic-black"
            >
              All dates
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-6 w-6" />}
          title="No appointments scheduled"
          description="Book a new patient appointment or clear the date/status filters."
          action={
            <button type="button" onClick={openBook} className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white">
              Book Appointment
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((a) => (
            <div key={a.id} className="flex flex-col justify-between rounded-3xl bg-clinic-surface p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-clinic-muted">
                    {a.appointment_code} · {a.visit_type}
                  </span>
                  <h3 className="mt-0.5 text-base font-bold text-clinic-black">{a.patient_name}</h3>
                  <p className="text-xs text-clinic-muted">{a.doctor_name}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>

              <div className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2 text-xs font-semibold text-clinic-black">
                <Clock className="h-3.5 w-3.5 text-clinic-muted" />
                {new Date(a.scheduled_at).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                <span className="ml-auto text-clinic-muted">{a.duration_minutes} min</span>
              </div>

              {a.notes && <p className="text-xs text-clinic-muted line-clamp-2">{a.notes}</p>}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {a.status === 'Scheduled' && (
                  <button
                    type="button"
                    onClick={() => updateStatusQuick(a, 'Checked-in')}
                    className="rounded-full bg-clinic-blue px-3 py-1.5 text-xs font-semibold text-clinic-black"
                  >
                    Check-in
                  </button>
                )}
                {(a.status === 'Scheduled' || a.status === 'Checked-in') && (
                  <button
                    type="button"
                    onClick={() => updateStatusQuick(a, 'Completed')}
                    className="rounded-full bg-clinic-pink px-3 py-1.5 text-xs font-semibold text-clinic-black"
                  >
                    Complete
                  </button>
                )}
                {!a.billed && a.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => onBillAppointment(a)}
                    className="inline-flex items-center gap-1 rounded-full bg-clinic-black px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Receipt className="h-3 w-3" /> Bill Visit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(a)}
                  title="Edit"
                  className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-white hover:bg-clinic-blueSoft"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                {a.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(a)}
                    title="Cancel"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-rose-600 hover:bg-rose-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Book / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Appointment · ${editing.appointment_code}` : 'Book New Appointment'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Patient *</label>
              <select
                required
                value={form.patient_id}
                onChange={(e) => setForm({ ...form, patient_id: Number(e.target.value) })}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              >
                <option value={0}>Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.patient_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Doctor *</label>
              <input
                required
                list="schedule-doctor-list"
                value={form.doctor_name}
                onChange={(e) => setForm({ ...form, doctor_name: e.target.value })}
                placeholder="Attending physician name"
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              />
              <datalist id="schedule-doctor-list">
                {doctors.map((d) => (
                  <option key={d.id} value={d.full_name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Visit Type</label>
              <select
                value={form.visit_type}
                onChange={(e) => setForm({ ...form, visit_type: e.target.value })}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              >
                <option>Routine Check-Up</option>
                <option>In-clinic</option>
                <option>Telemedicine</option>
                <option>Follow-up</option>
                <option>Emergency</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              >
                <option>Scheduled</option>
                <option>Checked-in</option>
                <option>Completed</option>
                <option>Cancelled</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Date *</label>
              <input
                required
                type="date"
                value={form.scheduled_date}
                onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Time *</label>
              <input
                required
                type="time"
                value={form.scheduled_time}
                onChange={(e) => setForm({ ...form, scheduled_time: e.target.value })}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">
              {saving ? 'Saving...' : 'Save Appointment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        message={`Cancel appointment ${cancelTarget?.appointment_code} for ${cancelTarget?.patient_name}?`}
        confirmLabel="Cancel Appointment"
        onConfirm={handleCancelAppointment}
        onCancel={() => setCancelTarget(null)}
        loading={saving}
      />
    </div>
  );
};
