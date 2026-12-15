import io
import json
from typing import List
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.models import ClinicSettings, Invoice, Patient, Prescription


def build_invoice_pdf(invoice: Invoice, patient: Patient, clinic: ClinicSettings) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        rightMargin=0.6 * inch,
        leftMargin=0.6 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ClinicTitle",
        parent=styles["Heading1"],
        fontSize=20,
        textColor=colors.HexColor("#111111"),
        spaceAfter=4,
    )
    muted_style = ParagraphStyle(
        "Muted",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#666666"),
        leading=13,
    )
    normal_style = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#111111"),
        leading=14,
    )

    sym = clinic.currency_symbol or "$"
    story = []

    # Header banner table
    header_data = [
        [
            Paragraph(f"<b>{clinic.clinic_name}</b><br/><font size='9' color='#666666'>{clinic.tagline}</font>", title_style),
            Paragraph(
                f"<b>INVOICE {invoice.invoice_number}</b><br/>"
                f"Status: <b>{invoice.status.upper()}</b><br/>"
                f"Date: {invoice.send_date.strftime('%Y-%m-%d')}<br/>"
                f"Due: {invoice.due_date.strftime('%Y-%m-%d') if invoice.due_date else 'On Receipt'}",
                ParagraphStyle("Right", parent=normal_style, alignment=2),
            ),
        ]
    ]
    header_tbl = Table(header_data, colWidths=[4.2 * inch, 3.1 * inch])
    header_tbl.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FAF8F2")),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E1D6")),
                ("TOPPADDING", (0, 0), (-1, -1), 12),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 12),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
            ]
        )
    )
    story.append(header_tbl)
    story.append(Spacer(1, 14))

    # Clinic & Patient Meta
    meta_data = [
        [
            Paragraph(
                f"<b>From Clinic</b><br/>{clinic.address}<br/>"
                f"Phone: {clinic.phone}<br/>Email: {clinic.email}<br/>"
                f"Tax ID: {clinic.tax_id or 'N/A'}",
                muted_style,
            ),
            Paragraph(
                f"<b>Bill To</b><br/><b>{patient.full_name}</b> ({patient.patient_code})<br/>"
                f"Recipient: {invoice.recipient}<br/>"
                f"Type: {invoice.billing_type}<br/>"
                f"Phone: {patient.phone}",
                muted_style,
            ),
        ]
    ]
    meta_tbl = Table(meta_data, colWidths=[3.65 * inch, 3.65 * inch])
    meta_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story.append(meta_tbl)
    story.append(Spacer(1, 16))

    # Line items table
    rows = [["#", "Service Description", "Category", "Qty", "Unit Price", "Total"]]
    for idx, item in enumerate(invoice.items, start=1):
        rows.append(
            [
                str(idx),
                item.description,
                item.category or "-",
                f"{item.quantity:g}",
                f"{sym}{item.unit_price:,.2f}",
                f"{sym}{item.total:,.2f}",
            ]
        )

    items_tbl = Table(
        rows,
        colWidths=[0.4 * inch, 2.8 * inch, 1.2 * inch, 0.6 * inch, 1.15 * inch, 1.15 * inch],
    )
    items_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (3, 0), (-1, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F7F5EE")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E5E1D6")),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(items_tbl)
    story.append(Spacer(1, 14))

    # Totals summary
    totals_rows = [
        ["Subtotal", f"{sym}{invoice.subtotal:,.2f}"],
        [f"Discount ({invoice.discount_percent:g}%)", f"-{sym}{invoice.discount_amount:,.2f}"],
        [f"Tax ({invoice.tax_percent:g}%)", f"{sym}{invoice.tax_amount:,.2f}"],
        ["Grand Total", f"{sym}{invoice.grand_total:,.2f}"],
        ["Amount Paid", f"{sym}{invoice.paid_amount:,.2f}"],
        ["Balance Due", f"{sym}{invoice.balance_due:,.2f}"],
    ]
    totals_tbl = Table(totals_rows, colWidths=[1.8 * inch, 1.4 * inch], hAlign="RIGHT")
    totals_tbl.setStyle(
        TableStyle(
            [
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                ("FONTNAME", (0, 3), (-1, 3), "Helvetica-Bold"),
                ("BACKGROUND", (0, 3), (-1, 3), colors.HexColor("#F7C2E1")),
                ("FONTNAME", (0, 5), (-1, 5), "Helvetica-Bold"),
                ("BACKGROUND", (0, 5), (-1, 5), colors.HexColor("#F5DF7D")),
                ("LINEABOVE", (0, 3), (-1, 3), 0.8, colors.HexColor("#111111")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(totals_tbl)
    story.append(Spacer(1, 18))

    if invoice.notes:
        story.append(Paragraph(f"<b>Notes:</b> {invoice.notes}", muted_style))
        story.append(Spacer(1, 10))

    story.append(Paragraph(clinic.invoice_footer, muted_style))
    doc.build(story)
    return buf.getvalue()


def build_prescription_pdf(rx: Prescription, patient: Patient, clinic: ClinicSettings) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, rightMargin=0.6 * inch, leftMargin=0.6 * inch, topMargin=0.55 * inch)
    styles = getSampleStyleSheet()
    story = [
        Paragraph(f"<b>{clinic.clinic_name} — Medical Prescription</b>", styles["Heading2"]),
        Paragraph(f"{clinic.address} | {clinic.phone} | {clinic.email}", styles["Normal"]),
        Spacer(1, 12),
        Paragraph(
            f"<b>Rx #:</b> {rx.rx_number} &nbsp;&nbsp; <b>Date:</b> {rx.prescribed_at.strftime('%Y-%m-%d')}<br/>"
            f"<b>Patient:</b> {patient.full_name} ({patient.patient_code}) &nbsp;&nbsp; <b>Doctor:</b> {rx.doctor_name}<br/>"
            f"<b>Diagnosis:</b> {rx.diagnosis}",
            styles["Normal"],
        ),
        Spacer(1, 14),
    ]

    meds = json.loads(rx.medicines_json)
    rows = [["Medicine", "Dosage", "Frequency", "Duration", "Instructions"]]
    for m in meds:
        rows.append([m.get("name", ""), m.get("dosage", ""), m.get("frequency", ""), m.get("duration", ""), m.get("instructions", "")])

    tbl = Table(rows, colWidths=[1.8 * inch, 1.0 * inch, 1.2 * inch, 1.0 * inch, 2.2 * inch])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D5D0C3")),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(tbl)
    if rx.notes:
        story.append(Spacer(1, 12))
        story.append(Paragraph(f"<b>Doctor Notes:</b> {rx.notes}", styles["Normal"]))
    doc.build(story)
    return buf.getvalue()


def build_financial_report_pdf(invoices: List[Invoice], clinic: ClinicSettings, title: str = "Financial Summary Report") -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, rightMargin=0.5 * inch, leftMargin=0.5 * inch, topMargin=0.5 * inch)
    styles = getSampleStyleSheet()
    sym = clinic.currency_symbol or "$"

    total_billed = sum(i.grand_total for i in invoices)
    total_paid = sum(i.paid_amount for i in invoices)
    total_due = sum(i.balance_due for i in invoices)

    story = [
        Paragraph(f"<b>{clinic.clinic_name} — {title}</b>", styles["Heading2"]),
        Paragraph(f"Total Invoices: {len(invoices)} | Billed: {sym}{total_billed:,.2f} | Collected: {sym}{total_paid:,.2f} | Outstanding: {sym}{total_due:,.2f}", styles["Normal"]),
        Spacer(1, 14),
    ]

    rows = [["Invoice #", "Patient", "Type", "Date", "Total", "Paid", "Balance", "Status"]]
    for inv in invoices:
        rows.append(
            [
                inv.invoice_number,
                inv.patient.full_name if inv.patient else f"#{inv.patient_id}",
                inv.billing_type,
                inv.send_date.strftime("%Y-%m-%d"),
                f"{sym}{inv.grand_total:,.2f}",
                f"{sym}{inv.paid_amount:,.2f}",
                f"{sym}{inv.balance_due:,.2f}",
                inv.status,
            ]
        )

    tbl = Table(rows, colWidths=[0.85 * inch, 1.45 * inch, 0.9 * inch, 0.85 * inch, 0.85 * inch, 0.85 * inch, 0.85 * inch, 0.8 * inch])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111111")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E5E1D6")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(tbl)
    doc.build(story)
    return buf.getvalue()


def build_financial_report_excel(invoices: List[Invoice], clinic: ClinicSettings) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Billing Report"

    headers = ["Invoice #", "Patient Code", "Patient Name", "Type", "Recipient", "Send Date", "Due Date", "Subtotal", "Discount", "Tax", "Grand Total", "Paid", "Balance Due", "Status"]
    ws.append(headers)

    header_fill = PatternFill(start_color="111111", end_color="111111", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")

    for inv in invoices:
        ws.append(
            [
                inv.invoice_number,
                inv.patient.patient_code if inv.patient else "",
                inv.patient.full_name if inv.patient else "",
                inv.billing_type,
                inv.recipient,
                inv.send_date.strftime("%Y-%m-%d"),
                inv.due_date.strftime("%Y-%m-%d") if inv.due_date else "",
                inv.subtotal,
                inv.discount_amount,
                inv.tax_amount,
                inv.grand_total,
                inv.paid_amount,
                inv.balance_due,
                inv.status,
            ]
        )

    for col in ws.columns:
        max_len = max((len(str(c.value or "")) for c in col), default=10)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 32)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
