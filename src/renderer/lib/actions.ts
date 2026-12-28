import { api, baseName } from './api'
import { getState, setState, toast, type View } from './store'
import { getModel, dropModel, setModelContent } from './monaco'

export async function refreshSettings() { setState({ settings: await api.settings() }) }
export function go(view: View) { setState({ view }) }
export function bumpExplorer() { setState(s => ({ explorerRev: s.explorerRev + 1 })) }

export async function openProject(path: string) {
  const name = baseName(path)
  const s = getState().settings
  const recent = [{ path, name, openedAt: Date.now() }, ...(s?.recent || []).filter(r => r.path !== path)].slice(0, 12)
  const next = await api.setSettings({ recent })
  setState({ project: { path, name }, tabs: [], active: null, view: 'editor', settings: next, sideTab: 'files' })
  bumpExplorer()
}

export async function pickAndOpenProject() {
  const p = await api.pickFolder(); if (p) await openProject(p)
}

export async function openFile(path: string, line?: number) {
  const st = getState()
  if (!st.tabs.find(t => t.path === path)) {
    try {
      const r = await api.readFile(path)
      if (r.binary) { setState(s => ({ tabs: [...s.tabs, { path, name: baseName(path), dirty: false, binary: true }], active: path, view: 'editor' })); return }
      getModel(path, r.content)
      setState(s => ({ tabs: [...s.tabs, { path, name: baseName(path), dirty: false }] }))
    } catch (e: any) { toast(e.message, 'error'); return }
  }
  setState({ active: path, view: 'editor', openAt: line ? { path, line, n: Date.now() } : null })
}

export async function saveFile(path: string) {
  const m = getModel(path); if (!m) return
  try { await api.writeFile(path, m.getValue()); setState(s => ({ tabs: s.tabs.map(t => t.path === path ? { ...t, dirty: false } : t) })) } catch (e: any) { toast('Save failed: ' + e.message, 'error') }
}
export async function saveAll() { for (const t of getState().tabs) if (t.dirty) await saveFile(t.path) }

export function closeTab(path: string) {
  setState(s => {
    const idx = s.tabs.findIndex(t => t.path === path); const tabs = s.tabs.filter(t => t.path !== path)
    const active = s.active === path ? (tabs[Math.min(idx, tabs.length - 1)]?.path ?? null) : s.active
    return { tabs, active }
  })
  dropModel(path)
}

/** Reload tabs from disk after the AI/terminal changed files (skips tabs with unsaved edits). */
export async function syncOpenTabs() {
  for (const t of getState().tabs) {
    if (t.dirty || t.binary) continue
    try { const r = await api.readFile(t.path); if (!r.binary) setModelContent(t.path, r.content) } catch {
      closeTab(t.path)
    }
  }
}

export function askAI(text: string, opts: { mode?: 'chat' | 'agent'; profile?: any } = {}) {
  setState(s => ({ pendingPrompt: { text, n: Date.now() }, chatOpen: true, chatMode: opts.mode || s.chatMode, profile: opts.profile || s.profile, focusChat: s.focusChat + 1 }))
}
