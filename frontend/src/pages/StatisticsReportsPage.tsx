import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { api, downloadFile } from '../services/api';
import { StatusBadge } from '../components/ui/DesignSystem';

interface ReportsOverview {
  total_billed: number;
  total_collected: number;
  outstanding_balance: number;
  total_invoices: number;
  total_patients: number;
  revenue_series: { period: string; billed: number; collected: number; outstanding: number }[];
  payment_methods: { method: string; amount: number }[];
  outstanding_invoices: {
    invoice_id: number;
    invoice_number: string;
    patient_name: string;
    billing_type: string;
    grand_total: number;
    balance_due: number;
    status: string;
  }[];
}

const PIE_COLORS = ['#F7C2E1', '#B8D4F6', '#F5DF7D', '#A5C77F', '#111111'];

export const StatisticsReportsPage: React.FC<{
  currencySymbol: string;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ currencySymbol, onNotify }) => {
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly' | 'annual'>('monthly');
  const [data, setData] = useState<ReportsOverview | null>(null);

  useEffect(() => {
    api
      .get<ReportsOverview>(`/reports/overview?granularity=${granularity}`)
      .then(setData)
      .catch((err) => onNotify('error', err instanceof Error ? err.message : 'Failed to load reports'));
  }, [granularity]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Statistics &amp; Reports</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Daily, weekly, monthly, and annual revenue analytics with PDF and Excel export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadFile('/reports/export/pdf', 'Clinic_Financial_Report.pdf')}
            className="inline-flex items-center gap-1.5 rounded-full bg-clinic-surface px-4 py-2 text-xs font-bold text-clinic-black hover:bg-clinic-pinkSoft"
          >
            <FileDown className="h-4 w-4" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => downloadFile('/reports/export/excel', 'Clinic_Billing_Report.xlsx')}
            className="inline-flex items-center gap-1.5 rounded-full bg-clinic-black px-4 py-2 text-xs font-bold text-white"
          >
            <FileSpreadsheet className="h-4 w-4 text-clinic-yellow" /> Export Excel
          </button>
        </div>
      </div>

      {/* Granularity Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(['daily', 'weekly', 'monthly', 'annual'] as const).map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGranularity(g)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
              granularity === g ? 'bg-clinic-black text-white' : 'bg-clinic-surface text-clinic-charcoal'
            }`}
          >
            {g} revenue
          </button>
        ))}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl bg-clinic-pink p-5">
          <div className="text-xs font-semibold">Total Billed</div>
          <div className="mt-1 text-2xl font-extrabold">
            {currencySymbol}{(data?.total_billed ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-3xl bg-clinic-blue p-5">
          <div className="text-xs font-semibold">Total Collected</div>
          <div className="mt-1 text-2xl font-extrabold">
            {currencySymbol}{(data?.total_collected ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-3xl bg-clinic-yellow p-5">
          <div className="text-xs font-semibold">Outstanding Balances</div>
          <div className="mt-1 text-2xl font-extrabold">
            {currencySymbol}{(data?.outstanding_balance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-3xl bg-clinic-surface p-5 lg:col-span-8">
          <h3 className="mb-3 text-sm font-bold text-clinic-black capitalize">{granularity} Billed vs Collected</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.revenue_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D6" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="billed" stroke="#111111" fill="#B8D4F6" fillOpacity={0.6} name="Billed" />
                <Area type="monotone" dataKey="collected" stroke="#D14D9B" fill="#F7C2E1" fillOpacity={0.7} name="Collected" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl bg-clinic-surface p-5 lg:col-span-4">
          <h3 className="mb-3 text-sm font-bold text-clinic-black">Payments by Method</h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.payment_methods || []}
                  dataKey="amount"
                  nameKey="method"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={4}
                >
                  {(data?.payment_methods || []).map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1 text-xs">
            {(data?.payment_methods || []).map((pm, idx) => (
              <div key={pm.method} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                  {pm.method}
                </span>
                <span className="font-bold">{currencySymbol}{pm.amount.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Outstanding Balances Table */}
      <div className="rounded-3xl bg-clinic-surface p-5">
        <h3 className="mb-3 text-sm font-bold text-clinic-black">Outstanding Balance Report</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="text-clinic-muted border-b border-clinic-border">
                <th className="py-2.5 font-medium">Invoice #</th>
                <th className="py-2.5 font-medium">Patient</th>
                <th className="py-2.5 font-medium">Type</th>
                <th className="py-2.5 font-medium">Total</th>
                <th className="py-2.5 font-medium">Balance Due</th>
                <th className="py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-clinic-border/60">
              {(data?.outstanding_invoices || []).map((o) => (
                <tr key={o.invoice_id}>
                  <td className="py-2.5 font-bold">{o.invoice_number}</td>
                  <td className="py-2.5">{o.patient_name}</td>
                  <td className="py-2.5">{o.billing_type}</td>
                  <td className="py-2.5">{currencySymbol}{o.grand_total.toFixed(2)}</td>
                  <td className="py-2.5 font-extrabold">{currencySymbol}{o.balance_due.toFixed(2)}</td>
                  <td className="py-2.5"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
              {(data?.outstanding_invoices || []).length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-clinic-muted">No outstanding balances!</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
