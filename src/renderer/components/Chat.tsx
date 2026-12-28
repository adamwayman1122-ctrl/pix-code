import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, getState, toast } from '../lib/store'
import { bumpExplorer, syncOpenTabs, openFile } from '../lib/actions'
import { fileToAttachment, readDroppedEntry, Recorder, captureFrame } from '../lib/media'
import { tr } from '../lib/i18n'
import { promptText, confirmDialog } from './Dialogs'
import { PROFILES } from '../../shared/profiles'
import { GADGETS } from '../../shared/gadgets'
import { SKILLS, WIZARDS, expandSkill, findWizard, missingFields, type Wizard } from '../../shared/skills'
import { PROVIDERS, PROVIDER_LABEL, type AgentEvent, type Attachment, type ConvInfo, type FileChange, type Msg, type Provider, type ProfileId, type TaskItem } from '../../shared/types'

type Item =
  | { kind: 'user'; text: string; files?: string[] }
  | { kind: 'ai'; text: string; live?: boolean }
  | { kind: 'tool'; id: string; name: string; args: any; result?: string; error?: boolean }
  | { kind: 'change'; change: FileChange }
  | { kind: 'note'; text: string }
  | { kind: 'sources'; sources: { title: string; url: string }[] }
  | { kind: 'error'; text: string }
type Approval = Extract<AgentEvent, { type: 'approval' }>

function fromHistory(h: Msg[]): Item[] {
  const out: Item[] = []
  for (const m of h) {
    if (m.role === 'user') out.push({ kind: 'user', text: m.text || '', files: m.attachments?.map(a => a.name) })
    else if (m.role === 'assistant') { if (m.text) out.push({ kind: 'ai', text: m.text }); for (const t of m.toolCalls || []) out.push({ kind: 'tool', id: t.id, name: t.name, args: t.args }) }
    else for (const r of m.toolResults || []) { const it = out.find(x => x.kind === 'tool' && x.id === r.id) as any; if (it) { it.result = r.content.slice(0, 3000); it.error = r.isError } }
  }
  return out
}

/** Minimal, safe markdown: fenced code, inline code, bold, links. Rendered as React nodes (no innerHTML). */
function Markdown({ text }: { text: string }) {
  const parts = text.split(/```/)
  const inline = (s: string) => s.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|https?:\/\/[^\s)]+)/).map((q, j) =>
    q.startsWith('`') && q.length > 2 ? <code key={j} className="inline">{q.slice(1, -1)}</code> : q.startsWith('**') && q.length > 4 ? <b key={j}>{q.slice(2, -2)}</b> : /^https?:\/\//.test(q) ? <a key={j} href={q} target="_blank" rel="noreferrer" className="text-accent underline">{q}</a> : q)
  return (
    <div className="md whitespace-pre-wrap break-words selectable leading-relaxed">
      {parts.map((p, i) => {
        if (i % 2 === 1) { const nl = p.indexOf('\n'); const code = nl >= 0 ? p.slice(nl + 1) : p; return <pre key={i}><button className="absolute top-1 right-1 text-[10px] text-mute hover:text-white" onClick={() => { navigator.clipboard.writeText(code); toast('Copied', 'ok') }}>copy</button><code>{code}</code></pre> }
        return <span key={i}>{inline(p)}</span>
      })}
    </div>
  )
}
const isRtl = (t: string) => /[\u0590-\u05FF]/.test(t.slice(0, 60))
const TOOL_ICON: Record<string, string> = { list_dir: '📂', read_file: '📖', write_file: '✍️', edit_file: '✏️', delete_path: '🗑', search_text: '🔎', run_command: '⚡', start_process: '▶', read_process: '📜', stop_process: '⏹', generate_image: '🎨', web_search: '🌐', web_fetch: '📄', package_info: '📦', github_search: '🐙', remember: '🧠', recall: '🧠', forget: '🧠', calculate: '🧮', update_tasks: '☑️', create_zip: '📦', create_docx: '📄', speak: '🔊', propose_tool: '🛠️' }
const base = (p?: string) => (p || '').split(/[\\/]/).pop() || ''
const short = (t: string, n = 48) => t.length > n ? t.slice(0, n) + '…' : t
/** Human-readable "what is happening now" line for a tool call. */
function describeTool(name: string, a: any): string {
  const f = base(a.path)
  switch (name) {
    case 'write_file': return `Writing ${f}`
    case 'edit_file': return `Editing ${f}`
    case 'read_file': return `Reading ${f}`
    case 'list_dir': return `Looking through ${f || 'the project'}`
    case 'delete_path': return `Waiting to delete ${f}`
    case 'search_text': return `Searching the code for "${short(a.query || a.pattern || '', 30)}"`
    case 'run_command': return `Running ${short(a.command || '')}`
    case 'start_process': return `Starting ${short(a.command || '')}`
    case 'read_process': return 'Reading process output'
    case 'stop_process': return 'Stopping process'
    case 'generate_image': return 'Generating an image'
    case 'web_search': return `Searching the web: ${short(a.query || '', 40)}`
    case 'web_fetch': { try { return `Reading ${new URL(a.url).hostname}` } catch { return 'Reading a web page' } }
    case 'package_info': return `Checking package ${a.name || ''}`
    case 'github_search': return `Searching GitHub: ${short(a.query || '', 40)}`
    case 'remember': return 'Saving to memory'
    case 'recall': return 'Checking memory'
    case 'calculate': return 'Calculating'
    case 'update_tasks': return 'Updating the plan'
    case 'create_zip': return `Creating ${f || 'a ZIP'}`
    case 'create_docx': return `Creating document ${f}`
    case 'propose_tool': return 'Designing a custom tool'
    default: return name.startsWith('custom_') ? `Running tool ${name.slice(7)}` : `Using ${name}`
  }
}
const fmtCost = (c: number | null) => c === null ? 'n/a' : c < 0.01 ? '<$0.01' : '$' + c.toFixed(2)
const fmtTok = (n: number) => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n)

function Thread({ conv, active, onBusy }: { conv: ConvInfo; active: boolean; onBusy: (id: string, b: boolean) => void }) {
  const s = useStore(x => x.settings); const project = useStore(x => x.project); const mode = useStore(x => x.chatMode); const profile = useStore(x => x.profile)
  const o = useStore(x => x.runOpts); const pending = useStore(x => x.pendingPrompt); const focus = useStore(x => x.focusChat); const pendingAttach = useStore(x => x.pendingAttach)
  const lang = s?.language || 'en'
  const [items, setItems] = useState<Item[]>([]); const [input, setInput] = useState(''); const [files, setFiles] = useState<Attachment[]>([])
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState(''); const [approval, setApproval] = useState<Approval | null>(null)
  const [tasks, setTasks] = useState<TaskItem[]>([]); const [usage, setUsage] = useState({ inT: 0, outT: 0, cost: 0 as number | null }); const [routed, setRouted] = useState('')
  const [models, setModels] = useState<string[]>([]); const [menu, setMenu] = useState<'' | 'attach'>(''); const [recording, setRecording] = useState(false); const [cam, setCam] = useState(false); const [drag, setDrag] = useState(false)
  const [wizard, setWizard] = useState<Wizard | null>(null); const [secs, setSecs] = useState(0); const runRef = useRef<string | null>(null); const rec = useRef<Recorder>(); const scroller = useRef<HTMLDivElement>(null); const ta = useRef<HTMLTextAreaElement>(null)
  const projPath = project?.path || null
  const provider = s?.provider || 'anthropic'; const model = s?.models[provider] || ''
  const auto = o.auto

  useEffect(() => { api.history(projPath, conv.id).then(h => setItems(fromHistory(h))); api.tasks(projPath, conv.id).then(setTasks) }, [projPath, conv.id])
  useEffect(() => { setModels([]); if (s && (s._keys[`api:${provider}`] || provider === 'ollama' || provider === 'custom')) api.models(provider).then(setModels).catch(() => setModels([])) }, [provider, s?._keys?.[`api:${provider}`]])
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }) }, [items, approval, status, active])
  useEffect(() => { if (active && pending) { setInput(pending.text); setState({ pendingPrompt: null }); setTimeout(() => ta.current?.focus(), 50) } }, [pending, active])
  useEffect(() => { if (active && pendingAttach.length) { setFiles(f => [...f, ...pendingAttach]); setState({ pendingAttach: [] }) } }, [pendingAttach, active])
  useEffect(() => { if (active) ta.current?.focus() }, [focus, active])
  useEffect(() => { onBusy(conv.id, busy) }, [busy])
  useEffect(() => { if (!busy) return setSecs(0) as any; const t = setInterval(() => setSecs(x => x + 1), 1000); return () => clearInterval(t) }, [busy])

  useEffect(() => api.on.ai((runId, e) => {
    if (runId !== runRef.current) return
    if (e.type === 'delta') setItems(l => { const last = l[l.length - 1]; return last?.kind === 'ai' && last.live ? [...l.slice(0, -1), { ...last, text: last.text + e.text }] : [...l, { kind: 'ai', text: e.text, live: true }] })
    else if (e.type === 'text') { setItems(l => { const last = l[l.length - 1]; return last?.kind === 'ai' && last.live ? [...l.slice(0, -1), { kind: 'ai', text: e.text }] : [...l, { kind: 'ai', text: e.text }] }); setStatus('Thinking…') }
    else if (e.type === 'tool') { setItems(l => [...l, { kind: 'tool', id: e.call.id, name: e.call.name, args: e.call.args }]); setStatus(describeTool(e.call.name, e.call.args)) }
    else if (e.type === 'tool_result') { setItems(l => l.map(x => x.kind === 'tool' && x.id === e.result.id ? { ...x, result: e.result.content, error: e.result.isError } : x)); setStatus('Thinking…') }
    else if (e.type === 'change') { setItems(l => [...l, { kind: 'change', change: e.change }]); bumpExplorer(); const st = getState(); if (st.settings?.followAI && st.view === 'editor' && e.change.after !== null && e.change.after !== '[binary image]') openFile(e.change.path) }
    else if (e.type === 'approval') setApproval(e)
    else if (e.type === 'status') setStatus(e.text)
    else if (e.type === 'usage') setUsage(u => ({ inT: u.inT + e.inTokens, outT: u.outT + e.outTokens, cost: e.costUsd === null || u.cost === null ? null : u.cost + e.costUsd }))
    else if (e.type === 'routed') { setRouted(`${e.provider}/${e.model}`); setItems(l => [...l, { kind: 'note', text: `AUTO → ${e.reason}` }]) }
    else if (e.type === 'tasks') setTasks(e.tasks)
    else if (e.type === 'sources') setItems(l => [...l.filter(x => x.kind !== 'sources'), { kind: 'sources', sources: e.sources }])
    else if (e.type === 'error') { setItems(l => [...l.map(x => x.kind === 'ai' && x.live ? { ...x, live: false } : x), { kind: 'error', text: e.message }]); setBusy(false); setStatus(''); runRef.current = null }
    else if (e.type === 'done') { setItems(l => l.map(x => x.kind === 'ai' && x.live ? { ...x, live: false } : x)); setBusy(false); setStatus(''); runRef.current = null; syncOpenTabs(); bumpExplorer() }
  }), [])
  useEffect(() => api.on.fs(() => { bumpExplorer(); syncOpenTabs() }), [])

  const addFiles = async (list: File[]) => { for (const f of list) { try { const a = await fileToAttachment(f); setFiles(x => [...x, a]) } catch (e: any) { toast(e.message, 'error') } } }
  const send = async (forced?: { prompt: string; display: string; profile: ProfileId }) => {
    const text = forced ? forced.display : input.trim(); if ((!text && !files.length) || busy) return
    if (!forced) { const w = findWizard(text); if (w) { setInput(''); setWizard(w); return } }
    if (mode === 'agent' && !project && !o.web && !o.gadgets.length) { /* agent without project can still use non-file tools */ }
    setItems(l => [...l, { kind: 'user', text, files: files.map(f => f.name) }]); setInput(''); const att = files; setFiles([]); setBusy(true); setStatus('Thinking…')
    if (conv.title === 'New chat' && text) { const t = text.slice(0, 32); api.convRename(projPath, conv.id, t); window.dispatchEvent(new CustomEvent('conv-title', { detail: { id: conv.id, title: t } })) }
    const runId = crypto.randomUUID(); runRef.current = runId  // set BEFORE invoking so early events (e.g. missing-key errors) are not dropped
    const sk = forced ? { skill: { agent: true } as any, prompt: forced.prompt } : expandSkill(text); if (sk?.skill.agent && mode !== 'agent' && project) setState({ chatMode: 'agent' })
    try { await api.run({ runId, projectPath: projPath, convId: conv.id, text: sk ? sk.prompt : (text || '(see attachments)'), attachments: att, mode: sk?.skill.agent && project ? 'agent' : mode, profile: forced?.profile || profile, provider, model, run: o }) }
    catch (e: any) { setItems(l => [...l, { kind: 'error', text: e.message }]); setBusy(false); runRef.current = null }
  }
  const stop = () => { if (runRef.current) api.cancel(runRef.current); setItems(l => l.map(x => x.kind === 'ai' && x.live ? { ...x, live: false } : x)); setBusy(false); setApproval(null); setStatus('') }
  const decide = (ok: boolean) => { if (approval) api.approve(approval.id, ok); setApproval(null) }
  const pick = async () => { setMenu(''); try { const f = await api.pickFiles(); const out: Attachment[] = []; for (const a of f) { if (a.mime.startsWith('video/')) { const { sampleVideoFrames } = await import('../lib/media'); const blob = new Blob([Uint8Array.from(atob(a.data), c => c.charCodeAt(0))], { type: a.mime }); a.frames = await sampleVideoFrames(blob).catch(() => undefined) } out.push(a) } setFiles(x => [...x, ...out]) } catch (e: any) { toast(e.message, 'error') } }
  const folder = async () => { setMenu(''); try { const a = await api.attachFolder(); if (a) setFiles(x => [...x, a]) } catch (e: any) { toast(e.message, 'error') } }
  const shot = async () => { setMenu(''); try { const a = await api.attachScreenshot(); setFiles(x => [...x, a]); toast('Screenshot attached', 'ok') } catch (e: any) { toast(e.message, 'error') } }
  const link = async () => { setMenu(''); const u = await promptText('Website address (https://…)'); if (!u) return; try { setStatus('Reading page…'); const a = await api.attachLink(u.startsWith('http') ? u : 'https://' + u); setFiles(x => [...x, a]); setStatus('') } catch (e: any) { setStatus(''); toast(e.message, 'error') } }
  const mic = async () => {
    if (!recording) { try { rec.current = new Recorder(); await rec.current.start(); setRecording(true) } catch (e: any) { toast('Microphone unavailable: ' + e.message, 'error') } return }
    setRecording(false); const a = await rec.current!.stop(); if (a) setFiles(x => [...x, a])
  }
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDrag(false)
    const items = [...e.dataTransfer.items]; const plain: File[] = []
    for (const it of items) { const entry = (it as any).webkitGetAsEntry?.(); if (entry?.isDirectory) { const parts = await readDroppedEntry(entry); const text = `Folder ${entry.name}:\n\n` + parts.join('\n\n'); setFiles(x => [...x, { name: entry.name + '-folder.txt', mime: 'text/plain', data: btoa(unescape(encodeURIComponent(text))), size: text.length }]) } else { const f = it.getAsFile(); if (f) plain.push(f) } }
    addFiles(plain)
  }
  const onPaste = (e: React.ClipboardEvent) => { const fs = [...e.clipboardData.files]; if (fs.length) { e.preventDefault(); addFiles(fs.map(f => f.name === 'image.png' ? new File([f], 'pasted-' + Date.now() + '.png', { type: f.type }) : f)) } }
  const noKey = s && !auto && !['ollama', 'custom'].includes(provider) && !s._keys[`api:${provider}`]
  const done = tasks.filter(t => t.status === 'done').length

  return (
    <div className="flex flex-col h-full min-h-0 relative" style={{ display: active ? 'flex' : 'none' }} onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
      {drag && <div className="absolute inset-0 z-20 bg-accent/10 border-2 border-dashed border-accent grid place-items-center pointer-events-none text-lg">Drop files or folders to attach</div>}
      <div ref={scroller} className="flex-1 overflow-auto p-3 flex flex-col gap-3">
        {items.length === 0 && (
          <div className="m-auto text-center text-mute max-w-[300px] fade-in">
            <div className="text-3xl font-black glow-text mb-1">PIX AI</div>
            <div className="text-xs leading-relaxed">Ask anything - code, research, writing, maths, images, files. {mode === 'agent' ? 'Agent mode can also create files, run commands and fix errors (asks before risky actions).' : 'Chat mode never touches your files.'}</div>
            {noKey && <div className="mt-3 text-amber-400 text-xs">No API key for {provider}. Open Settings → add one, pick Ollama, or enable AUTO with another provider.</div>}
          </div>
        )}
        {items.map((it, i) => it.kind === 'user' ? (
          <div key={i} className={`self-end max-w-[92%] rounded-xl bg-accent2/30 border border-accent/40 px-3 py-2 fade-in ${isRtl(it.text) ? 'rtl' : ''}`}>
            {it.files?.length ? <div className="text-[11px] text-mute mb-1">📎 {it.files.join(', ')}</div> : null}<div className="whitespace-pre-wrap break-words selectable">{it.text}</div>
          </div>
        ) : it.kind === 'ai' ? (
          <div key={i} className={`fade-in ${isRtl(it.text) ? 'rtl' : ''}`}><Markdown text={it.text} />{it.live && <span className="dot text-accent">▍</span>}</div>
        ) : it.kind === 'note' ? <div key={i} className="text-[11px] text-mute italic">{it.text}</div>
        : it.kind === 'sources' ? (
          <details key={i} className="text-[12px] border border-line rounded-lg px-2 py-1 bg-bg"><summary className="cursor-pointer">🔗 Sources ({it.sources.length}) - verify important claims yourself</summary>
            <ul className="mt-1 flex flex-col gap-0.5">{it.sources.map(x => <li key={x.url} className="truncate"><a className="text-accent underline" href={x.url} target="_blank" rel="noreferrer">{x.title || x.url}</a> <span className="text-mute">{(() => { try { const u = new URL(x.url); return u.hostname + (u.protocol === 'https:' ? '' : ' ⚠ http') } catch { return '' } })()}</span></li>)}</ul></details>
        ) : it.kind === 'tool' ? (
          <details key={i} className="rounded-lg border border-line bg-bg px-2 py-1 text-[12px] fade-in">
            <summary className="cursor-pointer truncate"><span className={it.result === undefined ? 'dot' : ''}>{TOOL_ICON[it.name] || '🔧'}</span> <b>{it.name}</b> <span className="text-mute">{it.args.path || it.args.command || it.args.query || it.args.url || it.args.expression || ''}</span> {it.error && <span className="text-red-400">failed</span>}</summary>
            <pre className="mt-1 max-h-48 overflow-auto font-mono text-[11px] text-mute whitespace-pre-wrap selectable">{it.name === 'write_file' ? String(it.args.content).slice(0, 1500) : ''}{it.result ?? 'running…'}</pre>
          </details>
        ) : it.kind === 'change' ? (
          <div key={i} className="flex items-center gap-2 text-[12px] border border-accent/30 rounded-lg px-2 py-1 bg-accent/5 fade-in">
            <span className="truncate flex-1 font-mono">{it.change.before === null ? '＋' : it.change.after === null ? '−' : '~'} {it.change.rel}</span>
            <button className="btn !py-0 !px-1.5" onClick={() => setState({ diff: { path: it.change.rel, before: it.change.before ?? '', after: it.change.after ?? '', changeId: it.change.id } })}>Diff</button>
            <button className="btn !py-0 !px-1.5 btn-danger" onClick={async () => { try { await api.revert(it.change.id); toast('Reverted ' + it.change.rel, 'ok'); bumpExplorer(); syncOpenTabs() } catch (e: any) { toast(e.message, 'error') } }}>{tr(lang, 'revert')}</button>
          </div>
        ) : <div key={i} className="text-red-300 bg-red-950/50 border border-red-900 rounded-lg px-3 py-2 selectable whitespace-pre-wrap break-words">⚠ {it.text}</div>)}

        {approval && (
          <div className="rounded-xl border border-amber-500/60 bg-amber-500/10 p-3 fade-in">
            <div className="font-medium mb-1">{approval.kind === 'paid' ? '💳' : approval.kind === 'delete' ? '🗑' : approval.kind === 'edit' ? '📝' : '⚠'} {approval.title}</div>
            <pre className="text-[12px] font-mono whitespace-pre-wrap break-all text-mute mb-2 selectable">{approval.detail}</pre>
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={() => decide(true)}>{tr(lang, 'approve')}</button><button className="btn btn-danger" onClick={() => decide(false)}>{tr(lang, 'reject')}</button>
              {approval.diff && <button className="btn" onClick={() => setState({ diff: { path: approval.diff!.path, before: approval.diff!.before, after: approval.diff!.after } })}>View diff</button>}
            </div>
          </div>
        )}
        {busy && !approval && <div className="text-mute text-xs flex items-center gap-2"><span className="dot">●</span><span className="dot" style={{ animationDelay: '.2s' }}>●</span><span className="dot" style={{ animationDelay: '.4s' }}>●</span>{status}<span className="opacity-60">· {secs}s</span></div>}
      </div>

      {tasks.length > 0 && (
        <div className="px-3 pb-1 text-[12px]">
          <div className="flex items-center gap-2 text-mute"><span>Tasks {done}/{tasks.length}</span><div className="flex-1 h-1.5 rounded bg-panel2 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(done / tasks.length) * 100}%` }} /></div><button onClick={() => setTasks([])} title="hide">×</button></div>
          <div className="max-h-24 overflow-auto mt-1">{tasks.map(t => <div key={t.id} className={t.status === 'done' ? 'text-mute line-through' : t.status === 'doing' ? 'text-accent' : ''}>{t.status === 'done' ? '☑' : t.status === 'doing' ? '▶' : '☐'} {t.title}</div>)}</div>
        </div>)}

      <div className="px-2 pb-1 text-[11px] text-mute flex items-center gap-2 flex-wrap">
        {routed && <span title="Model chosen by AUTO">⚡ {routed}</span>}
        {s && <span title="Token usage of this chat session (this app run). Cost is an ESTIMATE from public list prices and may be outdated; 'n/a' = price unknown.">Σ {fmtTok(usage.inT)} in / {fmtTok(usage.outT)} out · ≈ {fmtCost(usage.cost)}</span>}
      </div>

      <div className="p-2 border-t border-line shrink-0 relative">
        {files.length > 0 && <div className="flex flex-wrap gap-1 mb-1">{files.map((f, i) => (
          <span key={i} className="text-[11px] bg-panel2 border border-line rounded px-1.5 py-0.5 flex items-center gap-1">
            {f.mime.startsWith('image/') ? <img src={`data:${f.mime};base64,${f.data}`} className="w-6 h-6 object-cover rounded" /> : f.mime.startsWith('audio/') ? '🎙' : f.mime.startsWith('video/') ? '🎬' : '📄'}{f.name}{f.frames ? ` (${f.frames.length} frames)` : ''} <button onClick={() => setFiles(x => x.filter((_, j) => j !== i))}>×</button></span>))}</div>}
        {/^\/[a-z]*$/i.test(input) && <div className="absolute bottom-full left-2 right-2 mb-1 card !p-1 max-h-64 overflow-auto z-30 shadow-2xl fade-in">
          {WIZARDS.filter(k => k.cmd.startsWith(input.slice(1).toLowerCase())).map(k => <button key={k.cmd} className="w-full text-left px-2 py-1 rounded hover:bg-panel2 flex gap-2" onClick={() => { setInput(''); setWizard(k) }}><b className="text-accent w-20 shrink-0">/{k.cmd}</b><span>{k.title}</span><span className="text-mute truncate">· {k.hint}</span><span className="ml-auto text-[10px] text-accent">guided</span></button>)}
          {SKILLS.filter(k => k.cmd.startsWith(input.slice(1).toLowerCase())).map(k => <button key={k.cmd} className="w-full text-left px-2 py-1 rounded hover:bg-panel2 flex gap-2" onClick={() => { setInput('/' + k.cmd + ' '); ta.current?.focus() }}><b className="text-accent w-20 shrink-0">/{k.cmd}</b><span>{k.title}</span><span className="text-mute truncate">· {k.hint}</span></button>)}
        </div>}
        <textarea ref={ta} className={`inp resize-none w-full max-h-40 ${isRtl(input) ? 'rtl' : ''}`} rows={2} value={input} placeholder={tr(lang, 'placeholder') + '  (type / for commands)'} onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} onPaste={onPaste} />
        <div className="flex items-center gap-1 mt-1 flex-wrap">
          <div className="relative">
            <button className="btn !px-2 !py-1 text-base" title="Attach" onClick={() => setMenu(menu ? '' : 'attach')}>＋</button>
            {menu === 'attach' && <div className="absolute bottom-9 left-0 z-30 card !p-1 w-52 shadow-2xl fade-in">
              {[['📎', 'Files, images, video, audio, PDF, ZIP…', pick], ['📁', 'Whole folder…', folder], ['🖥', 'Screenshot of my screen', shot], ['🔗', 'Website link…', link]].map(([i, l, f]: any) => <button key={l} className="w-full text-left px-2 py-1.5 rounded hover:bg-panel2" onClick={f}>{i} {l}</button>)}
              <div className="text-[10px] text-mute px-2 pt-1">Also: paste (Ctrl+V) or drag &amp; drop.</div></div>}
          </div>
          <button className={`btn !px-2 !py-1 ${recording ? 'btn-danger !border-red-500' : ''}`} title={recording ? 'Stop recording' : 'Record voice message'} onClick={mic}>{recording ? <span className="dot">⏺</span> : '🎤'}</button>
          <button className="btn !px-2 !py-1" title="Take a photo with the camera" onClick={() => setCam(true)}>📷</button>
          <button className="btn !px-2 !py-1" title="Screen share / live voice (PIX LIVE)" onClick={() => setState({ live: true })}>🖥️</button>
          <button className={`btn !px-2 !py-1 ${o.gadgets.length ? '!border-accent' : ''}`} title="Gadgets" onClick={() => setState({ gadgetsOpen: true })}>🧰{o.gadgets.length ? <b className="text-accent">{o.gadgets.length}</b> : null}</button>
          <button className={`btn !px-2 !py-1 ${o.deep ? '!border-accent text-white' : ''}`} title="Deep thinking: slower, more careful, costs more" onClick={() => setState(st => ({ runOpts: { ...st.runOpts, deep: !st.runOpts.deep } }))}>🧠</button>
          <button className={`btn !px-2 !py-1 ${o.web ? '!border-accent text-white' : ''}`} title="Let the AI search and read the web" onClick={() => setState(st => ({ runOpts: { ...st.runOpts, web: !st.runOpts.web } }))}>🌐</button>
          <button className={`btn !px-2 !py-1 text-[11px] ${o.multi ? '!border-accent text-white' : ''}`} title="MULTI AI: other models review and improve the answer (chat mode, costs more)" onClick={() => setState(st => ({ runOpts: { ...st.runOpts, multi: !st.runOpts.multi } }))}>MULTI</button>
          <span className="flex-1" />
          {busy ? <button className="btn btn-danger" onClick={stop}>■ {tr(lang, 'stop')}</button> : <button className="btn btn-primary" onClick={() => send()}>{tr(lang, 'send')} ➤</button>}
        </div>
        <div className="flex items-center gap-1 mt-1">
          <select className="inp !w-auto !py-0.5" value={auto ? 'auto' : provider} onChange={async e => { if (e.target.value === 'auto') setState(st => ({ runOpts: { ...st.runOpts, auto: true } })); else { setState(st => ({ runOpts: { ...st.runOpts, auto: false } })); setState({ settings: await api.setSettings({ provider: e.target.value as Provider }) }) } }}>
            <option value="auto">⚡ AUTO</option>{PROVIDERS.map(p => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}</select>
          {!auto && <><input className="inp !py-0.5 flex-1 min-w-0" list="model-list" value={model} placeholder="model id" onChange={e => setState(st => ({ settings: st.settings && { ...st.settings, models: { ...st.settings.models, [provider]: e.target.value } } }))} onBlur={async () => setState({ settings: await api.setSettings({ models: getState().settings!.models }) })} /><datalist id="model-list">{models.map(m => <option key={m} value={m} />)}</datalist></>}
          {auto && <span className="text-[11px] text-mute flex-1">AUTO picks the best available model per request (quality / speed / cost).</span>}
        </div>
      </div>
      {wizard && <WizardModal w={wizard} hasProject={!!project} onClose={() => setWizard(null)} onSubmit={a => { const w = wizard; setWizard(null); if (mode !== 'agent') setState({ chatMode: 'agent' }); send({ prompt: w.build(a), display: `/${w.cmd} - ${w.title}\n` + w.fields.map(f => a[f.id] ? `• ${f.label.replace(/\?$/, '')}: ${a[f.id]}` : '').filter(Boolean).join('\n'), profile: w.profile }) }} />}
      {cam && <CameraModal onClose={() => setCam(false)} onShot={a => { setFiles(x => [...x, a]); setCam(false) }} />}
    </div>
  )
}

function WizardModal({ w, hasProject, onClose, onSubmit }: { w: Wizard; hasProject: boolean; onClose: () => void; onSubmit: (a: Record<string, string>) => void }) {
  const [a, setA] = useState<Record<string, string>>(() => Object.fromEntries(w.fields.filter(f => f.def).map(f => [f.id, f.def!]))); const [err, setErr] = useState('')
  const toggle = (id: string, o: string) => { const cur = (a[id] || '').split(', ').filter(Boolean); setA({ ...a, [id]: (cur.includes(o) ? cur.filter(x => x !== o) : [...cur, o]).join(', ') }) }
  const submit = () => { const m = missingFields(w, a); if (m.length) return setErr('Please fill in: ' + m.join(' · ')); if (!hasProject) return setErr('Open or create a project first (Home → New project) - the AI needs a folder to build in.'); onSubmit(a) }
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center fade-in" onMouseDown={onClose}>
      <div className="card w-[640px] max-w-[96vw] max-h-[88vh] overflow-auto" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center mb-1"><h3 className="font-bold text-lg glow-text">/{w.cmd} · {w.title}</h3><span className="flex-1" /><button className="btn" onClick={onClose}>Cancel</button></div>
        <div className="text-mute text-xs mb-3">Answer a few questions - the more detail, the better the result. Skip what you don't care about; the AI will decide sensibly.</div>
        <div className="grid gap-3">
          {w.fields.map(f => (
            <div key={f.id}>
              <div className="text-sm mb-1">{f.label}{f.required && <span className="text-accent"> *</span>}</div>
              {f.kind === 'text' && <input className="inp" placeholder={f.placeholder} value={a[f.id] || ''} onChange={e => setA({ ...a, [f.id]: e.target.value })} />}
              {f.kind === 'long' && <textarea className="inp resize-none" rows={3} placeholder={f.placeholder} value={a[f.id] || ''} onChange={e => setA({ ...a, [f.id]: e.target.value })} />}
              {f.kind === 'choice' && <div className="flex flex-wrap gap-1.5">{f.options!.map(o => <button key={o} className={`btn !py-1 ${a[f.id] === o ? '!border-accent bg-accent/20 text-white' : ''}`} onClick={() => setA({ ...a, [f.id]: o })}>{o}</button>)}</div>}
              {f.kind === 'multi' && <div className="flex flex-wrap gap-1.5">{f.options!.map(o => <button key={o} className={`btn !py-1 ${(a[f.id] || '').split(', ').includes(o) ? '!border-accent bg-accent/20 text-white' : ''}`} onClick={() => toggle(f.id, o)}>{o}</button>)}</div>}
            </div>))}
        </div>
        {err && <div className="text-red-300 text-sm mt-3">{err}</div>}
        <div className="flex justify-end gap-2 mt-4"><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={submit}>Start building ➤</button></div>
      </div>
    </div>
  )
}

function CameraModal({ onClose, onShot }: { onClose: () => void; onShot: (a: Attachment) => void }) {
  const v = useRef<HTMLVideoElement>(null); const [err, setErr] = useState('')
  useEffect(() => { let st: MediaStream; navigator.mediaDevices.getUserMedia({ video: true }).then(s => { st = s; if (v.current) { v.current.srcObject = s; v.current.play() } }).catch(e => setErr(e.message)); return () => st?.getTracks().forEach(t => t.stop()) }, [])
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center" onMouseDown={onClose}>
      <div className="card w-[560px] max-w-[95vw]" onMouseDown={e => e.stopPropagation()}>
        {err ? <div className="text-red-300 mb-3">Camera unavailable: {err}</div> : <video ref={v} className="w-full rounded-lg bg-black" muted playsInline />}
        <div className="flex gap-2 mt-3 justify-end"><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!!err} onClick={() => v.current && onShot({ ...captureFrame(v.current), name: 'camera-' + Date.now() + '.jpg' })}>Take photo</button></div>
      </div>
    </div>
  )
}

export function Chat() {
  const project = useStore(s => s.project); const lang = useStore(s => s.settings?.language || 'en'); const mode = useStore(s => s.chatMode); const profile = useStore(s => s.profile); const pendingConv = useStore(s => s.pendingConv)
  const [reload, setReload] = useState(0); const [convs, setConvs] = useState<ConvInfo[]>([]); const [activeId, setActiveId] = useState('main'); const [busyMap, setBusyMap] = useState<Record<string, boolean>>({})
  const projPath = project?.path || null
  useEffect(() => { api.convs(projPath).then(l => { setConvs(l); setActiveId(l.find(c => c.id === activeId)?.id || l[0]?.id || 'main') }) }, [projPath])
  useEffect(() => { if (pendingConv && convs.find(c => c.id === pendingConv)) { setActiveId(pendingConv); setState({ pendingConv: null }) } else if (pendingConv) api.convs(projPath).then(l => { setConvs(l); setActiveId(pendingConv); setState({ pendingConv: null }) }) }, [pendingConv])
  useEffect(() => { const h = (e: any) => setConvs(l => l.map(c => c.id === e.detail.id ? { ...c, title: e.detail.title } : c)); window.addEventListener('conv-title', h); return () => window.removeEventListener('conv-title', h) }, [])
  const create = async () => { const c = await api.convCreate(projPath, 'New chat'); setConvs(l => [...l, c]); setActiveId(c.id) }
  const close = async (c: ConvInfo) => { if (convs.length === 1) return toast('Keep at least one conversation', 'info'); if (!(await confirmDialog(`Delete conversation "${c.title}"?`))) return; await api.convDelete(projPath, c.id); const l = convs.filter(x => x.id !== c.id); setConvs(l); if (activeId === c.id) setActiveId(l[0].id) }
  const rename = async (c: ConvInfo) => { const t = await promptText('Rename conversation', c.title); if (!t) return; await api.convRename(projPath, c.id, t); setConvs(l => l.map(x => x.id === c.id ? { ...x, title: t } : x)) }
  return (
    <div className="flex flex-col h-full bg-panel border-l border-line min-w-0">
      <div className="flex items-center gap-1 px-1 h-9 border-b border-line shrink-0 overflow-x-auto">
        {convs.map(c => <div key={c.id} onClick={() => setActiveId(c.id)} onDoubleClick={() => rename(c)} title="Double-click to rename" className={`group flex items-center gap-1 px-2 py-1 rounded cursor-pointer whitespace-nowrap max-w-[150px] ${c.id === activeId ? 'bg-panel2 text-white' : 'text-mute hover:text-fg'}`}>
          {busyMap[c.id] && <span className="dot text-accent">●</span>}<span className="truncate">{c.title}</span><span className="opacity-0 group-hover:opacity-100 hover:text-red-400" onClick={e => { e.stopPropagation(); close(c) }}>×</span></div>)}
        <button className="px-2 text-mute hover:text-white" title="New parallel conversation" onClick={create}>＋</button>
      </div>
      <div className="flex items-center gap-1 px-2 h-9 border-b border-line shrink-0">
        <div className="flex rounded-md overflow-hidden border border-line">
          {(['chat', 'agent'] as const).map(m => <button key={m} onClick={() => setState({ chatMode: m })} className={`px-2.5 py-0.5 ${mode === m ? 'bg-accent text-white' : 'text-mute hover:text-fg'}`}>{tr(lang, m === 'chat' ? 'chat' : 'agentMode')}</button>)}
        </div>
        <select className="inp !w-auto !py-0.5 ml-1" value={profile} onChange={e => setState({ profile: e.target.value as ProfileId })} title="Expert profile">
          {(Object.keys(PROFILES) as ProfileId[]).map(p => <option key={p} value={p}>{PROFILES[p].title}</option>)}
        </select>
        <button className="btn !py-0.5 ml-auto" onClick={async () => { await api.clearChat(projPath, activeId); setReload(r => r + 1) }}>{tr(lang, 'clear')}</button>
      </div>
      <div className="flex-1 min-h-0 relative">
        {convs.map(c => <Thread key={c.id + ':' + (c.id === activeId ? reload : 0)} conv={c} active={c.id === activeId} onBusy={(id, b) => setBusyMap(m => ({ ...m, [id]: b }))} />)}
      </div>
      <GadgetsHint />
    </div>
  )
}
function GadgetsHint() { const o = useStore(s => s.runOpts); const names = GADGETS.filter(g => o.gadgets.includes(g.id)).map(g => g.icon).join(' '); return names ? <div className="px-3 pb-1 text-[11px] text-mute">Gadgets on: {names}</div> : null }
