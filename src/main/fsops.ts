import fs from 'node:fs'
import path from 'node:path'
import AdmZip from 'adm-zip'
import type { DirEntry, SearchHit } from '../shared/types'

export const IGNORED = new Set(['node_modules', '.git', 'dist', 'build', '.next', '__pycache__', '.venv', 'release', 'dist-electron'])

export function readDir(dir: string): DirEntry[] {
  const ents = fs.readdirSync(dir, { withFileTypes: true })
  return ents
    .map(e => ({ name: e.name, path: path.join(dir, e.name), isDir: e.isDirectory() }))
    .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1))
}

export function readTextFile(file: string): { binary: boolean; content: string; size: number } {
  const st = fs.statSync(file)
  if (st.size > 5 * 1024 * 1024) return { binary: true, content: '', size: st.size }
  const buf = fs.readFileSync(file)
  const sample = buf.subarray(0, 8000)
  if (sample.includes(0)) return { binary: true, content: '', size: st.size }
  return { binary: false, content: buf.toString('utf8'), size: st.size }
}

export function writeTextFile(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content, 'utf8')
}

/** Resolve a user/agent supplied path and make sure it stays inside root. */
export function safeResolve(root: string, p: string): string {
  const abs = path.resolve(root, p)
  const rel = path.relative(root, abs)
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Path escapes the project folder: ${p}`)
  return abs
}

export function* walk(root: string, max = 20000): Generator<string> {
  let count = 0
  const stack = [root]
  while (stack.length) {
    const d = stack.pop()!
    let ents: fs.Dirent[] = []
    try { ents = fs.readdirSync(d, { withFileTypes: true }) } catch { continue }
    for (const e of ents) {
      if (IGNORED.has(e.name)) continue
      const full = path.join(d, e.name)
      if (e.isDirectory()) stack.push(full)
      else { yield full; if (++count >= max) return }
    }
  }
}

export function search(root: string, query: string, opts: { regex?: boolean; caseSensitive?: boolean } = {}, limit = 500): SearchHit[] {
  if (!query) return []
  let re: RegExp
  try { re = new RegExp(opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opts.caseSensitive ? '' : 'i') } catch { throw new Error('Invalid regular expression') }
  const hits: SearchHit[] = []
  for (const file of walk(root)) {
    let st; try { st = fs.statSync(file) } catch { continue }
    if (st.size > 1024 * 1024) continue
    let text: string; try { const buf = fs.readFileSync(file); if (buf.subarray(0, 4000).includes(0)) continue; text = buf.toString('utf8') } catch { continue }
    const lines = text.split(/\r?\n/)
    for (let i = 0; i < lines.length; i++) {
      if (re.test(lines[i])) { hits.push({ file, line: i + 1, text: lines[i].trim().slice(0, 200) }); if (hits.length >= limit) return hits }
    }
  }
  return hits
}

export function replaceAll(root: string, query: string, replacement: string, opts: { regex?: boolean; caseSensitive?: boolean } = {}): { files: number; replacements: number; changed: { path: string; before: string; after: string }[] } {
  const re = new RegExp(opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opts.caseSensitive ? 'g' : 'gi')
  let files = 0, replacements = 0
  const changed: { path: string; before: string; after: string }[] = []
  for (const file of walk(root)) {
    let before: string; try { const buf = fs.readFileSync(file); if (buf.subarray(0, 4000).includes(0) || buf.length > 1024 * 1024) continue; before = buf.toString('utf8') } catch { continue }
    let n = 0
    const after = before.replace(re, () => { n++; return replacement })
    if (n) { fs.writeFileSync(file, after); files++; replacements += n; changed.push({ path: file, before, after }) }
  }
  return { files, replacements, changed }
}

export function zipProject(root: string, out: string) {
  const zip = new AdmZip()
  const base = path.basename(root)
  for (const file of walk(root, 100000)) {
    const rel = path.relative(root, file)
    zip.addLocalFile(file, path.posix.join(base, path.dirname(rel).split(path.sep).join('/')))
  }
  zip.writeZip(out)
}

/** Relative paths of all files in a project (for Ctrl+P), skipping heavy/generated folders. */
export function listAllFiles(root: string, limit = 8000): string[] {
  const out: string[] = []; const skip = new Set(['node_modules', '.git', 'dist', 'dist-electron', 'release', '.next', '.cache', '__pycache__', '.venv', 'target'])
  const walk = (d: string, depth: number) => { if (out.length >= limit || depth > 10) return; let es: fs.Dirent[]; try { es = fs.readdirSync(d, { withFileTypes: true }) } catch { return }
    for (const e of es) { if (out.length >= limit) return; if (e.isSymbolicLink()) continue; const full = path.join(d, e.name); if (e.isDirectory()) { if (!skip.has(e.name)) walk(full, depth + 1) } else out.push(path.relative(root, full).replace(/\\/g, '/')) } }
  walk(root, 0); return out
}
