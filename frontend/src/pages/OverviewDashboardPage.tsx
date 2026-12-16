import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Heart,
  Hourglass,
  DollarSign,
  CalendarCheck,
  Users,
  Wallet,
  ChevronDown,
  ArrowRight,
  Plus,
  BarChart3,
  UserPlus,
  CalendarPlus,
} from 'lucide-react';
import { EmptyState, KpiCard } from '../components/ui/DesignSystem';
import { CircularSummaryChart } from '../components/billing/CircularSummaryChart';
import { Appointment, DashboardSummary, ModuleKey, User } from '../types';

interface OverviewDashboardPageProps {
  user: User;
  summary: DashboardSummary | null;
  currencySymbol: string;
  dateRange: string;
  onDateRangeChange: (r: string) => void;
  onNavigate: (mod: ModuleKey) => void;
  onBillAppointment: (appt: Appointment) => void;
  onNewInvoice: () => void;
}

export const OverviewDashboardPage: React.FC<OverviewDashboardPageProps> = ({
  user,
  summary,
  currencySymbol,
  dateRange,
  onDateRangeChange,
  onNavigate,
  onBillAppointment,
  onNewInvoice,
}) => {
  const received = summary?.payments_received ?? 0;
  const requested = summary?.payments_requested ?? 0;
  const nonInsurance = summary?.non_insurance_payments ?? 0;
  const totalRevenue = summary?.total_revenue ?? 0;
  const pending = summary?.pending_balance ?? 0;
  const totalPatients = summary?.total_patients_count ?? 0;
  const todaysAppointments = summary?.todays_appointments_count ?? 0;
  const hasSeries = (summary?.revenue_series?.length ?? 0) > 0;

  const isBrandNewWorkspace =
    totalPatients === 0 &&
    totalRevenue === 0 &&
    todaysAppointments === 0 &&
    (summary?.waiting_for_bills?.length ?? 0) === 0 &&
    (summary?.latest_transactions?.length ?? 0) === 0;

  return (
    <div className="space-y-6">
      {/* Personalized Welcome Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-clinic-black sm:text-3xl">
            Welcome, {user.full_name}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-clinic-muted sm:text-sm">
            {isBrandNewWorkspace
              ? 'Your private clinic workspace is ready. Analytics will appear automatically as you add real activity.'
              : 'Live clinic analytics calculated from your actual patient, appointment, and billing records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative inline-flex items-center">
            <select
              value={dateRange}
              onChange={(e) => onDateRangeChange(e.target.value)}
              className="appearance-none rounded-full bg-clinic-black py-2 pl-4 pr-9 text-xs font-semibold text-white focus:outline-none cursor-pointer"
            >
              <option value="today">Today</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
              <option value="all">All time</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-white" />
          </div>

          <button
            type="button"
            onClick={onNewInvoice}
            className="inline-flex items-center gap-1.5 rounded-full bg-clinic-pink px-4 py-2 text-xs font-bold text-clinic-black transition hover:bg-[#F5B4DA]"
          >
            <Plus className="h-4 w-4" /> New Invoice
          </button>
        </div>
      </div>

      {/* Top Metrics Strip (Real database values — starts at 0) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="text-left cursor-pointer rounded-2xl bg-clinic-surface p-4 transition hover:bg-clinic-surfaceHover"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-clinic-muted">
            <span>Total Revenue</span>
            <Wallet className="h-4 w-4 text-clinic-black" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-clinic-black">
            {currencySymbol}{totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="text-left cursor-pointer rounded-2xl bg-clinic-surface p-4 transition hover:bg-clinic-surfaceHover"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-clinic-muted">
            <span>Pending Balances</span>
            <Hourglass className="h-4 w-4 text-clinic-black" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-clinic-black">
            {currencySymbol}{pending.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className="text-left cursor-pointer rounded-2xl bg-clinic-surface p-4 transition hover:bg-clinic-surfaceHover"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-clinic-muted">
            <span>Today&apos;s Appointments</span>
            <CalendarCheck className="h-4 w-4 text-clinic-black" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-clinic-black">
            {todaysAppointments}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('patients')}
          className="text-left cursor-pointer rounded-2xl bg-clinic-surface p-4 transition hover:bg-clinic-surfaceHover"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-clinic-muted">
            <span>Total Patients</span>
            <Users className="h-4 w-4 text-clinic-black" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-clinic-black">
            {totalPatients}
          </div>
        </button>
      </div>

      {isBrandNewWorkspace ? (
        /* Clean Initially Empty Analytics State */
        <div className="rounded-4xl bg-clinic-surface/80 p-8 sm:p-10 text-center space-y-6">
          <EmptyState
            icon={<BarChart3 className="h-7 w-7" />}
            title="No analytics or billing activity yet"
            description="Your revenue charts, payment breakdowns, and clinical insights will appear here automatically once you register patients, book appointments, or create your first invoice."
          />

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('patients')}
              className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-xs font-bold text-white transition hover:bg-clinic-charcoal"
            >
              <UserPlus className="h-4 w-4 text-clinic-pink" /> Add First Patient
            </button>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-2 rounded-full bg-clinic-blue px-5 py-2.5 text-xs font-bold text-clinic-black transition hover:bg-[#A8CAF4]"
            >
              <CalendarPlus className="h-4 w-4" /> Book Appointment
            </button>
            <button
              type="button"
              onClick={onNewInvoice}
              className="inline-flex items-center gap-2 rounded-full bg-clinic-yellow px-5 py-2.5 text-xs font-bold text-clinic-black transition hover:bg-[#F2D766]"
            >
              <Plus className="h-4 w-4" /> Create First Invoice
            </button>
          </div>
        </div>
      ) : (
        /* Progressive Real Analytics once user generates activity */
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="flex flex-col gap-4 xl:col-span-4">
            <div className="rounded-3xl bg-clinic-surface/65 p-5">
              <CircularSummaryChart
                totalAmount={totalRevenue}
                received={received}
                requested={requested}
                nonInsurance={nonInsurance}
                currencySymbol={currencySymbol}
              />
            </div>

            <KpiCard
              variant="pink"
              icon={<Heart className="h-4 w-4" />}
              title="Payments received"
              amount={`${currencySymbol} ${received.toLocaleString()}`}
              subtitle="Total receipts value"
              trendPercent={summary?.received_trend ?? 0}
              onClick={() => onNavigate('payments')}
            />
            <KpiCard
              variant="blue"
              icon={<Hourglass className="h-4 w-4" />}
              title="Payments requested"
              amount={`${currencySymbol} ${requested.toLocaleString()}`}
              subtitle="Awaiting settlement"
              trendPercent={summary?.requested_trend ?? 0}
              onClick={() => onNavigate('billing')}
            />
            <KpiCard
              variant="yellow"
              icon={<DollarSign className="h-4 w-4" />}
              title="Non insurance payments"
              amount={`${currencySymbol} ${nonInsurance.toLocaleString()}`}
              subtitle="Direct self-pay & card/UPI"
              trendPercent={summary?.non_insurance_trend ?? 0}
              onClick={() => onNavigate('billing')}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
            <div className="rounded-3xl bg-clinic-surface p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-clinic-black">Revenue &amp; Collections Trend</h2>
                  <p className="text-xs text-clinic-muted">Calculated from your real recorded invoices</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('statistics')}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-clinic-black hover:bg-clinic-black hover:text-white"
                >
                  Full Reports <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {hasSeries ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary?.revenue_series || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D6" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#7B7973' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#7B7973' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '16px',
                          border: '1px solid #E5E1D6',
                          backgroundColor: '#FAF8F2',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="received" name="Received" fill="#F7C2E1" radius={[8, 8, 0, 0]} />
                      <Bar dataKey="requested" name="Pending/Requested" fill="#B8D4F6" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-clinic-muted">
                  Create your first invoice to view revenue chart trends for this date range.
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-clinic-surface p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-clinic-black">Waiting for bills</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('billing')}
                  className="text-xs font-semibold text-clinic-black underline"
                >
                  Open Billing
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(summary?.waiting_for_bills || []).slice(0, 4).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-white/80 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-clinic-black">{a.patient_name}</div>
                      <div className="truncate text-xs text-clinic-muted">
                        {a.appointment_code} · {a.visit_type}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBillAppointment(a)}
                      className="shrink-0 rounded-full bg-clinic-black px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      Bill
                    </button>
                  </div>
                ))}
                {(summary?.waiting_for_bills || []).length === 0 && (
                  <p className="text-xs text-clinic-muted">No unbilled visits waiting.</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-clinic-surface p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-clinic-black">Latest transactions</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('payments')}
                  className="text-xs font-semibold text-clinic-black underline"
                >
                  All Payments
                </button>
              </div>
              <div className="space-y-2">
                {(summary?.latest_transactions || []).slice(0, 4).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-clinic-black">{tx.receipt_number}</span>
                      <span className="mx-2 text-clinic-muted">·</span>
                      <span className="font-medium text-clinic-charcoal">{tx.patient_name}</span>
                      <span className="ml-2 rounded-full bg-clinic-surface px-2 py-0.5 text-[11px] text-clinic-muted">
                        {tx.method}
                      </span>
                    </div>
                    <span className="rounded-full bg-clinic-green px-3 py-1 font-extrabold text-clinic-black">
                      {tx.is_refund ? '-' : '+'} {currencySymbol}{tx.amount.toFixed(2)}
                    </span>
                  </div>
                ))}
                {(summary?.latest_transactions || []).length === 0 && (
                  <p className="text-xs text-clinic-muted">No payment transactions recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
