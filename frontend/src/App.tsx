import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { BillingDashboardView } from './components/billing/BillingDashboardView';
import {
  InvoiceBuilderModal,
  InvoicePreviewModal,
  RecordPaymentModal,
} from './components/billing/InvoiceModals';
import { LoginPage } from './pages/LoginPage';
import { OverviewDashboardPage } from './pages/OverviewDashboardPage';
import { PatientsPage } from './pages/PatientsPage';
import { SchedulePage } from './pages/SchedulePage';
import { PaymentsPage } from './pages/PaymentsPage';
import { PrescriptionsPage } from './pages/PrescriptionsPage';
import { TestResultsPage } from './pages/TestResultsPage';
import { EducationPage } from './pages/EducationPage';
import { ChatsCallsPage } from './pages/ChatsCallsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { StatisticsReportsPage } from './pages/StatisticsReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPanelPage } from './pages/AdminPanelPage';
import {
  api,
  clearAuthSession,
  consumeIntendedModule,
  downloadFile,
  getToken,
  saveIntendedModule,
  subscribeAuthSync,
  tryRefreshSession,
} from './services/api';
import {
  Appointment,
  ClinicSettings,
  DashboardSummary,
  Invoice,
  ModuleKey,
  Patient,
  SearchScope,
  ToastMessage,
  User,
} from './types';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [resetTokenParam, setResetTokenParam] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('reset_token');
  });
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const activeModuleRef = useRef<ModuleKey>('dashboard');
  activeModuleRef.current = activeModule;

  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('patients');
  const [dateRange, setDateRange] = useState('week');

  const [clinicSettings, setClinicSettings] = useState<ClinicSettings | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<User[]>([]);

  // Global Billing Modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [prefillAppointment, setPrefillAppointment] = useState<Appointment | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const resetClientWorkspace = useCallback(() => {
    setUser(null);
    setSummary(null);
    setInvoices([]);
    setPatients([]);
    setDoctors([]);
    setClinicSettings(null);
    setActiveModule('dashboard');
  }, []);

  // Restore persistent 30-day session once at startup without flickering Login
  useEffect(() => {
    let active = true;
    if (resetTokenParam) {
      setBootstrapping(false);
      return;
    }
    tryRefreshSession()
      .then((res) => {
        if (!active) return;
        if (res.status === 'authenticated') {
          setUser(res.user);
          setActiveModule(consumeIntendedModule());
        }
      })
      .finally(() => {
        if (active) setBootstrapping(false);
      });
    return () => {
      active = false;
    };
  }, [resetTokenParam]);

  // Multi-tab authentication synchronization
  useEffect(() => {
    return subscribeAuthSync(
      () => {
        tryRefreshSession().then((res) => {
          if (res.status === 'authenticated') {
            setUser(res.user);
          }
        });
      },
      () => {
        clearAuthSession(false);
        resetClientWorkspace();
      }
    );
  }, [resetClientWorkspace]);

  const refreshCoreData = useCallback(
    async (range = dateRange) => {
      if (!getToken()) return;
      try {
        const [sData, invData, patData, docData, setData] = await Promise.all([
          api.get<DashboardSummary>(`/dashboard/summary?date_range=${range}`),
          api.get<Invoice[]>('/invoices'),
          api.get<Patient[]>('/patients'),
          api.get<User[]>('/doctors'),
          api.get<ClinicSettings>('/settings'),
        ]);
        setSummary(sData);
        setInvoices(invData);
        setPatients(patData);
        setDoctors(docData);
        setClinicSettings(setData);
      } catch (err) {
        if (err instanceof Error && !err.message.includes('401')) {
          notify('error', err.message);
        }
      }
    },
    [dateRange, notify]
  );

  useEffect(() => {
    if (user) {
      refreshCoreData(dateRange);
    }
  }, [user, dateRange, refreshCoreData]);

  useEffect(() => {
    const onUnauthorized = () => {
      saveIntendedModule(activeModuleRef.current);
      resetClientWorkspace();
      notify('info', 'Session expired. Please sign in again.');
    };
    window.addEventListener('intellymed-unauthorized', onUnauthorized);
    return () => window.removeEventListener('intellymed-unauthorized', onUnauthorized);
  }, [notify, resetClientWorkspace]);

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network failure during logout
    }
    clearAuthSession(true);
    resetClientWorkspace();
    notify('info', 'Signed out');
  };

  const handleLogoutAll = async () => {
    try {
      await api.post('/auth/logout-all');
      clearAuthSession(true);
      resetClientWorkspace();
      notify('success', 'Signed out from all devices');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to revoke sessions');
    }
  };

  const handleSearchSubmit = () => {
    setActiveModule(searchScope);
  };

  const handleOpenNewInvoice = (appt?: Appointment) => {
    setEditInvoice(null);
    setPrefillAppointment(appt || null);
    setBuilderOpen(true);
  };

  const handleOpenEditInvoice = (inv: Invoice) => {
    setPrefillAppointment(null);
    setEditInvoice(inv);
    setBuilderOpen(true);
  };

  const handleSaveInvoice = async (payload: {
    id?: number;
    patient_id: number;
    appointment_id?: number | null;
    billing_type: 'Telemedicine' | 'In-clinic' | 'Insurance';
    recipient: string;
    due_date?: string | null;
    discount_percent: number;
    tax_percent: number;
    status: string;
    notes: string;
    items: { description: string; category: string; quantity: number; unit_price: number }[];
  }) => {
    try {
      if (payload.id) {
        await api.put(`/invoices/${payload.id}`, payload);
        notify('success', 'Invoice updated');
      } else {
        await api.post('/invoices', payload);
        notify('success', 'Invoice created & saved');
      }
      await refreshCoreData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save invoice');
      throw err;
    }
  };

  const handleMarkInvoiceSent = async (inv: Invoice) => {
    try {
      await api.put(`/invoices/${inv.id}`, { status: 'Requested' });
      notify('success', `Invoice ${inv.invoice_number} marked Requested`);
      await refreshCoreData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update invoice');
    }
  };

  const handleRecordPayment = async (payload: {
    invoice_id: number;
    amount: number;
    method: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Insurance';
    reference_no?: string;
    is_refund: boolean;
    notes?: string;
  }) => {
    try {
      const res = await api.post<{ receipt_number: string }>('/payments', payload);
      notify(
        'success',
        `${payload.is_refund ? 'Refund' : 'Payment'} recorded (${res.receipt_number})`
      );
      await refreshCoreData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Payment failed');
      throw err;
    }
  };

  const handleDownloadInvoicePdf = async (inv: Invoice) => {
    try {
      const safe = inv.invoice_number.replace('#', 'INV-');
      await downloadFile(`/invoices/${inv.id}/pdf`, `${safe}.pdf`);
      notify('success', `Downloaded ${safe}.pdf`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'PDF export failed');
    }
  };

  if (bootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-clinic-cream">
        <div className="flex items-center gap-3 rounded-full bg-white px-6 py-3 text-sm font-semibold shadow-card">
          <Loader2 className="h-4 w-4 animate-spin text-clinic-black" />
          Restoring your clinic session...
        </div>
      </div>
    );
  }

  if (!user || resetTokenParam) {
    return (
      <LoginPage
        initialResetToken={resetTokenParam}
        onClearResetToken={() => {
          setResetTokenParam(null);
          const url = new URL(window.location.href);
          url.searchParams.delete('reset_token');
          window.history.replaceState({}, '', url.pathname + url.search);
        }}
        onSuccess={(loggedInUser) => {
          setResetTokenParam(null);
          setUser(loggedInUser);
          setActiveModule(consumeIntendedModule());
          notify('success', `Welcome, ${loggedInUser.full_name}`);
        }}
      />
    );
  }

  const currencySymbol = clinicSettings?.currency_symbol || '$';
  const clinicName = clinicSettings?.clinic_name || 'IntellyMed Clinic';
  const pendingCount = invoices.filter(
    (i) => i.balance_due > 0.01 && i.status !== 'Cancelled'
  ).length;

  return (
    <>
      <AppShell
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchScope={searchScope}
        onSearchScopeChange={setSearchScope}
        onSearchSubmit={handleSearchSubmit}
        user={user}
        clinicName={clinicName}
        pendingCount={pendingCount}
        todaysAppointmentsCount={summary?.todays_appointments_count ?? 0}
        onLogout={handleLogout}
        toasts={toasts}
        onDismissToast={(id) => setToasts((p) => p.filter((x) => x.id !== id))}
      >
        {activeModule === 'dashboard' && (
          <OverviewDashboardPage
            user={user}
            summary={summary}
            currencySymbol={currencySymbol}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            onNavigate={setActiveModule}
            onBillAppointment={handleOpenNewInvoice}
            onNewInvoice={() => handleOpenNewInvoice()}
          />
        )}

        {activeModule === 'billing' && (
          <BillingDashboardView
            summary={summary}
            invoices={invoices}
            currencySymbol={currencySymbol}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            onOpenNewInvoice={handleOpenNewInvoice}
            onOpenEditInvoice={handleOpenEditInvoice}
            onOpenPreviewInvoice={setPreviewInvoice}
            onOpenRecordPayment={setPaymentInvoice}
            onMarkInvoiceSent={handleMarkInvoiceSent}
          />
        )}

        {activeModule === 'patients' && (
          <PatientsPage
            globalSearch={searchScope === 'patients' ? searchQuery : ''}
            currencySymbol={currencySymbol}
            onNotify={notify}
            onRefreshDashboard={() => refreshCoreData()}
          />
        )}

        {activeModule === 'schedule' && (
          <SchedulePage
            patients={patients}
            doctors={doctors}
            onNotify={notify}
            onBillAppointment={handleOpenNewInvoice}
            onRefreshDashboard={() => refreshCoreData()}
          />
        )}

        {activeModule === 'payments' && (
          <PaymentsPage
            invoices={invoices}
            currencySymbol={currencySymbol}
            onOpenRecordPayment={setPaymentInvoice}
            onNotify={notify}
          />
        )}

        {activeModule === 'prescriptions' && (
          <PrescriptionsPage
            globalSearch={searchScope === 'prescriptions' ? searchQuery : ''}
            patients={patients}
            doctors={doctors}
            onNotify={notify}
          />
        )}

        {activeModule === 'test-results' && (
          <TestResultsPage
            globalSearch={searchScope === 'test-results' ? searchQuery : ''}
            patients={patients}
            onNotify={notify}
          />
        )}

        {activeModule === 'education' && (
          <EducationPage
            globalSearch={searchScope === 'education' ? searchQuery : ''}
            onNotify={notify}
          />
        )}

        {activeModule === 'chats' && (
          <ChatsCallsPage patients={patients} onNotify={notify} />
        )}

        {activeModule === 'documents' && (
          <DocumentsPage patients={patients} onNotify={notify} />
        )}

        {activeModule === 'statistics' && (
          <StatisticsReportsPage currencySymbol={currencySymbol} onNotify={notify} />
        )}

        {activeModule === 'settings' && (
          <SettingsPage
            currentUser={user}
            settings={clinicSettings}
            onSettingsUpdated={setClinicSettings}
            onLogoutAll={handleLogoutAll}
            onNotify={notify}
          />
        )}

        {activeModule === 'admin' && (
          <AdminPanelPage currentUser={user} onNotify={notify} />
        )}
      </AppShell>

      <InvoiceBuilderModal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        patients={patients}
        defaultTaxPercent={clinicSettings?.default_tax_percent ?? 0}
        currencySymbol={currencySymbol}
        editInvoice={editInvoice}
        prefillAppointment={prefillAppointment}
        onSave={handleSaveInvoice}
      />

      <InvoicePreviewModal
        invoice={previewInvoice}
        clinic={clinicSettings}
        onClose={() => setPreviewInvoice(null)}
        onDownloadPdf={handleDownloadInvoicePdf}
        onRecordPayment={setPaymentInvoice}
      />

      <RecordPaymentModal
        invoice={paymentInvoice}
        currencySymbol={currencySymbol}
        onClose={() => setPaymentInvoice(null)}
        onSubmitPayment={handleRecordPayment}
      />
    </>
  );
}

export default App;
