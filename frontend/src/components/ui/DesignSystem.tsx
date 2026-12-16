import React, { useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  X,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Info,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { ToastMessage } from '../../types';

interface KpiCardProps {
  variant: 'pink' | 'blue' | 'yellow';
  icon: React.ReactNode;
  title: string;
  amount: string;
  subtitle: string;
  trendPercent: number;
  onClick?: () => void;
}

const VARIANT_CLASSES = {
  pink: 'bg-clinic-pink hover:bg-[#F5B4DA]',
  blue: 'bg-clinic-blue hover:bg-[#A8CAF4]',
  yellow: 'bg-clinic-yellow hover:bg-[#F2D766]',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  variant,
  icon,
  title,
  amount,
  subtitle,
  trendPercent,
  onClick,
}) => {
  const isPositive = trendPercent >= 0;
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={`group relative rounded-3xl p-5 transition-all duration-200 ${VARIANT_CLASSES[variant]} ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-soft' : ''
      }`}
    >
      <div className="flex items-center gap-2 text-clinic-black/80">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/10 text-clinic-black">
          {icon}
        </span>
        <span className="text-sm font-semibold tracking-tight">{title}</span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-2xl font-extrabold tracking-tight text-clinic-black sm:text-3xl">
            {amount}
          </div>
          <p className="mt-1 truncate text-xs font-medium text-clinic-black/65">{subtitle}</p>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-xs font-bold text-clinic-black shadow-sm">
          {isPositive ? (
            <TrendingUp className="h-3.5 w-3.5 text-emerald-700" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5 text-rose-700" />
          )}
          {isPositive ? `+${trendPercent}%` : `${trendPercent}%`}
        </span>
      </div>
    </div>
  );
};

type BadgeTone = 'pink' | 'blue' | 'green' | 'yellow' | 'gray' | 'red';

const BADGE_STYLES: Record<BadgeTone, string> = {
  pink: 'bg-clinic-pink text-clinic-black',
  blue: 'bg-clinic-blue text-clinic-black',
  green: 'bg-clinic-green text-clinic-black',
  yellow: 'bg-clinic-yellow text-clinic-black',
  gray: 'bg-[#E5E1D6] text-clinic-black',
  red: 'bg-rose-200 text-rose-900',
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = status.toLowerCase();
  let tone: BadgeTone = 'gray';
  if (s === 'paid' || s === 'completed' || s === 'reviewed') tone = 'pink';
  else if (s === 'requested' || s === 'scheduled' || s === 'checked-in') tone = 'blue';
  else if (s === 'sent' || s === 'active') tone = 'green';
  else if (s === 'partial' || s === 'pending') tone = 'yellow';
  else if (s === 'overdue' || s === 'cancelled') tone = 'red';

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-tight ${BADGE_STYLES[tone]}`}
    >
      {status}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-5 no-print"
      onClick={onClose}
    >
      <div
        className={`animate-fade-in w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-3xl bg-clinic-cream p-5 shadow-frame sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-clinic-border pb-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-clinic-black sm:text-xl">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-clinic-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-clinic-surface text-clinic-black transition hover:bg-clinic-black hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}> = ({ open, title, message, confirmLabel = 'Confirm', onConfirm, onCancel, loading }) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
    <div className="flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="text-sm leading-relaxed text-clinic-charcoal">{message}</p>
    </div>
    <div className="mt-6 flex flex-wrap justify-end gap-2.5">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-full bg-clinic-surface px-4 py-2 text-sm font-semibold text-clinic-black transition hover:bg-clinic-surfaceHover"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={loading}
        onClick={onConfirm}
        className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {confirmLabel}
      </button>
    </div>
  </Modal>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-3xl bg-clinic-surface/70 px-6 py-12 text-center">
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-clinic-pinkSoft text-clinic-black">
      {icon}
    </div>
    <h4 className="mt-4 text-base font-bold text-clinic-black">{title}</h4>
    <p className="mt-1 max-w-sm text-sm text-clinic-muted">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => (
  <div className="fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2 no-print">
    {toasts.map((t) => (
      <div
        key={t.id}
        className={`animate-fade-in flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-frame ${
          t.type === 'success'
            ? 'bg-clinic-black text-white'
            : t.type === 'error'
              ? 'bg-rose-700 text-white'
              : 'bg-clinic-blue text-clinic-black'
        }`}
      >
        {t.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-clinic-pink" />}
        {t.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-white" />}
        {t.type === 'info' && <Info className="h-4 w-4 shrink-0 text-clinic-black" />}
        <span className="flex-1">{t.message}</span>
        <button
          type="button"
          onClick={() => onDismiss(t.id)}
          className="opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    ))}
  </div>
);

export const Pagination: React.FC<{
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}> = ({ page, totalPages, onPageChange }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-xs font-medium text-clinic-muted">
      <span>
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-clinic-surface text-clinic-black transition hover:bg-clinic-black hover:text-white disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-clinic-surface text-clinic-black transition hover:bg-clinic-black hover:text-white disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
