import React, { useEffect, useState } from 'react';
import { FlaskConical, Plus, Download, Trash2, Paperclip } from 'lucide-react';
import { api, downloadFile } from '../services/api';
import { Patient, TestResult } from '../types';
import { ConfirmDialog, EmptyState, Modal, StatusBadge } from '../components/ui/DesignSystem';

interface TestResultsPageProps {
  globalSearch: string;
  patients: Patient[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const TestResultsPage: React.FC<TestResultsPageProps> = ({
  globalSearch,
  patients,
  onNotify,
}) => {
  const [results, setResults] = useState<TestResult[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TestResult | null>(null);
  const [saving, setSaving] = useState(false);

  const [patientId, setPatientId] = useState(0);
  const [testName, setTestName] = useState('');
  const [category, setCategory] = useState('Laboratory');
  const [resultSummary, setResultSummary] = useState('');
  const [status, setStatus] = useState('Completed');
  const [file, setFile] = useState<File | null>(null);

  const load = async (q?: string) => {
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : '';
      const data = await api.get<TestResult[]>(`/test-results${qs}`);
      setResults(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load test results');
    }
  };

  useEffect(() => {
    load(globalSearch);
  }, [globalSearch]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('patient_id', String(patientId || patients[0]?.id));
      fd.append('test_name', testName);
      fd.append('category', category);
      fd.append('result_summary', resultSummary);
      fd.append('status', status);
      if (file) fd.append('file', file);

      await api.post('/test-results', fd);
      onNotify('success', 'Test report saved');
      setOpenAdd(false);
      setFile(null);
      setTestName('');
      setResultSummary('');
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.del(`/test-results/${deleteTarget.id}`);
      onNotify('success', `Deleted ${deleteTarget.test_code}`);
      setDeleteTarget(null);
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Test Results &amp; Lab Reports</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Upload diagnostic reports, attach PDF/image files, and review patient-wise lab history
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setPatientId(patients[0]?.id || 0);
            setOpenAdd(true);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> Upload Test Result
        </button>
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="h-6 w-6" />}
          title="No test results found"
          description="Upload laboratory or imaging test reports with optional PDF attachments."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {results.map((tr) => (
            <div key={tr.id} className="rounded-3xl bg-clinic-surface p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-clinic-muted">
                    {tr.test_code} · {tr.category}
                  </span>
                  <h3 className="mt-0.5 text-base font-bold text-clinic-black">{tr.test_name}</h3>
                  <p className="text-xs text-clinic-muted">{tr.patient_name} ({tr.patient_code})</p>
                </div>
                <StatusBadge status={tr.status} />
              </div>

              <p className="rounded-2xl bg-white/80 p-3 text-xs leading-relaxed text-clinic-charcoal">
                {tr.result_summary}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-clinic-muted">{new Date(tr.tested_at).toLocaleDateString()}</span>
                <div className="flex items-center gap-2">
                  {tr.file_name && (
                    <button
                      type="button"
                      onClick={() => downloadFile(`/test-results/${tr.id}/download`, tr.file_name || 'report.pdf')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-clinic-blue px-3.5 py-1.5 font-semibold text-clinic-black"
                    >
                      <Download className="h-3.5 w-3.5" /> {tr.file_name}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(tr)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Upload Test Report">
        <form onSubmit={handleUpload} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Patient *</label>
              <select required value={patientId} onChange={(e) => setPatientId(Number(e.target.value))} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name} ({p.patient_code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option>Laboratory</option>
                <option>Blood Chemistry</option>
                <option>Cardiology</option>
                <option>Radiology</option>
                <option>Pathology</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Test Name *</label>
              <input required value={testName} onChange={(e) => setTestName(e.target.value)} placeholder="e.g. Complete Blood Count" className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option>Completed</option>
                <option>Reviewed</option>
                <option>Pending</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Result Summary *</label>
            <textarea required rows={3} value={resultSummary} onChange={(e) => setResultSummary(e.target.value)} placeholder="Key findings & reference ranges..." className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
              <Paperclip className="h-3.5 w-3.5" /> Attach PDF / Report File (Optional)
            </label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full rounded-2xl border border-dashed border-clinic-border bg-white p-2.5 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenAdd(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">
              {saving ? 'Uploading...' : 'Save Report'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Test Report"
        message={`Delete test report ${deleteTarget?.test_code}?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
};
