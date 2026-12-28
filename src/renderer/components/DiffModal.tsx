import { useEffect, useRef } from 'react'
import { monaco, languageFor } from '../lib/monaco'
import { useStore, setState, toast } from '../lib/store'
import { api } from '../lib/api'
import { bumpExplorer, syncOpenTabs } from '../lib/actions'

export function DiffModal() {
  const diff = useStore(s => s.diff); const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!diff || !host.current) return
    const lang = languageFor(diff.path)
    const o = monaco.editor.createModel(diff.before, lang), m = monaco.editor.createModel(diff.after, lang)
    const ed = monaco.editor.createDiffEditor(host.current, { automaticLayout: true, readOnly: true, renderSideBySide: true, fontSize: 13, originalEditable: false })
    ed.setModel({ original: o, modified: m })
    return () => { ed.dispose(); o.dispose(); m.dispose() }
  }, [diff])
  if (!diff) return null
  const close = () => setState({ diff: null })
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center fade-in" onMouseDown={close}>
      <div className="card !p-0 w-[88vw] h-[78vh] flex flex-col overflow-hidden" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 h-11 border-b border-line shrink-0"><span className="font-mono">{diff.path}</span><span className="text-mute text-xs">before ← → after</span><span className="flex-1" />
          {diff.changeId && <button className="btn btn-danger" onClick={async () => { try { await api.revert(diff.changeId!); toast('Reverted ' + diff.path, 'ok'); bumpExplorer(); syncOpenTabs(); close() } catch (e: any) { toast(e.message, 'error') } }}>Revert this change</button>}
          <button className="btn" onClick={close}>Close</button></div>
        <div ref={host} className="flex-1 min-h-0" />
      </div>
    </div>
  )
}
