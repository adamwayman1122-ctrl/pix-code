import { build } from 'esbuild'
import fs from 'node:fs'
await build({ entryPoints: ['src/main/templates.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/tpl.cjs', logLevel: 'error' })
const { createRequire } = await import('node:module')
const t = createRequire(import.meta.url)('/tmp/tpl.cjs')
// re-run each template through createProject into a temp dir to capture its files
import os from 'node:os'; import path from 'node:path'
const out = {}
for (const info of t.listTemplates()) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-')); const dir = t.createProject(info.id, d, 'my-project')
  const files = {}; const walk = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const f = path.join(p, e.name); e.isDirectory() ? walk(f) : files[path.relative(dir, f).split(path.sep).join('/')] = fs.readFileSync(f, 'utf8') } }
  walk(dir); out[info.id] = { ...info, files }
}
fs.writeFileSync('web/templates.js', 'window.PIX_TEMPLATES = ' + JSON.stringify(out, null, 1) + '\n')
console.log(Object.keys(out).length, 'templates')
