Write-Host "Starting IntellyMed Clinic Billing & Management ERP..." -ForegroundColor Cyan

$backendDir = Join-Path $PSScriptRoot "backend"
$frontendDir = Join-Path $PSScriptRoot "frontend"

$backendJob = Start-Process -FilePath (Join-Path $backendDir ".venv\Scripts\uvicorn.exe") `
    -ArgumentList "app.main:app --host 127.0.0.1 --port 8000" `
    -WorkingDirectory $backendDir `
    -PassThru

Start-Sleep -Seconds 2

$frontendJob = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run dev" `
    -WorkingDirectory $frontendDir `
    -PassThru

Write-Host "Backend running on http://127.0.0.1:8000 (PID $($backendJob.Id))" -ForegroundColor Green
Write-Host "Frontend running on http://localhost:5173 (PID $($frontendJob.Id))" -ForegroundColor Green
Write-Host "Press Enter to stop both servers..." -ForegroundColor Yellow
Read-Host | Out-Null

Stop-Process -Id $backendJob.Id -ErrorAction SilentlyContinue
Stop-Process -Id $frontendJob.Id -ErrorAction SilentlyContinue
