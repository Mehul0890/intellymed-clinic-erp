import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Printer, Download, CreditCard, Loader2 } from 'lucide-react';
import { Modal } from '../ui/DesignSystem';
import { Appointment, ClinicSettings, Invoice, InvoiceItem, Patient } from '../../types';

const SERVICE_PRESETS = [
  { description: 'Routine Consultation', category: 'Consultation', unit_price: 150 },
  { description: 'Telemedicine Video Visit', category: 'Telemedicine', unit_price: 120 },
  { description: 'Comprehensive Metabolic Panel', category: 'Laboratory', unit_price: 185 },
  { description: '12-Lead ECG & Cardiac Review', category: 'Diagnostics', unit_price: 210 },
  { description: 'Digital X-Ray Imaging', category: 'Radiology', unit_price: 160 },
];

interface InvoiceBuilderModalProps {
  open: boolean;
  onClose: () => void;
  patients: Patient[];
  defaultTaxPercent: number;
  currencySymbol: string;
  editInvoice: Invoice | null;
  prefillAppointment: Appointment | null;
  onSave: (payload: {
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
  }) => Promise<void>;
}

export const InvoiceBuilderModal: React.FC<InvoiceBuilderModalProps> = ({
  open,
  onClose,
  patients,
  defaultTaxPercent,
  currencySymbol,
  editInvoice,
  prefillAppointment,
  onSave,
}) => {
  const [patientId, setPatientId] = useState<number>(0);
  const [billingType, setBillingType] = useState<'Telemedicine' | 'In-clinic' | 'Insurance'>('In-clinic');
  const [recipient, setRecipient] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [taxPercent, setTaxPercent] = useState(defaultTaxPercent);
  const [status, setStatus] = useState('Requested');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([
    { description: 'Routine Consultation', category: 'Consultation', quantity: 1, unit_price: 150, total: 150 },
  ]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetBuilderFields = () => {
    const firstP = patients[0];
    setPatientId(firstP?.id || 0);
    setBillingType('In-clinic');
    setRecipient(firstP?.full_name || '');
    setDueDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
    setDiscountPercent(0);
    setTaxPercent(defaultTaxPercent);
    setStatus('Requested');
    setNotes('');
    setItems([{ description: 'Routine Consultation', category: 'Consultation', quantity: 1, unit_price: 150, total: 150 }]);
    setFormError('');
  };

  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (editInvoice) {
      setPatientId(editInvoice.patient_id);
      setBillingType(editInvoice.billing_type);
      setRecipient(editInvoice.recipient);
      setDueDate(editInvoice.due_date ? editInvoice.due_date.slice(0, 10) : '');
      setDiscountPercent(editInvoice.discount_percent);
      setTaxPercent(editInvoice.tax_percent);
      setStatus(editInvoice.status);
      setNotes(editInvoice.notes || '');
      setItems(editInvoice.items.length ? editInvoice.items : [{ description: '', category: 'Consultation', quantity: 1, unit_price: 0, total: 0 }]);
    } else if (prefillAppointment) {
      const p = patients.find((x) => x.id === prefillAppointment.patient_id);
      setPatientId(prefillAppointment.patient_id);
      const bType = prefillAppointment.visit_type === 'Telemedicine' ? 'Telemedicine' : 'In-clinic';
      setBillingType(bType);
      setRecipient(
        p?.insurance_provider && p.insurance_provider !== 'Self-Pay'
          ? `${p.insurance_policy_no || ''} ${p.insurance_provider}`.trim()
          : p?.full_name || ''
      );
      const d = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      setDueDate(d);
      setDiscountPercent(0);
      setTaxPercent(defaultTaxPercent);
      setStatus('Requested');
      setNotes(`Billing for appointment ${prefillAppointment.appointment_code} (${prefillAppointment.visit_type})`);
      setItems([
        {
          description: `${prefillAppointment.visit_type} with ${prefillAppointment.doctor_name}`,
          category: bType,
          quantity: 1,
          unit_price: bType === 'Telemedicine' ? 140 : 180,
          total: bType === 'Telemedicine' ? 140 : 180,
        },
      ]);
    } else {
      const firstP = patients[0];
      setPatientId(firstP?.id || 0);
      setBillingType('In-clinic');
      setRecipient(firstP?.full_name || '');
      setDueDate(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
      setDiscountPercent(0);
      setTaxPercent(defaultTaxPercent);
      setStatus('Requested');
      setNotes('');
      setItems([{ description: 'Routine Consultation', category: 'Consultation', quantity: 1, unit_price: 150, total: 150 }]);
    }
  }, [open, editInvoice, prefillAppointment, patients, defaultTaxPercent]);

  const handlePatientChange = (newId: number) => {
    setPatientId(newId);
    const p = patients.find((x) => x.id === newId);
    if (p && !editInvoice) {
      if (billingType === 'Insurance' && p.insurance_provider) {
        setRecipient(`${p.insurance_policy_no || ''} ${p.insurance_provider}`.trim());
      } else {
        setRecipient(p.full_name);
      }
    }
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const discountAmt = subtotal * ((Number(discountPercent) || 0) / 100);
    const taxable = Math.max(0, subtotal - discountAmt);
    const taxAmt = taxable * ((Number(taxPercent) || 0) / 100);
    const grandTotal = taxable + taxAmt;
    return { subtotal, discountAmt, taxAmt, grandTotal };
  }, [items, discountPercent, taxPercent]);

  const updateItem = (idx: number, patch: Partial<InvoiceItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const merged = { ...it, ...patch };
        merged.total = Number(merged.quantity || 0) * Number(merged.unit_price || 0);
        return merged;
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!patientId) {
      setFormError('Please select a patient first (create one in Patients Directory if needed).');
      return;
    }
    const validItems = items.filter((it) => it.description.trim() !== '');
    if (validItems.length === 0) {
      setFormError('Please add at least one service line item with a description.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave({
        id: editInvoice?.id,
        patient_id: patientId,
        appointment_id: prefillAppointment?.id || editInvoice?.appointment_id || null,
        billing_type: billingType,
        recipient: recipient.trim() || 'Patient Direct',
        due_date: dueDate ? `${dueDate}T00:00:00` : null,
        discount_percent: Number(discountPercent) || 0,
        tax_percent: Number(taxPercent) || 0,
        status,
        notes,
        items: validItems.map((it) => ({
          description: it.description.trim(),
          category: it.category || 'General',
          quantity: Number(it.quantity) || 1,
          unit_price: Number(it.unit_price) || 0,
        })),
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save invoice');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editInvoice ? `Edit Invoice ${editInvoice.invoice_number}` : 'Create New Invoice'}
      subtitle="Add services, configure discounts & taxes, and generate a patient or insurance invoice"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {formError}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Patient *</label>
            <select
              required
              disabled={Boolean(editInvoice)}
              value={patientId}
              onChange={(e) => handlePatientChange(Number(e.target.value))}
              className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm focus:border-clinic-black focus:outline-none disabled:opacity-60"
            >
              <option value={0}>Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.patient_code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Billing Type</label>
            <select
              value={billingType}
              onChange={(e) => setBillingType(e.target.value as 'Telemedicine' | 'In-clinic' | 'Insurance')}
              className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm focus:border-clinic-black focus:outline-none"
            >
              <option value="In-clinic">In-clinic</option>
              <option value="Telemedicine">Telemedicine</option>
              <option value="Insurance">Insurance</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Bill Recipient / Payer *</label>
            <input
              required
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="Patient name or insurance payer"
              className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm focus:border-clinic-black focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2.5 text-sm focus:border-clinic-black focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2.5 text-sm focus:border-clinic-black focus:outline-none"
              >
                <option value="Draft">Draft</option>
                <option value="Requested">Requested</option>
                <option value="Sent">Sent</option>
                <option value="Overdue">Overdue</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </div>

        {/* Quick Preset Chips */}
        <div>
          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-clinic-muted">
            Quick Add Clinic Services
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SERVICE_PRESETS.map((preset) => (
              <button
                key={preset.description}
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { ...preset, quantity: 1, total: preset.unit_price },
                  ])
                }
                className="rounded-full bg-clinic-surface px-3 py-1 text-xs font-medium text-clinic-black transition hover:bg-clinic-pinkSoft"
              >
                + {preset.description} ({currencySymbol}
                {preset.unit_price})
              </button>
            ))}
          </div>
        </div>

        {/* Service Items */}
        <div className="rounded-2xl bg-clinic-surface p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-clinic-black">Billing Line Items</span>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  { description: '', category: 'Consultation', quantity: 1, unit_price: 0, total: 0 },
                ])
              }
              className="inline-flex items-center gap-1 rounded-full bg-clinic-black px-3 py-1 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Item
            </button>
          </div>

          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2 rounded-xl bg-white p-2">
              <input
                required
                type="text"
                value={item.description}
                onChange={(e) => updateItem(idx, { description: e.target.value })}
                placeholder="Service description"
                className="col-span-12 sm:col-span-5 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs focus:border-clinic-black focus:outline-none"
              />
              <input
                type="text"
                value={item.category || ''}
                onChange={(e) => updateItem(idx, { category: e.target.value })}
                placeholder="Category"
                className="col-span-4 sm:col-span-2 rounded-xl border border-clinic-border px-2.5 py-1.5 text-xs focus:border-clinic-black focus:outline-none"
              />
              <input
                required
                type="number"
                min={0.5}
                step={0.5}
                value={item.quantity}
                onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                className="col-span-3 sm:col-span-2 rounded-xl border border-clinic-border px-2 py-1.5 text-right text-xs focus:border-clinic-black focus:outline-none"
              />
              <input
                required
                type="number"
                min={0}
                step={0.01}
                value={item.unit_price}
                onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                className="col-span-4 sm:col-span-2 rounded-xl border border-clinic-border px-2 py-1.5 text-right text-xs focus:border-clinic-black focus:outline-none"
              />
              <button
                type="button"
                disabled={items.length <= 1}
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="col-span-1 flex h-7 w-7 items-center justify-center rounded-full text-rose-600 hover:bg-rose-50 disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Discount, Tax & Live Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Discount (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(Number(e.target.value))}
                  className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Tax (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(Number(e.target.value))}
                  className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-clinic-charcoal">Invoice Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Insurance claim remarks or billing instructions..."
                className="w-full rounded-2xl border border-clinic-border bg-white px-3 py-2 text-xs focus:border-clinic-black focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-clinic-surface p-4 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-clinic-muted">Subtotal</span>
              <span className="font-semibold">{currencySymbol}{totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-clinic-muted">Discount ({discountPercent}%)</span>
              <span className="font-semibold text-rose-700">-{currencySymbol}{totals.discountAmt.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-clinic-muted">Tax ({taxPercent}%)</span>
              <span className="font-semibold">{currencySymbol}{totals.taxAmt.toFixed(2)}</span>
            </div>
            <div className="border-t border-clinic-border pt-2 flex justify-between text-base font-extrabold text-clinic-black">
              <span>Grand Total</span>
              <span>{currencySymbol}{totals.grandTotal.toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 pt-2">
          {!editInvoice ? (
            <button
              type="button"
              onClick={resetBuilderFields}
              className="rounded-full border border-clinic-border bg-white px-4 py-2.5 text-xs font-semibold text-clinic-muted hover:text-clinic-black"
            >
              Reset Form
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-clinic-surface px-5 py-2.5 text-sm font-semibold text-clinic-black hover:bg-clinic-surfaceHover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-clinic-charcoal disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editInvoice ? 'Save Changes' : 'Save Invoice'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};

interface InvoicePreviewModalProps {
  invoice: Invoice | null;
  clinic: ClinicSettings | null;
  onClose: () => void;
  onDownloadPdf: (invoice: Invoice) => void;
  onRecordPayment: (invoice: Invoice) => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  invoice,
  clinic,
  onClose,
  onDownloadPdf,
  onRecordPayment,
}) => {
  useEffect(() => {
    if (!invoice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoice, onClose]);

  if (!invoice) return null;
  const sym = clinic?.currency_symbol || '$';

  const handlePrint = async () => {
    if (window.electronAPI?.printWindow) {
      await window.electronAPI.printWindow();
    } else {
      window.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-frame sm:p-8 print-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (Hidden when printing) */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-clinic-border pb-4">
          <div>
            <h3 className="text-base font-bold text-clinic-black">Invoice Preview · {invoice.invoice_number}</h3>
            <p className="text-xs text-clinic-muted">Print-ready clinic billing document</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {invoice.balance_due > 0 && invoice.status !== 'Cancelled' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRecordPayment(invoice);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-clinic-pink px-4 py-2 text-xs font-bold text-clinic-black"
              >
                <CreditCard className="h-3.5 w-3.5" /> Record Payment
              </button>
            )}
            <button
              type="button"
              onClick={() => onDownloadPdf(invoice)}
              className="inline-flex items-center gap-1.5 rounded-full bg-clinic-surface px-4 py-2 text-xs font-semibold text-clinic-black hover:bg-clinic-surfaceHover"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-full bg-clinic-black px-4 py-2 text-xs font-semibold text-white"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-clinic-border px-3.5 py-2 text-xs font-semibold text-clinic-muted hover:text-clinic-black"
            >
              Close
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="space-y-6 text-clinic-black">
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-clinic-cream p-5">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-clinic-black font-extrabold text-clinic-pink">
                  {(clinic?.clinic_name || 'I')[0]}
                </div>
                <div>
                  <h2 className="text-xl font-extrabold">{clinic?.clinic_name || 'IntellyMed Clinic'}</h2>
                  <p className="text-xs text-clinic-muted">{clinic?.tagline}</p>
                </div>
              </div>
              <div className="mt-3 text-xs text-clinic-muted leading-relaxed">
                <div>{clinic?.address}</div>
                <div>
                  {clinic?.phone} · {clinic?.email}
                </div>
                {clinic?.tax_id && <div>Tax ID: {clinic.tax_id}</div>}
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-xs font-bold uppercase tracking-widest text-clinic-muted">Clinical Invoice</div>
              <div className="mt-1 text-2xl font-extrabold">{invoice.invoice_number}</div>
              <div className="mt-2 inline-block rounded-full bg-clinic-black px-3 py-1 text-xs font-bold text-white">
                {invoice.status}
              </div>
              <div className="mt-2 text-xs text-clinic-muted">
                <div>Issued: {new Date(invoice.send_date).toLocaleDateString()}</div>
                <div>Due: {invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'On Receipt'}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-2xl border border-clinic-border p-4">
              <div className="font-bold uppercase tracking-wide text-clinic-muted">Patient Details</div>
              <div className="mt-1 text-sm font-bold">{invoice.patient_name}</div>
              <div className="text-clinic-muted">Patient ID: {invoice.patient_code}</div>
            </div>
            <div className="rounded-2xl border border-clinic-border p-4">
              <div className="font-bold uppercase tracking-wide text-clinic-muted">Billing Target</div>
              <div className="mt-1 text-sm font-bold">{invoice.recipient}</div>
              <div className="text-clinic-muted">Channel: {invoice.billing_type}</div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-clinic-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-clinic-black text-white">
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Service Description</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 text-right font-semibold">Qty</th>
                  <th className="px-4 py-3 text-right font-semibold">Unit Price</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-clinic-border">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-3 text-clinic-muted">{idx + 1}</td>
                    <td className="px-4 py-3 font-semibold">{item.description}</td>
                    <td className="px-4 py-3 text-clinic-muted">{item.category || '-'}</td>
                    <td className="px-4 py-3 text-right">{item.quantity}</td>
                    <td className="px-4 py-3 text-right">
                      {sym}
                      {item.unit_price.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {sym}
                      {item.total.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-end">
            <div className="w-full max-w-xs space-y-2 rounded-2xl bg-clinic-surface p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-clinic-muted">Subtotal</span>
                <span className="font-semibold">{sym}{invoice.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-clinic-muted">Discount ({invoice.discount_percent}%)</span>
                <span className="font-semibold">-{sym}{invoice.discount_amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-clinic-muted">Tax ({invoice.tax_percent}%)</span>
                <span className="font-semibold">{sym}{invoice.tax_amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-clinic-pink px-3 py-2 text-sm font-extrabold">
                <span>Grand Total</span>
                <span>{sym}{invoice.grand_total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between px-1">
                <span className="text-clinic-muted">Amount Paid</span>
                <span className="font-semibold text-emerald-700">{sym}{invoice.paid_amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-clinic-yellow px-3 py-2 text-sm font-extrabold">
                <span>Balance Due</span>
                <span>{sym}{invoice.balance_due.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {invoice.notes && (
            <div className="rounded-2xl bg-clinic-cream p-3 text-xs text-clinic-muted">
              <strong className="text-clinic-black">Notes:</strong> {invoice.notes}
            </div>
          )}

          <p className="border-t border-clinic-border pt-4 text-center text-xs text-clinic-muted">
            {clinic?.invoice_footer}
          </p>
        </div>
      </div>
    </div>
  );
};

interface RecordPaymentModalProps {
  invoice: Invoice | null;
  currencySymbol: string;
  onClose: () => void;
  onSubmitPayment: (payload: {
    invoice_id: number;
    amount: number;
    method: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Insurance';
    reference_no?: string;
    is_refund: boolean;
    notes?: string;
  }) => Promise<void>;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  invoice,
  currencySymbol,
  onClose,
  onSubmitPayment,
}) => {
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Insurance'>('Card');
  const [referenceNo, setReferenceNo] = useState('');
  const [isRefund, setIsRefund] = useState(false);
  const [notes, setNotes] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (invoice) {
      setAmount(Number(invoice.balance_due.toFixed(2)));
      setMethod(invoice.billing_type === 'Insurance' ? 'Insurance' : 'Card');
      setReferenceNo('');
      setIsRefund(false);
      setNotes('');
      setPaymentError('');
    }
  }, [invoice]);

  if (!invoice) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');
    const maxAllowed = isRefund ? invoice.paid_amount : invoice.balance_due;
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError('Amount must be greater than zero.');
      return;
    }
    if (amount > maxAllowed + 0.01) {
      setPaymentError(`Amount cannot exceed ${currencySymbol}${maxAllowed.toFixed(2)}.`);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitPayment({
        invoice_id: invoice.id,
        amount: Number(amount),
        method,
        reference_no: referenceNo.trim() || undefined,
        is_refund: isRefund,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={`Record ${isRefund ? 'Refund' : 'Payment'} · ${invoice.invoice_number}`}
      subtitle={`Patient: ${invoice.patient_name} · Remaining balance: ${currencySymbol}${invoice.balance_due.toFixed(2)}`}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {paymentError && (
          <div className="rounded-2xl bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {paymentError}
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setIsRefund(false);
              setAmount(Number(invoice.balance_due.toFixed(2)));
            }}
            className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
              !isRefund ? 'bg-clinic-black text-white' : 'bg-clinic-surface text-clinic-black'
            }`}
          >
            Receive Payment
          </button>
          <button
            type="button"
            disabled={invoice.paid_amount <= 0}
            onClick={() => {
              setIsRefund(true);
              setAmount(Number(invoice.paid_amount.toFixed(2)));
            }}
            className={`flex-1 rounded-full py-2 text-xs font-bold transition disabled:opacity-40 ${
              isRefund ? 'bg-rose-700 text-white' : 'bg-clinic-surface text-clinic-black'
            }`}
          >
            Issue Refund
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Amount ({currencySymbol}) *</label>
            <input
              required
              type="number"
              min={0.01}
              step={0.01}
              max={isRefund ? invoice.paid_amount : invoice.balance_due}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Payment Method *</label>
            <select
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Insurance')
              }
              className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Insurance">Insurance</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">Reference / Transaction ID</label>
          <input
            type="text"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
            placeholder="e.g. UPI-884120 or VISA ***4567"
            className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Partial payment or settlement notes..."
            className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isRefund ? 'Confirm Refund' : 'Confirm Payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
