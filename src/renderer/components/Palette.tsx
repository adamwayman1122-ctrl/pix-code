import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, getState } from '../lib/store'
import { openFile, runProject, stopRun } from '../lib/actions'
import { fuzzyFilter } from '../../shared/fuzzy'

interface Cmd { id: string; label: string; hint?: string; run: () => void }
const cmds = (): Cmd[] => {
  const s = getState(); const has = !!s.project
  const list: Cmd[] = [
    { id: 'home', label: 'Go to Home', run: () => setState({ view: 'home' }) }, { id: 'settings', label: 'Open Settings', run: () => setState({ view: 'settings' }) },
    { id: 'memory', label: 'Open Memory', run: () => setState({ view: 'memory' }) }, { id: 'browser', label: 'Open built-in browser', run: () => setState({ view: 'browser' }) },
    { id: 'design', label: 'Open PIX Design', run: () => setState({ view: 'design' }) }, { id: 'github', label: 'Open GitHub view', run: () => setState({ view: 'github' }) },
    { id: 'chat', label: 'Toggle AI chat', hint: 'Ctrl+Shift+L', run: () => setState(x => ({ chatOpen: !x.chatOpen })) },
    { id: 'gadgets', label: 'Open Gadgets', run: () => setState({ gadgetsOpen: true }) }, { id: 'live', label: 'Start PIX LIVE (voice)', run: () => setState({ live: true }) },
    { id: 'mode-chat', label: 'Chat mode (AI never touches files)', run: () => setState({ chatMode: 'chat' }) }, { id: 'mode-agent', label: 'Agent mode (AI can edit files and run commands)', run: () => setState({ chatMode: 'agent' }) },
  ]
  if (has) list.push(
    { id: 'run', label: 'Run project', run: runProject }, { id: 'stop', label: 'Stop running program', run: stopRun },
    { id: 'term', label: 'Toggle terminal', run: () => setState(x => ({ terminalOpen: !x.terminalOpen })) }, { id: 'publish', label: 'Publish website to Netlify…', run: () => setState({ publishOpen: true }) },
    { id: 'git', label: 'Show Git panel', run: () => setState({ view: 'editor', sideTab: 'git' }) }, { id: 'versions', label: 'Show backups / versions', run: () => setState({ view: 'editor', sideTab: 'versions' }) },
    { id: 'search', label: 'Search in project', run: () => setState({ view: 'editor', sideTab: 'search' }) }, { id: 'win', label: 'Open project in new window', run: () => api.newWindow(s.project!.path) })
  return list
}

export function Palette() {
  const mode = useStore(s => s.palette); const project = useStore(s => s.project)
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0); const [files, setFiles] = useState<string[]>([]); const inp = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!mode) return; setQ(''); setSel(0); setTimeout(() => inp.current?.focus(), 30); if (mode === 'files' && project) api.listFiles(project.path).then(setFiles) }, [mode, project?.path])
  const items = useMemo(() => mode === 'files' ? fuzzyFilter(files, q, x => x, 60).map(f => ({ id: f, label: f.split('/').pop()!, hint: f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '', run: () => openFile(project!.path.replace(/[\\/]$/, '') + '/' + f).then(() => setState({ view: 'editor' })) })) : mode === 'cmds' ? fuzzyFilter(cmds(), q, c => c.label, 60) : [], [mode, q, files])
  if (!mode) return null
  const close = () => setState({ palette: '' })
  const go = (i: number) => { const it = items[i]; if (!it) return; close(); it.run() }
  return (
    <div className="fixed inset-0 z-[55] bg-black/50 grid place-items-start justify-center pt-[14vh]" onMouseDown={close}>
      <div className="card !p-0 w-[560px] max-w-[94vw] overflow-hidden shadow-2xl fade-in" onMouseDown={e => e.stopPropagation()}>
        <input ref={inp} className="inp !rounded-none !border-0 !border-b !border-line !py-3 !text-base" placeholder={mode === 'files' ? (project ? 'Go to file…' : 'Open a project first') : 'Type a command…'} value={q} onChange={e => { setQ(e.target.value); setSel(0) }}
          onKeyDown={e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(x => Math.min(items.length - 1, x + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(x => Math.max(0, x - 1)) } else if (e.key === 'Enter') go(sel) }} />
        <div className="max-h-[50vh] overflow-auto">{items.length === 0 && <div className="p-3 text-mute">No matches</div>}
          {items.map((it, i) => <button key={it.id} className={`w-full text-left px-3 py-1.5 flex gap-2 items-baseline ${i === sel ? 'bg-accent/25' : 'hover:bg-panel2'}`} onMouseEnter={() => setSel(i)} onClick={() => go(i)}><span className="truncate">{it.label}</span><span className="text-mute text-xs truncate ml-auto">{(it as any).hint}</span></button>)}</div>
        <div className="px-3 py-1 text-[11px] text-mute border-t border-line">Ctrl+P files · Ctrl+Shift+P commands · ↑↓ Enter Esc</div>
      </div>
    </div>
  )
}
