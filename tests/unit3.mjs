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
// git status parsing
const gp = await load('src/shared/gitparse.ts')
const g1 = gp.parseStatus('## main...origin/main [ahead 2, behind 1]\n M src/a.ts\nA  b.txt\n?? new file.md\nR  old.ts -> new.ts\nUU conflict.txt\n D gone.txt\nMM both.ts\n')
assert.equal(g1.branch, 'main'); assert.equal(g1.upstream, 'origin/main'); assert.equal(g1.ahead, 2); assert.equal(g1.behind, 1)
const by = Object.fromEntries(g1.files.map(f => [f.path, f])); assert.ok(by['src/a.ts'].unstaged && !by['src/a.ts'].staged); assert.ok(by['b.txt'].staged && !by['b.txt'].unstaged && by['b.txt'].label === 'added'); assert.ok(by['new file.md'].untracked && by['new file.md'].label === 'new'); assert.ok(by['new.ts'].staged); assert.equal(by['conflict.txt'].label, 'conflict'); assert.equal(by['gone.txt'].label, 'deleted'); assert.ok(by['both.ts'].staged && by['both.ts'].unstaged)
assert.equal(gp.parseStatus('## No commits yet on main\n?? a\n').branch, 'main'); assert.equal(gp.parseStatus('## feature/x\n').branch, 'feature/x')
// real git repo: the per-file operations used by the Git panel
{
  const gm = await load('src/main/git.ts'); const { execFileSync } = await import('node:child_process'); const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-git-'))
  const sh = (...a) => execFileSync('git', a, { cwd: repo }).toString()
  await gm.gitOp(repo, 'init'); sh('config', 'user.email', 't@e.test'); sh('config', 'user.name', 'T'); sh('config', 'commit.gpgsign', 'false')
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n'); fs.writeFileSync(path.join(repo, '-weird.txt'), 'x')
  let st = gp.parseStatus((await gm.gitOp(repo, 'files')).out); assert.ok(st.files.every(f => f.untracked))
  assert.ok((await gm.gitOp(repo, 'stage', '-weird.txt')).ok, 'dash-leading filename is safe'); assert.ok((await gm.gitOp(repo, 'unstage', '-weird.txt')).ok, 'unstage before first commit')
  await gm.gitOp(repo, 'stage', 'a.txt'); assert.ok(gp.parseStatus((await gm.gitOp(repo, 'files')).out).files.find(f => f.path === 'a.txt').staged)
  assert.ok((await gm.gitOp(repo, 'commit-staged', 'first')).ok); assert.equal(sh('log', '--format=%s').trim(), 'first')
  fs.writeFileSync(path.join(repo, 'a.txt'), 'two\n'); assert.equal((await gm.gitOp(repo, 'show-head', 'a.txt')).out, 'one')
  assert.ok((await gm.gitOp(repo, 'work-diff')).out.includes('+two'))
  assert.ok((await gm.gitOp(repo, 'discard', 'a.txt')).ok); assert.equal(fs.readFileSync(path.join(repo, 'a.txt'), 'utf8'), 'one\n', 'discard restores the committed version')
  assert.ok((await gm.gitOp(repo, 'clean-file', '-weird.txt')).ok); assert.ok(!fs.existsSync(path.join(repo, '-weird.txt')))
}
const ut = await load('src/main/ai/util.ts'); assert.equal(ut.stripFences('```ts\nconst a = 1\n```'), 'const a = 1'); assert.equal(ut.stripFences('\nconst a = 1  \n'), 'const a = 1'); assert.equal(ut.stripFences('x ```y``` z'), 'x ```y``` z')
// MCP client against a fake stdio server
{
  const mc = await load('src/main/mcp.ts'); const fake = path.resolve('tests/fake-mcp.mjs')
  const cfg = [{ id: 's1', name: 'My Server!', command: process.execPath, args: [fake], enabled: true }, { id: 's2', name: 'off', command: process.execPath, args: [fake], enabled: false }, { id: 's3', name: 'broken', command: 'definitely-not-a-command-xyz', args: [], enabled: true }]
  const mgr = new mc.McpManager(() => cfg, id => id === 's1' ? { FAKE_VAR: 'hello' } : {})
  const defs = await mgr.defs(); const names = defs.map(d => d.name).sort()
  assert.deepEqual(names, ['mcp__My_Server___add', 'mcp__My_Server___fail', 'mcp__My_Server___sampling']); assert.ok(defs[0].description.includes('[MCP: My Server!]'))
  assert.ok(mgr.errors.get('s3') && /Cannot start/.test(mgr.errors.get('s3')), 'broken server reported, not fatal')
  assert.equal(mgr.serverOf('mcp__My_Server___add').id, 's1'); assert.equal((await mgr.call('mcp__My_Server___add', { a: 2, b: 40 })).text, '42')
  const f = await mgr.call('mcp__My_Server___fail', {}); assert.ok(f.isError && f.text === 'boom')
  assert.equal((await mgr.call('mcp__My_Server___sampling', {})).text, 'env=hello', 'env passed; server->client requests declined without hanging')
  await assert.rejects(mgr.call('mcp__nope__x', {}), /Unknown MCP tool/)
  const t = await mgr.test(cfg[0]); assert.equal(t.length, 3); mgr.stopAll()
}
// run detection
{
  const rn = await load('src/main/runner.ts'); const mk = (files) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-run-')); for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c) } return d }
  let r = rn.detectRun(mk({ 'package.json': JSON.stringify({ scripts: { dev: 'vite' }, devDependencies: { vite: '5' } }) })); assert.deepEqual(r.commands, ['npm install', 'npm run dev']); assert.ok(r.expectsUrl)
  r = rn.detectRun(mk({ 'package.json': JSON.stringify({ scripts: { start: 'node a' } }), 'package-lock.json': '{}', 'node_modules/x': '' })); assert.deepEqual(r.commands, ['npm start'])
  r = rn.detectRun(mk({ 'package.json': JSON.stringify({ dependencies: { 'discord.js': '14' } }), 'index.js': '' })); assert.equal(r.kind, 'node-file'); assert.equal(r.commands.at(-1), 'node index.js'); assert.ok(!r.expectsUrl)
  r = rn.detectRun(mk({ 'main.py': '', 'requirements.txt': 'flask\n' })); assert.equal(r.kind, 'python'); assert.ok(r.commands[0].includes('pip install') && r.expectsUrl)
  r = rn.detectRun(mk({ 'index.html': '<h1>x</h1>' })); assert.equal(r.kind, 'static'); assert.deepEqual(r.commands, [])
  assert.equal(rn.detectRun(mk({ 'readme.txt': 'x' })).kind, 'unknown'); assert.equal(rn.detectRun(mk({ 'package.json': '{bad' })).kind, 'unknown')
  assert.equal(rn.findLocalUrl('  \x1b[32m➜\x1b[0m  Local:   http://localhost:5173/\n'), 'http://localhost:5173/'); assert.equal(rn.findLocalUrl('listening on http://0.0.0.0:3000'), 'http://localhost:3000'); assert.equal(rn.findLocalUrl('see https://example.com'), null)
}
// Netlify publishing against a fake API
{
  const dp = await load('src/main/deploy.ts'); const AdmZip = require('adm-zip')
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-dep-')); const w = (f, c) => { fs.mkdirSync(path.dirname(path.join(proj, f)), { recursive: true }); fs.writeFileSync(path.join(proj, f), c) }
  w('index.html', '<h1>hi</h1>'); w('css/a.css', 'x'); w('.env', 'SECRET=1'); w('node_modules/m/i.js', 'x'); w('.git/config', 'x'); w('private.key', 'k')
  let plan = dp.planDeploy(proj); assert.deepEqual(plan.files.sort(), ['css/a.css', 'index.html']); assert.ok(plan.excluded.includes('.env') && plan.excluded.includes('private.key') && plan.excluded.includes('node_modules/'))
  w('dist/index.html', 'built'); plan = dp.planDeploy(proj); assert.equal(plan.rel, 'dist'); assert.deepEqual(plan.files, ['index.html'])
  assert.throws(() => dp.planDeploy(fs.mkdtempSync(path.join(os.tmpdir(), 'pix-dep-'))), /no index.html/)
  const hits = []; const nf = http.createServer((req, res) => { const ch = []; req.on('data', d => ch.push(d)); req.on('end', () => { hits.push({ url: req.url, auth: req.headers.authorization, type: req.headers['content-type'], body: Buffer.concat(ch) }); res.setHeader('content-type', 'application/json')
    if (req.headers.authorization !== 'Bearer tok') { res.statusCode = 401; return res.end('{}') } if (req.url.includes('gone')) { res.statusCode = 404; return res.end('{}') }
    res.end(JSON.stringify({ id: 'site-1', ssl_url: 'https://x.netlify.app', admin_url: 'https://app.netlify.com/sites/x' })) }) })
  await new Promise(r => nf.listen(0, '127.0.0.1', r)); const nb = 'http://127.0.0.1:' + nf.address().port
  const r1 = await dp.deployNetlify(plan, 'tok', undefined, nb); assert.ok(r1.created && r1.siteId === 'site-1' && r1.url === 'https://x.netlify.app'); assert.equal(hits[0].url, '/api/v1/sites'); assert.equal(hits[0].type, 'application/zip')
  assert.deepEqual(new AdmZip(hits[0].body).getEntries().map(e => e.entryName), ['index.html'])
  const r2 = await dp.deployNetlify(plan, 'tok', 'site-1', nb); assert.ok(!r2.created); assert.equal(hits[1].url, '/api/v1/sites/site-1/deploys')
  await assert.rejects(dp.deployNetlify(plan, 'bad', undefined, nb), /401/); await assert.rejects(dp.deployNetlify(plan, 'tok', 'gone', nb), /no longer exists/); await assert.rejects(dp.deployNetlify(plan, '', undefined, nb), /token/)
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-ud-')); dp.setSite(ud, '/p', 's9'); assert.equal(dp.getSite(ud, '/p'), 's9'); dp.setSite(ud, '/p', null); assert.equal(dp.getSite(ud, '/p'), undefined); nf.close()
}
const fz = await load('src/shared/fuzzy.ts'); const fl = ['src/renderer/App.tsx', 'src/main/main.ts', 'README.md', 'src/main/ai/agent.ts', 'docs/app.md']
assert.equal(fz.fuzzyFilter(fl, 'apptsx', x => x)[0], 'src/renderer/App.tsx'); assert.equal(fz.fuzzyFilter(fl, 'agent', x => x)[0], 'src/main/ai/agent.ts'); assert.equal(fz.fuzzyFilter(fl, 'rdm', x => x)[0], 'README.md'); assert.deepEqual(fz.fuzzyFilter(fl, 'zzz', x => x), []); assert.equal(fz.fuzzyFilter(fl, '', x => x).length, 5); assert.equal(fz.fuzzyScore('xyz', 'abc'), -1)
// image providers (fake Gemini + Stability servers)
{
  const im = await load('src/main/ai/images.ts'); const seen = []
  const isrv = http.createServer((req, res) => { const ch = []; req.on('data', d => ch.push(d)); req.on('end', () => { const body = Buffer.concat(ch); seen.push({ url: req.url, h: req.headers, body }); res.setHeader('content-type', 'application/json')
    if (req.url.includes('generateContent')) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'here' }, { inlineData: { mimeType: 'image/png', data: 'R0VNSU5J' } }] } }] }))
    if (req.url.includes('generate/core')) return res.end(JSON.stringify({ image: 'U1RBQklMSVRZ', finish_reason: 'SUCCESS' })); res.statusCode = 404; res.end('{}') }) })
  await new Promise(r => isrv.listen(0, '127.0.0.1', r)); const ib2 = 'http://127.0.0.1:' + isrv.address().port; process.env.PIX_GEMINI_BASE = ib2; process.env.PIX_STABILITY_BASE = ib2
  const keys = { openai: '', gemini: 'gk', stability: 'sk' }
  assert.equal((await im.generateImageWith('gemini', keys, { prompt: 'a cat', openaiBase: '' })).b64, 'R0VNSU5J'); assert.equal(seen[0].h['x-goog-api-key'], 'gk'); assert.ok(JSON.parse(seen[0].body).contents[0].parts[0].text === 'a cat')
  assert.equal((await im.generateImageWith('stability', keys, { prompt: 'a dog', size: '1792x1024', openaiBase: '' })).b64, 'U1RBQklMSVRZ'); assert.equal(seen[1].h.authorization, 'Bearer sk'); const mp = seen[1].body.toString(); assert.ok(mp.includes('a dog') && mp.includes('16:9'), 'aspect ratio derived from size')
  await assert.rejects(im.generateImageWith('openai', keys, { prompt: 'x', openaiBase: ib2 }), /No OpenAI API key/); isrv.close()
}
const pf = await load('src/shared/profiles.ts'); assert.ok(/never build cheats/i.test(pf.PROFILES.game.prompt) && /Roblox/.test(pf.PROFILES.game.prompt) && /never write cheats/i.test(pf.PROFILES.fivem.prompt)); assert.ok(/do not create cheats/i.test(pf.BASE_PROMPT('/p', 'en')))
// usage summary + budget math
const st = await load('src/main/store.ts'); const now = new Date(2026, 5, 15, 12).getTime(); const D = 86400000
const rows = [{ ts: now, provider: 'openai', model: 'gpt-4o', inT: 1000, outT: 500, cost: 0.02 }, { ts: now - D, provider: 'openai', model: 'gpt-4o', inT: 10, outT: 10, cost: 0.01 }, { ts: now - 3 * D, provider: 'x', model: 'unk', inT: 5, outT: 5, cost: null }, { ts: now - 90 * D, provider: 'old', model: 'old', inT: 1, outT: 1, cost: 5 }]
const sum = st.summarizeUsage(rows, now); assert.equal(sum.days.length, 30); assert.ok(Math.abs(sum.monthCost - 0.03) < 1e-9, 'month cost ' + sum.monthCost); assert.equal(sum.unpriced, 1); assert.equal(sum.days.at(-1).cost, 0.02); assert.ok(!sum.byModel.some(m => m.model === 'old'), 'rows older than 30 days excluded'); assert.equal(sum.byModel[0].model, 'gpt-4o')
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
// OAuth sign-in against a local fake identity provider (real PKCE + state checks, no network)
const au = await load('src/main/auth.ts'); const crypto = await import('node:crypto')
let challenge = '', tokenBody = null, scenario = 'ok'
const idp = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
  res.setHeader('content-type', 'application/json')
  if (req.url === '/token') { tokenBody = new URLSearchParams(b); const okPkce = crypto.createHash('sha256').update(tokenBody.get('code_verifier')).digest('base64url') === challenge; if (!okPkce || tokenBody.get('code') !== 'CODE1') { res.statusCode = 400; return res.end(JSON.stringify({ error: 'invalid_grant' })) } return res.end(JSON.stringify({ access_token: 'SECRET_TOKEN' })) }
  if (req.url === '/user') return res.end(JSON.stringify({ sub: 'u1', name: 'Test User', email: 't@example.test', picture: `http://127.0.0.1:${idp.address().port}/pic.png` }))
  if (req.url === '/pic.png') { res.setHeader('content-type', 'image/png'); return res.end(Buffer.from([137, 80, 78, 71])) }
  res.statusCode = 404; res.end() }) })
await new Promise(r => idp.listen(0, '127.0.0.1', r)); const ib = 'http://127.0.0.1:' + idp.address().port
const eps = { auth: ib + '/authorize', token: ib + '/token', user: ib + '/user', scope: 'openid', needsSecret: false }
const browser = (mode) => u => { const x = new URL(u); challenge = x.searchParams.get('code_challenge'); assert.equal(x.searchParams.get('code_challenge_method'), 'S256'); assert.equal(x.searchParams.get('response_type'), 'code')
  const cb = new URL(x.searchParams.get('redirect_uri')); if (mode === 'ok') { cb.searchParams.set('code', 'CODE1'); cb.searchParams.set('state', x.searchParams.get('state')) } else if (mode === 'badstate') { cb.searchParams.set('code', 'CODE1'); cb.searchParams.set('state', 'evil') } else { cb.searchParams.set('error', 'access_denied'); cb.searchParams.set('state', x.searchParams.get('state')) }
  setTimeout(() => fetch(cb).catch(() => {}), 20) }
au.signOut(); assert.equal(au.getAccount(), null)
const acc = await au.signIn('google', { clientId: 'cid', endpoints: eps, openUrl: browser('ok') })
assert.equal(acc.firstName, 'Test'); assert.equal(acc.lastName, 'User'); assert.equal(acc.name, 'Test User'); assert.equal(acc.email, 't@example.test'); assert.ok(acc.avatar.startsWith('data:image/png;base64,'))
assert.equal(au.getAccount().id, 'u1'); assert.ok(!fs.readFileSync(path.join(os.tmpdir(), 'account.json'), 'utf8').includes('SECRET_TOKEN'), 'access token must never be stored')
await assert.rejects(au.signIn('google', { clientId: 'cid', endpoints: eps, openUrl: browser('badstate') }), /state mismatch/)
await assert.rejects(au.signIn('google', { clientId: 'cid', endpoints: eps, openUrl: browser('deny') }), /cancelled/)
await assert.rejects(au.signIn('google', { clientId: '', endpoints: eps }), /client ID/)
await assert.rejects(au.signIn('google', { clientId: 'c', endpoints: { ...eps, needsSecret: true } }), /client secret/)
await assert.rejects(au.signIn('google', { clientId: 'c', endpoints: eps, openUrl: () => {}, timeoutMs: 200 }), /timed out/)
assert.deepEqual(au.splitName('  Jane Q  Doe '), { first: 'Jane', last: 'Q Doe' }); assert.deepEqual(au.splitName('Madonna'), { first: 'Madonna', last: '' }); assert.deepEqual(au.splitName(''), { first: '', last: '' })
const ren = au.setName(' Dana ', ' Levi '); assert.equal(ren.name, 'Dana Levi'); assert.equal(au.getAccount().firstName, 'Dana'); assert.throws(() => au.setName('  ', 'x'), /First name/)
au.signOut(); assert.equal(au.getAccount(), null); assert.equal(au.setName('a', 'b'), null); idp.close()
console.log('unit3 OK')
