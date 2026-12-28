import { useEffect, useState } from 'react'
import { GADGETS } from '../../shared/gadgets'
import { useStore, setState, toast } from '../lib/store'
import { api, type CustomTool } from '../lib/api'
import { askAI } from '../lib/actions'

export function GadgetsMenu() {
  const open = useStore(s => s.gadgetsOpen); const o = useStore(s => s.runOpts); const lang = useStore(s => s.settings?.language)
  const [custom, setCustom] = useState(false)
  if (!open) return null
  const close = () => setState({ gadgetsOpen: false })
  const set = (p: Partial<typeof o>) => setState(s => ({ runOpts: { ...s.runOpts, ...p } }))
  const click = (id: string) => {
    const g = GADGETS.find(x => x.id === id)!
    if (g.ui === 'design-gen' || g.ui === 'design-gif') { setState({ view: 'design', designTab: g.ui === 'design-gif' ? 'gif' : 'generate', gadgetsOpen: false }); return }
    if (g.ui === 'live') { setState({ live: true, gadgetsOpen: false }); return }
    if (g.ui === 'custom-tools') { setCustom(true); return }
    const on = o.gadgets.includes(id); const gadgets = on ? o.gadgets.filter(x => x !== id) : [...o.gadgets, id]
    set({ gadgets, deep: g.flags?.includes('deep') ? !on || gadgets.some(x => GADGETS.find(y => y.id === x)?.flags?.includes('deep')) : o.deep, web: g.flags?.includes('web') ? !on || gadgets.some(x => GADGETS.find(y => y.id === x)?.flags?.includes('web')) : o.web })
  }
  return (
    <div className="fixed inset-0 z-40 bg-black/60 grid place-items-center fade-in" onMouseDown={close}>
      <div className="card w-[720px] max-w-[95vw] max-h-[85vh] overflow-auto" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center mb-1"><h2 className="font-bold text-lg glow-text">PIX GADGETS</h2><span className="flex-1" /><button className="btn" onClick={close}>Close</button></div>
        <label className="flex items-center gap-2 mb-3 text-mute"><input type="checkbox" checked={o.autoTools} onChange={e => set({ autoTools: e.target.checked })} />AI picks the right tools automatically (recommended). Gadgets you switch on below are always enabled too.</label>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {GADGETS.map(g => {
            const on = o.gadgets.includes(g.id)
            return <button key={g.id} onClick={() => click(g.id)} className={`card card-hover text-left !p-3 ${on ? '!border-accent shadow-[0_0_20px_-10px_var(--accent)]' : ''}`} title={g.desc}>
              <div className="font-medium">{g.icon} {lang === 'he' ? g.he : g.title}{on && <span className="text-accent ml-1">●</span>}</div><div className="text-mute text-[11px] mt-1 leading-snug">{g.desc}</div>{g.ui && <div className="text-accent text-[10px] mt-1">opens a panel →</div>}
            </button>
          })}
        </div>
        <div className="text-mute text-[11px] mt-3">Not available: video generation and computer control are not included - no real, reliable provider is connected, and PIX CODE will not fake them.</div>
        {custom && <CustomToolsModal onClose={() => setCustom(false)} />}
      </div>
    </div>
  )
}

function CustomToolsModal({ onClose }: { onClose: () => void }) {
  const [tools, setTools] = useState<CustomTool[]>([]); const [args, setArgs] = useState<Record<string, string>>({}); const [out, setOut] = useState<Record<string, string>>({})
  const load = () => api.customTools().then(setTools); useEffect(() => { load() }, [])
  const test = async (t: CustomTool) => { let a: any = {}; try { a = JSON.parse(args[t.id] || '{}') } catch { return toast('Test input must be valid JSON', 'error') } try { setOut({ ...out, [t.id]: await api.toolTest(t.id, a) }) } catch (e: any) { setOut({ ...out, [t.id]: 'Error: ' + e.message }) } }
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center" onMouseDown={onClose}>
      <div className="card w-[680px] max-w-[95vw] max-h-[85vh] overflow-auto" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center mb-2"><h3 className="font-bold">🛠️ Custom tools</h3><span className="flex-1" /><button className="btn btn-primary mr-2" onClick={() => { onClose(); setState({ gadgetsOpen: false }); askAI('Build me a new custom tool that ', { mode: 'agent' }) }}>＋ Ask AI to build one</button><button className="btn" onClick={onClose}>Close</button></div>
        <p className="text-mute text-xs mb-3">The AI proposes a tool as sandboxed JavaScript (pure computation only: no files, network or require). A tool stays <b>pending</b> until you read its code, test it and approve it. Approved tools appear to the AI as <code>custom_name</code>.</p>
        {!tools.length && <div className="text-mute italic">No custom tools yet.</div>}
        {tools.map(t => (
          <div key={t.id} className="card !p-3 mb-2">
            <div className="flex items-center gap-2"><b>{t.icon} {t.name}</b><span className={`text-[11px] px-1.5 rounded ${t.status === 'approved' ? 'bg-emerald-900 text-emerald-300' : 'bg-amber-900 text-amber-300'}`}>{t.status}</span><span className="flex-1" /><button className="btn btn-danger !py-0.5" onClick={async () => { await api.toolDelete(t.id); load() }}>Delete</button></div>
            <div className="text-mute text-xs my-1">{t.description}</div>
            <pre className="bg-bg border border-line rounded p-2 text-[11px] max-h-40 overflow-auto font-mono selectable">{t.code}</pre>
            <div className="flex gap-2 mt-2"><input className="inp" placeholder='Test input as JSON, e.g. {"a": 2}' value={args[t.id] || ''} onChange={e => setArgs({ ...args, [t.id]: e.target.value })} /><button className="btn" onClick={() => test(t)}>Run test</button>
              {t.status === 'pending' && <button className="btn btn-primary" onClick={async () => { await api.toolApprove(t.id); toast('Approved - the AI can now use custom_' + t.name, 'ok'); load() }}>Approve</button>}</div>
            {out[t.id] !== undefined && <pre className="mt-2 text-[12px] font-mono whitespace-pre-wrap selectable text-mute">{out[t.id]}</pre>}
          </div>))}
      </div>
    </div>
  )
}
