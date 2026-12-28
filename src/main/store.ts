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

// ---- AI usage log (for the usage chart and the monthly budget). Only counts, never prompts.
export interface UsageRow { ts: number; provider: string; model: string; inT: number; outT: number; cost: number | null }
const usageFile = () => path.join(dir(), 'usage.json')
export function loadUsage(): UsageRow[] { try { return JSON.parse(fs.readFileSync(usageFile(), 'utf8')) } catch { return [] } }
export function logUsage(r: UsageRow) { const all = loadUsage(); all.push(r); fs.writeFileSync(usageFile(), JSON.stringify(all.slice(-20000))) }
export function clearUsage() { try { fs.unlinkSync(usageFile()) } catch { /* none */ } }
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export interface UsageSummary { days: { date: string; cost: number; tokens: number }[]; byModel: { model: string; provider: string; calls: number; tokens: number; cost: number }[]; monthCost: number; monthTokens: number; unpriced: number }
export function summarizeUsage(rows: UsageRow[], now = Date.now(), nDays = 30): UsageSummary {
  const days: UsageSummary['days'] = []; for (let i = nDays - 1; i >= 0; i--) days.push({ date: dayKey(now - i * 86400000), cost: 0, tokens: 0 })
  const idx = new Map(days.map((d, i) => [d.date, i])); const models = new Map<string, UsageSummary['byModel'][number]>()
  const ym = dayKey(now).slice(0, 7); let monthCost = 0, monthTokens = 0, unpriced = 0
  for (const r of rows) {
    const k = dayKey(r.ts); const di = idx.get(k); const tok = r.inT + r.outT
    if (di !== undefined) { days[di].cost += r.cost ?? 0; days[di].tokens += tok }
    if (k.startsWith(ym)) { monthCost += r.cost ?? 0; monthTokens += tok; if (r.cost === null) unpriced++ }
    if (di !== undefined) { const m = models.get(r.provider + '/' + r.model) || { model: r.model, provider: r.provider, calls: 0, tokens: 0, cost: 0 }; m.calls++; m.tokens += tok; m.cost += r.cost ?? 0; models.set(r.provider + '/' + r.model, m) }
  }
  return { days, byModel: [...models.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens), monthCost, monthTokens, unpriced }
}
export const monthSpent = () => summarizeUsage(loadUsage()).monthCost
