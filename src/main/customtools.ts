import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fork } from 'node:child_process'

export interface CustomTool { id: string; name: string; description: string; icon: string; schema: any; code: string; status: 'pending' | 'approved'; created: number }
const file = () => path.join(app.getPath('userData'), 'customtools.json')
export function loadTools(): CustomTool[] { try { return JSON.parse(fs.readFileSync(file(), 'utf8')) } catch { return [] } }
const save = (t: CustomTool[]) => { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(t, null, 1)) }
export function proposeTool(t: { name: string; description: string; schema?: any; code: string; icon?: string }): CustomTool {
  const name = t.name.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40); if (!name) throw new Error('Tool needs a name')
  if (!/\breturn\b/.test(t.code)) throw new Error('Tool code must `return` a result')
  const all = loadTools().filter(x => x.name !== name)
  const tool: CustomTool = { id: crypto.randomUUID(), name, description: t.description.slice(0, 400), icon: t.icon || '🛠️', schema: t.schema || { type: 'object', properties: {} }, code: t.code, status: 'pending', created: Date.now() }
  save([...all, tool]); return tool
}
export const approveTool = (id: string) => save(loadTools().map(t => t.id === id ? { ...t, status: 'approved' } : t))
export const deleteTool = (id: string) => save(loadTools().filter(t => t.id !== id))

const RUNNER = `
const vm = require('vm')
process.on('message', ({ code, args }) => {
  try {
    const ctx = vm.createContext({ args, console: { log: () => {} }, Math, JSON, Date, Number, String, Array, Object, RegExp, Map, Set, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent }, { codeGeneration: { strings: false, wasm: false } })
    const out = new vm.Script('(function(args){' + code + '\\n})(args)').runInContext(ctx, { timeout: 3000 })
    process.send({ ok: true, value: typeof out === 'string' ? out : JSON.stringify(out, null, 2) })
  } catch (e) { process.send({ ok: false, error: String(e && e.message || e) }) }
  process.exit(0)
})`
/** Runs tool code in a separate process inside a restricted vm context (pure computation: no require, fs, network, process). Approval by the user is the real trust boundary. */
export function runToolCode(code: string, args: any, timeoutMs = 5000): Promise<string> {
  return new Promise((resolve, reject) => {
    const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'pixtool-')); const f = path.join(dir, 'runner.js'); fs.writeFileSync(f, RUNNER)
    const child = fork(f, [], { env: { ELECTRON_RUN_AS_NODE: '1' }, execPath: process.execPath, cwd: dir, silent: true })
    const t = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Tool timed out')) }, timeoutMs)
    child.on('message', (m: any) => { clearTimeout(t); fs.rmSync(dir, { recursive: true, force: true }); m.ok ? resolve(String(m.value ?? '').slice(0, 20000)) : reject(new Error(m.error)) })
    child.on('error', e => { clearTimeout(t); reject(e) }); child.on('exit', () => clearTimeout(t))
    child.send({ code, args: args || {} })
  })
}
