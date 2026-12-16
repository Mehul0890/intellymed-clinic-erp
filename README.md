# IntellyMed — Clinic Billing & Management ERP

A commercial-grade desktop and responsive web Clinic Billing & Management ERP built with **React + TypeScript + Tailwind CSS + Recharts**, **Python + FastAPI + SQLAlchemy + PostgreSQL/SQLite**, and **Electron** with Windows NSIS `.exe` installer support.

## Architecture & Security

- **Instant Account Signup & Email+Password Login**: Clean registration with password strength validation and immediate dashboard access (no OTP friction).
- **Secure Password Reset Link**: Single-use, 15-minute expiring cryptographic reset links sent via email that invalidate all prior active sessions upon reset.
- **Session Security**: PBKDF2-SHA256 salted password hashing, short-lived JWT access tokens in memory, HttpOnly/SameSite/Secure refresh cookies with rotation, and `token_version` revocation.
- **Private User Data Isolation**: Every clinical and billing record is isolated by `owner_user_id` (plus PostgreSQL Row-Level Security policies when running on PostgreSQL). New accounts start with a clean, empty analytics dashboard.
- **Protected Admin Panel**: Server-enforced `admin` role console for user management, account activation/suspension, security audit events, and CSV export. Admin accounts are provisioned strictly via environment variables or `backend/scripts/create_admin.py`.

## Quick Start

1. **Backend**:
   ```powershell
   cd "c:\Softwear Project\backend"
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```
2. **Provision Admin (Controlled CLI)**:
   ```powershell
   cd "c:\Softwear Project\backend"
   .\.venv\Scripts\python.exe scripts\create_admin.py --email admin@yourdomain.com --name "Clinic Admin"
   ```
3. **Frontend (Web)**:
   ```powershell
   cd "c:\Softwear Project\frontend"
   npm run dev
   ```
4. **Desktop App (Electron)**:
   ```powershell
   cd "c:\Softwear Project\electron"
   npm start
   ```
