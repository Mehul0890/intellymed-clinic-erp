import React, { useMemo, useState } from 'react';
import {
  Heart,
  Hourglass,
  DollarSign,
  Stethoscope,
  Video,
  ArrowRight,
  FileText,
  Send,
  Plus,
  CreditCard,
  ChevronDown,
  Edit3,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { KpiCard, StatusBadge, EmptyState, Pagination } from '../ui/DesignSystem';
import { CircularSummaryChart } from './CircularSummaryChart';
import { Appointment, DashboardSummary, Invoice } from '../../types';

interface BillingDashboardViewProps {
  summary: DashboardSummary | null;
  invoices: Invoice[];
  currencySymbol: string;
  dateRange: string;
  onDateRangeChange: (range: string) => void;
  onOpenNewInvoice: (prefillAppointment?: Appointment) => void;
  onOpenEditInvoice: (invoice: Invoice) => void;
  onOpenPreviewInvoice: (invoice: Invoice) => void;
  onOpenRecordPayment: (invoice: Invoice) => void;
  onMarkInvoiceSent: (invoice: Invoice) => void;
  loading?: boolean;
}

const FILTER_TABS = ['All', 'Telemedicine', 'In-clinic', 'Insurance'] as const;

function formatCurrency(value: number, symbol: string): string {
  return `${symbol} ${value.toLocaleString(undefined, {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateShort(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString([], { month: '2-digit', day: '2-digit', year: '2-digit' });
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const BillingDashboardView: React.FC<BillingDashboardViewProps> = ({
  summary,
  invoices,
  currencySymbol,
  dateRange,
  onDateRangeChange,
  onOpenNewInvoice,
  onOpenEditInvoice,
  onOpenPreviewInvoice,
  onOpenRecordPayment,
  onMarkInvoiceSent,
}) => {
  const [typeTab, setTypeTab] = useState<(typeof FILTER_TABS)[number]>('All');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'amount_desc' | 'amount_asc' | 'patient_az'>('newest');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const hasActiveFilters =
    typeTab !== 'All' || search.trim() !== '' || statusFilter !== 'All' || sortOrder !== 'newest';

  const resetFilters = () => {
    setTypeTab('All');
    setSearch('');
    setStatusFilter('All');
    setSortOrder('newest');
    setPage(1);
  };

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = invoices.filter((inv) => {
      if (typeTab !== 'All' && inv.billing_type !== typeTab) return false;
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false;
      if (q) {
        const hay = `${inv.invoice_number} ${inv.patient_name || ''} ${inv.recipient}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortOrder === 'oldest') return new Date(a.send_date).getTime() - new Date(b.send_date).getTime();
      if (sortOrder === 'amount_desc') return b.grand_total - a.grand_total;
      if (sortOrder === 'amount_asc') return a.grand_total - b.grand_total;
      if (sortOrder === 'patient_az') return (a.patient_name || '').localeCompare(b.patient_name || '');
      return new Date(b.send_date).getTime() - new Date(a.send_date).getTime();
    });
  }, [invoices, typeTab, statusFilter, search, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedInvoices = filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize);

  const received = summary?.payments_received ?? 0;
  const requested = summary?.payments_requested ?? 0;
  const nonInsurance = summary?.non_insurance_payments ?? 0;
  const totalVolume = summary?.total_revenue ?? received + requested;
  const waitingList = summary?.waiting_for_bills ?? [];
  const latestTransactions = summary?.latest_transactions ?? [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-clinic-black sm:text-3xl">
            Your patients billing &amp; invoices
          </h1>
          <p className="mt-0.5 text-xs font-medium text-clinic-muted sm:text-sm">
            Real-time clinic revenue, pending requests, insurance claims, and invoice actions
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewInvoice()}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-clinic-charcoal active:scale-[0.99]"
        >
          <Plus className="h-4 w-4 text-clinic-pink" />
          New Invoice
        </button>
      </div>

      {/* Main Two-Column Reference Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Circular Financial Summary + 3 Stacked Pastel KPI Cards */}
        <div className="flex flex-col gap-4 xl:col-span-4">
          <div className="rounded-3xl bg-clinic-surface/65 p-5">
            <CircularSummaryChart
              totalAmount={totalVolume}
              received={received}
              requested={requested}
              nonInsurance={nonInsurance}
              currencySymbol={currencySymbol}
            />

            <div className="mt-2 flex justify-end">
              <div className="relative inline-flex items-center">
                <select
                  aria-label="Billing date range"
                  value={dateRange}
                  onChange={(e) => onDateRangeChange(e.target.value)}
                  className="appearance-none rounded-full bg-clinic-black py-1.5 pl-4 pr-9 text-xs font-semibold text-white focus:outline-none cursor-pointer"
                >
                  <option value="today">Today</option>
                  <option value="week">This week</option>
                  <option value="month">This month</option>
                  <option value="year">This year</option>
                  <option value="all">All time</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-white" />
              </div>
            </div>
          </div>

          <KpiCard
            variant="pink"
            icon={<Heart className="h-4 w-4" />}
            title="Payments received"
            amount={formatCurrency(received, currencySymbol)}
            subtitle="Total receipts value"
            trendPercent={summary?.received_trend ?? 0}
          />

          <KpiCard
            variant="blue"
            icon={<Hourglass className="h-4 w-4" />}
            title="Payments requested"
            amount={formatCurrency(requested, currencySymbol)}
            subtitle="Total waiting payments value"
            trendPercent={summary?.requested_trend ?? 0}
          />

          <KpiCard
            variant="yellow"
            icon={<DollarSign className="h-4 w-4" />}
            title="Non insurance payments"
            amount={formatCurrency(nonInsurance, currencySymbol)}
            subtitle="Total direct patient & self-pay"
            trendPercent={summary?.non_insurance_trend ?? 0}
          />
        </div>

        {/* RIGHT COLUMN: Waiting for bills + Latest transaction + Transaction Table */}
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
          {/* Waiting for bills */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-clinic-black">Waiting for bills</h2>
              <span className="text-xs font-medium text-clinic-muted">
                {waitingList.length} visits ready to bill
              </span>
            </div>

            {waitingList.length === 0 ? (
              <div className="rounded-2xl bg-clinic-surface/70 px-4 py-5 text-center text-sm text-clinic-muted">
                All completed &amp; active visits have been billed.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {waitingList.slice(0, 4).map((appt) => {
                  const isVideo = appt.visit_type === 'Telemedicine';
                  return (
                    <div
                      key={appt.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl bg-clinic-surface p-4 transition hover:bg-clinic-surfaceHover"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                              isVideo ? 'bg-clinic-pinkSoft' : 'bg-clinic-blueSoft'
                            }`}
                          >
                            {isVideo ? (
                              <Video className="h-4 w-4 text-clinic-black" />
                            ) : (
                              <Stethoscope className="h-4 w-4 text-clinic-black" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-clinic-black">
                              {appt.patient_name || `Patient #${appt.patient_id}`}
                            </div>
                            <div className="truncate text-xs text-clinic-muted">
                              {appt.appointment_code} · {appt.visit_type}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            isVideo
                              ? 'bg-clinic-pink text-clinic-black'
                              : 'bg-clinic-blue text-clinic-black'
                          }`}
                        >
                          {formatTimeShort(appt.scheduled_at)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-clinic-muted">
                          {appt.doctor_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenNewInvoice(appt)}
                          className="shrink-0 rounded-full bg-clinic-black px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-clinic-charcoal"
                        >
                          Request payment
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Latest transaction */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-clinic-black">Latest transaction</h2>
              <span className="text-xs font-medium text-clinic-muted">
                Recent settled receipts
              </span>
            </div>

            {latestTransactions.length === 0 ? (
              <div className="rounded-2xl bg-clinic-surface/70 px-4 py-5 text-center text-sm text-clinic-muted">
                No payment transactions recorded yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {latestTransactions.slice(0, 3).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl bg-clinic-surface p-4 transition hover:bg-clinic-surfaceHover"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 text-[11px] leading-tight text-clinic-muted">
                        <div className="flex items-center gap-1 truncate font-semibold text-clinic-black">
                          <span className="h-1.5 w-1.5 rounded-full bg-clinic-black" />
                          {tx.method} {tx.reference_no ? `· ${tx.reference_no}` : ''}
                        </div>
                        <div className="mt-1 flex items-center gap-1 truncate">
                          <ArrowRight className="h-3 w-3 shrink-0" />
                          <span className="truncate">{tx.patient_name || 'IntellyMed'}</span>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          tx.is_refund
                            ? 'bg-rose-200 text-rose-900'
                            : 'bg-clinic-green text-clinic-black'
                        }`}
                      >
                        {tx.is_refund ? '-' : '+'} {formatCurrency(tx.amount, currencySymbol)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-clinic-muted">
                      <span className="font-bold text-clinic-black">{tx.receipt_number}</span>
                      <span>{relativeTime(tx.paid_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Billing & Invoices Table */}
          <section className="min-w-0">
            <div className="mb-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {FILTER_TABS.map((tab) => {
                    const active = typeTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setTypeTab(tab);
                          setPage(1);
                        }}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-clinic-black text-white'
                            : 'bg-clinic-surface text-clinic-charcoal hover:bg-clinic-surfaceHover'
                        }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>

                <span className="text-xs font-medium text-clinic-muted">
                  Showing {filteredInvoices.length} of {invoices.length} invoices
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-clinic-surface p-2.5">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-clinic-muted" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search invoice #, patient, or payer..."
                    className="w-full rounded-full bg-white py-1.5 pl-9 pr-8 text-xs font-medium focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setPage(1);
                      }}
                      aria-label="Clear invoice search"
                      className="absolute right-2.5 top-1.5 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Filter invoices by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
                >
                  <option value="All">All Statuses</option>
                  <option value="Draft">Draft</option>
                  <option value="Requested">Requested</option>
                  <option value="Sent">Sent</option>
                  <option value="Partial">Partial</option>
                  <option value="Paid">Paid</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Cancelled">Cancelled</option>
                </select>

                <select
                  aria-label="Sort invoices"
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value as typeof sortOrder);
                    setPage(1);
                  }}
                  className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="amount_desc">Amount High–Low</option>
                  <option value="amount_asc">Amount Low–High</option>
                  <option value="patient_az">Patient A–Z</option>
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
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="No invoices match this filter"
                description="Create a new invoice or clear the active search and status filters."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="rounded-full bg-white px-5 py-2 text-xs font-semibold text-clinic-black"
                      >
                        Clear Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenNewInvoice()}
                      className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white"
                    >
                      Create Invoice
                    </button>
                  </div>
                }
              />
            ) : (
              <>
                {/* Desktop / Tablet Table */}
                <div className="hidden md:block overflow-x-auto rounded-3xl bg-clinic-surface p-2">
                  <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="text-clinic-muted">
                        <th className="px-3 py-3 font-medium">Type</th>
                        <th className="px-3 py-3 font-medium">Send date</th>
                        <th className="px-3 py-3 font-medium">Name</th>
                        <th className="px-3 py-3 font-medium">Amount</th>
                        <th className="px-3 py-3 font-medium">Recipient</th>
                        <th className="px-3 py-3 font-medium">Due date</th>
                        <th className="px-3 py-3 font-medium">Status</th>
                        <th className="px-3 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-clinic-border/60">
                      {paginatedInvoices.map((inv) => (
                        <tr
                          key={inv.id}
                          className="transition hover:bg-white/60"
                        >
                          <td className="px-3 py-3 font-medium text-clinic-black">
                            {inv.billing_type}
                          </td>
                          <td className="px-3 py-3 text-clinic-muted">
                            {formatDateShort(inv.send_date)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-clinic-black">
                              {inv.patient_name || `Patient #${inv.patient_id}`}
                            </div>
                            <div className="text-[11px] text-clinic-muted">
                              {inv.invoice_number}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-bold text-clinic-black">
                            {formatCurrency(inv.grand_total, currencySymbol)}
                            {inv.balance_due > 0 && inv.balance_due < inv.grand_total && (
                              <div className="text-[10px] font-medium text-amber-700">
                                Bal: {formatCurrency(inv.balance_due, currencySymbol)}
                              </div>
                            )}
                          </td>
                          <td className="max-w-[180px] truncate px-3 py-3 text-clinic-charcoal">
                            {inv.recipient}
                          </td>
                          <td className="px-3 py-3 text-clinic-muted">
                            {formatDateShort(inv.due_date)}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={inv.status} />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Preview / PDF / Print Invoice"
                                onClick={() => onOpenPreviewInvoice(inv)}
                                className="flex h-8 w-8 items-center justify-center rounded-full text-clinic-black transition hover:bg-clinic-pinkSoft"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Edit Invoice"
                                onClick={() => onOpenEditInvoice(inv)}
                                className="flex h-8 w-8 items-center justify-center rounded-full text-clinic-black transition hover:bg-clinic-blueSoft"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              {inv.balance_due > 0 && inv.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  title="Record Payment"
                                  onClick={() => onOpenRecordPayment(inv)}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-clinic-black transition hover:bg-clinic-greenSoft"
                                >
                                  <CreditCard className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {inv.status === 'Draft' && (
                                <button
                                  type="button"
                                  title="Send Invoice Request"
                                  onClick={() => onMarkInvoiceSent(inv)}
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-clinic-black transition hover:bg-clinic-yellowSoft"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List (Zero Horizontal Overflow) */}
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {paginatedInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-2xl bg-clinic-surface p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-clinic-black">
                            {inv.patient_name || `Patient #${inv.patient_id}`}
                          </div>
                          <div className="text-xs text-clinic-muted">
                            {inv.invoice_number} · {inv.billing_type}
                          </div>
                        </div>
                        <StatusBadge status={inv.status} />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-clinic-muted">{inv.recipient}</span>
                        <span className="text-sm font-extrabold text-clinic-black">
                          {formatCurrency(inv.grand_total, currencySymbol)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenPreviewInvoice(inv)}
                          className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-clinic-black"
                        >
                          Preview / PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditInvoice(inv)}
                          className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-clinic-black"
                        >
                          Edit
                        </button>
                        {inv.balance_due > 0 && inv.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => onOpenRecordPayment(inv)}
                            className="rounded-full bg-clinic-black px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Pay ({formatCurrency(inv.balance_due, currencySymbol)})
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
