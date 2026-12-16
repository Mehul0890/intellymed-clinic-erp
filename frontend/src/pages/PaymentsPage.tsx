import React, { useEffect, useMemo, useState } from 'react';
import { CreditCard, Receipt, RotateCcw, Wallet, CheckCircle2, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { Invoice, Payment } from '../types';
import { EmptyState, Modal, Pagination, StatusBadge } from '../components/ui/DesignSystem';

interface PaymentsPageProps {
  invoices: Invoice[];
  currencySymbol: string;
  onOpenRecordPayment: (inv: Invoice) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const PaymentsPage: React.FC<PaymentsPageProps> = ({
  invoices,
  currencySymbol,
  onOpenRecordPayment,
  onNotify,
}) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [methodFilter, setMethodFilter] = useState('All');
  const [kindFilter, setKindFilter] = useState<'all' | 'payments' | 'refunds'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const [receiptModal, setReceiptModal] = useState<Payment | null>(null);

  const loadPayments = async () => {
    try {
      const data = await api.get<Payment[]>('/payments');
      setPayments(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load payments');
    }
  };

  useEffect(() => {
    loadPayments();
  }, [invoices]);

  const hasActiveFilters =
    methodFilter !== 'All' || kindFilter !== 'all' || search.trim() !== '';

  const resetFilters = () => {
    setMethodFilter('All');
    setKindFilter('all');
    setSearch('');
    setPage(1);
  };

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'All' && p.method !== methodFilter) return false;
      if (kindFilter === 'payments' && p.is_refund) return false;
      if (kindFilter === 'refunds' && !p.is_refund) return false;
      if (q) {
        const hay = `${p.receipt_number} ${p.invoice_number} ${p.patient_name} ${p.reference_no || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payments, methodFilter, kindFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedPayments = filteredPayments.slice((safePage - 1) * pageSize, safePage * pageSize);

  const pendingInvoices = useMemo(
    () => invoices.filter((i) => i.balance_due > 0.01 && i.status !== 'Cancelled'),
    [invoices]
  );

  const totalCollected = useMemo(
    () => payments.reduce((sum, p) => sum + (p.is_refund ? -p.amount : p.amount), 0),
    [payments]
  );
  const totalRefunds = useMemo(
    () => payments.filter((p) => p.is_refund).reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );
  const totalOutstanding = useMemo(
    () => pendingInvoices.reduce((sum, i) => sum + i.balance_due, 0),
    [pendingInvoices]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Payment Management</h1>
        <p className="text-xs text-clinic-muted sm:text-sm">
          Track Cash, UPI, Card, Bank Transfer &amp; Insurance settlements, partial balances, refunds, and receipts
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl bg-clinic-pink p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4" /> Net Collected
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            {currencySymbol}{totalCollected.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-3xl bg-clinic-blue p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Wallet className="h-4 w-4" /> Pending Balances ({pendingInvoices.length})
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            {currencySymbol}{totalOutstanding.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-3xl bg-clinic-yellow p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <RotateCcw className="h-4 w-4" /> Total Refunds Issued
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            {currencySymbol}{totalRefunds.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Outstanding Balances */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-clinic-black">Pending &amp; Partial Invoice Balances</h2>
        {pendingInvoices.length === 0 ? (
          <div className="rounded-2xl bg-clinic-surface p-5 text-center text-xs text-clinic-muted">
            All active invoices are paid in full!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pendingInvoices.map((inv) => (
              <div key={inv.id} className="rounded-2xl bg-clinic-surface p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">{inv.patient_name}</div>
                    <div className="text-xs text-clinic-muted">{inv.invoice_number} · {inv.billing_type}</div>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-clinic-muted">Total: {currencySymbol}{inv.grand_total.toFixed(2)}</span>
                  <span className="font-extrabold text-clinic-black">
                    Due: {currencySymbol}{inv.balance_due.toFixed(2)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRecordPayment(inv)}
                  className="w-full rounded-full bg-clinic-black py-2 text-xs font-semibold text-white hover:bg-clinic-charcoal"
                >
                  Collect Payment
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Payment History */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-clinic-black">
            Payment &amp; Refund Ledger ({filteredPayments.length} of {payments.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {['All', 'Cash', 'UPI', 'Card', 'Bank Transfer', 'Insurance'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMethodFilter(m);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  methodFilter === m ? 'bg-clinic-black text-white' : 'bg-clinic-surface text-clinic-charcoal hover:bg-clinic-pinkSoft'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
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
              placeholder="Search receipt #, invoice #, patient, or reference..."
              className="w-full rounded-full bg-white py-1.5 pl-9 pr-8 text-xs font-medium focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                aria-label="Clear payment search"
                className="absolute right-2.5 top-1.5 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            aria-label="Filter transaction type"
            value={kindFilter}
            onChange={(e) => {
              setKindFilter(e.target.value as typeof kindFilter);
              setPage(1);
            }}
            className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-clinic-black"
          >
            <option value="all">Payments &amp; Refunds</option>
            <option value="payments">Payments Only</option>
            <option value="refunds">Refunds Only</option>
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

        {filteredPayments.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-6 w-6" />}
            title="No payment transactions found"
            description="Record a payment on any invoice or clear your active search and filters."
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white"
                >
                  Clear Filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
          <div className="overflow-x-auto rounded-3xl bg-clinic-surface p-2">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="text-clinic-muted">
                  <th className="px-4 py-3 font-medium">Receipt #</th>
                  <th className="px-4 py-3 font-medium">Invoice</th>
                  <th className="px-4 py-3 font-medium">Patient</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 text-right font-medium">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-clinic-border/60">
                {paginatedPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-white/60">
                    <td className="px-4 py-3 font-bold">{p.receipt_number}</td>
                    <td className="px-4 py-3 font-medium">{p.invoice_number}</td>
                    <td className="px-4 py-3">{p.patient_name}</td>
                    <td className="px-4 py-3">{p.method}</td>
                    <td className="px-4 py-3 text-clinic-muted">{p.reference_no || '-'}</td>
                    <td className="px-4 py-3 text-clinic-muted">{new Date(p.paid_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`rounded-full px-2.5 py-1 font-bold ${
                          p.is_refund ? 'bg-rose-200 text-rose-900' : 'bg-clinic-green text-clinic-black'
                        }`}
                      >
                        {p.is_refund ? '-' : '+'} {currencySymbol}{p.amount.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setReceiptModal(p)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold hover:bg-clinic-pinkSoft"
                      >
                        <Receipt className="h-3 w-3" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </section>

      <Modal
        open={Boolean(receiptModal)}
        onClose={() => setReceiptModal(null)}
        title={`Payment Receipt · ${receiptModal?.receipt_number}`}
        maxWidth="max-w-md"
      >
        {receiptModal && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl bg-clinic-surface p-4 space-y-2">
              <div className="flex justify-between"><span className="text-clinic-muted">Patient</span><strong>{receiptModal.patient_name}</strong></div>
              <div className="flex justify-between"><span className="text-clinic-muted">Invoice</span><strong>{receiptModal.invoice_number}</strong></div>
              <div className="flex justify-between"><span className="text-clinic-muted">Method</span><strong>{receiptModal.method}</strong></div>
              <div className="flex justify-between"><span className="text-clinic-muted">Reference</span><strong>{receiptModal.reference_no || 'N/A'}</strong></div>
              <div className="flex justify-between"><span className="text-clinic-muted">Date</span><strong>{new Date(receiptModal.paid_at).toLocaleString()}</strong></div>
              <div className="border-t border-clinic-border pt-2 flex justify-between text-base font-extrabold">
                <span>{receiptModal.is_refund ? 'Refunded Amount' : 'Amount Paid'}</span>
                <span>{currencySymbol}{receiptModal.amount.toFixed(2)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full rounded-full bg-clinic-black py-2.5 text-xs font-semibold text-white"
            >
              Print Receipt
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
