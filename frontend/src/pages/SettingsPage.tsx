import React, { useEffect, useState } from 'react';
import { Save, Database, Upload, LogOut } from 'lucide-react';
import { api, downloadFile, getApiBase, getToken } from '../services/api';
import { ClinicSettings, User } from '../types';

interface SettingsPageProps {
  currentUser: User;
  settings: ClinicSettings | null;
  onSettingsUpdated: (s: ClinicSettings) => void;
  onLogoutAll: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  currentUser,
  settings,
  onSettingsUpdated,
  onLogoutAll,
  onNotify,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [form, setForm] = useState<Partial<ClinicSettings>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.put<ClinicSettings>('/settings', {
        clinic_name: form.clinic_name,
        tagline: form.tagline,
        address: form.address,
        phone: form.phone,
        email: form.email,
        website: form.website,
        tax_id: form.tax_id,
        currency_code: form.currency_code,
        currency_symbol: form.currency_symbol,
        default_tax_percent: Number(form.default_tax_percent),
        invoice_prefix: form.invoice_prefix,
        invoice_footer: form.invoice_footer,
      });
      onSettingsUpdated(updated);
      onNotify('success', 'Clinic settings saved');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const base = await getApiBase();
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${base}/settings/restore`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${getToken()}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: fd,
      });
      if (!res.ok) throw new Error('Restore failed');
      onNotify('success', 'Database restored! Reloading...');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Database restore failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Clinic Settings &amp; Security</h1>
        <p className="text-xs text-clinic-muted sm:text-sm">
          Configure your clinic profile, currency &amp; tax defaults, and manage active sessions
        </p>
      </div>

      {/* Clinic Configuration (per isolated user workspace) */}
      <form onSubmit={handleSaveSettings} className="rounded-3xl bg-clinic-surface p-6 space-y-4">
        <h2 className="text-base font-bold text-clinic-black">Clinic Profile &amp; Invoice Defaults</h2>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Clinic Name *</label>
            <input required value={form.clinic_name || ''} onChange={(e) => setForm({ ...form, clinic_name: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Tagline</label>
            <input value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Phone</label>
            <input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Email</label>
            <input value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Tax ID / Registration</label>
            <input value={form.tax_id || ''} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Currency</label>
              <input value={form.currency_code || 'USD'} onChange={(e) => setForm({ ...form, currency_code: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Symbol *</label>
              <input required value={form.currency_symbol || '$'} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tax %</label>
              <input type="number" min={0} max={50} step={0.5} value={form.default_tax_percent ?? 0} onChange={(e) => setForm({ ...form, default_tax_percent: Number(e.target.value) })} className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Clinic Address</label>
            <input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Invoice Footer Text</label>
            <input value={form.invoice_footer || ''} onChange={(e) => setForm({ ...form, invoice_footer: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (settings) {
                setForm(settings);
                onNotify('info', 'Reverted unsaved settings changes');
              }
            }}
            className="rounded-full border border-clinic-border bg-white px-5 py-2.5 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft"
          >
            Reset Changes
          </button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-6 py-2.5 text-xs font-bold text-white hover:bg-clinic-charcoal">
            <Save className="h-4 w-4 text-clinic-pink" /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Session Management */}
      <div className="rounded-3xl bg-clinic-surface p-6 space-y-3">
        <h2 className="text-base font-bold text-clinic-black">Account &amp; Session Security</h2>
        <p className="text-xs text-clinic-muted">
          Signed in as <strong>{currentUser.email}</strong> ({currentUser.role}). Revoke all active refresh sessions across devices if needed.
        </p>
        <button
          type="button"
          onClick={onLogoutAll}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
        >
          <LogOut className="h-4 w-4 text-clinic-pink" /> Sign Out From All Devices
        </button>
      </div>

      {/* Admin-only Local SQLite Backup & Restore */}
      {isAdmin && (
        <div className="rounded-3xl bg-clinic-surface p-6 space-y-3">
          <h2 className="text-base font-bold text-clinic-black">Database Backup &amp; Restore (Local SQLite)</h2>
          <p className="text-xs text-clinic-muted">Download a snapshot of your local SQLite clinic database or restore from a `.db` backup file.</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadFile('/settings/backup', `clinic_backup_${new Date().toISOString().slice(0, 10)}.db`, 'POST')}
              className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Database className="h-4 w-4 text-clinic-yellow" /> Download Database Backup
            </button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft">
              <Upload className="h-4 w-4" /> Restore from .db File
              <input
                type="file"
                accept=".db"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleRestoreBackup(f);
                }}
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
