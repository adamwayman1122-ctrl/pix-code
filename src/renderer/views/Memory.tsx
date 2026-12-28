import { useEffect, useState } from 'react'
import { api, type ChatHit } from '../lib/api'
import { useStore, setState, toast } from '../lib/store'
import { openProject } from '../lib/actions'
import { confirmDialog } from '../components/Dialogs'
import type { MemoryItem } from '../../shared/types'

export function Memory() {
  const project = useStore(s => s.project); const enabled = useStore(s => s.settings?.memoryEnabled)
  const [items, setItems] = useState<MemoryItem[]>([]); const [text, setText] = useState(''); const [scope, setScope] = useState<'global' | 'project'>('global'); const [q, setQ] = useState(''); const [hits, setHits] = useState<ChatHit[] | null>(null); const [edit, setEdit] = useState<{ id: string; text: string } | null>(null)
  const load = () => api.memory().then(setItems); useEffect(() => { load() }, [])
  const add = async () => { if (!text.trim()) return; try { await api.memoryAdd(text, scope, project?.path); setText(''); load() } catch (e: any) { toast(e.message, 'error') } }
  const personal = items.filter(m => m.scope === 'global'); const proj = items.filter(m => m.scope === 'project' && m.project === project?.path); const other = items.filter(m => m.scope === 'project' && m.project !== project?.path)
  const Row = ({ m }: { m: MemoryItem }) => (
    <div className="flex items-start gap-2 py-1.5 border-b border-line">
      {edit?.id === m.id ? <><input className="inp" value={edit.text} onChange={e => setEdit({ id: m.id, text: e.target.value })} autoFocus /><button className="btn" onClick={async () => { await api.memoryUpdate(m.id, edit.text); setEdit(null); load() }}>Save</button></> : <>
        <span className="flex-1 selectable whitespace-pre-wrap">{m.text}<span className="text-mute text-[11px] block">{new Date(m.created).toLocaleString()}{m.project ? ' · ' + m.project.split(/[\\/]/).pop() : ''}</span></span>
        <button className="btn !py-0.5" onClick={() => setEdit({ id: m.id, text: m.text })}>Edit</button><button className="btn btn-danger !py-0.5" onClick={async () => { if (await confirmDialog('Delete this memory?')) { await api.memoryDelete(m.id); load() } }}>Delete</button></>}
    </div>)
  const go = async (h: ChatHit) => { if (h.project && h.project !== project?.path) await openProject(h.project); setState({ view: project || h.project ? 'editor' : 'home', chatOpen: true, pendingConv: h.conv.id }) }
  return (
    <div className="h-full overflow-auto p-8 fade-in"><div className="max-w-3xl mx-auto grid gap-4">
      <h1 className="text-2xl font-bold glow-text">PIX Memory</h1>
      <div className="text-mute text-sm">What the AI remembers. Personal memory applies everywhere; project memory only inside its project. The AI saves things itself when you state lasting preferences or decisions - you can always edit or delete them. {enabled === false && <b className="text-amber-400">Memory is switched off in Settings (nothing is sent to the model).</b>}</div>
      <div className="card"><div className="flex gap-2"><select className="inp !w-40" value={scope} onChange={e => setScope(e.target.value as any)}><option value="global">Personal</option><option value="project" disabled={!project}>This project</option></select><input className="inp" placeholder="e.g. I prefer TypeScript and dark neon designs" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} /><button className="btn btn-primary" onClick={add}>Add</button></div></div>
      <div className="card"><div className="font-medium mb-1">Personal ({personal.length})</div>{personal.map(m => <Row key={m.id} m={m} />)}{!personal.length && <div className="text-mute italic">Nothing saved.</div>}</div>
      <div className="card"><div className="font-medium mb-1">{project ? `Project: ${project.name}` : 'Project'} ({proj.length})</div>{proj.map(m => <Row key={m.id} m={m} />)}{!proj.length && <div className="text-mute italic">{project ? 'Nothing saved for this project.' : 'Open a project to see its memory.'}</div>}</div>
      {other.length > 0 && <details className="card"><summary className="cursor-pointer">Other projects ({other.length})</summary>{other.map(m => <Row key={m.id} m={m} />)}</details>}
      <div className="card"><div className="font-medium mb-2">Search past conversations</div>
        <div className="flex gap-2"><input className="inp" placeholder="Search all saved chats…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={async e => { if (e.key === 'Enter') setHits(await api.searchChats(q, project?.path || null)) }} /><button className="btn" onClick={async () => setHits(await api.searchChats(q, project?.path || null))}>Search</button></div>
        {hits && <div className="mt-2">{!hits.length && <div className="text-mute italic">No matches.</div>}{hits.map((h, i) => <button key={i} className="block w-full text-left py-1.5 border-b border-line hover:bg-panel2 px-1" onClick={() => go(h)}><span className="text-accent">{h.conv.title}</span> <span className="text-mute text-[11px]">{h.project ? h.project.split(/[\\/]/).pop() : 'general'} · {h.role}</span><div className="text-mute text-xs truncate">{h.snippet}</div></button>)}</div>}</div>
    </div></div>
  )
}
