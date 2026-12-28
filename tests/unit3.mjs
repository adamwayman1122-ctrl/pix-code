import { build } from 'esbuild'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-u3-')); const require = createRequire(import.meta.url)
fs.writeFileSync(path.join(tmp, 'electron-stub.cjs'), "module.exports={app:{getPath:()=>require('os').tmpdir()},safeStorage:{isEncryptionAvailable:()=>false},shell:{},dialog:{}}")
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
console.log('unit3 OK')
