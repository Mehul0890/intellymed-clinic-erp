# Setup & Deployment Guide

## Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.11+ (tested on Python 3.14)

## 1. Backend Setup
```powershell
cd "c:\Softwear Project\backend"
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```
- SQLite database `clinic_erp.db` is initialized automatically on startup inside `CLINIC_DATA_DIR` (defaults to `backend/`).
- **Switching to PostgreSQL**: Set the `DATABASE_URL` environment variable before starting the backend:
  ```powershell
  $env:DATABASE_URL="postgresql+psycopg://user:password@localhost:5432/clinic_erp"
  ```

## 2. Frontend Build
```powershell
cd "c:\Softwear Project\frontend"
npm install
npm run build
```

## 3. Electron Desktop & Windows `.exe` Installer
```powershell
cd "c:\Softwear Project\electron"
npm install
npm start          # Launch Electron desktop app
npm run dist:win   # Build Windows NSIS installer (.exe) in electron/dist-installer/
```
