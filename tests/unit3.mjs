import { build } from 'esbuild'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-u3-')); const require = createRequire(import.meta.url)
fs.writeFileSync(path.join(tmp, 'electron-stub.cjs'), "module.exports={app:{getPath:()=>require('os').tmpdir(),getVersion:()=>'0.2.5',getName:()=>'PIX CODE',isPackaged:true},safeStorage:{isEncryptionAvailable:()=>false},shell:{},dialog:{}}")
const load = async n => { const o = path.join(tmp, path.basename(n) + '.cjs'); await build({ entryPoints: [n], bundle: true, platform: 'node', format: 'cjs', outfile: o, logLevel: 'silent', alias: { electron: path.join(tmp, 'electron-stub.cjs') }, external: ['@homebridge/node-pty-prebuilt-multiarch'] }); return require(o) }
const sk = await load('src/shared/skills.ts'); const ag = await load('src/main/ai/agent.ts')
assert.equal(sk.expandSkill('hello'), null); assert.equal(sk.expandSkill('/nope x'), null)
const f = sk.expandSkill('/fix login crashes'); assert.ok(f.prompt.includes('login crashes') && f.skill.agent)
assert.ok(sk.expandSkill('/review').prompt.includes('Review'))
const bot = sk.findWizard('/bot'); assert.ok(bot && sk.findWizard(' /BOT ') && !sk.findWizard('/bot x') && !sk.findWizard('/nope'))
assert.deepEqual(sk.missingFields(bot, {}).length, 3); assert.equal(sk.missingFields(bot, { platform: 'Discord', server: 's', purpose: 'p' }).length, 0)
const bp = bot.build({ platform: 'Telegram', server: 'my shop', purpose: 'orders', features: 'Slash commands, Economy' }); assert.ok(bp.includes('Telegram bot') && bp.includes('my shop') && bp.includes('Economy') && bp.includes('.env.example'))
for (const w of sk.WIZARDS) { assert.ok(w.fields.length >= 3 && w.build({}).length > 50, w.cmd) }
const g = ag.globToRegex; assert.ok(g('src/**/*.ts').test('src/a/b/c.ts')); assert.ok(g('src/**/*.ts').test('src/c.ts')); assert.ok(g('*.json').test('package.json')); assert.ok(!g('*.json').test('a/package.json')); assert.ok(!g('*.ts').test('a.tsx'))
const names = ag.ALL_TOOLS.map(t => t.name); for (const n of ['find_files', 'read_file', 'edit_file']) assert.ok(names.includes(n))
// updater: version compare + release check against a local fake GitHub API
const up = await load('src/main/updater.ts')
assert.equal(up.cmpVersion('v0.2.6', '0.2.5'), 1); assert.equal(up.cmpVersion('0.2.5', '0.2.5'), 0); assert.equal(up.cmpVersion('0.10.0', '0.9.9'), 1); assert.equal(up.cmpVersion('0.2', '0.2.1'), -1); assert.equal(up.cmpVersion('1.0.0-beta', '1.0.0'), 0)
import http from 'node:http'
let mode = 'newer'
const api = http.createServer((req, res) => { if (mode === 'none') { res.statusCode = 404; return res.end('{}') } if (mode === 'err') { res.statusCode = 500; return res.end('x') }
  res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ tag_name: mode === 'newer' ? 'v0.3.0' : 'v0.2.5', html_url: 'https://example.test/rel', body: 'notes' })) })
await new Promise(r => api.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + api.address().port
let i = await up.checkLatest(base); assert.ok(i.newer && i.latest === '0.3.0' && i.url === 'https://example.test/rel' && i.current === '0.2.5')
mode = 'same'; i = await up.checkLatest(base); assert.ok(!i.newer)
mode = 'none'; i = await up.checkLatest(base); assert.ok(!i.newer && i.latest === null)
mode = 'err'; await assert.rejects(up.checkLatest(base), /500/)
api.close()
console.log('unit3 OK')
