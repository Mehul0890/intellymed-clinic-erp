import React, { useEffect, useState } from 'react';
import { MessageSquare, PhoneCall, Video, Mail, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { CommunicationLog, Patient } from '../types';
import { EmptyState, Modal } from '../components/ui/DesignSystem';

interface ChatsCallsPageProps {
  patients: Patient[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ChatsCallsPage: React.FC<ChatsCallsPageProps> = ({ patients, onNotify }) => {
  const [logs, setLogs] = useState<CommunicationLog[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/communications', {
        patient_id: Number(patientId || patients[0]?.id),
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

  const handleDelete = async (id: number) => {
    try {
      await api.del(`/communications/${id}`);
      onNotify('success', 'Log removed');
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed');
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
            setPatientId(patients[0]?.id || 0);
            setOpenAdd(true);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> Log Call / Chat
        </button>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="No communication logs yet"
          description="Record phone calls, telehealth chats, SMS reminders, and patient notes."
        />
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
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
                onClick={() => handleDelete(log.id)}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Patient *</label>
              <select required value={patientId} onChange={(e) => setPatientId(Number(e.target.value))} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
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
    </div>
  );
};
