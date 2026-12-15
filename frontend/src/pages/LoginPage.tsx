import React, { useState } from 'react';
import { Lock, User as UserIcon, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { api, setAuthSession } from '../services/api';
import { User } from '../types';

interface LoginPageProps {
  onSuccess: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; user: User }>('/auth/login', {
        username,
        password,
      });
      setAuthSession(res.access_token, res.user);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const applyDemo = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-clinic-cream p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-4xl bg-white shadow-frame md:grid-cols-12">
        {/* Left Dark Brand Panel */}
        <div className="flex flex-col justify-between bg-clinic-black p-8 text-white md:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-clinic-pink text-lg font-extrabold text-clinic-black">
                I
              </div>
              <div>
                <div className="text-2xl font-extrabold tracking-tight">intelly</div>
                <div className="text-[11px] uppercase tracking-widest text-white/50">
                  Clinic Billing &amp; ERP
                </div>
              </div>
            </div>

            <h1 className="mt-8 text-2xl font-bold leading-snug">
              Commercial Clinic Billing, Patients &amp; Operations in one desktop suite.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/65">
              Sign in with your assigned clinic role to manage invoices, appointments, prescriptions,
              test reports, and real-time financial analytics.
            </p>
          </div>

          <div className="mt-8 space-y-2 rounded-2xl bg-white/5 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-clinic-pink">
              <ShieldCheck className="h-4 w-4" /> Role-Based Demo Accounts
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => applyDemo('admin', 'admin123')}
                className="rounded-full bg-white/10 px-3 py-1 font-medium text-white hover:bg-clinic-pink hover:text-clinic-black"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => applyDemo('dr.olivia', 'doctor123')}
                className="rounded-full bg-white/10 px-3 py-1 font-medium text-white hover:bg-clinic-blue hover:text-clinic-black"
              >
                Doctor
              </button>
              <button
                type="button"
                onClick={() => applyDemo('reception', 'staff123')}
                className="rounded-full bg-white/10 px-3 py-1 font-medium text-white hover:bg-clinic-yellow hover:text-clinic-black"
              >
                Receptionist
              </button>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center p-8 sm:p-10 md:col-span-7">
          <h2 className="text-2xl font-extrabold text-clinic-black">Welcome back</h2>
          <p className="mt-1 text-sm text-clinic-muted">
            Enter your clinic staff credentials to continue.
          </p>

          {error && (
            <div className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-clinic-charcoal">
                Username
              </label>
              <div className="relative">
                <UserIcon className="absolute left-4 top-3.5 h-4 w-4 text-clinic-muted" />
                <input
                  required
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                  placeholder="Enter username"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-clinic-charcoal">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 h-4 w-4 text-clinic-muted" />
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                  placeholder="Enter password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3.5 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Sign in to Clinic ERP <ArrowRight className="h-4 w-4 text-clinic-pink" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
