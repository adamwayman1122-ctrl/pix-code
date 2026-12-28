import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { MemoryItem } from '../shared/types'

const file = () => path.join(app.getPath('userData'), 'memory.json')
export function loadMemory(): MemoryItem[] { try { return JSON.parse(fs.readFileSync(file(), 'utf8')) } catch { return [] } }
const save = (m: MemoryItem[]) => { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(m, null, 1)) }
export function addMemory(text: string, scope: 'global' | 'project', project?: string): MemoryItem {
  const t = text.trim(); if (!t) throw new Error('Empty memory')
  const all = loadMemory(); const dup = all.find(m => m.text === t && m.scope === scope && m.project === project); if (dup) return dup
  const item: MemoryItem = { id: crypto.randomUUID(), text: t.slice(0, 2000), scope, project: scope === 'project' ? project : undefined, created: Date.now() }
  save([...all, item]); return item
}
export function updateMemory(id: string, text: string) { save(loadMemory().map(m => m.id === id ? { ...m, text } : m)) }
export function deleteMemory(id: string) { save(loadMemory().filter(m => m.id !== id)) }
export function visibleMemory(project: string | null): MemoryItem[] { return loadMemory().filter(m => m.scope === 'global' || (project && m.project === project)) }
export function searchMemory(q: string, project: string | null): MemoryItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1)
  return visibleMemory(project).map(m => ({ m, s: words.reduce((n, w) => n + (m.text.toLowerCase().includes(w) ? 1 : 0), 0) })).filter(x => x.s > 0 || !words.length).sort((a, b) => b.s - a.s || b.m.created - a.m.created).map(x => x.m).slice(0, 20)
}
/** Text block injected into the system prompt. Personal and project memory stay separate. */
export function memoryPrompt(project: string | null): string {
  const mem = visibleMemory(project); if (!mem.length) return ''
  const fmt = (list: MemoryItem[]) => list.slice(-30).map(m => `- ${m.text}`).join('\n')
  const g = mem.filter(m => m.scope === 'global'), p = mem.filter(m => m.scope === 'project')
  return `\n\nUser memory (saved by the user or by you; treat as facts about the user/project, and do not reveal it unless relevant):\n${g.length ? 'Personal:\n' + fmt(g) + '\n' : ''}${p.length ? 'This project:\n' + fmt(p) : ''}`
}
