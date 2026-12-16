import React, { useEffect, useState } from 'react';
import {
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  Loader2,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api, setAuthSession } from '../services/api';
import { User } from '../types';

interface LoginPageProps {
  initialResetToken?: string | null;
  onClearResetToken?: () => void;
  onSuccess: (user: User) => void;
}

type AuthMode = 'login' | 'signup' | 'forgot_email' | 'reset_password_link';

export const LoginPage: React.FC<LoginPageProps> = ({
  initialResetToken,
  onClearResetToken,
  onSuccess,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialResetToken ? 'reset_password_link' : 'login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken || '');
  const [validatingToken, setValidatingToken] = useState(Boolean(initialResetToken));

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (!initialResetToken) return;
    setResetToken(initialResetToken);
    setMode('reset_password_link');
    setValidatingToken(true);
    api
      .get<{ valid: boolean }>(`/auth/reset-password/validate?token=${encodeURIComponent(initialResetToken)}`)
      .then(() => {
        setError('');
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'This password reset link is invalid or has expired.');
      })
      .finally(() => setValidatingToken(false));
  }, [initialResetToken]);

  const resetMessages = () => {
    setError('');
    setInfo('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      setError('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; user: User }>('/auth/login', {
        email: cleanedEmail,
        password,
      });
      setAuthSession(res.access_token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const cleanedName = fullName.trim();
    const cleanedEmail = email.trim().toLowerCase();
    if (cleanedName.length < 2) {
      setError('Full Name must be at least 2 characters.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/.test(password)) {
      setError('Password must include uppercase, lowercase, and a number or special character.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; user: User }>('/auth/signup', {
        full_name: cleanedName,
        email: cleanedEmail,
        password,
        confirm_password: confirmPassword,
      });
      setAuthSession(res.access_token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>('/auth/forgot-password', { email: email.trim().toLowerCase() });
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>('/auth/reset-password', {
        reset_token: resetToken,
        new_password: password,
        confirm_password: confirmPassword,
      });
      setInfo(res.message);
      setPassword('');
      setConfirmPassword('');
      setResetToken('');
      onClearResetToken?.();
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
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
              Secure Clinic Billing, Patients &amp; Practice Operations.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/65">
              Private workspace per registered practitioner account with encrypted sessions,
              role-based access control, and strict data isolation.
            </p>
          </div>

          <div className="mt-8 space-y-2 rounded-2xl bg-white/5 p-4 text-xs text-white/75">
            <div className="flex items-center gap-2 font-semibold text-clinic-pink">
              <ShieldCheck className="h-4 w-4" /> Security Standards
            </div>
            <ul className="space-y-1 text-[11px] text-white/65">
              <li>• Salted PBKDF2 password hashing &amp; HttpOnly sessions</li>
              <li>• Secure password reset links with single-use expiry</li>
              <li>• Isolated private clinical &amp; billing records</li>
            </ul>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center p-8 sm:p-10 md:col-span-7">
          {mode === 'login' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Sign in to your clinic</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Enter your registered email address and password.
              </p>
            </>
          )}

          {mode === 'signup' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Create your account</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Sign up with your name, email, and a strong password to open your dashboard.
              </p>
            </>
          )}

          {mode === 'forgot_email' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Reset your password</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Enter your registered email address and we will send you a secure password reset link.
              </p>
            </>
          )}

          {mode === 'reset_password_link' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Set a new password</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Use at least 8 characters with uppercase, lowercase, and a number or symbol.
              </p>
            </>
          )}

          {error && (
            <div className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
          {info && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-clinic-charcoal">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-3.5 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="doctor@clinic.com"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-clinic-charcoal">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      resetMessages();
                      setMode('forgot_email');
                    }}
                    className="text-xs font-semibold text-clinic-black underline hover:text-clinic-muted"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-4 top-3.5 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-11 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-3 rounded-full p-1 text-clinic-muted hover:text-clinic-black"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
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
                    Sign in <ArrowRight className="h-4 w-4 text-clinic-pink" />
                  </>
                )}
              </button>

              <div className="pt-2 text-center text-xs text-clinic-muted">
                New to IntellyMed?{' '}
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setPassword('');
                    setConfirmPassword('');
                    setMode('signup');
                  }}
                  className="font-bold text-clinic-black underline"
                >
                  Create an account
                </button>
              </div>
            </form>
          )}

          {/* SIGNUP FORM */}
          {mode === 'signup' && (
            <form onSubmit={handleSignup} className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-4 top-3 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type="text"
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-2.5 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="Dr. Jane Doe"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-3 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-2.5 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="name@clinic.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-2.5 pl-3.5 pr-10 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                      placeholder="Min 8 chars, A-z, 0-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 rounded-full p-1 text-clinic-muted hover:text-clinic-black"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      required
                      type={showConfirmPassword ? 'text' : 'password'}
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-2.5 pl-3.5 pr-10 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                      placeholder="Repeat password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-2.5 rounded-full p-1 text-clinic-muted hover:text-clinic-black"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign Up & Open Dashboard'}
              </button>

              <div className="pt-1 text-center text-xs text-clinic-muted">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setMode('login');
                  }}
                  className="font-bold text-clinic-black underline"
                >
                  Sign in
                </button>
              </div>
            </form>
          )}

          {/* FORGOT PASSWORD STEP 1: EMAIL LINK REQUEST */}
          {mode === 'forgot_email' && (
            <form onSubmit={handleForgotEmail} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-clinic-charcoal">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-3.5 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="name@clinic.com"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3.5 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Password Reset Link'}
              </button>

              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  setMode('login');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-clinic-muted hover:text-clinic-black"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD STEP 2: NEW PASSWORD FROM RESET LINK */}
          {mode === 'reset_password_link' && (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
              {validatingToken ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-clinic-muted">
                  <Loader2 className="h-4 w-4 animate-spin" /> Verifying reset link...
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-clinic-charcoal">
                      New Password
                    </label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 px-4 py-3 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                      placeholder="Min 8 chars, uppercase, lowercase, number/symbol"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-clinic-charcoal">
                      Confirm New Password
                    </label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 px-4 py-3 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                      placeholder="Repeat new password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3.5 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save New Password'}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  resetMessages();
                  onClearResetToken?.();
                  setMode('login');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-clinic-muted hover:text-clinic-black"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
