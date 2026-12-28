import { contextBridge, ipcRenderer } from 'electron'

const EVENTS = new Set(['term:data', 'term:exit', 'ai:event', 'fs:changed'])
contextBridge.exposeInMainWorld('pix', {
  invoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args),
  on: (channel: string, cb: (...a: any[]) => void) => {
    if (!EVENTS.has(channel)) throw new Error('blocked channel')
    const h = (_e: unknown, ...a: any[]) => cb(...a)
    ipcRenderer.on(channel, h)
    return () => ipcRenderer.removeListener(channel, h)
  }
})
