import { useEffect, useRef, useState } from 'react'
import { useStore, setState } from '../lib/store'

type DlgState = { kind: 'prompt' | 'confirm'; title: string; value?: string; resolve: (v: any) => void } | null
let dlg: DlgState = null
const subs = new Set<() => void>()
const set = (d: DlgState) => { dlg = d; subs.forEach(f => f()) }
export const promptText = (title: string, value = '') => new Promise<string | null>(resolve => set({ kind: 'prompt', title, value, resolve }))
export const confirmDialog = (title: string) => new Promise<boolean>(resolve => set({ kind: 'confirm', title, resolve }))

export function Dialogs() {
  const [, force] = useState(0)
  useEffect(() => { const f = () => force(x => x + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  const [val, setVal] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (dlg?.kind === 'prompt') { setVal(dlg.value || ''); setTimeout(() => ref.current?.select(), 30) } }, [dlg])
  if (!dlg) return null
  const done = (v: any) => { const d = dlg!; set(null); d.resolve(v) }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 fade-in" onMouseDown={() => done(dlg!.kind === 'prompt' ? null : false)}>
      <div className="card w-[420px] shadow-2xl" onMouseDown={e => e.stopPropagation()}>
        <div className="mb-3 font-medium whitespace-pre-wrap">{dlg.title}</div>
        {dlg.kind === 'prompt' && <input ref={ref} className="inp mb-3" value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') done(val); if (e.key === 'Escape') done(null) }} />}
        <div className="flex justify-end gap-2">
          <button className="btn" onClick={() => done(dlg!.kind === 'prompt' ? null : false)}>Cancel</button>
          <button className="btn btn-primary" onClick={() => done(dlg!.kind === 'prompt' ? val : true)}>OK</button>
        </div>
      </div>
    </div>
  )
}

export function Toasts() {
  const toasts = useStore(s => s.toasts)
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 items-center">
      {toasts.map(t => (
        <div key={t.id} onClick={() => setState(s => ({ toasts: s.toasts.filter(x => x.id !== t.id) }))} className={`fade-in px-4 py-2 rounded-lg border shadow-xl max-w-[640px] cursor-pointer selectable ${t.kind === 'error' ? 'bg-red-950 border-red-700 text-red-200' : t.kind === 'ok' ? 'bg-emerald-950 border-emerald-700 text-emerald-200' : 'bg-panel2 border-line'}`}>{t.text}</div>
      ))}
    </div>
  )
}
