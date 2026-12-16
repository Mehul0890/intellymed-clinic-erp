import React, { useEffect, useState } from 'react';
import {
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  Loader2,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { api, setAuthSession } from '../services/api';
import { User } from '../types';

interface LoginPageProps {
  onSuccess: (user: User) => void;
}

type AuthMode =
  | 'login'
  | 'signup'
  | 'verify_signup_otp'
  | 'forgot_email'
  | 'forgot_otp'
  | 'forgot_new_password';

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpExpirySec, setOtpExpirySec] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0 && otpExpirySec <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((c) => Math.max(0, c - 1));
      setOtpExpirySec((e) => Math.max(0, e - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown, otpExpirySec]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const resetMessages = () => {
    setError('');
    setInfo('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; user: User }>('/auth/login', {
        email,
        password,
      });
      setAuthSession(res.access_token);
      onSuccess(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setError(msg);
      if (msg.toLowerCase().includes('verify your email')) {
        setMode('verify_signup_otp');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{
        message: string;
        email: string;
        expires_in_seconds: number;
        resend_cooldown_seconds: number;
      }>('/auth/signup', {
        full_name: fullName,
        email,
        password,
        confirm_password: confirmPassword,
      });
      setInfo(res.message);
      setOtp('');
      setOtpExpirySec(res.expires_in_seconds || 300);
      setResendCooldown(res.resend_cooldown_seconds || 60);
      setMode('verify_signup_otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>('/auth/verify-otp', { email, otp });
      setInfo(res.message);
      setPassword('');
      setConfirmPassword('');
      setOtp('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async (purpose: 'signup' | 'reset_password') => {
    if (resendCooldown > 0) return;
    resetMessages();
    setLoading(true);
    try {
      const res = await api.post<{ message: string; resend_cooldown_seconds: number }>('/auth/resend-otp', {
        email,
        purpose,
      });
      setInfo(res.message);
      setOtpExpirySec(300);
      setResendCooldown(res.resend_cooldown_seconds || 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.post<{ message: string; expires_in_seconds: number }>('/auth/forgot-password', {
        email,
      });
      setInfo(res.message);
      setOtp('');
      setOtpExpirySec(res.expires_in_seconds || 300);
      setResendCooldown(60);
      setMode('forgot_otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await api.post<{ reset_token: string; message: string }>('/auth/verify-reset-otp', {
        email,
        otp,
      });
      setResetToken(res.reset_token);
      setInfo(res.message);
      setPassword('');
      setConfirmPassword('');
      setMode('forgot_new_password');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid reset code');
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
      setOtp('');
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
              Private workspace per verified practitioner account with encrypted sessions, OTP
              email verification, and strict data isolation.
            </p>
          </div>

          <div className="mt-8 space-y-2 rounded-2xl bg-white/5 p-4 text-xs text-white/75">
            <div className="flex items-center gap-2 font-semibold text-clinic-pink">
              <ShieldCheck className="h-4 w-4" /> Security Standards
            </div>
            <ul className="space-y-1 text-[11px] text-white/65">
              <li>• 6-digit time-limited email OTP verification</li>
              <li>• Salted PBKDF2 password hashing &amp; HttpOnly sessions</li>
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
                Enter your verified email address and password.
              </p>
            </>
          )}

          {mode === 'signup' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Create your account</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Register with a valid email. A 6-digit verification code will be sent.
              </p>
            </>
          )}

          {(mode === 'verify_signup_otp' || mode === 'forgot_otp') && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Verify your email</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Enter the 6-digit OTP sent to <strong className="text-clinic-black">{email}</strong>.
              </p>
            </>
          )}

          {mode === 'forgot_email' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Reset your password</h2>
              <p className="mt-1 text-sm text-clinic-muted">
                Enter your registered email address to receive a 6-digit verification code.
              </p>
            </>
          )}

          {mode === 'forgot_new_password' && (
            <>
              <h2 className="text-2xl font-extrabold text-clinic-black">Choose a new password</h2>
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
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="Enter your password"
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
                  Gmail / Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-3 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-2.5 pl-11 pr-4 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="name@gmail.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">
                    Password
                  </label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 px-3.5 py-2.5 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="Min 8 chars, A-z, 0-9"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">
                    Confirm Password
                  </label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 px-3.5 py-2.5 text-sm font-medium focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="Repeat password"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send 6-Digit Verification OTP'}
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

          {/* OTP VERIFICATION SCREEN (SIGNUP & FORGOT PASSWORD) */}
          {(mode === 'verify_signup_otp' || mode === 'forgot_otp') && (
            <form
              onSubmit={mode === 'verify_signup_otp' ? handleVerifySignupOtp : handleVerifyResetOtp}
              className="mt-6 space-y-4"
            >
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label className="font-semibold text-clinic-charcoal">6-Digit OTP Code</label>
                  {otpExpirySec > 0 && (
                    <span className="font-bold text-amber-700">
                      Expires in {formatTimer(otpExpirySec)}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="absolute left-4 top-3.5 h-4 w-4 text-clinic-muted" />
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full rounded-2xl border border-clinic-border bg-clinic-cream/50 py-3 pl-11 pr-4 text-center text-lg font-extrabold tracking-[0.35em] focus:border-clinic-black focus:bg-white focus:outline-none"
                    placeholder="000000"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3.5 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify 6-Digit Code'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    resetMessages();
                    setMode('login');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-clinic-muted hover:text-clinic-black"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
                </button>

                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={() => handleResendOtp(mode === 'verify_signup_otp' ? 'signup' : 'reset_password')}
                  className="inline-flex items-center gap-1.5 font-bold text-clinic-black disabled:opacity-45"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {/* FORGOT PASSWORD STEP 1: EMAIL */}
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
                    placeholder="name@gmail.com"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-clinic-black py-3.5 text-sm font-bold text-white transition hover:bg-clinic-charcoal disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Password Reset Code'}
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

          {/* FORGOT PASSWORD STEP 3: NEW PASSWORD */}
          {mode === 'forgot_new_password' && (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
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
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
