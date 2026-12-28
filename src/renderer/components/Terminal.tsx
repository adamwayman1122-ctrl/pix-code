import { useEffect, useRef, useState } from 'react'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import 'xterm/css/xterm.css'
import { api } from '../lib/api'
import { useStore } from '../lib/store'

interface Sess { id: string; title: string }

function XTerm({ id, mode, visible }: { id: string; mode: string; visible: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const fitRef = useRef<FitAddon>()
  const termRef = useRef<Terminal>()
  const theme = useStore(s => s.settings?.theme)
  useEffect(() => {
    const css = getComputedStyle(document.documentElement)
    const term = new Terminal({ fontFamily: 'JetBrains Mono, Consolas, monospace', fontSize: 13, cursorBlink: true, allowProposedApi: true, theme: { background: css.getPropertyValue('--bg').trim(), foreground: css.getPropertyValue('--fg').trim(), cursor: css.getPropertyValue('--accent').trim(), selectionBackground: css.getPropertyValue('--accent').trim() + '55' } })
    const fit = new FitAddon(); term.loadAddon(fit); term.open(host.current!); fitRef.current = fit; termRef.current = term
    let line = ''
    const off = api.on.term((tid, d) => { if (tid === id) term.write(d) })
    term.onData(d => {
      if (mode !== 'pipe') return void api.termWrite(id, d)
      // plain pipes (no pty available): minimal local line editing + echo
      for (const ch of d) {
        if (ch === '\r') { term.write('\r\n'); api.termWrite(id, line + '\n'); line = '' }
        else if (ch === '\x7f') { if (line) { line = line.slice(0, -1); term.write('\b \b') } }
        else if (ch >= ' ') { line += ch; term.write(ch) }
      }
    })
    term.onResize(({ cols, rows }) => api.termResize(id, cols, rows))
    const ro = new ResizeObserver(() => { try { fit.fit() } catch { /* hidden */ } }); ro.observe(host.current!)
    setTimeout(() => { try { fit.fit() } catch { /* hidden */ } }, 50)
    return () => { off(); ro.disconnect(); term.dispose() }
  }, [id, mode])
  useEffect(() => { const t = termRef.current; if (!t) return; const css = getComputedStyle(document.documentElement); t.options.theme = { background: css.getPropertyValue('--bg').trim(), foreground: css.getPropertyValue('--fg').trim(), cursor: css.getPropertyValue('--accent').trim() } }, [theme])
  useEffect(() => { if (visible) setTimeout(() => { try { fitRef.current?.fit(); termRef.current?.focus() } catch { /* hidden */ } }, 30) }, [visible])
  return <div ref={host} className="absolute inset-0" style={{ visibility: visible ? 'visible' : 'hidden' }} />
}

export function TerminalPanel() {
  const project = useStore(s => s.project)
  const [sessions, setSessions] = useState<(Sess & { mode: string })[]>([])
  const [active, setActive] = useState<string | null>(null)
  const cwdRef = useRef<string>('')
  const creating = useRef(false)

  const add = async () => {
    if (creating.current) return; creating.current = true
    try {
      const home = (await api.info()).home
      const r = await api.termCreate(project?.path || home)
      setSessions(s => [...s, { id: r.id, mode: r.mode, title: `${s.length + 1}` }]); setActive(r.id)
    } finally { creating.current = false }
  }
  const sessRef = useRef(sessions); sessRef.current = sessions
  const activeRef = useRef(active); activeRef.current = active
  useEffect(() => { // "Run" button: type the project's start commands into the active terminal (queued by the shell, so install finishes before start)
    const h = async (e: Event) => {
      const cmds: string[] = (e as CustomEvent).detail.commands
      let id = activeRef.current, mode = sessRef.current.find(x => x.id === id)?.mode
      if (!id) { await add(); await new Promise(r => setTimeout(r, 600)); id = activeRef.current; mode = sessRef.current.find(x => x.id === id)?.mode }
      if (id) for (const c of cmds) await api.termWrite(id, c + (mode === 'pipe' ? '\n' : '\r'))
    }
    const stop = () => { if (activeRef.current) api.termWrite(activeRef.current, '\x03') }
    window.addEventListener('pix-run', h); window.addEventListener('pix-stop', stop); return () => { window.removeEventListener('pix-run', h); window.removeEventListener('pix-stop', stop) }
  }, [project?.path])
  useEffect(() => { // restart shells inside the newly opened project folder
    if (cwdRef.current === (project?.path || '') && sessRef.current.length) return
    cwdRef.current = project?.path || ''
    sessRef.current.forEach(x => api.termKill(x.id)); setSessions([]); add()
  }, [project?.path])
  useEffect(() => api.on.termExit(id => setSessions(s => s.filter(x => x.id !== id))), [])
  useEffect(() => { if (sessions.length && !sessions.find(s => s.id === active)) setActive(sessions[sessions.length - 1].id) }, [sessions, active])

  return (
    <div className="flex flex-col h-full bg-bg border-t border-line">
      <div className="flex items-center h-8 px-2 gap-1 bg-panel shrink-0 text-mute">
        <span className="uppercase text-[11px] tracking-wider mr-2">Terminal</span>
        {sessions.map(s => (
          <span key={s.id} className={`px-2 py-0.5 rounded cursor-pointer flex items-center gap-1 ${s.id === active ? 'bg-panel2 text-white' : 'hover:text-fg'}`} onClick={() => setActive(s.id)}>
            {s.title}<span className="hover:text-red-400" onClick={e => { e.stopPropagation(); api.termKill(s.id); setSessions(x => x.filter(y => y.id !== s.id)) }}>×</span>
          </span>
        ))}
        <button className="px-2 hover:text-white" onClick={add} title="New terminal">＋</button>
        {sessions.find(s => s.id === active)?.mode === 'pipe' && <span className="text-[11px] text-amber-400 ml-2">limited mode (no PTY)</span>}
      </div>
      <div className="relative flex-1 min-h-0">{sessions.map(s => <XTerm key={s.id} id={s.id} mode={s.mode} visible={s.id === active} />)}</div>
    </div>
  )
}
