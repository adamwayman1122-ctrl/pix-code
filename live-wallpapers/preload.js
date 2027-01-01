const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('native', {
  platform: process.platform,
  get: () => ipcRenderer.invoke('get'),
  set: (patch) => ipcRenderer.invoke('set', patch),
  addMedia: () => ipcRenderer.invoke('add-media'),
  removeMedia: (id) => ipcRenderer.invoke('remove-media', id),
  picture: (target, dataUrl) => ipcRenderer.invoke('picture', target, dataUrl),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
});
