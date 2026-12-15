const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getApiBaseUrl: () => ipcRenderer.invoke('app:getApiBaseUrl'),
  printWindow: () => ipcRenderer.invoke('app:printWindow'),
  savePdfDialog: (defaultName) => ipcRenderer.invoke('app:savePdfDialog', String(defaultName || 'document.pdf')),
});
