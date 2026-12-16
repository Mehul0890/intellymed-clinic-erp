import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Download, Printer, Trash2, Search, X } from 'lucide-react';
import { api, downloadFile } from '../services/api';
import { Patient, Prescription, PrescriptionMedicine, User } from '../types';
import { ConfirmDialog, EmptyState, Modal } from '../components/ui/DesignSystem';

interface PrescriptionsPageProps {
  globalSearch: string;
  patients: Patient[];
  doctors: User[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const PrescriptionsPage: React.FC<PrescriptionsPageProps> = ({
  globalSearch,
  patients,
  doctors,
  onNotify,
}) => {
  const [items, setItems] = useState<Prescription[]>([]);
  const [search, setSearch] = useState(globalSearch);
  const [patientFilter, setPatientFilter] = useState('All');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [formError, setFormError] = useState('');
  const [openCreate, setOpenCreate] = useState(false);
  const [previewRx, setPreviewRx] = useState<Prescription | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Prescription | null>(null);
  const [saving, setSaving] = useState(false);

  const [patientId, setPatientId] = useState(0);
  const [doctorName, setDoctorName] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [medicines, setMedicines] = useState<PrescriptionMedicine[]>([
    { name: '', dosage: '500 mg', frequency: 'Twice daily', duration: '7 days', instructions: 'After meals' },
  ]);

  const load = async (q?: string) => {
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : '';
      const data = await api.get<Prescription[]>(`/prescriptions${qs}`);
      setItems(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load prescriptions');
    }
  };

  useEffect(() => {
    setSearch(globalSearch);
    load(globalSearch);
  }, [globalSearch]);

  const hasActiveFilters = search.trim() !== '' || patientFilter !== 'All';

  const resetFilters = () => {
    setSearch('');
    setPatientFilter('All');
    setSortOrder('newest');
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((rx) => {
      if (patientFilter !== 'All' && String(rx.patient_id) !== patientFilter) return false;
      if (q) {
        const meds = rx.medicines.map((m) => m.name).join(' ');
        const hay = `${rx.rx_number} ${rx.patient_name || ''} ${rx.doctor_name} ${rx.diagnosis} ${meds}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sortOrder === 'oldest'
        ? new Date(a.prescribed_at).getTime() - new Date(b.prescribed_at).getTime()
        : new Date(b.prescribed_at).getTime() - new Date(a.prescribed_at).getTime()
    );
  }, [items, search, patientFilter, sortOrder]);

  const openModal = () => {
    setFormError('');
    setPatientId(patients[0]?.id || 0);
    setDoctorName(doctors[0]?.full_name || '');
    setDiagnosis('');
    setNotes('');
    setMedicines([{ name: '', dosage: '500 mg', frequency: 'Twice daily', duration: '7 days', instructions: 'After meals' }]);
    setOpenCreate(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!patientId) {
      setFormError('Please select a patient first.');
      return;
    }
    if (medicines.some((m) => !m.name.trim())) {
      setFormError('Please fill in the medicine name for every row.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/prescriptions', {
        patient_id: Number(patientId),
        doctor_name: doctorName,
        diagnosis,
        medicines,
        notes,
      });
      onNotify('success', 'Prescription saved');
      setOpenCreate(false);
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save prescription');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.del(`/prescriptions/${deleteTarget.id}`);
      onNotify('success', `Deleted ${deleteTarget.rx_number}`);
      setDeleteTarget(null);
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Prescriptions</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Create medical prescriptions with dosage, duration &amp; instructions and export printable PDFs
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> New Prescription
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-clinic-surface p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-clinic-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Rx #, patient, doctor, diagnosis, or medicine..."
            className="w-full rounded-full bg-white py-1.5 pl-9 pr-8 text-xs font-medium focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear prescription search"
              className="absolute right-2.5 top-1.5 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          aria-label="Filter prescriptions by patient"
          value={patientFilter}
          onChange={(e) => setPatientFilter(e.target.value)}
          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
        >
          <option value="All">All Patients</option>
          {patients.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.full_name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort prescriptions"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft"
          >
            Clear filters
          </button>
        )}
        <span className="text-xs font-medium text-clinic-muted">
          Showing {filteredItems.length} of {items.length}
        </span>
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No prescriptions found"
          description="Create a new patient prescription or clear active search and patient filters."
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white">
                Clear Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredItems.map((rx) => (
            <div key={rx.id} className="rounded-3xl bg-clinic-surface p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-clinic-pink px-2.5 py-0.5 text-[11px] font-bold">
                    {rx.rx_number}
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-clinic-black">{rx.patient_name}</h3>
                  <p className="text-xs text-clinic-muted">{rx.doctor_name} · {new Date(rx.prescribed_at).toLocaleDateString()}</p>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    title="Print View"
                    onClick={() => setPreviewRx(rx)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white hover:bg-clinic-blueSoft"
                  >
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Download PDF"
                    onClick={() => downloadFile(`/prescriptions/${rx.id}/pdf`, `${rx.rx_number}.pdf`)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white hover:bg-clinic-pinkSoft"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete"
                    onClick={() => setDeleteTarget(rx)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-white/80 p-3 text-xs">
                <div className="font-semibold text-clinic-black">Diagnosis: {rx.diagnosis}</div>
                <ul className="mt-2 space-y-1.5">
                  {rx.medicines.map((m, idx) => (
                    <li key={idx} className="flex flex-wrap justify-between gap-1 border-t border-clinic-border/50 pt-1.5">
                      <span className="font-bold">{m.name} ({m.dosage})</span>
                      <span className="text-clinic-muted">{m.frequency} · {m.duration}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Prescription Modal */}
      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title="Create Prescription" maxWidth="max-w-3xl">
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Patient *</label>
              <select required value={patientId} onChange={(e) => setPatientId(Number(e.target.value))} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option value={0}>Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name} ({p.patient_code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Prescribing Doctor *</label>
              <input
                required
                list="rx-doctor-list"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="Prescribing physician name"
                className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm"
              />
              <datalist id="rx-doctor-list">
                {doctors.map((d) => (
                  <option key={d.id} value={d.full_name} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Diagnosis / Clinical Impression *</label>
            <input required value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="e.g. Acute Sinusitis" className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>

          <div className="rounded-2xl bg-clinic-surface p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Medicines</span>
              <button
                type="button"
                onClick={() => setMedicines((m) => [...m, { name: '', dosage: '', frequency: '', duration: '', instructions: '' }])}
                className="rounded-full bg-clinic-black px-3 py-1 text-xs font-semibold text-white"
              >
                + Add Medicine
              </button>
            </div>
            {medicines.map((med, i) => (
              <div key={i} className="grid grid-cols-1 gap-2 rounded-xl bg-white p-2.5 sm:grid-cols-12 items-center">
                <input required placeholder="Medicine name" value={med.name} onChange={(e) => setMedicines((prev) => prev.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x))} className="sm:col-span-3 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs" />
                <input required placeholder="Dosage" value={med.dosage} onChange={(e) => setMedicines((prev) => prev.map((x, idx) => idx === i ? { ...x, dosage: e.target.value } : x))} className="sm:col-span-2 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs" />
                <input required placeholder="Frequency" value={med.frequency} onChange={(e) => setMedicines((prev) => prev.map((x, idx) => idx === i ? { ...x, frequency: e.target.value } : x))} className="sm:col-span-2 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs" />
                <input required placeholder="Duration" value={med.duration} onChange={(e) => setMedicines((prev) => prev.map((x, idx) => idx === i ? { ...x, duration: e.target.value } : x))} className="sm:col-span-2 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs" />
                <input placeholder="Instructions" value={med.instructions || ''} onChange={(e) => setMedicines((prev) => prev.map((x, idx) => idx === i ? { ...x, instructions: e.target.value } : x))} className="sm:col-span-2 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs" />
                <button
                  type="button"
                  disabled={medicines.length <= 1}
                  title="Remove medicine row"
                  onClick={() => setMedicines((prev) => prev.filter((_, idx) => idx !== i))}
                  className="sm:col-span-1 flex h-7 w-7 items-center justify-center rounded-full text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Additional Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpenCreate(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">
              {saving ? 'Saving...' : 'Save Prescription'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Print Preview Modal */}
      <Modal open={Boolean(previewRx)} onClose={() => setPreviewRx(null)} title={`Prescription · ${previewRx?.rx_number}`} maxWidth="max-w-2xl">
        {previewRx && (
          <div className="space-y-4 print-sheet">
            <div className="rounded-2xl bg-clinic-surface p-4 text-xs space-y-1">
              <div className="text-base font-extrabold">{previewRx.patient_name} ({previewRx.patient_code})</div>
              <div>Prescribed by: <strong>{previewRx.doctor_name}</strong> · {new Date(previewRx.prescribed_at).toLocaleDateString()}</div>
              <div>Diagnosis: <strong>{previewRx.diagnosis}</strong></div>
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-clinic-black text-white">
                  <th className="px-3 py-2">Medicine</th>
                  <th className="px-3 py-2">Dosage</th>
                  <th className="px-3 py-2">Frequency</th>
                  <th className="px-3 py-2">Duration</th>
                  <th className="px-3 py-2">Instructions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-clinic-border">
                {previewRx.medicines.map((m, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-bold">{m.name}</td>
                    <td className="px-3 py-2">{m.dosage}</td>
                    <td className="px-3 py-2">{m.frequency}</td>
                    <td className="px-3 py-2">{m.duration}</td>
                    <td className="px-3 py-2">{m.instructions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="no-print flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => downloadFile(`/prescriptions/${previewRx.id}/pdf`, `${previewRx.rx_number}.pdf`)} className="rounded-full bg-clinic-surface px-4 py-2 text-xs font-semibold">
                Download PDF
              </button>
              <button type="button" onClick={() => window.print()} className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white">
                Print Rx
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Prescription"
        message={`Delete prescription ${deleteTarget?.rx_number}?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
};
