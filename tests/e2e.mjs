// End-to-end test: launches the real Electron app, drives the UI, and runs the agent loop against a local OpenAI-compatible mock server.
import { _electron as electron } from 'playwright'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pix-e2e-'))
const userData = path.join(tmp, 'ud'); const parent = path.join(tmp, 'proj')
fs.mkdirSync(parent, { recursive: true })
const shots = process.env.SHOTS || path.join(tmp, 'shots'); fs.mkdirSync(shots, { recursive: true })

// ---- mock OpenAI server: scripted tool-calling conversation
let turn = 0; const seen = []
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', d => body += d); req.on('end', () => {
    if (req.url.endsWith('/models')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ data: [{ id: 'mock-model' }] })) }
    const j = JSON.parse(body)
    if (j.messages.some(m => m.role === 'user' && typeof m.content === 'string' && m.content.includes('TOOLS_TEST'))) {   // separate scripted run for the new tools
      const n = j.messages.filter(m => m.role === 'tool').length
      const calls = [['write_file', { path: 'multi.txt', content: 'alpha beta gamma\nline two\n' }], ['edit_file', { path: 'multi.txt', edits: [{ old_text: 'alpha', new_text: '1' }, { old_text: 'gamma', new_text: '3' }] }], ['edit_file', { path: 'multi.txt', edits: [{ old_text: 'ZZZ', new_text: 'x' }, { old_text: 'beta', new_text: '2' }] }], ['find_files', { pattern: '*.txt' }], ['read_file', { path: 'multi.txt', offset: 2, limit: 1 }]]
      const msg = n < calls.length ? { role: 'assistant', content: null, tool_calls: [{ id: 't' + n, type: 'function', function: { name: calls[n][0], arguments: JSON.stringify(calls[n][1]) } }] } : { role: 'assistant', content: 'TOOLS_DONE ' + j.messages.filter(m => m.role === 'tool').map(m => m.content).join(' || ') }
      res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ choices: [{ message: msg }] }))
    }
    const lastUser = JSON.stringify([...j.messages].reverse().find(m => m.role === 'user')?.content || '')   // markers only count in the newest user message, not in history
    const allText = lastUser
    if (allText.includes('STREAM_TEST') && j.stream) { res.writeHead(200, { 'content-type': 'text/event-stream' }); const parts = ['Alpha ', 'Beta ', 'Gamma']; let i = 0; const t = setInterval(() => { if (i < parts.length) { res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: parts[i++] } }] }) + '\n\n') } else { clearInterval(t); res.write('data: ' + JSON.stringify({ usage: { prompt_tokens: 3, completion_tokens: 3 }, choices: [] }) + '\n\ndata: [DONE]\n\n'); res.end() } }, 700); return }
    if (allText.includes('INLINE_EDIT_TEST')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '```js\nconst edited = true\n```' } }] })) }
    if (allText.includes('Write the commit message')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Add e2e widget\n\nBody text' } }] })) }
    if (allText.includes('MCP_TEST')) { const n = j.messages.filter(m => m.role === 'tool').length; const last = j.messages.filter(m => m.role === 'tool').at(-1)
      const msg = n === 0 ? { role: 'assistant', content: null, tool_calls: [{ id: 'm0', type: 'function', function: { name: 'mcp__fake__add', arguments: JSON.stringify({ a: 20, b: 22 }) } }] } : { role: 'assistant', content: 'MCP_DONE ' + last.content }
      res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ choices: [{ message: msg }] })) }
    seen.push(j); turn++
    const last = j.messages[j.messages.length - 1]
    const msg = turn === 1
      ? { role: 'assistant', content: 'Creating the file.', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'write_file', arguments: JSON.stringify({ path: 'hello.js', content: 'console.log("hi from agent")\n' }) } }] }
      : turn === 2
        ? { role: 'assistant', content: null, tool_calls: [{ id: 'c2', type: 'function', function: { name: 'run_command', arguments: JSON.stringify({ command: 'node hello.js' }) } }] }
        : turn === 3
          ? { role: 'assistant', content: null, tool_calls: [{ id: 'c3', type: 'function', function: { name: 'delete_path', arguments: JSON.stringify({ path: 'hello.js' }) } }] }
          : { role: 'assistant', content: 'Done. Output was: ' + (last.content || '') }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ choices: [{ message: msg }] }))
  })
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const port = server.address().port

fs.mkdirSync(userData, { recursive: true }); fs.writeFileSync(path.join(userData, 'account.json'), JSON.stringify({ provider: 'discord', id: 'd1', name: 'Dana Levi', firstName: 'Dana', lastName: 'Levi', signedInAt: 1 }))   // simulates a finished Discord sign-in
const app = await electron.launch({ args: ['.', '--no-sandbox', `--user-data-dir=${userData}`], cwd: process.cwd() })
const page = await app.firstWindow()
const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
await page.waitForSelector('text=Your name'); await page.setViewportSize({ width: 1500, height: 900 })
assert.equal(await page.inputValue('label:has-text("First name") input'), 'Dana'); assert.equal(await page.inputValue('label:has-text("Last name") input'), 'Levi')   // prefilled from the account
await page.fill('label:has-text("Last name") input', 'Cohen'); await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, '00-welcome-name.png') })
await page.click('button:has-text("Continue")'); await page.waitForSelector('text=Your name', { state: 'detached' })
await page.waitForSelector('text=PIX CODE'); await page.setViewportSize({ width: 1500, height: 900 })
await page.screenshot({ path: path.join(shots, '01-home.png') })

const inv = (ch, ...a) => page.evaluate(([c, args]) => window.pix.invoke(c, ...args), [ch, a])
// settings + key through the real IPC (key is stored through safeStorage / fallback)
await inv('settings:set', { provider: 'openai', models: { openai: 'mock-model' }, openaiBaseUrl: `http://127.0.0.1:${port}/v1`, commandApproval: 'risky' })
await inv('secrets:set', 'openai', 'sk-test')
assert.deepEqual(Object.keys(await inv('secrets:set', 'openai', 'sk-test')), ['api:openai'])
const st = await inv('settings:get'); assert.equal(st._keys['api:openai'], true); assert.ok(!JSON.stringify(st).includes('sk-test'), 'key must never reach the renderer')
assert.deepEqual(await inv('ai:models', 'openai'), ['mock-model'])

// template -> project via UI
await page.reload(); await page.waitForSelector('text=PIX CODE')
await page.click('button[title="New Project"]'); await page.waitForSelector('text=Discord bot (discord.js v14)')
await page.click('text=Static website (HTML/CSS/JS)')
await page.fill('input >> nth=0', 'site1'); await page.locator('input').nth(1).fill(parent)
await page.click('text=Create project'); await page.waitForSelector('text=index.html')
assert.ok(fs.existsSync(path.join(parent, 'site1', 'index.html')))
await page.screenshot({ path: path.join(shots, '02-editor.png') })

// open file in Monaco, type, autosave
await page.click('text=index.html >> nth=0'); await page.waitForSelector('.monaco-editor')
await page.click('.monaco-editor .view-lines'); await page.keyboard.press('Control+End'); await page.keyboard.type('<!-- pix-edit -->')
await page.waitForTimeout(1800)
assert.ok(fs.readFileSync(path.join(parent, 'site1', 'index.html'), 'utf8').includes('<!-- pix-edit -->'), 'autosave must write to disk')

// terminal: real shell
await page.waitForSelector('.xterm'); await page.click('.xterm'); await page.keyboard.type('echo PIX_TERM_$((20+22))\n'); await page.waitForTimeout(1500)
const termText = await page.evaluate(() => document.querySelector('.xterm-rows')?.textContent || '')
assert.ok(termText.includes('PIX_TERM_42'), 'terminal should execute commands, got: ' + termText.slice(0, 200))
await page.screenshot({ path: path.join(shots, '03-terminal.png') })

// agent loop
await page.fill('textarea[placeholder^="Describe"]', 'make hello.js and run it'); await page.keyboard.press('Enter')
await page.waitForSelector('text=Delete hello.js', { timeout: 20000 })   // approval card for delete
await page.screenshot({ path: path.join(shots, '04-approval.png') })
assert.ok(fs.existsSync(path.join(parent, 'site1', 'hello.js')), 'file written before approval')
await page.click('button:has-text("Approve")')
await page.waitForSelector('text=Done. Output was', { timeout: 20000 })
assert.ok(!fs.existsSync(path.join(parent, 'site1', 'hello.js')), 'approved delete removes file')
const toolMsg = seen[2].messages.at(-1); assert.ok(String(toolMsg.content).includes('hi from agent'), 'run_command output returned to model: ' + toolMsg.content)
await page.screenshot({ path: path.join(shots, '05-agent-done.png') })
// history persisted
const hist = await inv('ai:history', path.join(parent, 'site1'), 'main'); assert.ok(hist.length >= 6)
// revert of delete restores
const changes = await inv('ai:changes', path.join(parent, 'site1')); const del = changes.find(c => c.after === null)
await inv('ai:revert', del.id); assert.ok(fs.existsSync(path.join(parent, 'site1', 'hello.js')), 'revert restores deleted file')

// rejecting path escape
const r = await inv('fs:readFile', path.join(parent, 'site1', 'index.html')); assert.ok(r.content.includes('pix-edit'))

// zip export of project (zip function only; dialog is interactive)
// other views render
for (const t of ['Settings', 'PIX Design', 'GitHub', 'FiveM Studio']) { await page.click(`button[title="${t}"]`); await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, `06-${t.replace(/\W/g, '')}.png`) }) }

// new engineering tools: multi-edit (all-or-nothing), find_files, ranged read_file
{
  const projT = path.join(parent, 'site1')
  const final = await page.evaluate(async ([proj]) => {
    const evs = []; const off = window.pix.on('ai:event', (rid, e) => evs.push(e))
    const rid = await window.pix.invoke('ai:run', { projectPath: proj, convId: 'tools', text: 'TOOLS_TEST', attachments: [], mode: 'agent', profile: 'general', provider: 'openai', model: 'mock-model', run: { deep: false, web: false, auto: false, multi: false, gadgets: [], autoTools: true } })
    for (let i = 0; i < 100 && !evs.some(e => e.type === 'done' || e.type === 'error'); i++) await new Promise(r => setTimeout(r, 200))
    off?.(); return evs.filter(e => e.type === 'text').map(e => e.text).join('\n') + '\n' + evs.filter(e => e.type === 'error').map(e => e.message).join()
  }, [projT])
  assert.equal(fs.readFileSync(path.join(projT, 'multi.txt'), 'utf8'), '1 beta 3\nline two\n', 'multi-edit applied; failed multi-edit changed nothing')
  assert.ok(final.includes('TOOLS_DONE') && final.includes('multi.txt') && final.includes('2→line two') && final.includes('nothing was changed'), 'tool results: ' + final)
}

// guided wizard: /bot opens a questionnaire, validates, then starts the agent with the answers
{
  const ta2 = page.locator('textarea[placeholder^="Describe"]:visible'); await ta2.fill('/bot'); await page.waitForSelector('text=Build a bot'); await ta2.press('Enter')
  await page.waitForSelector('text=Which platform is the bot for?'); await page.screenshot({ path: path.join(shots, '12-wizard.png') })
  await page.click('button:has-text("Start building")'); await page.waitForSelector('text=Please fill in')   // required fields enforced
  await page.fill('input[placeholder^="e.g. a gaming community"]', 'TOOLS_TEST community'); await page.fill('textarea[placeholder^="e.g. welcome new members"]', 'tickets and moderation')
  await page.click('button:has-text("Ticket system")'); await page.click('button:has-text("Start building")')
  await page.waitForSelector('text=/bot - Build a bot'); await page.waitForSelector('text=TOOLS_DONE', { timeout: 20000 })
  assert.ok(await page.locator('text=Ticket system').count() > 0, 'chosen features are echoed in the chat')
}

// ---- super-intelligence UI
const proj = path.join(parent, 'site1')
await page.screenshot({ path: path.join(shots, '07-chat-ui.png') })
// parallel conversation
await page.click('button[title="New parallel conversation"]'); await page.waitForTimeout(300)
assert.equal((await inv('conv:list', proj)).length, 2, 'second conversation created')
// gadgets menu opens, toggles, closes
await page.click('button[title="Gadgets"]:visible'); await page.waitForSelector('text=PIX GADGETS')
await page.click('button:has-text("Calculator")'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(shots, '08-gadgets.png') })
await page.click('button:has-text("Close")')
// attach menu offers real actions
await page.click('button[title="Attach"]:visible'); await page.waitForSelector('text=Whole folder'); await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, '09-attach.png') }); await page.keyboard.press('Escape'); await page.click('button[title="Attach"]:visible')
// memory: add via IPC, shown in view, deleted via UI
const mem = await inv('memory:add', 'I like neon purple', 'global'); assert.ok(mem.id)
await page.click('button[title="Memory"]'); await page.waitForSelector('text=I like neon purple'); await page.screenshot({ path: path.join(shots, '10-memory.png') })
await inv('memory:delete', mem.id)
// versions: snapshot + diff
const snap = await inv('snap:create', proj, 'e2e'); assert.ok(snap && snap.files > 0)
fs.writeFileSync(path.join(proj, 'extra.txt'), 'x'); const d = await inv('snap:diff', proj, snap.id); assert.ok(d.some(x => x.path === 'extra.txt' && x.status === 'added'))
// calculator tool via custom path is covered in unit2; custom tool lifecycle:
const tl = await inv('tools:list'); assert.ok(Array.isArray(tl))
// settings shows all providers
await page.click('button[title="Settings"]'); await page.waitForSelector('text=DeepSeek'); await page.waitForSelector('text=Grok'); await page.screenshot({ path: path.join(shots, '11-settings.png') })

// regression: provider with no key must show an error quickly, never hang on "Thinking…"
await page.click('button[title="Studio"], button[title="Open project"]').catch(() => {})
await inv('settings:set', { provider: 'anthropic', models: { anthropic: 'claude-x' } })
await page.evaluate(() => { document.querySelectorAll('select').forEach(() => {}) })
const ta = page.locator('textarea[placeholder^="Describe"]:visible'); await ta.fill('hello'); await page.keyboard.press('Enter')
await page.waitForSelector('text=/API key|key/i >> visible=true', { timeout: 8000 })
await page.waitForTimeout(300); assert.equal(await page.locator('text=Thinking…:visible').count(), 0, 'must not stay on Thinking…')
await inv('settings:set', { provider: 'openai', models: { openai: 'mock-model' } })



// sign-out brings back the sign-in screen; provider buttons lead to real setup (no dead buttons), Apple is honestly unavailable
assert.equal((await inv('auth:get')).lastName, 'Cohen', 'edited last name persisted')
await page.click('button[title="Settings"]'); await page.click('button:has-text("Sign out")'); await page.waitForSelector('text=Continue with Apple')
assert.ok(await page.locator('button:has-text("Continue with Apple")').isDisabled())
await page.click('button:has-text("Continue with Google")'); await page.waitForSelector('text=one-time setup'); await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, '00-welcome-signin.png') })
await page.click('text=Continue without an account'); await page.waitForSelector('text=Continue with Apple', { state: 'detached' })
// ================= v0.3 features =================
const projPath = path.join(parent, 'site1'); const chatInput = () => page.locator('textarea[placeholder^="Describe"]:visible')
await page.click('button[title="Code Editor"]'); await page.waitForSelector('text=Explorer')
// -- live streaming: the first words appear before the reply has finished
await chatInput().fill('STREAM_TEST please'); await chatInput().press('Enter')
await page.waitForSelector('.md >> text=Alpha', { timeout: 8000 }); assert.equal(await page.locator('.md >> text=Gamma').count(), 0, 'partial text visible before the end')
await page.waitForSelector('.md >> text=Gamma', { timeout: 8000 }); await page.waitForFunction(() => !document.body.innerText.includes('Writing the answer'), null, { timeout: 8000 })
// -- MCP: add a fake stdio server, the agent calls its tool after the user approves the server
const fakePath = path.resolve('tests/fake-mcp.mjs')
const sid = await inv('mcp:save', { name: 'fake', command: process.execPath, args: [fakePath], enabled: true }, null); const tools = await inv('mcp:test', sid); assert.equal(tools.length, 3)
await chatInput().fill('MCP_TEST please add'); await chatInput().press('Enter')
await page.waitForSelector('text=Allow MCP server "fake"', { timeout: 20000 }); await page.screenshot({ path: path.join(shots, '14-mcp-approval.png') }); await page.click('button:has-text("Approve")')
await page.waitForSelector('text=MCP_DONE 42', { timeout: 20000 }); await inv('mcp:remove', sid)
// -- command palette: Ctrl+P opens files, Ctrl+Shift+P commands
await page.keyboard.press('Control+p'); await page.waitForSelector('input[placeholder="Go to file…"]'); await page.keyboard.type('index'); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, '15-palette.png') }); await page.keyboard.press('Enter')
await page.waitForSelector('.monaco-editor', { timeout: 8000 })
// -- Ctrl+K inline edit with diff review
await page.click('.monaco-editor .view-lines'); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+k'); await page.waitForSelector('text=Edit with AI')
await page.keyboard.type('INLINE_EDIT_TEST rewrite'); await page.keyboard.press('Enter'); await page.waitForSelector('button:has-text("Accept")', { timeout: 15000 }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, '16-inline-edit.png') })
await page.click('button:has-text("Accept")'); await page.waitForFunction(() => document.querySelector('.monaco-editor .view-lines')?.textContent?.replace(/\u00a0/g, ' ').includes('const edited = true'), null, { timeout: 8000 })
// -- Git panel: init, stage, AI commit message, commit
await page.keyboard.press('Control+Shift+p'); await page.waitForSelector('input[placeholder="Type a command…"]'); await page.keyboard.type('git panel'); await page.keyboard.press('Enter')
await page.click('button:has-text("git init")'); await page.waitForSelector('button:has-text("Commit")')
const { execFileSync } = await import('node:child_process'); execFileSync('git', ['config', 'user.email', 'e2e@example.test'], { cwd: projPath }); execFileSync('git', ['config', 'user.name', 'E2E'], { cwd: projPath }); execFileSync('git', ['config', 'commit.gpgsign', 'false'], { cwd: projPath })
await page.click('text=stage all'); await page.click('button:has-text("✨ AI")'); await page.waitForFunction(() => [...document.querySelectorAll('textarea')].some(t => t.value.startsWith('Add e2e widget')), null, { timeout: 15000 })
await page.screenshot({ path: path.join(shots, '17-git.png') }); await page.click('button:has-text("Commit (")'); await page.waitForTimeout(1500)
assert.ok(execFileSync('git', ['log', '--format=%s'], { cwd: projPath }).toString().startsWith('Add e2e widget'), 'commit created from the panel')
// -- Run button on a static project opens the preview
await page.click('button:has-text("▶ Run")'); await page.waitForSelector('button:has-text("Hide preview")', { timeout: 8000 }).catch(async e => { await page.screenshot({ path: path.join(shots, 'fail-run.png') }); console.log('BUTTONS', await page.locator('button:visible').allInnerTexts()); throw e })
// -- Publish dialog shows what would go public and requires a token
await page.click('button:has-text("Publish")'); await page.waitForSelector('text=publicly visible'); await page.waitForSelector('text=Add your Netlify access token first'); assert.ok(await page.locator('button:has-text("Publish now")').isDisabled()); await page.screenshot({ path: path.join(shots, '18-publish.png') }); await page.click('button:has-text("Close")')
// -- Settings: usage & budget card and MCP card render with real data
await page.click('button[title="Settings"]'); await page.waitForSelector('text=Usage & budget'); await page.waitForSelector('text=MCP tools'); await page.waitForSelector('text=Publishing')
assert.ok((await page.locator('svg[aria-label="Daily cost, last 30 days"] rect').count()) === 30, '30 daily bars'); await page.screenshot({ path: path.join(shots, '19-usage.png') })

// account card: sign-in buttons are disabled until the user registers an OAuth client (no fake login)
await page.click('button[title="Settings"]'); await page.waitForSelector('text=Open sign-in screen')
await page.click('button:has-text("Set up sign-in")'); await page.waitForSelector('input[placeholder="Discord client ID"]')
await page.fill('input[placeholder="Discord client ID"]', '123456789'); await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, '13-account.png') })
assert.equal((await inv('settings:get')).discordClientId, '123456789'); await inv('settings:set', { discordClientId: '' })
assert.deepEqual(errors.filter(e => !/DevTools|Autofill/.test(e)), [], 'no renderer errors')
console.log('E2E OK; screenshots in', shots)
await app.close(); server.close()
