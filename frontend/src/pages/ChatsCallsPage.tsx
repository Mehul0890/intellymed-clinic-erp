import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, PhoneCall, Video, Mail, Plus, Trash2, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { CommunicationLog, Patient } from '../types';
import { ConfirmDialog, EmptyState, Modal } from '../components/ui/DesignSystem';

interface ChatsCallsPageProps {
  patients: Patient[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ChatsCallsPage: React.FC<ChatsCallsPageProps> = ({ patients, onNotify }) => {
  const [logs, setLogs] = useState<CommunicationLog[]>([]);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('All');
  const [directionFilter, setDirectionFilter] = useState('All');
  const [openAdd, setOpenAdd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CommunicationLog | null>(null);
  const [formError, setFormError] = useState('');
  const [patientId, setPatientId] = useState(0);
  const [channel, setChannel] = useState<'Phone Call' | 'SMS' | 'Chat' | 'Video Call' | 'Email'>('Phone Call');
  const [direction, setDirection] = useState<'Inbound' | 'Outbound'>('Outbound');
  const [duration, setDuration] = useState(180);
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const data = await api.get<CommunicationLog[]>('/communications');
      setLogs(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load communications');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const hasActiveFilters =
    search.trim() !== '' || channelFilter !== 'All' || directionFilter !== 'All';

  const resetFilters = () => {
    setSearch('');
    setChannelFilter('All');
    setDirectionFilter('All');
  };

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (channelFilter !== 'All' && log.channel !== channelFilter) return false;
      if (directionFilter !== 'All' && log.direction !== directionFilter) return false;
      if (q) {
        const hay = `${log.patient_name || ''} ${log.patient_phone || ''} ${log.summary} ${log.staff_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, search, channelFilter, directionFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const targetPatient = patientId || patients[0]?.id;
    if (!targetPatient) {
      setFormError('Please select a patient first.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/communications', {
        patient_id: Number(targetPatient),
        channel,
        direction,
        duration_seconds: Number(duration) || null,
        summary,
      });
      onNotify('success', 'Communication logged');
      setOpenAdd(false);
      setSummary('');
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save log');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.del(`/communications/${deleteTarget.id}`);
      onNotify('success', 'Log removed');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  const iconFor = (ch: string) => {
    if (ch === 'Video Call') return <Video className="h-4 w-4" />;
    if (ch === 'Phone Call') return <PhoneCall className="h-4 w-4" />;
    if (ch === 'Email') return <Mail className="h-4 w-4" />;
    return <MessageSquare className="h-4 w-4" />;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Chats &amp; Calls</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Patient communication records, call durations, follow-up notes, and quick contacts
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError('');
            setPatientId(patients[0]?.id || 0);
            setOpenAdd(true);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> Log Call / Chat
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-clinic-surface p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-clinic-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, phone, staff, or notes..."
            className="w-full rounded-full bg-white py-1.5 pl-9 pr-8 text-xs font-medium focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear communication search"
              className="absolute right-2.5 top-1.5 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          aria-label="Filter by channel"
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
        >
          <option value="All">All Channels</option>
          <option value="Phone Call">Phone Call</option>
          <option value="Video Call">Video Call</option>
          <option value="Chat">Chat</option>
          <option value="SMS">SMS</option>
          <option value="Email">Email</option>
        </select>
        <select
          aria-label="Filter by direction"
          value={directionFilter}
          onChange={(e) => setDirectionFilter(e.target.value)}
          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
        >
          <option value="All">All Directions</option>
          <option value="Inbound">Inbound</option>
          <option value="Outbound">Outbound</option>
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
          Showing {filteredLogs.length} of {logs.length}
        </span>
      </div>

      {filteredLogs.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="No communication logs found"
          description="Record phone calls, telehealth chats, SMS reminders, or clear active filters."
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white">
                Clear Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-start justify-between gap-4 rounded-3xl bg-clinic-surface p-5">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-clinic-pinkSoft text-clinic-black">
                  {iconFor(log.channel)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-clinic-black">{log.patient_name}</span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold">{log.channel}</span>
                    <span className="rounded-full bg-clinic-blueSoft px-2.5 py-0.5 text-[11px] font-semibold">{log.direction}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-clinic-charcoal">{log.summary}</p>
                  <div className="mt-1.5 text-[11px] text-clinic-muted">
                    {log.patient_phone} · Staff: {log.staff_name}
                    {log.duration_seconds ? ` · ${Math.round(log.duration_seconds / 60)} min` : ''}
                    {' · '}
                    {new Date(log.logged_at).toLocaleString()}
                  </div>
                </div>
              </div>
              <button
                type="button"
                title="Delete log"
                onClick={() => setDeleteTarget(log)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-rose-600 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={openAdd} onClose={() => setOpenAdd(false)} title="Log Patient Communication">
        <form onSubmit={handleSave} className="space-y-3.5">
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
                  <option key={p.id} value={p.id}>{p.full_name} ({p.phone})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Channel</label>
              <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option>Phone Call</option>
                <option>Video Call</option>
                <option>Chat</option>
                <option>SMS</option>
                <option>Email</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Direction</label>
              <select value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option>Outbound</option>
                <option>Inbound</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Duration (seconds)</label>
              <input type="number" min={0} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Call / Chat Summary *</label>
            <textarea required rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenAdd(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">Save Log</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Communication Log"
        message={`Delete ${deleteTarget?.channel} record for ${deleteTarget?.patient_name}?`}
        confirmLabel="Delete Log"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={saving}
      />
    </div>
  );
};
