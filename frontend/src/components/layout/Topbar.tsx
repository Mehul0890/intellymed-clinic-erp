import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  User as UserIcon,
  Bell,
  Settings,
  Menu,
  X,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { ModuleKey, SearchScope, User } from '../../types';

interface TopbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchScope: SearchScope;
  onSearchScopeChange: (scope: SearchScope) => void;
  onSearchSubmit: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (mod: ModuleKey) => void;
  user: User | null;
  pendingCount: number;
  todaysAppointmentsCount: number;
}

const SCOPES: { key: SearchScope; label: string }[] = [
  { key: 'patients', label: 'Patients' },
  { key: 'education', label: 'Education' },
  { key: 'prescriptions', label: 'Prescriptions' },
  { key: 'test-results', label: 'Test results' },
];

export const Topbar: React.FC<TopbarProps> = ({
  searchQuery,
  onSearchChange,
  searchScope,
  onSearchScopeChange,
  onSearchSubmit,
  onOpenMobileMenu,
  onNavigate,
  user,
  pendingCount,
  todaysAppointmentsCount,
}) => {
  const [showNotif, setShowNotif] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const popoverContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showNotif && !showProfile) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        popoverContainerRef.current &&
        !popoverContainerRef.current.contains(e.target as Node)
      ) {
        setShowNotif(false);
        setShowProfile(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNotif(false);
        setShowProfile(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [showNotif, showProfile]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSearchSubmit();
    }
  };

  return (
    <header className="no-print relative z-30 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Mobile Drawer Button + Signature Pill Search Bar */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-clinic-black text-white lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-clinic-black/15 bg-white/75 p-1.5 shadow-card backdrop-blur-xs transition focus-within:border-clinic-black/40 lg:max-w-3xl">
          <button
            type="button"
            onClick={onSearchSubmit}
            aria-label="Run search"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-clinic-pink text-clinic-black transition hover:scale-105"
          >
            <Search className="h-4 w-4" />
          </button>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Search ${searchScope.replace('-', ' ')}...`}
            className="min-w-0 flex-1 bg-transparent px-1 text-sm font-medium text-clinic-black placeholder:text-clinic-muted focus:outline-none"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-clinic-muted hover:bg-clinic-surface hover:text-clinic-black"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Inline Dashed Filter Pills from Reference Image */}
          <div className="hidden md:flex items-center gap-1.5 pr-1">
            <span className="text-xs font-medium text-clinic-muted">In:</span>
            {SCOPES.map((s) => {
              const active = searchScope === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    onSearchScopeChange(s.key);
                    onNavigate(s.key);
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border border-clinic-black bg-clinic-black text-white'
                      : 'border border-dashed border-clinic-black/25 bg-clinic-surface/60 text-clinic-charcoal hover:border-clinic-black/60'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Circular Black Action Icons (Profile, Notifications, Settings) */}
      <div ref={popoverContainerRef} className="relative flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setShowProfile((v) => !v);
            setShowNotif(false);
          }}
          aria-label="User profile"
          aria-expanded={showProfile}
          aria-haspopup="menu"
          className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
            showProfile
              ? 'border-clinic-black bg-clinic-black text-white'
              : 'border-clinic-black/15 bg-white text-clinic-black hover:bg-clinic-black hover:text-white'
          }`}
        >
          <UserIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setShowNotif((v) => !v);
            setShowProfile(false);
          }}
          aria-label="Notifications"
          aria-expanded={showNotif}
          aria-haspopup="menu"
          className={`relative flex h-10 w-10 items-center justify-center rounded-full border transition ${
            showNotif
              ? 'border-clinic-black bg-clinic-black text-white'
              : 'border-clinic-black/15 bg-white text-clinic-black hover:bg-clinic-black hover:text-white'
          }`}
        >
          <Bell className="h-4 w-4" />
          {(pendingCount > 0 || todaysAppointmentsCount > 0) && (
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Clinic settings"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-clinic-black/15 bg-white text-clinic-black transition hover:bg-clinic-black hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Notifications Popover */}
        {showNotif && (
          <div className="animate-fade-in absolute right-0 top-12 z-40 w-72 rounded-3xl border border-clinic-border bg-white p-4 shadow-frame">
            <div className="flex items-center justify-between border-b border-clinic-border pb-2.5">
              <span className="text-sm font-bold text-clinic-black">Clinic Alerts</span>
              <button
                type="button"
                onClick={() => setShowNotif(false)}
                className="text-xs text-clinic-muted hover:text-clinic-black"
              >
                Close
              </button>
            </div>
            <div className="mt-3 space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowNotif(false);
                  onNavigate('billing');
                }}
                className="flex w-full items-start gap-2.5 rounded-2xl bg-clinic-blueSoft/60 p-2.5 text-left hover:bg-clinic-blueSoft"
              >
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-clinic-black" />
                <div>
                  <div className="font-semibold text-clinic-black">
                    {pendingCount} unpaid / requested invoices
                  </div>
                  <div className="text-clinic-muted">Click to review pending bills</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNotif(false);
                  onNavigate('schedule');
                }}
                className="flex w-full items-start gap-2.5 rounded-2xl bg-clinic-pinkSoft/60 p-2.5 text-left hover:bg-clinic-pinkSoft"
              >
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-clinic-black" />
                <div>
                  <div className="font-semibold text-clinic-black">
                    {todaysAppointmentsCount} appointments scheduled today
                  </div>
                  <div className="text-clinic-muted">Open appointment schedule</div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* User Profile Popover */}
        {showProfile && user && (
          <div className="animate-fade-in absolute right-0 top-12 z-40 w-64 rounded-3xl border border-clinic-border bg-white p-4 shadow-frame">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-clinic-pink text-sm font-extrabold text-clinic-black">
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-clinic-black">{user.full_name}</div>
                <div className="truncate text-xs text-clinic-muted">{user.email}</div>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-clinic-surface px-3 py-2 text-xs font-semibold capitalize text-clinic-black">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              Role: {user.role}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowProfile(false);
                onNavigate('settings');
              }}
              className="mt-3 w-full rounded-full bg-clinic-black py-2 text-xs font-semibold text-white transition hover:bg-clinic-charcoal"
            >
              Manage Account & Clinic
            </button>
          </div>
        )}
      </div>

      {/* Mobile Scope Pills */}
      <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 md:hidden">
        <span className="shrink-0 text-xs font-medium text-clinic-muted">In:</span>
        {SCOPES.map((s) => {
          const active = searchScope === s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                onSearchScopeChange(s.key);
                onNavigate(s.key);
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'border border-clinic-black bg-clinic-black text-white'
                  : 'border border-dashed border-clinic-black/25 bg-clinic-surface/60 text-clinic-charcoal'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
