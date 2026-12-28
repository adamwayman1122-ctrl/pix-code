// Unit tests for the file-system layer (zip export, path safety, search/replace).
import { build } from 'esbuild'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-unit-'))
await build({ entryPoints: ['src/main/fsops.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(tmp, 'fsops.cjs'), logLevel: 'error' })
const require = createRequire(import.meta.url)
const f = require(path.join(tmp, 'fsops.cjs')); const AdmZip = require('adm-zip')

const p = path.join(tmp, 'proj'); fs.mkdirSync(path.join(p, 'src'), { recursive: true }); fs.mkdirSync(path.join(p, 'node_modules/x'), { recursive: true })
fs.writeFileSync(path.join(p, 'a.txt'), 'hello world'); fs.writeFileSync(path.join(p, 'src/b.js'), 'const hello = 1'); fs.writeFileSync(path.join(p, 'node_modules/x/i.js'), 'hello')
f.zipProject(p, path.join(tmp, 'o.zip'))
const names = new AdmZip(path.join(tmp, 'o.zip')).getEntries().map(e => e.entryName).sort()
assert.deepEqual(names, ['proj/a.txt', 'proj/src/b.js'], 'zip keeps structure and skips node_modules')
assert.throws(() => f.safeResolve(p, '../outside'), /escapes/); assert.throws(() => f.safeResolve(p, '/etc/passwd'), /escapes/)
assert.equal(f.safeResolve(p, 'src/b.js'), path.join(p, 'src/b.js'))
assert.equal(f.search(p, 'hello').length, 2, 'search skips node_modules')
const r = f.replaceAll(p, 'hello', 'bye'); assert.equal(r.replacements, 2); assert.equal(fs.readFileSync(path.join(p, 'a.txt'), 'utf8'), 'bye world')
assert.equal(f.readTextFile(path.join(p, 'a.txt')).binary, false)
fs.writeFileSync(path.join(p, 'bin.dat'), Buffer.from([1, 0, 2])); assert.equal(f.readTextFile(path.join(p, 'bin.dat')).binary, true)
console.log('unit OK')
