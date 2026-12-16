import React, { useEffect, useMemo, useState } from 'react';
import { FolderOpen, Upload, Download, Trash2, Search, File, X } from 'lucide-react';
import { api, downloadFile } from '../services/api';
import { ClinicDocument, Patient } from '../types';
import { ConfirmDialog, EmptyState, Modal } from '../components/ui/DesignSystem';

interface DocumentsPageProps {
  patients: Patient[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const FOLDERS = ['All', 'General', 'Insurance', 'Consent Forms', 'Lab Scans', 'Billing'];

export const DocumentsPage: React.FC<DocumentsPageProps> = ({ patients, onNotify }) => {
  const [docs, setDocs] = useState<ClinicDocument[]>([]);
  const [folder, setFolder] = useState('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'title_az' | 'size_desc'>('newest');
  const [openUpload, setOpenUpload] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClinicDocument | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [docFolder, setDocFolder] = useState('General');
  const [patientId, setPatientId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);

  const load = async () => {
    try {
      const params = new URLSearchParams();
      if (folder !== 'All') params.set('folder', folder);
      if (search.trim()) params.set('search', search.trim());
      const data = await api.get<ClinicDocument[]>(`/documents?${params.toString()}`);
      setDocs(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load documents');
    }
  };

  useEffect(() => {
    load();
  }, [folder, search]);

  const hasActiveFilters = folder !== 'All' || search.trim() !== '';

  const resetFilters = () => {
    setFolder('All');
    setSearch('');
    setSortBy('newest');
  };

  const sortedDocs = useMemo(() => {
    return [...docs].sort((a, b) => {
      if (sortBy === 'title_az') return a.title.localeCompare(b.title);
      if (sortBy === 'size_desc') return b.file_size - a.file_size;
      return b.id - a.id;
    });
  }, [docs, sortBy]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('folder', docFolder);
      if (patientId) fd.append('patient_id', patientId);
      fd.append('file', file);
      await api.post('/documents', fd);
      onNotify('success', 'Document uploaded');
      setOpenUpload(false);
      setTitle('');
      setFile(null);
      await load();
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
      await api.del(`/documents/${deleteTarget.id}`);
      onNotify('success', 'Document deleted');
      setDeleteTarget(null);
      await load();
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
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Documents Base</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Organize clinic forms, insurance authorizations, and patient attachments
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenUpload(true)}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Upload className="h-4 w-4 text-clinic-pink" /> Upload Document
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-clinic-surface p-3">
        <div className="flex flex-wrap gap-1.5">
          {FOLDERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                folder === f ? 'bg-clinic-black text-white' : 'bg-white text-clinic-charcoal'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-clinic-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents..."
              className="w-full rounded-full bg-white py-2 pl-9 pr-8 text-xs focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear document search"
                className="absolute right-2.5 top-2 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            aria-label="Sort documents"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-clinic-black"
          >
            <option value="newest">Newest First</option>
            <option value="title_az">Title A–Z</option>
            <option value="size_desc">Largest File</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-full bg-white px-3 py-2 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {sortedDocs.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-6 w-6" />}
          title="No documents in this folder"
          description="Upload PDFs, images, consent forms, or clear your folder/search filters."
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white">
                Clear Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sortedDocs.map((d) => (
            <div key={d.id} className="flex flex-col justify-between rounded-3xl bg-clinic-surface p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-clinic-blueSoft">
                  <File className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase">{d.folder}</span>
                  <h3 className="mt-1 truncate text-sm font-bold text-clinic-black">{d.title}</h3>
                  <p className="truncate text-xs text-clinic-muted">{d.file_name} · {(d.file_size / 1024).toFixed(1)} KB</p>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-clinic-border pt-3 text-xs">
                <span className="text-clinic-muted">{d.patient_name || d.uploaded_by}</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadFile(`/documents/${d.id}/download`, d.file_name)}
                    className="inline-flex items-center gap-1 rounded-full bg-clinic-black px-3 py-1 font-semibold text-white"
                  >
                    <Download className="h-3 w-3" /> Download
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(d)}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={openUpload} onClose={() => setOpenUpload(false)} title="Upload Clinic Document">
        <form onSubmit={handleUpload} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Document Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Folder</label>
              <select value={docFolder} onChange={(e) => setDocFolder(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                {FOLDERS.filter((x) => x !== 'All').map((f) => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Linked Patient (Optional)</label>
              <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option value="">Clinic-wide</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">File *</label>
            <input required type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full rounded-2xl border border-dashed border-clinic-border bg-white p-2.5 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenUpload(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">Upload</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete Document" message={`Delete "${deleteTarget?.title}"?`} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} loading={saving} />
    </div>
  );
};
