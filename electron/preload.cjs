const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__AMIGOS_DESKTOP__', {
  getRuntimeInfo: () => ipcRenderer.invoke('amigos:runtime-info'),
  setWindowMode: (mode) => ipcRenderer.invoke('amigos:window-mode', mode),
  saveUserData: (key, json) => ipcRenderer.invoke('amigos:save-data', key, json),
  loadUserData: (key) => ipcRenderer.invoke('amigos:load-data', key),
});
