// Unit tests for the PIX INTELLIGENCE modules (pure logic: router, calculator, web parsing/SSRF guard, attachments, docx).
import { build } from 'esbuild'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-unit2-')); const require = createRequire(import.meta.url)
const load = async name => { const out = path.join(tmp, path.basename(name) + '.cjs'); await build({ entryPoints: [name], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error', external: ['electron', 'pdf-parse'] }); return require(out) }
const router = await load('src/main/ai/router.ts'), calc = await load('src/main/ai/calc.ts'), web = await load('src/main/ai/webtools.ts'), att = await load('src/main/attachments.ts'), doc = await load('src/main/docgen.ts')

// ---- router
const S = { anthropic: 'claude-sonnet-5-6', openai: 'gpt-4o', gemini: 'gemini-2.5-pro', deepseek: 'deepseek-chat', grok: 'grok-4', ollama: 'llama3.1', custom: 'x' }
const simple = router.classifyTask('hi, what is the capital of France?', { images: false, video: false, agent: false, deep: false })
const hard = router.classifyTask('Refactor the whole architecture of this project and debug the race condition, then compare options. ' + 'x'.repeat(700), { images: false, video: false, agent: true, deep: true })
assert.equal(simple.complexity, 'simple'); assert.equal(hard.complexity, 'hard')
const all = ['anthropic', 'openai', 'gemini', 'deepseek']
const pSimple = router.pickModel(simple, all, 'balanced', S), pHard = router.pickModel(hard, all, 'quality', S)
assert.ok(router.CATALOG.find(m => m.model === pSimple.model).speed >= 9, 'simple tasks go to a fast/cheap model: ' + pSimple.model)
assert.ok(router.CATALOG.find(m => m.model === pHard.model).quality >= 9, 'hard tasks go to a top model: ' + pHard.model)
assert.equal(router.pickModel({ ...simple, needsVideo: true }, all, 'balanced', S).provider, 'gemini', 'video requires gemini')
assert.notEqual(router.pickModel({ ...simple, needsVision: true }, ['deepseek', 'openai'], 'cost', S).provider, 'deepseek', 'deepseek has no vision')
assert.equal(router.pickModel(simple, [], 'balanced', S), null)
assert.equal(router.estimateCost('ollama', 'llama3.1', 1e6, 1e6), 0)
assert.ok(Math.abs(router.estimateCost('anthropic', 'claude-sonnet-5-6', 1e6, 1e6) - 18) < 1e-9)
assert.equal(router.estimateCost('openai', 'unknown-model', 10, 10), null, 'unknown prices are reported as unknown, not guessed')

// ---- calculator
for (const [e, v] of [['2+3*4', 14], ['(2+3)*4', 20], ['2^10', 1024], ['2^3^2', 512], ['-2^2', -4], ['10%3', 1], ['sqrt(16)+abs(-3)', 7], ['5!', 120], ['50%', 0.5], ['max(1,5,3)', 5], ['pi*2', Math.PI * 2], ['1e3+1', 1001], ['2×3÷6', 1]]) assert.ok(Math.abs(calc.calculate(e) - v) < 1e-9, `${e} = ${calc.calculate(e)} expected ${v}`)
for (const bad of ['1/0', 'process.exit()', '2+', 'foo(1)', '1 2', 'require("fs")', '(1+2']) assert.throws(() => calc.calculate(bad), undefined, bad)

// ---- web helpers
assert.equal(web.htmlToText('<style>x{}</style><h1>Hi &amp; bye</h1><script>evil()</script><p>a</p><p>b</p>'), 'Hi & bye\na\nb')
const ddg = `<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa%3Fx%3D1&amp;rut=z">Example <b>A</b></a><a class="result__snippet" href="#">First &amp; best</a></div><div class="result"><a class="result__a" href="https://b.org/">B site</a><a class="result__snippet">Second</a></div>`
const r = web.parseDdg(ddg); assert.equal(r.length, 2); assert.equal(r[0].url, 'https://example.com/a?x=1'); assert.equal(r[0].title, 'Example A'); assert.equal(r[0].snippet, 'First & best')
for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.5', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) assert.equal(web.isPrivateIp(ip), true, ip)
for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) assert.equal(web.isPrivateIp(ip), false, ip)
for (const u of ['http://localhost:3000', 'http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'file:///etc/passwd', 'ftp://x.org', 'http://[::1]/', 'notaurl']) await assert.rejects(web.assertPublicUrl(u), undefined, u)
// local server is reachable only when explicitly allowed (used by the test itself)
const http = await import('node:http'); const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end('<html><body><h1>Local</h1><p>hello world</p></body></html>') }); await new Promise(r => srv.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${srv.address().port}/`
await assert.rejects(web.webFetch(url), /Private|blocked/i); const f = await web.webFetch(url, { allowLocal: true }); assert.equal(f.text, 'Local\nhello world'); srv.close()

// ---- docx roundtrip + office/zip/folder extraction
const docx = doc.createDocx('Report', ['# Intro', 'Hello & <world>', '- point one'])
const text = att.extractOffice(docx, 'docx'); assert.match(text, /Report/); assert.match(text, /Hello & <world>/); assert.match(text, /• point one/)
const AdmZip = require('adm-zip'); const z = new AdmZip(); z.addFile('src/a.js', Buffer.from('const a = 1')); z.addFile('node_modules/x/i.js', Buffer.from('skip')); z.addFile('img.png', Buffer.from([0, 1, 2]))
const zb = att.zipBundle(z.toBuffer()); assert.match(zb, /src\/a\.js/); assert.match(zb, /const a = 1/); assert.ok(!zb.includes('skip'))
const fdir = path.join(tmp, 'folder'); fs.mkdirSync(path.join(fdir, 'sub'), { recursive: true }); fs.writeFileSync(path.join(fdir, 'sub/n.txt'), 'note'); fs.writeFileSync(path.join(fdir, 'b.bin'), Buffer.from([0, 1]))
assert.match(att.folderBundle(fdir), /=== sub\/n\.txt ===\s+note/)
const x = await att.expandAttachments([
  { name: 'a.txt', mime: 'text/plain', data: Buffer.from('plain text').toString('base64'), size: 1 },
  { name: 'p.png', mime: 'image/png', data: 'AAAA', size: 1 },
  { name: 'r.docx', mime: 'application/octet-stream', data: docx.toString('base64'), size: 1 },
  { name: 'v.mp4', mime: 'video/mp4', data: 'AAAA', size: 1, frames: ['F1', 'F2'] },
  { name: 'v2.mp4', mime: 'video/mp4', data: 'AAAA', size: 1 },
  { name: 's.mp3', mime: 'audio/mpeg', data: 'AAAA', size: 1 },
  { name: 'z.exe', mime: 'application/x-msdownload', data: 'AAAA', size: 1 }], { provider: 'anthropic', openaiKey: '', openaiBase: '' })
assert.match(x.text, /plain text/); assert.match(x.text, /Report/); assert.equal(x.media.length, 3, 'image + 2 video frames'); assert.ok(x.notes.some(n => /v2\.mp4/.test(n)) && x.notes.some(n => /s\.mp3/.test(n)) && x.notes.some(n => /z\.exe/.test(n)), 'unsupported inputs are reported, not faked')
const g = await att.expandAttachments([{ name: 'v.mp4', mime: 'video/mp4', data: 'AAAA', size: 1 }, { name: 's.mp3', mime: 'audio/mpeg', data: 'BBBB', size: 1 }], { provider: 'gemini', openaiKey: '', openaiBase: '' }); assert.equal(g.media.length, 2, 'gemini receives video/audio natively')
console.log('unit2 OK')
