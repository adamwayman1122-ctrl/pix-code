import { useCallback, useEffect, useState } from 'react'
import { api, baseName, joinPath } from '../lib/api'
import { useStore, setState, toast } from '../lib/store'
import { openFile, bumpExplorer, closeTab } from '../lib/actions'
import { promptText, confirmDialog } from './Dialogs'
import { tr } from '../lib/i18n'
import type { DirEntry, FileChange, SearchHit } from '../../shared/types'
import type { Snapshot } from '../lib/api'
import { GitPanel } from './GitPanel'

function Node({ e, depth, rev }: { e: DirEntry; depth: number; rev: number }) {
  const [open, setOpen] = useState(false)
  const [kids, setKids] = useState<DirEntry[] | null>(null)
  const active = useStore(s => s.active)
  const load = useCallback(() => api.readDir(e.path).then(setKids).catch(() => setKids([])), [e.path])
  useEffect(() => { if (open) load() }, [open, rev, load])
  const parent = e.isDir ? e.path : e.path.replace(/[\\/][^\\/]*$/, '')
  const act = async (kind: 'file' | 'dir' | 'rename' | 'del') => {
    try {
      if (kind === 'file' || kind === 'dir') {
        const name = await promptText(kind === 'file' ? 'New file name' : 'New folder name'); if (!name) return
        const target = joinPath(parent, name)
        if (kind === 'file') { await api.writeFile(target, ''); bumpExplorer(); openFile(target) } else { await api.mkdir(target); bumpExplorer() }
        if (e.isDir) setOpen(true)
      } else if (kind === 'rename') {
        const name = await promptText('Rename to', e.name); if (!name || name === e.name) return
        await api.rename(e.path, joinPath(e.path.replace(/[\\/][^\\/]*$/, ''), name))
        closeTab(e.path); bumpExplorer()
      } else if (await confirmDialog(`Move "${e.name}" to the trash?`)) { await api.trash(e.path); closeTab(e.path); bumpExplorer() }
    } catch (x: any) { toast(x.message, 'error') }
  }
  return (
    <div>
      <div className={`group flex items-center h-[22px] cursor-pointer hover:bg-panel2 ${active === e.path ? 'bg-panel2 text-white' : ''}`} style={{ paddingLeft: 8 + depth * 12 }}
        onClick={() => (e.isDir ? setOpen(!open) : openFile(e.path))}>
        <span className="w-4 text-mute text-[10px]">{e.isDir ? (open ? '▾' : '▸') : ''}</span>
        <span className="truncate flex-1">{e.isDir ? '📁 ' : ''}{e.name}</span>
        <span className="hidden group-hover:flex gap-1 pr-1 text-mute" onClick={ev => ev.stopPropagation()}>
          {e.isDir && <><button title="New file" onClick={() => act('file')}>＋</button><button title="New folder" onClick={() => act('dir')}>▣</button></>}
          <button title="Rename" onClick={() => act('rename')}>✎</button><button title="Delete" onClick={() => act('del')}>🗑</button>
        </span>
      </div>
      {open && kids?.map(k => <Node key={k.path} e={k} depth={depth + 1} rev={rev} />)}
    </div>
  )
}

function Files() {
  const project = useStore(s => s.project); const rev = useStore(s => s.explorerRev)
  const [items, setItems] = useState<DirEntry[]>([])
  useEffect(() => { if (project) api.readDir(project.path).then(setItems).catch(() => setItems([])) }, [project, rev])
  if (!project) return null
  const newIn = async (dir: boolean) => { const n = await promptText(dir ? 'New folder name' : 'New file name'); if (!n) return; const t = joinPath(project.path, n); try { dir ? await api.mkdir(t) : await api.writeFile(t, ''); bumpExplorer(); if (!dir) openFile(t) } catch (e: any) { toast(e.message, 'error') } }
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 h-8 shrink-0 text-mute uppercase text-[11px] tracking-wider">
        <span className="truncate">{project.name}</span>
        <span className="flex gap-2"><button title="New file" onClick={() => newIn(false)}>＋</button><button title="New folder" onClick={() => newIn(true)}>▣</button><button title="Refresh" onClick={bumpExplorer}>⟳</button><button title="Reveal in file manager" onClick={() => api.reveal(project.path)}>↗</button></span>
      </div>
      <div className="flex-1 overflow-auto pb-4">{items.map(i => <Node key={i.path} e={i} depth={0} rev={rev} />)}</div>
    </div>
  )
}

function Search() {
  const project = useStore(s => s.project)
  const [q, setQ] = useState(''); const [r, setR] = useState(''); const [regex, setRegex] = useState(false); const [cs, setCs] = useState(false)
  const [hits, setHits] = useState<SearchHit[]>([]); const [busy, setBusy] = useState(false)
  if (!project) return null
  const run = async () => { setBusy(true); try { setHits(await api.search(project.path, q, { regex, caseSensitive: cs })) } catch (e: any) { toast(e.message, 'error') } setBusy(false) }
  const replace = async () => {
    if (!q || !(await confirmDialog(`Replace every match of "${q}" with "${r}" in all project files?\nThis writes to disk (open tabs reload).`))) return
    try { const x = await api.replaceAll(project.path, q, r, { regex, caseSensitive: cs }); toast(`Replaced ${x.replacements} in ${x.files} files`, 'ok'); setHits([]); bumpExplorer(); import('../lib/actions').then(a => a.syncOpenTabs()) } catch (e: any) { toast(e.message, 'error') }
  }
  return (
    <div className="p-2 flex flex-col gap-2 h-full">
      <input className="inp" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && run()} />
      <input className="inp" placeholder="Replace with" value={r} onChange={e => setR(e.target.value)} />
      <div className="flex gap-3 text-mute items-center">
        <label className="flex gap-1"><input type="checkbox" checked={regex} onChange={e => setRegex(e.target.checked)} />Regex</label>
        <label className="flex gap-1"><input type="checkbox" checked={cs} onChange={e => setCs(e.target.checked)} />Aa</label>
        <button className="btn ml-auto" onClick={run}>{busy ? '…' : 'Find'}</button><button className="btn btn-danger" onClick={replace}>Replace all</button>
      </div>
      <div className="text-mute">{hits.length} results</div>
      <div className="flex-1 overflow-auto">
        {hits.map((h, i) => (
          <div key={i} className="px-1 py-0.5 hover:bg-panel2 cursor-pointer" onClick={() => openFile(h.file, h.line)}>
            <div className="text-accent truncate">{baseName(h.file)}:{h.line}</div><div className="text-mute truncate font-mono text-[11px]">{h.text}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Changes() {
  const project = useStore(s => s.project); const lang = useStore(s => s.settings?.language || 'en')
  const [list, setList] = useState<FileChange[]>([]); const rev = useStore(s => s.explorerRev)
  useEffect(() => { if (project) api.changes(project.path).then(setList) }, [project, rev])
  if (!project) return null
  const revert = async (c: FileChange) => { try { await api.revert(c.id); toast(`Reverted ${c.rel}`, 'ok'); bumpExplorer(); (await import('../lib/actions')).syncOpenTabs() } catch (e: any) { toast(e.message, 'error') } }
  return (
    <div className="p-2 overflow-auto h-full">
      <div className="text-mute mb-2">{tr(lang, 'changes')} - every file the AI wrote this session. Review the diff or revert.</div>
      {list.length === 0 && <div className="text-mute italic">Nothing yet.</div>}
      {list.map(c => (
        <div key={c.id} className="card !p-2 mb-2">
          <div className="truncate font-mono text-[12px]">{c.before === null ? '＋ ' : c.after === null ? '− ' : '~ '}{c.rel}</div>
          <div className="flex gap-2 mt-1.5"><button className="btn !py-0.5" onClick={() => setState({ diff: { path: c.rel, before: c.before ?? '', after: c.after ?? '', changeId: c.id } })}>Diff</button><button className="btn !py-0.5 btn-danger" onClick={() => revert(c)}>{tr(lang, 'revert')}</button></div>
        </div>
      ))}
    </div>
  )
}

function Versions() {
  const project = useStore(s => s.project); const [snaps, setSnaps] = useState<Snapshot[]>([]); const [sel, setSel] = useState<string | null>(null); const [diff, setDiff] = useState<{ path: string; status: string }[]>([])
  const load = () => project && api.snaps(project.path).then(setSnaps); useEffect(() => { load() }, [project])
  if (!project) return null
  const open = async (id: string) => { setSel(id); setDiff(await api.snapDiff(project.path, id)) }
  const restore = async (id: string, only?: string) => { if (!(await confirmDialog(only ? `Restore ${only} from this backup?` : 'Restore the WHOLE project to this backup? Current state is backed up first.'))) return; try { const n = await api.snapRestore(project.path, id, only); toast(`Restored ${n} file(s)`, 'ok'); bumpExplorer(); (await import('../lib/actions')).syncOpenTabs(); load(); open(id) } catch (e: any) { toast(e.message, 'error') } }
  return (
    <div className="p-2 overflow-auto h-full">
      <div className="flex gap-2 mb-2"><button className="btn btn-primary" onClick={async () => { const l = await promptText('Backup name', 'manual backup'); if (l === null) return; const s = await api.snapCreate(project.path, l); toast(s ? `Backup saved (${s.files} files)` : 'Nothing to back up', s ? 'ok' : 'info'); load() }}>＋ Backup now</button></div>
      <div className="text-mute text-xs mb-2">Backups are created automatically before every agent run and before restores (last 25 kept).</div>
      {snaps.map(sn => (
        <div key={sn.id} className={`card !p-2 mb-2 ${sel === sn.id ? '!border-accent' : ''}`}>
          <div className="truncate">{sn.label}</div><div className="text-mute text-[11px]">{new Date(sn.ts).toLocaleString()} · {sn.files} files · {(sn.bytes / 1024).toFixed(0)} KB</div>
          <div className="flex gap-2 mt-1"><button className="btn !py-0.5" onClick={() => open(sn.id)}>Compare</button><button className="btn !py-0.5 btn-danger" onClick={() => restore(sn.id)}>Restore all</button></div>
          {sel === sn.id && <div className="mt-2 text-[12px]">{!diff.length && <div className="text-mute">Identical to the current project.</div>}{diff.map(d => <div key={d.path} className="flex items-center gap-1 font-mono"><span className={d.status === 'deleted' ? 'text-red-400' : d.status === 'added' ? 'text-emerald-400' : 'text-amber-400'}>{d.status[0].toUpperCase()}</span><span className="truncate flex-1">{d.path}</span>{d.status !== 'added' && <button className="btn !py-0 !px-1" onClick={() => restore(sn.id, d.path)}>restore</button>}</div>)}</div>}
        </div>))}
      {!snaps.length && <div className="text-mute italic">No backups yet.</div>}
    </div>
  )
}

export function SidePanel() {
  const tab = useStore(s => s.sideTab); const project = useStore(s => s.project); const lang = useStore(s => s.settings?.language || 'en')
  const tabs: [typeof tab, string][] = [['files', tr(lang, 'explorer')], ['search', tr(lang, 'search')], ['changes', 'AI'], ['versions', 'Versions'], ['git', 'Git']]
  return (
    <div className="flex flex-col h-full bg-panel border-r border-line text-[13px]">
      <div className="flex border-b border-line shrink-0">{tabs.map(([id, label]) => <button key={id} onClick={() => setState({ sideTab: id })} className={`flex-1 h-9 ${tab === id ? 'text-white tab-active' : 'text-mute hover:text-fg'}`}>{label}</button>)}</div>
      <div className="flex-1 min-h-0">{!project ? <div className="p-3 text-mute">{tr(lang, 'noProject')}</div> : tab === 'files' ? <Files /> : tab === 'search' ? <Search /> : tab === 'changes' ? <Changes /> : tab === 'git' ? <GitPanel /> : <Versions />}</div>
    </div>
  )
}
