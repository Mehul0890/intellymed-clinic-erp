import React, { useEffect, useState } from 'react';
import { Save, Database, Upload, UserPlus, Shield, Trash2, History } from 'lucide-react';
import { api, downloadFile, getApiBase, getToken } from '../services/api';
import { AuditLog, ClinicSettings, User } from '../types';
import { Modal } from '../components/ui/DesignSystem';

interface SettingsPageProps {
  currentUser: User;
  settings: ClinicSettings | null;
  onSettingsUpdated: (s: ClinicSettings) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  currentUser,
  settings,
  onSettingsUpdated,
  onNotify,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [form, setForm] = useState<Partial<ClinicSettings>>({});
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [userModal, setUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    full_name: '',
    email: '',
    password: '',
    role: 'receptionist',
    specialty: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const loadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [uList, logs] = await Promise.all([
        api.get<User[]>('/users'),
        api.get<AuditLog[]>('/audit-logs?limit=40'),
      ]);
      setUsers(uList);
      setAuditLogs(logs);
    } catch {
      // ignore if non-admin
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [isAdmin]);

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

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser);
      onNotify('success', `User ${newUser.username} created`);
      setUserModal(false);
      setNewUser({ username: '', full_name: '', email: '', password: '', role: 'receptionist', specialty: '' });
      await loadAdminData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      await api.del(`/users/${id}`);
      onNotify('success', 'User removed');
      await loadAdminData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to remove user');
    }
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const base = await getApiBase();
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${base}/settings/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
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
        <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Clinic Settings &amp; Administration</h1>
        <p className="text-xs text-clinic-muted sm:text-sm">
          Configure clinic profile, currency &amp; tax defaults, staff roles, database backups, and audit logs
        </p>
      </div>

      {/* Clinic Configuration */}
      <form onSubmit={handleSaveSettings} className="rounded-3xl bg-clinic-surface p-6 space-y-4">
        <h2 className="text-base font-bold text-clinic-black">Clinic Profile &amp; Invoice Defaults</h2>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Clinic Name</label>
            <input disabled={!isAdmin} value={form.clinic_name || ''} onChange={(e) => setForm({ ...form, clinic_name: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Tagline</label>
            <input disabled={!isAdmin} value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Phone</label>
            <input disabled={!isAdmin} value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Email</label>
            <input disabled={!isAdmin} value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Tax ID / Registration</label>
            <input disabled={!isAdmin} value={form.tax_id || ''} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Currency</label>
              <input disabled={!isAdmin} value={form.currency_code || 'USD'} onChange={(e) => setForm({ ...form, currency_code: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm disabled:opacity-70" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Symbol</label>
              <input disabled={!isAdmin} value={form.currency_symbol || '$'} onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm disabled:opacity-70" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tax %</label>
              <input disabled={!isAdmin} type="number" step={0.5} value={form.default_tax_percent ?? 5} onChange={(e) => setForm({ ...form, default_tax_percent: Number(e.target.value) })} className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm disabled:opacity-70" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Clinic Address</label>
            <input disabled={!isAdmin} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Invoice Footer Text</label>
            <input disabled={!isAdmin} value={form.invoice_footer || ''} onChange={(e) => setForm({ ...form, invoice_footer: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm disabled:opacity-70" />
          </div>
        </div>
        {isAdmin && (
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-6 py-2.5 text-xs font-bold text-white">
              <Save className="h-4 w-4 text-clinic-pink" /> {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        )}
      </form>

      {isAdmin && (
        <>
          {/* Backup & Restore */}
          <div className="rounded-3xl bg-clinic-surface p-6 space-y-3">
            <h2 className="text-base font-bold text-clinic-black">Database Backup &amp; Restore</h2>
            <p className="text-xs text-clinic-muted">Download a full snapshot of your SQLite clinic database or restore from a `.db` backup file.</p>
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

          {/* User Management */}
          <div className="rounded-3xl bg-clinic-surface p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-clinic-black">
                <Shield className="h-4 w-4" /> Staff &amp; Role Management
              </h2>
              <button
                type="button"
                onClick={() => setUserModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-clinic-black px-4 py-2 text-xs font-semibold text-white"
              >
                <UserPlus className="h-3.5 w-3.5 text-clinic-pink" /> Add Staff User
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="text-clinic-muted border-b border-clinic-border">
                    <th className="py-2 font-medium">Name</th>
                    <th className="py-2 font-medium">Username</th>
                    <th className="py-2 font-medium">Role</th>
                    <th className="py-2 font-medium">Specialty</th>
                    <th className="py-2 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-clinic-border/60">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 font-bold">{u.full_name}</td>
                      <td className="py-2.5">{u.username}</td>
                      <td className="py-2.5 capitalize"><span className="rounded-full bg-white px-2.5 py-0.5 font-semibold">{u.role}</span></td>
                      <td className="py-2.5 text-clinic-muted">{u.specialty || '-'}</td>
                      <td className="py-2.5 text-right">
                        {u.id !== currentUser.id && (
                          <button type="button" onClick={() => handleDeleteUser(u.id)} className="text-rose-600 hover:underline">
                            <Trash2 className="inline h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Logs */}
          <div className="rounded-3xl bg-clinic-surface p-6 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-clinic-black">
              <History className="h-4 w-4" /> Security &amp; Activity Audit Logs
            </h2>
            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 px-3.5 py-2">
                  <div>
                    <span className="font-bold">{log.username}</span>{' '}
                    <span className="rounded-full bg-clinic-blueSoft px-2 py-0.5 text-[10px] font-bold">{log.action}</span>{' '}
                    <span className="text-clinic-charcoal">{log.details}</span>
                  </div>
                  <span className="text-[11px] text-clinic-muted">{new Date(log.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Create Staff Account">
        <form onSubmit={handleCreateUser} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name *</label>
              <input required value={newUser.full_name} onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Username *</label>
              <input required value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email *</label>
              <input required type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Password (min 6 chars) *</label>
              <input required minLength={6} type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Role</label>
              <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm">
                <option value="receptionist">Receptionist</option>
                <option value="doctor">Doctor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Specialty</label>
              <input value={newUser.specialty} onChange={(e) => setNewUser({ ...newUser, specialty: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">Create User</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
