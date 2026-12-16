import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  CheckCircle2,
  Clock,
  Search,
  Download,
  UserCheck,
  UserX,
  Activity,
  X,
} from 'lucide-react';
import { api, downloadFile } from '../services/api';
import { AdminStats, SecurityEvent, User } from '../types';
import { ConfirmDialog, EmptyState, StatusBadge } from '../components/ui/DesignSystem';

interface AdminPanelPageProps {
  currentUser: User;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const AdminPanelPage: React.FC<AdminPanelPageProps> = ({ currentUser, onNotify }) => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);

  const [search, setSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{ user: User; nextStatus: 'active' | 'suspended' } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (verifiedFilter !== 'all') params.set('verified', verifiedFilter);
      if (statusFilter !== 'all') params.set('status_filter', statusFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const [st, uList, secList] = await Promise.all([
        api.get<AdminStats>('/admin/stats'),
        api.get<User[]>(`/admin/users?${params.toString()}`),
        api.get<SecurityEvent[]>('/admin/security-events?limit=60'),
      ]);
      setStats(st);
      setUsers(uList);
      setEvents(secList);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load admin data');
    }
  };

  useEffect(() => {
    loadData();
  }, [search, verifiedFilter, statusFilter, dateFrom, dateTo]);

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    setSaving(true);
    try {
      await api.patch(`/admin/users/${confirmTarget.user.id}/status`, {
        account_status: confirmTarget.nextStatus,
      });
      onNotify(
        'success',
        `Account ${confirmTarget.user.email} is now ${confirmTarget.nextStatus}`
      );
      setConfirmTarget(null);
      await loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setSaving(false);
    }
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    verifiedFilter !== 'all' ||
    statusFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '';

  const resetFilters = () => {
    setSearch('');
    setVerifiedFilter('all');
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  if (currentUser.role !== 'admin') {
    return (
      <EmptyState
        icon={<ShieldCheck className="h-6 w-6" />}
        title="Administrator Access Required"
        description="This private admin database console is restricted to authorized administrators."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">
            Admin User Management &amp; Security
          </h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Private registered user directory, verification status, account controls, and security audit log
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadFile('/admin/users/export', 'registered_users_export.csv')}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-xs font-bold text-white"
        >
          <Download className="h-4 w-4 text-clinic-pink" /> Export Users CSV
        </button>
      </div>

      {/* Admin KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl bg-clinic-pink p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Users className="h-4 w-4" /> Total Registered Users
          </div>
          <div className="mt-2 text-3xl font-extrabold">{stats?.total_users ?? 0}</div>
        </div>
        <div className="rounded-3xl bg-clinic-blue p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4" /> Verified Users
          </div>
          <div className="mt-2 text-3xl font-extrabold">{stats?.verified_users ?? 0}</div>
        </div>
        <div className="rounded-3xl bg-clinic-yellow p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Clock className="h-4 w-4" /> Unverified Users
          </div>
          <div className="mt-2 text-3xl font-extrabold">{stats?.unverified_users ?? 0}</div>
        </div>
        <div className="rounded-3xl bg-clinic-surface p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-clinic-muted">
            <UserX className="h-4 w-4 text-clinic-black" /> Suspended Accounts
          </div>
          <div className="mt-2 text-3xl font-extrabold text-clinic-black">{stats?.suspended_users ?? 0}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-3xl bg-clinic-surface p-3.5">
        <div className="relative min-w-[210px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-clinic-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by full name, email, or UID..."
            className="w-full rounded-full bg-white py-2 pl-10 pr-8 text-xs font-medium focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear user search"
              className="absolute right-2.5 top-2 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value)}
          className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold"
        >
          <option value="all">All Verification</option>
          <option value="verified">Verified Only</option>
          <option value="unverified">Unverified Only</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
        </select>

        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="date"
            aria-label="Registered from date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-full bg-white px-3 py-1.5 text-xs"
          />
          <span className="text-clinic-muted">to</span>
          <input
            type="date"
            aria-label="Registered to date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-full bg-white px-3 py-1.5 text-xs"
          />
        </div>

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
          Showing {users.length} user(s)
        </span>
      </div>

      {/* Users Table (Zero password hashes or OTPs displayed) */}
      <div className="overflow-x-auto rounded-3xl bg-clinic-surface p-2">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="text-clinic-muted">
              <th className="px-4 py-3 font-medium">User ID / UID</th>
              <th className="px-4 py-3 font-medium">Full Name &amp; Email</th>
              <th className="px-4 py-3 font-medium">Role / Plan</th>
              <th className="px-4 py-3 font-medium">Verification</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Last Login</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-clinic-border/60">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-white/60">
                <td className="px-4 py-3">
                  <div className="font-bold text-clinic-black">#{u.id}</div>
                  <div className="text-[10px] text-clinic-muted">{u.uid.slice(0, 8)}...</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-bold text-clinic-black">{u.full_name}</div>
                  <div className="text-[11px] text-clinic-muted">{u.email}</div>
                </td>
                <td className="px-4 py-3 capitalize">
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold">{u.role}</span>
                  <span className="ml-1.5 text-[11px] text-clinic-muted">{u.subscription_status}</span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={u.email_verified ? 'Verified' : 'Pending'} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={u.account_status} />
                </td>
                <td className="px-4 py-3 text-clinic-muted">
                  {new Date(u.created_at).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 text-clinic-muted">
                  {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}
                </td>
                <td className="px-4 py-3 text-right">
                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmTarget({
                          user: u,
                          nextStatus: u.account_status === 'suspended' ? 'active' : 'suspended',
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        u.account_status === 'suspended'
                          ? 'bg-clinic-green text-clinic-black'
                          : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                      }`}
                    >
                      {u.account_status === 'suspended' ? (
                        <>
                          <UserCheck className="h-3.5 w-3.5" /> Activate
                        </>
                      ) : (
                        <>
                          <UserX className="h-3.5 w-3.5" /> Suspend
                        </>
                      )}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-clinic-muted">
                  No registered users match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Authentication & Security Events */}
      <div className="rounded-3xl bg-clinic-surface p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-clinic-black" />
          <h2 className="text-base font-bold text-clinic-black">
            Authentication &amp; Security Events
          </h2>
        </div>
        <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 px-3.5 py-2.5"
            >
              <div>
                <span className="rounded-full bg-clinic-blueSoft px-2.5 py-0.5 text-[10px] font-bold">
                  {ev.event_type}
                </span>{' '}
                <strong className="ml-1">{ev.email || 'system'}</strong>
                <span className="ml-2 text-clinic-charcoal">{ev.details}</span>
              </div>
              <span className="text-[11px] text-clinic-muted">
                {ev.ip_address || '-'} · {new Date(ev.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.nextStatus === 'suspended' ? 'Suspend Account' : 'Activate Account'}
        message={`Are you sure you want to ${
          confirmTarget?.nextStatus === 'suspended' ? 'suspend' : 'activate'
        } ${confirmTarget?.user.full_name} (${confirmTarget?.user.email})?`}
        confirmLabel={confirmTarget?.nextStatus === 'suspended' ? 'Suspend User' : 'Activate User'}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmTarget(null)}
        loading={saving}
      />
    </div>
  );
};
