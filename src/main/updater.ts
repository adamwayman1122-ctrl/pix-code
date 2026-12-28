import { app, dialog, shell, BrowserWindow } from 'electron'
import fs from 'node:fs'; import path from 'node:path'

export const REPO = { owner: 'adamwayman1122-ctrl', repo: 'pix-code' }
export interface UpdateInfo { current: string; latest: string | null; newer: boolean; url: string; notes: string; installable: boolean }

/** Pure semver-ish comparison: 1 if a > b, -1 if a < b, 0 equal. Ignores a leading "v" and pre-release tails. */
export function cmpVersion(a: string, b: string): number {
  const p = (v: string) => v.replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0)
  const x = p(a), y = p(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1 } return 0
}
/** True when the app was installed by the NSIS installer (the only layout electron-updater can replace in place). */
const isInstalled = () => process.platform === 'win32' && fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`)) || process.platform === 'darwin' || !!process.env.APPIMAGE

export async function checkLatest(apiBase = process.env.PIX_UPDATE_API || 'https://api.github.com'): Promise<UpdateInfo> {
  const current = app.getVersion()
  const r = await fetch(`${apiBase}/repos/${REPO.owner}/${REPO.repo}/releases/latest`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'pix-code-updater' }, signal: AbortSignal.timeout(10_000) })
  if (r.status === 404) return { current, latest: null, newer: false, url: `https://github.com/${REPO.owner}/${REPO.repo}/releases`, notes: '', installable: isInstalled() }   // no release published yet
  if (!r.ok) throw new Error(`Update check failed (${r.status})`)
  const j: any = await r.json(); const latest = String(j.tag_name || '').replace(/^v/i, '')
  return { current, latest, newer: !!latest && cmpVersion(latest, current) > 0, url: String(j.html_url || `https://github.com/${REPO.owner}/${REPO.repo}/releases`), notes: String(j.body || '').slice(0, 1500), installable: isInstalled() }
}

/** Asks the user before anything is downloaded or installed. */
export async function checkAndOffer(win: BrowserWindow | null, manual: boolean): Promise<UpdateInfo | null> {
  try {
    if (!app.isPackaged && !process.env.PIX_UPDATE_API) { if (manual) await dialog.showMessageBox(win!, { message: 'Updates are only checked in the installed app.' }); return null }
    const info = await checkLatest()
    if (!info.newer) { if (manual) await dialog.showMessageBox(win!, { type: 'info', message: info.latest ? `You are up to date (version ${info.current}).` : 'No published release found yet.', detail: info.latest ? '' : 'Releases appear on GitHub after a version tag is pushed.' }); return info }
    const buttons = info.installable ? ['Download and install', 'Release page', 'Later'] : ['Open download page', 'Later']
    const r = await dialog.showMessageBox(win!, { type: 'question', buttons, defaultId: 0, cancelId: buttons.length - 1, title: 'PIX CODE update', message: `Version ${info.latest} is available (you have ${info.current}).`, detail: (info.notes ? info.notes + '\n\n' : '') + (info.installable ? '' : 'This is the portable build, so the new version has to be downloaded and unzipped. The installer version updates itself.') })
    if (info.installable && r.response === 0) {
      const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
      autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true
      autoUpdater.on('update-downloaded', async () => { const q = await dialog.showMessageBox(win!, { type: 'info', buttons: ['Restart now', 'On next start'], defaultId: 0, message: 'Update downloaded.' }); if (q.response === 0) autoUpdater.quitAndInstall() })
      autoUpdater.on('error', e => dialog.showErrorBox('Update failed', String(e?.message || e)))
      await autoUpdater.checkForUpdates()
    } else if ((info.installable && r.response === 1) || (!info.installable && r.response === 0)) shell.openExternal(info.url)
    return info
  } catch (e: any) { if (manual) dialog.showErrorBox('Update check failed', String(e?.message || e)); return null }   // silent on automatic checks (offline etc.)
}
