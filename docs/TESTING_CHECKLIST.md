# Quality Assurance & Functionality Checklist

| # | Area | Verification Criteria | Status |
|---|---|---|---|
| 1 | Authentication & RBAC | PBKDF2 login, JWT session, Admin/Doctor/Receptionist access control | Verified via `pytest` |
| 2 | Dashboard & Billing View | Dynamic DB KPIs, circular chart, date-range filter, waiting for bills, latest transactions | Verified |
| 3 | Patient Management | Auto `PAT-xxxx` ID, add/edit/delete, search, full patient profile (visits, bills, Rx, labs) | Verified |
| 4 | Appointment Management | Book/edit/cancel, doctor selection, status updates, bill visit shortcut | Verified |
| 5 | Billing & Invoices | Multi-item line builder, discount & tax math, unique invoice #, edit, preview, PDF & print | Verified |
| 6 | Payment Management | Cash/UPI/Card/Bank/Insurance, partial & full payments, duplicate & overpay blocks, refunds | Verified |
| 7 | Prescriptions | Multi-medicine builder, dosage/duration/instructions, printable PDF | Verified |
| 8 | Test Results | Report upload, file attachment download, patient history | Verified |
| 9 | Education | Categories, search, bookmarks, add/edit/delete articles | Verified |
| 10 | Chats & Calls | Channel/direction logs, durations, patient phone details | Verified |
| 11 | Documents Base | Folder organization, file upload, search, download, delete | Verified |
| 12 | Statistics & Reports | Daily/weekly/monthly/annual series, outstanding balances, PDF & Excel export | Verified |
| 13 | Settings & Backups | Clinic customization, currency & tax defaults, user management, SQLite backup & restore | Verified |
| 14 | Responsive & Desktop | Desktop, tablet, mobile drawer/cards, Electron context-isolated shell | Verified |
