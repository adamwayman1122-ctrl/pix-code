import { useEffect, useRef, useState } from 'react'
import { api } from './lib/api'
import { useStore, setState, toast } from './lib/store'
import { saveAll, openFile, pickAndOpenProject } from './lib/actions'
import { Sidebar } from './components/Sidebar'
import { SidePanel } from './components/SidePanel'
import { EditorArea } from './components/Editor'
import { TerminalPanel } from './components/Terminal'
import { Chat } from './components/Chat'
import { DiffModal } from './components/DiffModal'
import { Dialogs, Toasts } from './components/Dialogs'
import { Home } from './views/Home'
import { NewProject } from './views/NewProject'
import { Studio } from './views/Studio'
import { Design } from './views/Design'
import { GitHub } from './views/GitHub'
import { Settings } from './views/Settings'
import { Memory } from './views/Memory'
import { Browser } from './views/Browser'
import { Live } from './components/Live'
import { Welcome } from './components/Welcome'
import { Publish } from './components/Publish'
import { Palette } from './components/Palette'
import { GadgetsMenu } from './components/Gadgets'
import { openProject, runProject, stopRun } from './lib/actions'
import { Logo } from './components/Sidebar'

function useDrag(initial: number, min: number, max: number, axis: 'x' | 'y', invert = false) {
  const [size, setSize] = useState(initial)
  const start = (e: React.MouseEvent) => {
    e.preventDefault(); const p0 = axis === 'x' ? e.clientX : e.clientY, s0 = size
    const move = (m: MouseEvent) => { const d = (axis === 'x' ? m.clientX : m.clientY) - p0; setSize(Math.max(min, Math.min(max, s0 + (invert ? -d : d)))) }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); document.body.style.cursor = '' }
    document.body.style.cursor = axis === 'x' ? 'col-resize' : 'row-resize'; window.addEventListener('mousemove', move); window.addEventListener('mouseup', up)
  }
  return [size, start] as const
}

function EditorView() {
  const project = useStore(s => s.project); const running = useStore(s => s.running); const runUrl = useStore(s => s.runUrl); const termOpen = useStore(s => s.terminalOpen); const tabs = useStore(s => s.tabs)
  const [termH, dragT] = useDrag(260, 100, 600, 'y', true); const [sideW, dragS] = useDrag(250, 160, 500, 'x')
  return (
    <div className="flex flex-col h-full">
      <div className="h-10 shrink-0 flex items-center gap-2 px-3 border-b border-line bg-panel">
        <span className="font-medium truncate">{project ? project.name : 'No project'}</span><span className="text-mute text-xs truncate hidden md:block">{project?.path}</span><span className="flex-1" />
        <button className="btn !py-0.5" onClick={pickAndOpenProject}>Open folder</button>
        <button className="btn !py-0.5" disabled={!tabs.some(t => t.dirty)} onClick={saveAll}>Save all</button>
        <button className="btn !py-0.5" disabled={!project} onClick={async () => { try { const p = await api.exportZip(project!.path); if (p) toast('Exported ' + p, 'ok') } catch (e: any) { toast(e.message, 'error') } }}>Export ZIP</button>
        {running ? <button className="btn btn-danger !py-0.5" onClick={stopRun} title="Stop the running program (Ctrl+C in the terminal)">■ Stop</button> : <button className="btn btn-primary !py-0.5" disabled={!project} onClick={runProject} title="Detect the project type, install and run it">▶ Run</button>}
        {runUrl && <button className="btn !py-0.5" onClick={() => setState({ browserUrl: runUrl, view: 'browser' })} title={runUrl}>Open preview ↗</button>}
        <button className="btn !py-0.5" disabled={!project} onClick={() => setState({ publishOpen: true })} title="Publish this website to Netlify (asks first)">Publish</button>
        <button className="btn !py-0.5" disabled={!project} onClick={() => api.newWindow(project!.path)} title="Open this project in another window (work on several projects in parallel)">New window</button>
        <button className="btn !py-0.5" onClick={() => setState(s => ({ terminalOpen: !s.terminalOpen }))}>Terminal</button>
      </div>
      <div className="flex flex-1 min-h-0">
        <div style={{ width: sideW }} className="shrink-0"><SidePanel /></div>
        <div className="w-1 cursor-col-resize hover:bg-accent/60 -ml-0.5 z-10" onMouseDown={dragS} />
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 min-h-0"><EditorArea /></div>
          {termOpen && <><div className="h-1 cursor-row-resize hover:bg-accent/60 shrink-0" onMouseDown={dragT} /><div style={{ height: termH }} className="shrink-0"><TerminalPanel /></div></>}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const { view, settings, chatOpen } = { view: useStore(s => s.view), settings: useStore(s => s.settings), chatOpen: useStore(s => s.chatOpen) }
  const [chatW, dragC] = useDrag(400, 300, 760, 'x', true)
  useEffect(() => { api.account().then(a => setState({ account: a })).catch(() => {}); api.settings().then(s => { setState({ settings: s }); const p = new URLSearchParams(location.search).get('project'); if (p) openProject(p) }).catch(e => toast(e.message, 'error')) }, [])
  useEffect(() => { if (settings) { document.documentElement.dataset.theme = settings.theme; document.documentElement.lang = settings.language } }, [settings?.theme, settings?.language])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'F11') { e.preventDefault(); api.fullscreen() } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); setState({ palette: e.shiftKey ? 'cmds' : 'files' }) } if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); setState(s => ({ chatOpen: !s.chatOpen })) } }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [])
  const mounted = useRef(false); useEffect(() => { mounted.current = true }, []); void openFile
  if (!settings) return <div className="h-full grid place-items-center"><div className="text-center"><Logo size={64} /><div className="mt-3 text-mute dot">Loading PIX CODE…</div></div></div>
  return (
    <div className="h-full flex">
      <Sidebar />
      <main className="flex-1 min-w-0 relative">
        {/* the editor stays mounted so Monaco models, terminals and undo history survive view switches */}
        <div className="absolute inset-0" style={{ display: view === 'editor' ? 'block' : 'none' }}><EditorView /></div>
        {view === 'home' && <Home />}{view === 'new' && <NewProject />}{view === 'studio' && <Studio />}{view === 'design' && <Design />}{view === 'github' && <GitHub />}{view === 'settings' && <Settings />}{view === 'memory' && <Memory />}{view === 'browser' && <Browser />}
      </main>
      {chatOpen && <><div className="w-1 cursor-col-resize hover:bg-accent/60 shrink-0" onMouseDown={dragC} /><div style={{ width: chatW }} className="shrink-0"><Chat /></div></>}
      {settings && settings.welcomeDone === false && <Welcome />}<DiffModal /><Publish /><Palette /><GadgetsMenu /><Live /><Dialogs /><Toasts />
    </div>
  )
}
