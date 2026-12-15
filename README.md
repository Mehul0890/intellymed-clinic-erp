# IntellyMed — Clinic Billing & Management ERP

A commercial-grade desktop and responsive web Clinic Billing & Management ERP built with **React + TypeScript + Tailwind CSS + Recharts**, **Python + FastAPI + SQLAlchemy + SQLite** (PostgreSQL-ready), and **Electron** with Windows NSIS `.exe` installer support.

## Architecture & Folder Structure

```text
c:\Softwear Project\
├── frontend/                     # React + TypeScript + Vite + Tailwind CSS
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/DesignSystem.tsx           # Pastel KPI cards, badges, modals, pagination, toasts
│   │   │   ├── layout/Sidebar.tsx            # Dark black rounded sidebar & mobile drawer
│   │   │   ├── layout/Topbar.tsx             # Pill search bar with scope pills & notifications
│   │   │   ├── layout/AppShell.tsx           # Responsive frame layout
│   │   │   └── billing/
│   │   │       ├── CircularSummaryChart.tsx  # 3-segment rounded donut ring
│   │   │       ├── BillingDashboardView.tsx  # Reference billing workspace
│   │   │       └── InvoiceModals.tsx         # Builder, Print/PDF Preview, Payment modals
│   │   ├── pages/                            # All 12 functional ERP modules
│   │   ├── services/api.ts                   # Typed API client + Electron IPC integration
│   │   └── types/index.ts                    # Domain models
├── backend/                      # Python FastAPI + SQLAlchemy + SQLite/PostgreSQL
│   ├── app/
│   │   ├── core/                             # Config, SQLAlchemy engine, PBKDF2 + JWT security
│   │   ├── models/models.py                  # 13 relational tables
│   │   ├── schemas/schemas.py                # Pydantic validation schemas
│   │   ├── routers/                          # Auth, Core, Billing, Clinical & Settings APIs
│   │   └── services/                         # Billing math, PDF/Excel export, DB seeding
│   └── tests/test_erp_api.py                 # End-to-end automated QA suite
├── electron/                     # Secure Electron shell (contextIsolation, sandbox, preload)
│   ├── main.js
│   ├── preload.js
│   └── assets/                               # App icon (.svg, .png, .ico)
└── docs/                         # Setup Guide, User Guide, QA Testing Checklist
```

## Quick Start

1. **Backend**:
   ```powershell
   cd "c:\Softwear Project\backend"
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```
2. **Frontend (Web)**:
   ```powershell
   cd "c:\Softwear Project\frontend"
   npm run dev
   ```
3. **Desktop App (Electron)**:
   ```powershell
   cd "c:\Softwear Project\electron"
   npm start
   ```

## Default Demo Credentials
- **Admin**: `admin` / `admin123`
- **Doctor**: `dr.olivia` / `doctor123`
- **Receptionist**: `reception` / `staff123`
