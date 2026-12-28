'use strict'
// PIX CODE Web - runs fully in the browser. Projects live in this browser's localStorage; the AI is Claude through the platform's `sample` capability.
const use = n => (window.claude && window.claude.use ? window.claude.use(n) : Promise.resolve(null))
const $ = (s, r = document) => r.querySelector(s)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e }
const isDesktop = () => matchMedia('(min-width:900px)').matches
const rtl = t => /[\u0590-\u05FF]/.test((t || '').slice(0, 60))

// ---------------- storage ----------------
let store = { projects: {}, current: null, chats: {} }
try { const s = JSON.parse(localStorage.getItem('pixweb:v1') || 'null'); if (s) store = { ...store, ...s } } catch { /* private mode */ }
const persist = () => { try { localStorage.setItem('pixweb:v1', JSON.stringify(store)) } catch { toast('Storage is full or unavailable - export a ZIP to keep your work') } }
const proj = () => store.projects[store.current]
const files = () => (proj() ? proj().files : {})
let openPath = null, tab = 'chat', changes = [], busy = false, abort = null
const profile = { v: 'general' }, mode = { v: 'agent' }

function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3200) }
function modal(build) { const m = $('#modal'); m.replaceChildren(); const box = el('div', { className: 'box' }); m.append(box); m.hidden = false; build(box, () => { m.hidden = true }); m.onclick = e => { if (e.target === m) m.hidden = true } }
const confirmBox = (title, detail) => new Promise(res => modal((box, close) => {
  box.append(el('h2', { textContent: title }), el('pre', { textContent: detail || '', style: 'white-space:pre-wrap;word-break:break-all;color:var(--mute)' }))
  const r = el('div', { className: 'row' }, el('button', { className: 'btn pri', textContent: 'Approve', onclick: () => { close(); res(true) } }), el('button', { className: 'btn danger', textContent: 'Reject', onclick: () => { close(); res(false) } }))
  box.append(r); $('#modal').onclick = () => { close(); res(false) }
}))
const promptBox = (title, value = '') => new Promise(res => modal((box, close) => {
  const i = el('input', { value, style: 'width:100%;margin-bottom:10px' }); box.append(el('h2', { textContent: title }), i)
  const ok = () => { close(); res(i.value.trim() || null) }; i.onkeydown = e => { if (e.key === 'Enter') ok() }
  box.append(el('div', { className: 'row' }, el('button', { className: 'btn pri', textContent: 'OK', onclick: ok }), el('button', { className: 'btn', textContent: 'Cancel', onclick: () => { close(); res(null) } }))); setTimeout(() => i.focus(), 50)
  $('#modal').onclick = e => { if (e.target.id === 'modal') { close(); res(null) } }
}))

// ---------------- virtual file system ----------------
function norm(p) { p = String(p || '').replace(/\\/g, '/').replace(/^\.?\/+/, ''); if (!p || p.split('/').some(s => s === '..' || s === '')) throw new Error('Invalid path: ' + p); return p }
function writeFile(p, content, why = 'user') {
  p = norm(p); const before = p in files() ? files()[p] : null
  files()[p] = content; if (why === 'ai') changes.unshift({ id: Date.now() + Math.random(), path: p, before, after: content }); persist(); return before === null ? 'Created ' + p : 'Updated ' + p
}
function deleteFile(p, why = 'user') {
  p = norm(p); const isDir = !(p in files()); const hit = Object.keys(files()).filter(f => f === p || f.startsWith(p + '/'))
  if (!hit.length) throw new Error('Does not exist: ' + p)
  for (const f of hit) { if (why === 'ai') changes.unshift({ id: Date.now() + Math.random(), path: f, before: files()[f], after: null }); delete files()[f] }
  if (openPath && hit.includes(openPath)) openPath = null; persist(); return `Deleted ${p}${isDir ? '/' : ''} (${hit.length} file${hit.length > 1 ? 's' : ''})`
}
const tree = () => Object.keys(files()).sort().join('\n') || '(empty project)'

// ---------------- UI: tabs ----------------
function show(t) {
  if (isDesktop() && t === 'chat') t = tab === 'chat' ? 'files' : tab
  tab = t
  document.querySelectorAll('.pane').forEach(p => { p.classList.toggle('on', p.id === 'p-' + t || (isDesktop() && p.id === 'p-chat')); if (p.id !== 'p-chat') p.classList.add('main') })
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t))
  ;({ files: renderFiles, editor: renderEditor, preview: renderPreview, more: renderMore, chat: () => { } })[t]()
  if (t === 'chat' || isDesktop()) { const m = $('#msgs'); if (m) m.scrollTop = m.scrollHeight }
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => show(b.dataset.t))
addEventListener('resize', () => show(tab))

function renderHeader() {
  const s = $('#projSel'); s.replaceChildren(...Object.keys(store.projects).map(n => el('option', { value: n, textContent: n, selected: n === store.current })))
  if (!s.children.length) s.append(el('option', { textContent: 'No project - tap ＋ New' }))
  s.onchange = () => { store.current = s.value; openPath = null; persist(); renderChat(); show(tab === 'chat' ? 'files' : tab) }
}

// ---------------- files pane ----------------
function renderFiles() {
  const p = $('#p-files'); p.replaceChildren()
  if (!proj()) return p.append(emptyState())
  const list = el('div', { className: 'scroll' })
  const bar = el('div', { className: 'row', style: 'margin-bottom:10px' },
    el('button', { className: 'btn', textContent: '＋ File', onclick: async () => { const n = await promptBox('New file path (e.g. src/app.js)'); if (!n) return; try { writeFile(n, ''); openPath = norm(n); show('editor') } catch (e) { toast(e.message) } } }),
    el('button', { className: 'btn', textContent: '⬇ ZIP', onclick: exportZip }))
  list.append(bar)
  const names = Object.keys(files()).sort()
  if (!names.length) list.append(el('div', { className: 'mute', textContent: 'Empty project. Ask the AI to build something, or add a file.' }))
  const box = el('div', { className: 'card', style: 'padding:0;overflow:hidden' })
  for (const n of names) box.append(el('div', { className: 'file' + (n === openPath ? ' on' : ''), onclick: () => { openPath = n; show('editor') } }, el('span', { textContent: '📄' }), el('span', { className: 'n', textContent: n }), el('button', { className: 'btn danger', textContent: '🗑', onclick: async e => { e.stopPropagation(); if (await confirmBox('Delete ' + n + '?')) { deleteFile(n); renderFiles() } } })))
  list.append(box)
  if (changes.length) {
    list.append(el('h2', { textContent: 'AI changes this session' }))
    for (const c of changes.slice(0, 30)) list.append(el('div', { className: 'card row' }, el('span', { className: 'grow', style: 'font-family:ui-monospace,monospace;font-size:12px', textContent: (c.before === null ? '＋ ' : c.after === null ? '− ' : '~ ') + c.path }), el('button', { className: 'btn', textContent: 'Diff', onclick: () => showDiff(c) }), el('button', { className: 'btn danger', textContent: 'Revert', onclick: () => { if (c.before === null) delete files()[c.path]; else files()[c.path] = c.before; changes = changes.filter(x => x !== c); persist(); toast('Reverted ' + c.path); renderFiles() } })))
  }
  p.append(list)
}
function showDiff(c) {
  const a = (c.before ?? '').split('\n'), b = (c.after ?? '').split('\n'), setA = new Set(a), setB = new Set(b)
  modal(box => { box.append(el('h2', { textContent: c.path })); const pre = el('pre', { style: 'font:12px ui-monospace,monospace;white-space:pre-wrap;word-break:break-word;margin:0' })
    for (const l of a) if (!setB.has(l)) pre.append(el('div', { textContent: '- ' + l, style: 'color:#fca5a5;background:#7f1d1d30' }))
    for (const l of b) if (!setA.has(l)) pre.append(el('div', { textContent: '+ ' + l, style: 'color:#86efac;background:#14532d30' }))
    if (!pre.children.length) pre.textContent = '(no line differences)'; box.append(pre) })
}
function emptyState() { return el('div', { className: 'scroll' }, el('div', { className: 'card' }, el('h2', { textContent: 'Welcome to PIX CODE Web' }), el('p', { className: 'mute', textContent: 'Create a project from a template (website, Discord bot, FiveM resource, game…) and let the AI agent build on it.' }), el('button', { className: 'btn pri', textContent: '＋ New project', onclick: newProject }))) }

// ---------------- editor pane ----------------
function renderEditor() {
  const p = $('#p-editor'); p.replaceChildren()
  if (!proj() || !openPath || !(openPath in files())) return p.append(el('div', { className: 'scroll mute', textContent: proj() ? 'Pick a file in the Files tab.' : '' }), ...(proj() ? [] : [emptyState()]))
  const ta = el('textarea', { id: 'ed', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', value: files()[openPath] })
  ta.oninput = () => { files()[openPath] = ta.value; clearTimeout(renderEditor.t); renderEditor.t = setTimeout(persist, 500) }
  ta.onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.oninput() } }
  p.append(el('div', { className: 'bar' }, el('span', { className: 't', textContent: openPath }),
    el('button', { className: 'btn', textContent: 'Rename', onclick: async () => { const n = await promptBox('Rename to', openPath); if (!n || n === openPath) return; try { const to = norm(n); if (to in files()) return toast('Target exists'); files()[to] = files()[openPath]; delete files()[openPath]; openPath = to; persist(); renderEditor() } catch (e) { toast(e.message) } } }),
    el('button', { className: 'btn', textContent: 'Copy', onclick: () => navigator.clipboard.writeText(ta.value).then(() => toast('Copied'), () => toast('Copy not allowed here')) }),
    el('button', { className: 'btn pri', textContent: '▶', title: 'Preview', onclick: () => show('preview') })), ta)
}

// ---------------- preview pane ----------------
function buildPreview() {
  const f = files(); const entry = f['index.html'] ? 'index.html' : Object.keys(f).find(n => n.endsWith('.html'))
  if (!entry) return null
  const dir = entry.includes('/') ? entry.slice(0, entry.lastIndexOf('/') + 1) : ''
  const get = h => f[norm(dir + h.replace(/^\.\//, ''))]
  let html = f[entry]
  html = html.replace(/<link[^>]+href=["']([^"':]+\.css)["'][^>]*>/gi, (m, h) => get(h) !== undefined ? `<style>${get(h)}</style>` : m)
  html = html.replace(/<script([^>]*)\ssrc=["']([^"':]+\.js)["']([^>]*)><\/script>/gi, (m, a, h, b) => get(h) !== undefined ? `<script${a}${b}>${get(h).replace(/<\/script/gi, '<\\/script')}</script>` : m)
  return html
}
function renderPreview() {
  const p = $('#p-preview'); p.replaceChildren(); if (!proj()) return p.append(emptyState())
  const html = buildPreview()
  if (!html) return p.append(el('div', { className: 'scroll' }, el('div', { className: 'card' }, el('h2', { textContent: 'Nothing to preview' }), el('p', { className: 'mute', textContent: 'Live preview works for projects with an .html file (websites, canvas games). Bots, FiveM resources and APIs need a real runtime - download the ZIP and run them on your computer/server.' }))))
  const fr = el('iframe', { sandbox: 'allow-scripts allow-forms allow-modals' }); fr.srcdoc = html
  p.append(el('div', { className: 'bar' }, el('span', { className: 't', textContent: 'Live preview (sandboxed)' }), el('button', { className: 'btn', textContent: '⟳ Reload', onclick: renderPreview })), fr)
}

// ---------------- more pane (templates, SVG studio, export) ----------------
function newProject() {
  modal((box, close) => {
    box.append(el('h2', { textContent: 'New project' }))
    const name = el('input', { value: 'my-project', style: 'width:100%;margin-bottom:10px' }); box.append(name)
    for (const t of Object.values(window.PIX_TEMPLATES)) box.append(el('button', { className: 'btn tpl', onclick: () => { let n = name.value.trim() || 'project'; while (store.projects[n]) n += '-2'; store.projects[n] = { files: { ...t.files }, created: Date.now(), profile: t.profile }; store.current = n; profile.v = t.profile; openPath = Object.keys(t.files)[0]; changes = []; persist(); close(); renderHeader(); renderChat(); show('files'); toast('Created ' + n) } }, t.title, el('small', { textContent: t.group + ' - ' + t.description })))
  })
}
$('#btnNew').onclick = newProject
async function exportZip() {
  if (!proj()) return; if (!window.JSZip) return toast('ZIP library failed to load')
  const z = new JSZip(); for (const [n, c] of Object.entries(files())) z.file(store.current + '/' + n, c)
  const blob = await z.generateAsync({ type: 'blob' })
  const d = await use('downloads'); if (!d) return toast('Downloads are not available in this view - open the page in a browser')
  try { const r = await d.save({ filename: store.current + '.zip', data: blob }); toast(r.status === 'saved' ? 'ZIP saved' : 'Done') } catch (e) { toast(e.code === 'declined' ? 'Cancelled' : 'Save failed: ' + (e.message || e.code)) }
}
function renderMore() {
  const p = $('#p-more'); p.replaceChildren(); const s = el('div', { className: 'scroll' }); p.append(s)
  s.append(el('div', { className: 'card' }, el('h2', { textContent: 'Project' }), el('div', { className: 'row' }, el('button', { className: 'btn', textContent: '＋ New', onclick: newProject }), el('button', { className: 'btn', textContent: '⬇ Export ZIP', onclick: exportZip }), el('button', { className: 'btn danger', textContent: 'Delete project', onclick: async () => { if (!proj() || !(await confirmBox('Delete project "' + store.current + '"?', 'This cannot be undone. Export a ZIP first if you need it.'))) return; delete store.projects[store.current]; store.current = Object.keys(store.projects)[0] || null; openPath = null; persist(); renderHeader(); show('files') } }))))
  // SVG studio
  const prompt = el('textarea', { rows: 3, placeholder: 'e.g. neon purple fox logo for a gaming clan called PIX', style: 'width:100%;margin-bottom:8px' })
  const kind = el('select', {}, ...['Logo', 'Icon', 'Banner (wide)', 'Discord avatar', 'Game texture (tileable)'].map(k => el('option', { textContent: k })))
  const out = el('div'); let svg = ''
  const go = el('button', { className: 'btn pri', textContent: 'Generate SVG', onclick: async () => {
    if (!prompt.value.trim()) return; const sample = await use('sample'); if (!sample) return toast('AI is not available in this view')
    go.disabled = true; out.textContent = 'Designing…'
    try { const r = await sample(`You are an expert vector designer. Reply with ONLY one valid self-contained SVG (with xmlns and viewBox). No markdown, no scripts, no external references. Make a ${kind.value}. Brief: ${prompt.value}`, { modelTier: 'default', cache: false })
      const m = r.text.match(/<svg[\s\S]*<\/svg>/i); if (!m || /<script|on\w+\s*=|href\s*=\s*["']https?:/i.test(m[0])) throw new Error('No safe SVG returned - try again')
      svg = m[0]; out.replaceChildren(); const img = el('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), style: 'max-width:100%;max-height:260px;background:#fff1;border-radius:10px' }); out.append(img,
        el('div', { className: 'row', style: 'margin-top:8px' }, el('button', { className: 'btn', textContent: 'Add to project', onclick: () => { if (!proj()) return toast('Create a project first'); const n = 'assets/design-' + Date.now().toString(36) + '.svg'; writeFile(n, svg); toast('Saved ' + n) } }), el('button', { className: 'btn', textContent: 'Download SVG', onclick: async () => { const d = await use('downloads'); if (!d) return toast('Downloads unavailable'); d.save({ filename: 'design.svg', data: svg }).catch(e => toast(e.code === 'declined' ? 'Cancelled' : 'Save failed')) } })))
    } catch (e) { out.textContent = e.message || String(e) }
    go.disabled = false } })
  s.append(el('div', { className: 'card' }, el('h2', { textContent: 'PIX Design - SVG studio' }), prompt, el('div', { className: 'row', style: 'margin-bottom:8px' }, kind, go), out))
  s.append(el('div', { className: 'card' }, el('h2', { textContent: 'What works here' }), el('div', { className: 'mute', style: 'white-space:pre-wrap', textContent: '✔ Projects saved in this browser (export ZIP to keep them)\n✔ AI chat + agent that creates, edits, deletes files (asks before deleting, can revert)\n✔ Live preview for HTML/CSS/JS projects\n✔ SVG logos/icons/banners via AI\n\n✘ No real terminal, npm install or running bots/FiveM here - download the ZIP and run it on your computer. The full desktop app (PIX CODE for Windows) has a real terminal and run/fix loop.\n✘ Raster image generation and GIF creation need the desktop app + API keys.' })))
}

// ---------------- AI chat ----------------
const PROFILES = {
  general: 'a senior full-stack engineer who works in any language',
  fivem: 'a senior FiveM developer. Always create a valid fxmanifest.lua (cerulean, gta5, lua54), detect ESX/QBCore/Qbox/standalone, use ox_lib/oxmysql when present, parameterised SQL with an install .sql, validate everything server-side, put tunables in config.lua, NUI in html/. Anti-cheat tooling is only for the user\'s own private dev server.',
  discord: 'a senior Discord bot developer (discord.js v14 / discord.py 2.x): slash commands, handler structure, token in .env + .env.example, README with setup and invite URL.',
  website: 'a senior web engineer: responsive, accessible, polished sites. Static sites must open directly from index.html (so the live preview works); put CSS/JS in separate files referenced relatively.',
  game: 'a senior game developer (Unity C#, Godot GDScript, Unreal guidance, HTML5 canvas). For web games produce index.html + game.js so the live preview works. Cheat simulations only for testing anti-cheat in environments the user owns.',
  app: 'a senior application engineer (Electron, React Native, APIs, automation, databases): complete project structure with a README on how to run it.'
}
const TOOLS = () => [
  { name: 'list_files', description: 'List all files in the project.', inputSchema: { type: 'object', properties: {} }, execute: async () => tree() },
  { name: 'read_file', description: 'Read a text file.', inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }, execute: async i => { const p = norm(i.path); if (!(p in files())) throw new Error('No such file'); return files()[p].slice(0, 60000) } },
  { name: 'write_file', description: 'Create or overwrite a file with its full content.', inputSchema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] }, execute: async i => note('write_file', i.path, writeFile(i.path, String(i.content ?? ''), 'ai')) },
  { name: 'edit_file', description: 'Replace exactly one occurrence of old_text with new_text in a file.', inputSchema: { type: 'object', properties: { path: { type: 'string' }, old_text: { type: 'string' }, new_text: { type: 'string' } }, required: ['path', 'old_text', 'new_text'] }, execute: async i => { const p = norm(i.path), c = files()[p]; if (c === undefined) throw new Error('No such file'); const n = c.split(i.old_text).length - 1; if (n !== 1) throw new Error(n ? `old_text matches ${n} times` : 'old_text not found - read the file again'); return note('edit_file', p, writeFile(p, c.replace(i.old_text, () => i.new_text), 'ai')) } },
  { name: 'delete_file', description: 'Delete a file or folder. The user must approve.', inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }, execute: async i => { norm(i.path); if (!(await confirmBox('The agent wants to delete ' + i.path, 'Files can be restored from the AI changes list (Files tab).'))) throw new Error('The user rejected the deletion.'); return note('delete_file', i.path, deleteFile(i.path, 'ai')) } },
  { name: 'search_text', description: 'Case-insensitive text search over all files; returns file:line: text.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, execute: async i => { const q = String(i.query).toLowerCase(), out = []; for (const [n, c] of Object.entries(files())) c.split('\n').forEach((l, k) => { if (l.toLowerCase().includes(q) && out.length < 60) out.push(`${n}:${k + 1}: ${l.trim().slice(0, 160)}`) }); return out.join('\n') || 'No matches' } }
]
function note(name, path, result) { addMsg('t', `${name} ${path}`); renderFilesIfVisible(); return result }
function renderFilesIfVisible() { if (tab === 'files') renderFiles(); if (tab === 'editor' && openPath in files()) { const t = $('#ed'); if (t && t.value !== files()[openPath]) t.value = files()[openPath] } }

function renderChat() {
  const p = $('#p-chat'); p.replaceChildren()
  const history = (store.chats[store.current] ||= [])
  const msgs = el('div', { id: 'msgs' }); const prof = el('select', {}, ...Object.keys(PROFILES).map(k => el('option', { value: k, textContent: { general: 'General', fivem: 'FiveM', discord: 'Discord Bot', website: 'Website', game: 'Game', app: 'App' }[k], selected: k === profile.v })))
  prof.onchange = () => profile.v = prof.value
  const seg = el('div', { className: 'seg' }, ...['chat', 'agent'].map(m => el('button', { textContent: m === 'chat' ? 'Chat' : 'Agent', className: mode.v === m ? 'on' : '', onclick: e => { mode.v = m; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target)) } })))
  p.append(el('div', { className: 'opts' }, seg, prof, el('span', { className: 'grow' }), el('button', { className: 'btn', textContent: 'Clear', onclick: () => { store.chats[store.current] = []; persist(); renderChat() } })), msgs)
  if (!history.length) msgs.append(el('div', { className: 'mute intro', style: 'margin:auto;text-align:center;max-width:300px' }, el('div', { className: 'glow', style: 'font-size:28px;font-weight:900', textContent: 'PIX AI' }), el('div', { textContent: 'Agent mode creates and edits files in your project (asks before deleting). Chat mode just answers. Hebrew and English both work.' })))
  for (const h of history) addMsg(h.role === 'user' ? 'u' : 'a', h.content, msgs)
  const ideas = ['צור אתר תדמית למסעדה', 'Add a dark/light theme toggle', 'Create a Discord ticket bot', 'Write a QBCore robbery script', 'Fix any bugs you find']
  const ta = el('textarea', { rows: 1, placeholder: 'Describe what to build or fix…' }); const send = el('button', { className: 'btn pri', textContent: 'Send' })
  const go = () => { const t = ta.value.trim(); if (t && !busy) { ta.value = ''; ta.style.height = ''; ask(t) } }
  send.onclick = () => { if (busy && abort) abort.abort(); else go() }; ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && isDesktop()) { e.preventDefault(); go() } }
  ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(130, ta.scrollHeight) + 'px'; ta.className = rtl(ta.value) ? 'rtl' : '' }
  p.append(el('div', { className: 'chips' }, ...ideas.map(i => el('button', { className: 'btn', textContent: i, onclick: () => { ta.value = i; ta.oninput(); ta.focus() } }))), el('div', { id: 'composer' }, ta, send)); send.id = 'sendBtn'
}
function addMsg(kind, text, parent) {
  const box = parent || $('#msgs'); if (!box) return null
  box.querySelector('.intro')?.remove()
  const d = el('div', { className: 'm ' + kind + (kind === 'a' && rtl(text) || kind === 'u' && rtl(text) ? ' rtl' : '') }); fill(d, text); box.append(d); box.scrollTop = box.scrollHeight; return d
}
function fill(d, text) { // safe minimal markdown: fenced code + inline code, built with DOM nodes
  d.replaceChildren(); if (d.classList.contains('u') || d.classList.contains('t') || d.classList.contains('e')) return void (d.textContent = text)
  text.split('```').forEach((part, i) => { if (i % 2) { const nl = part.indexOf('\n'); d.append(el('pre', { textContent: nl >= 0 ? part.slice(nl + 1) : part })) } else part.split(/(`[^`\n]+`)/).forEach(q => d.append(q.length > 2 && q[0] === '`' ? el('code', { className: 'i', textContent: q.slice(1, -1) }) : document.createTextNode(q))) })
}
async function ask(text) {
  if (!proj() && mode.v === 'agent') { toast('Create a project first (＋ New)'); return newProject() }
  const sample = await use('sample'); if (!sample) return toast('The AI is not available in this view')
  const history = (store.chats[store.current] ||= []); history.push({ role: 'user', content: text }); addMsg('u', text)
  busy = true; abort = new AbortController(); $('#sendBtn').textContent = 'Stop'
  const live = addMsg('a', '…'); live.classList.add('dot'); const before = changes.length
  const system = `You are PIX Agent, the AI engine of PIX CODE Web, an AI development studio running in a browser. You are ${PROFILES[profile.v]}
Reply in the language the user writes in (Hebrew or English); keep code and file names in English. ${mode.v === 'agent' ? `You have tools to list, read, create, edit, search and delete project files. Read a file before editing it. Prefer edit_file for small changes and write_file for new files. You cannot run code, install packages or use a terminal here: when something needs a shell, say so and put the exact commands in the README. After working, summarise what you changed and how to run it. Be honest about anything you could not verify.` : 'Chat mode: no tools; answer with explanations and code blocks.'}
Current project: ${store.current || '(none)'}\nFiles:\n${tree()}`
  const input = [{ role: 'user', content: system + '\n\n---\nConversation so far follows. Answer the last user message.' }, { role: 'assistant', content: 'Understood.' }, ...history.slice(-24).map(h => ({ role: h.role, content: h.content }))]
  try {
    const r = await sample(input, { tools: mode.v === 'agent' && proj() ? TOOLS() : undefined, signal: abort.signal, modelTier: 'complex', cache: false, onText: ({ text }) => { live.classList.remove('dot'); fill(live, text); live.classList.toggle('rtl', rtl(text)); $('#msgs').scrollTop = $('#msgs').scrollHeight } })
    live.classList.remove('dot'); fill(live, r.text || '(no text)'); live.classList.toggle('rtl', rtl(r.text))
    const n = changes.length - before; history.push({ role: 'assistant', content: (r.text || '') + (n > 0 ? `\n[files changed: ${changes.slice(0, n).map(c => c.path).join(', ')}]` : '') })
  } catch (e) { live.remove(); history.pop(); addMsg('e', e.code === 'not_granted' ? 'AI access was not granted.' : e.name === 'AbortError' || e.code === 'aborted' ? 'Stopped.' : (e.message || String(e)), $('#msgs')); if (e.code === 'rate_limited') toast('Rate limited - wait a moment') }
  busy = false; abort = null; const b = $('#sendBtn'); if (b) b.textContent = 'Send'; persist(); renderFilesIfVisible()
}

// ---------------- boot ----------------
renderHeader(); renderChat(); show(store.current ? 'chat' : 'files')
if (!store.current) { $('#p-files').replaceChildren(emptyState()) }
