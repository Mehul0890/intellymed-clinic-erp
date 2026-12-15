const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

const BACKEND_PORT = 8765;
const API_BASE_URL = `http://127.0.0.1:${BACKEND_PORT}/api`;

let mainWindow = null;
let backendProcess = null;

function resolveBackendPaths() {
  if (app.isPackaged) {
    const backendRoot = path.join(process.resourcesPath, 'backend');
    const bundledPy = path.join(backendRoot, '.venv', 'Scripts', 'python.exe');
    return {
      cwd: backendRoot,
      pythonExe: fs.existsSync(bundledPy) ? bundledPy : 'python',
    };
  }
  const devBackend = path.resolve(__dirname, '../backend');
  const venvPy = path.join(devBackend, '.venv', 'Scripts', 'python.exe');
  return {
    cwd: devBackend,
    pythonExe: fs.existsSync(venvPy) ? venvPy : 'python',
  };
}

function waitForHealth(retries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (left) => {
      const req = http.get(`http://127.0.0.1:${BACKEND_PORT}/api/health`, (res) => {
        if (res.statusCode === 200) {
          resolve(true);
        } else if (left > 0) {
          setTimeout(() => attempt(left - 1), 300);
        } else {
          reject(new Error('Backend health check failed'));
        }
      });
      req.on('error', () => {
        if (left > 0) {
          setTimeout(() => attempt(left - 1), 300);
        } else {
          reject(new Error('Backend did not start in time'));
        }
      });
    };
    attempt(retries);
  });
}

function startBackend() {
  const { cwd, pythonExe } = resolveBackendPaths();
  const dataDir = path.join(app.getPath('userData'), 'clinic-data');
  fs.mkdirSync(dataDir, { recursive: true });

  backendProcess = spawn(
    pythonExe,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(BACKEND_PORT)],
    {
      cwd,
      env: {
        ...process.env,
        CLINIC_DATA_DIR: dataDir,
      },
      windowsHide: true,
    }
  );

  backendProcess.stdout?.on('data', (d) => console.log('[Backend]', d.toString().trim()));
  backendProcess.stderr?.on('data', (d) => console.error('[Backend]', d.toString().trim()));
}

function createWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 375,
    minHeight: 640,
    backgroundColor: '#FAF8F2',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    title: 'IntellyMed — Clinic Billing & Management ERP',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    const distPath = app.isPackaged
      ? path.join(process.resourcesPath, 'frontend-dist', 'index.html')
      : path.resolve(__dirname, '../frontend/dist/index.html');
    mainWindow.loadFile(distPath);
  }
}

ipcMain.handle('app:getApiBaseUrl', () => API_BASE_URL);

ipcMain.handle('app:printWindow', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  return new Promise((resolve) => {
    win.webContents.print({ silent: false, printBackground: true }, () => resolve());
  });
});

ipcMain.handle('app:savePdfDialog', async (event, defaultName) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return false;
  const safeName = path.basename(String(defaultName || 'document.pdf'));
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Save PDF Document',
    defaultPath: safeName,
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return false;
  const pdfBuffer = await win.webContents.printToPDF({ printBackground: true });
  fs.writeFileSync(filePath, pdfBuffer);
  return true;
});

app.whenReady().then(async () => {
  startBackend();
  try {
    await waitForHealth();
  } catch (err) {
    console.error(err);
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (backendProcess) {
    backendProcess.kill();
    backendProcess = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
