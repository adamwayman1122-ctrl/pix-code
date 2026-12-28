import { app, safeStorage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DEFAULT_SETTINGS, type Settings, type Provider, type Msg } from '../shared/types'

const dir = () => app.getPath('userData')
const settingsFile = () => path.join(dir(), 'settings.json')
const secretsFile = () => path.join(dir(), 'secrets.json')

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))
    return { ...DEFAULT_SETTINGS, ...raw, models: { ...DEFAULT_SETTINGS.models, ...(raw.models || {}) } }
  } catch { return { ...DEFAULT_SETTINGS } }
}
export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...patch }
  fs.mkdirSync(dir(), { recursive: true })
  fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2))
  return next
}

// ---- API keys: encrypted with the OS keychain (Electron safeStorage) when available.
type SecretMap = Record<string, { enc: boolean; v: string }>
function readSecrets(): SecretMap { try { return JSON.parse(fs.readFileSync(secretsFile(), 'utf8')) } catch { return {} } }
export function encryptionAvailable() { return safeStorage.isEncryptionAvailable() }
export function setSecret(name: string, value: string) {
  const all = readSecrets()
  if (!value) delete all[name]
  else all[name] = safeStorage.isEncryptionAvailable()
    ? { enc: true, v: safeStorage.encryptString(value).toString('base64') }
    : { enc: false, v: Buffer.from(value).toString('base64') }
  fs.mkdirSync(dir(), { recursive: true })
  fs.writeFileSync(secretsFile(), JSON.stringify(all), { mode: 0o600 })
}
export function getSecret(name: string): string {
  const e = readSecrets()[name]
  if (!e) return ''
  try { return e.enc ? safeStorage.decryptString(Buffer.from(e.v, 'base64')) : Buffer.from(e.v, 'base64').toString() } catch { return '' }
}
export function hasSecrets(): Record<string, boolean> {
  const all = readSecrets(); const out: Record<string, boolean> = {}
  for (const k of Object.keys(all)) out[k] = true
  return out
}
export const keyName = (p: Provider) => `api:${p}`

// ---- Chat history per project (JSON files in userData/chats)
const chatFile = (key: string) => path.join(dir(), 'chats', crypto.createHash('sha1').update(key).digest('hex') + '.json')
export function loadChat(key: string): Msg[] { try { return JSON.parse(fs.readFileSync(chatFile(key), 'utf8')) } catch { return [] } }
export function saveChat(key: string, msgs: Msg[]) {
  const slim = msgs.map(m => ({ ...m, attachments: m.attachments?.map(a => ({ name: a.name, mime: a.mime })) }))
  fs.mkdirSync(path.dirname(chatFile(key)), { recursive: true })
  fs.writeFileSync(chatFile(key), JSON.stringify(slim))
}
export function clearChat(key: string) { try { fs.unlinkSync(chatFile(key)) } catch { /* none */ } }

// ---- Conversations (several per project, can run in parallel) and tasks
import type { ConvInfo, TaskItem } from '../shared/types'
const convFile = () => path.join(dir(), 'convs.json')
type ConvMap = Record<string, ConvInfo[]>
const readConvs = (): ConvMap => { try { return JSON.parse(fs.readFileSync(convFile(), 'utf8')) } catch { return {} } }
const writeConvs = (m: ConvMap) => { fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(convFile(), JSON.stringify(m)) }
export const scopeKey = (project: string | null) => (project ? `project:${project}` : 'global')
export const chatKey = (project: string | null, convId: string) => `${scopeKey(project)}#${convId}`
export function listConvs(project: string | null): ConvInfo[] {
  const m = readConvs(); const k = scopeKey(project)
  if (!m[k]?.length) { m[k] = [{ id: 'main', title: 'Main', updated: Date.now() }]; writeConvs(m) }
  return [...m[k]].sort((a, b) => b.updated - a.updated)
}
export function createConv(project: string | null, title = 'New chat'): ConvInfo {
  const m = readConvs(); const k = scopeKey(project); const c = { id: crypto.randomBytes(4).toString('hex'), title, updated: Date.now() }
  m[k] = [...(m[k] || [{ id: 'main', title: 'Main', updated: Date.now() }]), c]; writeConvs(m); return c
}
export function updateConv(project: string | null, id: string, patch: Partial<ConvInfo>) { const m = readConvs(); const k = scopeKey(project); m[k] = (m[k] || []).map(c => c.id === id ? { ...c, ...patch } : c); writeConvs(m) }
export function deleteConv(project: string | null, id: string) { const m = readConvs(); const k = scopeKey(project); m[k] = (m[k] || []).filter(c => c.id !== id); writeConvs(m); clearChat(chatKey(project, id)) }
export function searchChats(query: string, project: string | null): { conv: ConvInfo; project: string | null; snippet: string; role: string }[] {
  const q = query.toLowerCase(); if (!q) return []
  const m = readConvs(); const out: { conv: ConvInfo; project: string | null; snippet: string; role: string }[] = []
  for (const [k, convs] of Object.entries(m)) {
    const proj = k === 'global' ? null : k.slice('project:'.length)
    if (project !== undefined && proj !== project && proj !== null) continue
    for (const conv of convs) for (const msg of loadChat(chatKey(proj, conv.id))) {
      const t = msg.text || ''; const i = t.toLowerCase().indexOf(q); if (i < 0) continue
      out.push({ conv, project: proj, role: msg.role, snippet: (i > 40 ? '…' : '') + t.slice(Math.max(0, i - 40), i + 120).replace(/\s+/g, ' ') }); if (out.length >= 40) return out
    }
  }
  return out
}
const taskFile = (key: string) => path.join(dir(), 'tasks', crypto.createHash('sha1').update(key).digest('hex') + '.json')
export function loadTasks(key: string): TaskItem[] { try { return JSON.parse(fs.readFileSync(taskFile(key), 'utf8')) } catch { return [] } }
export function saveTasks(key: string, t: TaskItem[]) { fs.mkdirSync(path.dirname(taskFile(key)), { recursive: true }); fs.writeFileSync(taskFile(key), JSON.stringify(t)) }
