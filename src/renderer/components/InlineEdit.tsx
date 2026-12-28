import { useEffect, useRef, useState } from 'react'
import { monaco } from '../lib/monaco'
import { api } from '../lib/api'
import { toast } from '../lib/store'

export interface InlineReq { path: string; language: string; selected: string; before: string; after: string }

/** Ctrl+K: describe a change, review the AI's rewrite as a diff, then apply (undoable with Ctrl+Z) or reject. */
export function InlineEdit({ req, onApply, onClose }: { req: InlineReq; onApply: (text: string) => void; onClose: () => void }) {
  const [instr, setInstr] = useState(''); const [out, setOut] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const host = useRef<HTMLDivElement>(null); const inp = useRef<HTMLInputElement>(null)
  useEffect(() => { inp.current?.focus() }, [])
  useEffect(() => {
    if (out === null || !host.current) return
    const o = monaco.editor.createModel(req.selected, req.language), m = monaco.editor.createModel(out, req.language)
    const ed = monaco.editor.createDiffEditor(host.current, { automaticLayout: true, readOnly: true, renderSideBySide: false, fontSize: 13, minimap: { enabled: false }, scrollBeyondLastLine: false })
    ed.setModel({ original: o, modified: m }); return () => { ed.dispose(); o.dispose(); m.dispose() }
  }, [out])
  const gen = async () => {
    if (!instr.trim()) return; setBusy(true); setErr(''); setOut(null)
    try { setOut(await api.aiEdit({ ...req, instruction: instr })) } catch (e: any) { setErr(e.message); toast(e.message, 'error') }
    setBusy(false)
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/60 grid place-items-start justify-center pt-[12vh] fade-in" onMouseDown={onClose}>
      <div className="card w-[760px] max-w-[96vw] grid gap-3" onMouseDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
        <div className="flex items-center gap-2"><b className="glow-text">✨ Edit with AI</b><span className="text-mute text-xs">{req.selected ? `${req.selected.split('\n').length} selected line(s)` : 'nothing selected - new code is inserted at the cursor'}</span><span className="flex-1" /><button className="btn" onClick={onClose}>Esc</button></div>
        <div className="flex gap-2"><input ref={inp} className="inp" placeholder={req.selected ? 'e.g. make this async, add error handling, rename to camelCase…' : 'e.g. a function that validates an email'} value={instr} onChange={e => setInstr(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !busy) gen() }} /><button className="btn btn-primary" disabled={busy || !instr.trim()} onClick={gen}>{busy ? 'Thinking…' : out === null ? 'Generate' : 'Regenerate'}</button></div>
        {err && <div className="text-red-300 text-sm">{err}</div>}
        {out !== null && <><div ref={host} className="h-[300px] border border-line rounded-lg overflow-hidden" /><div className="flex gap-2 justify-end"><button className="btn" onClick={onClose}>Reject</button><button className="btn btn-primary" onClick={() => onApply(out)}>Accept</button></div></>}
      </div>
    </div>
  )
}
