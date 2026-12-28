import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import AdmZip from 'adm-zip'
import { walk } from './fsops'

export interface Snapshot { id: string; label: string; ts: number; files: number; bytes: number }
const dirFor = (project: string) => path.join(app.getPath('userData'), 'backups', crypto.createHash('sha1').update(project).digest('hex'))
const MAX_KEEP = 25, MAX_BYTES = 150 * 1024 * 1024

export function listSnapshots(project: string): Snapshot[] {
  const d = dirFor(project); if (!fs.existsSync(d)) return []
  return fs.readdirSync(d).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) as Snapshot).sort((a, b) => b.ts - a.ts)
}
export function createSnapshot(project: string, label: string): Snapshot | null {
  const zip = new AdmZip(); let files = 0, bytes = 0
  for (const f of walk(project, 20000)) { const st = fs.statSync(f); if (st.size > 10 * 1024 * 1024) continue; bytes += st.size; if (bytes > MAX_BYTES) return null; zip.addLocalFile(f, path.posix.join(...path.dirname(path.relative(project, f)).split(path.sep).filter(x => x !== '.'))); files++ }
  if (!files) return null
  const d = dirFor(project); fs.mkdirSync(d, { recursive: true })
  const snap: Snapshot = { id: Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), label, ts: Date.now(), files, bytes }
  zip.writeZip(path.join(d, snap.id + '.zip')); fs.writeFileSync(path.join(d, snap.id + '.json'), JSON.stringify(snap))
  for (const old of listSnapshots(project).slice(MAX_KEEP)) { fs.rmSync(path.join(d, old.id + '.zip'), { force: true }); fs.rmSync(path.join(d, old.id + '.json'), { force: true }) }
  return snap
}
/** Files that differ between a snapshot and the working folder. */
export function diffSnapshot(project: string, id: string): { path: string; status: 'modified' | 'deleted' | 'added' }[] {
  const zip = new AdmZip(path.join(dirFor(project), id + '.zip')); const out: { path: string; status: 'modified' | 'deleted' | 'added' }[] = []
  const inSnap = new Set<string>()
  for (const e of zip.getEntries()) { if (e.isDirectory) continue; inSnap.add(e.entryName); const f = path.join(project, e.entryName); if (!fs.existsSync(f)) out.push({ path: e.entryName, status: 'deleted' }); else if (!fs.readFileSync(f).equals(e.getData())) out.push({ path: e.entryName, status: 'modified' }) }
  for (const f of walk(project)) { const rel = path.relative(project, f).split(path.sep).join('/'); if (!inSnap.has(rel)) out.push({ path: rel, status: 'added' }) }
  return out
}
/** Restore one file or the whole snapshot. A safety snapshot of the current state is taken first. */
export function restoreSnapshot(project: string, id: string, only?: string): number {
  createSnapshot(project, 'before restore')
  const zip = new AdmZip(path.join(dirFor(project), id + '.zip')); let n = 0
  for (const e of zip.getEntries()) {
    if (e.isDirectory || (only && e.entryName !== only)) continue
    const dest = path.resolve(project, e.entryName); if (path.relative(project, dest).startsWith('..')) continue
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, e.getData()); n++
  }
  return n
}
