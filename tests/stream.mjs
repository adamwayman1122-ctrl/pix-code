// Streaming provider tests against local SSE servers that mimic the Anthropic and OpenAI wire formats.
import { build } from 'esbuild'
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-stream-')); const require = createRequire(import.meta.url)
const out = path.join(tmp, 'p.cjs'); await build({ entryPoints: ['src/main/ai/providers.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'silent' })
const P = require(out)
const sse = (res, evs, gap = 5) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); let i = 0; const t = setInterval(() => { if (i >= evs.length) { clearInterval(t); return res.end() } res.write('data: ' + (typeof evs[i] === 'string' ? evs[i] : JSON.stringify(evs[i])) + '\n\n'); i++ }, gap) }
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const j = JSON.parse(b || '{}')
    if (req.url.startsWith('/oa/')) return sse(res, [
      { choices: [{ delta: { content: 'Hel' } }] }, { choices: [{ delta: { content: 'lo' } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'write_file', arguments: '{"path":"a.' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'txt","content":"x"}' } }] } }] },
      { usage: { prompt_tokens: 11, completion_tokens: 7 }, choices: [] }, '[DONE]'])
    if (req.url.startsWith('/json/')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ choices: [{ message: { content: 'plain json ok' } }], usage: { prompt_tokens: 1, completion_tokens: 2 } })) }
    if (req.url.startsWith('/err/')) { res.statusCode = 401; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ error: { message: 'bad key' } })) }
    if (req.url.startsWith('/stall/')) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: {"choices":[{"delta":{"content":"a"}}]}\n\n'); return }  // never ends
    if (req.url.includes(':streamGenerateContent')) return sse(res, [
      { candidates: [{ content: { parts: [{ text: 'Gem' }] } }] }, { candidates: [{ content: { parts: [{ text: 'ini' }, { functionCall: { name: 'read_file', args: { path: 'a' } } }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 } }])
    if (req.url.startsWith('/api/chat')) { res.writeHead(200, { 'content-type': 'application/x-ndjson' }); res.write(JSON.stringify({ message: { content: 'Oll' } }) + '\n' + JSON.stringify({ message: { content: 'ama' }, done: false }).slice(0, 20)); setTimeout(() => res.end(JSON.stringify({ message: { content: 'ama' }, done: false }).slice(20) + '\n' + JSON.stringify({ message: { content: '' }, done: true, prompt_eval_count: 4, eval_count: 2 }) + '\n'), 30); return }
    res.statusCode = 404; res.end()
  })
})
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port
const cfg = path_ => ({ provider: 'custom', model: 'm', apiKey: 'k', ollamaUrl: '', openaiBaseUrl: '', customBaseUrl: `http://127.0.0.1:${port}/${path_}` })
const prog = []
const r = await P.complete(cfg('oa'), 'sys', [{ role: 'user', text: 'hi' }], [], undefined, p => prog.push(p))
assert.equal(r.text, 'Hello'); assert.equal(r.toolCalls.length, 1); assert.deepEqual(r.toolCalls[0], { id: 'c1', name: 'write_file', args: { path: 'a.txt', content: 'x' } })
assert.ok(prog.length >= 3 && prog.some(p => p.tool === 'write_file'), 'progress events emitted')
const r2 = await P.complete(cfg('json'), 's', [{ role: 'user', text: 'hi' }], []); assert.equal(r2.text, 'plain json ok')
await assert.rejects(P.complete(cfg('err'), 's', [{ role: 'user', text: 'hi' }], []), /401 bad key/)
// abort works while a stream is stalled
const ac = new AbortController(); setTimeout(() => ac.abort(), 300)
await assert.rejects(P.complete(cfg('stall'), 's', [{ role: 'user', text: 'hi' }], [], ac.signal))
// deltas are delivered incrementally
const deltas = []; await P.complete(cfg('oa'), 's', [{ role: 'user', text: 'hi' }], [], undefined, p => p.delta && deltas.push(p.delta)); assert.deepEqual(deltas, ['Hel', 'lo'])
// Gemini SSE
process.env.PIX_GEMINI_BASE = `http://127.0.0.1:${port}`
const g = await P.complete({ ...cfg('x'), provider: 'gemini' }, 's', [{ role: 'user', text: 'hi' }], []); assert.equal(g.text, 'Gemini'); assert.equal(g.toolCalls[0].name, 'read_file'); assert.deepEqual(g.usage, { inTokens: 5, outTokens: 3 })
// Ollama NDJSON (a line split across chunks)
const o = await P.complete({ ...cfg('x'), provider: 'ollama', ollamaUrl: `http://127.0.0.1:${port}` }, 's', [{ role: 'user', text: 'hi' }], []); assert.equal(o.text, 'Ollama'); assert.deepEqual(o.usage, { inTokens: 4, outTokens: 2 })
srv.close(); console.log('stream OK')
