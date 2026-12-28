import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, toast } from '../lib/store'

/** Netlify publish dialog: shows exactly what will become public and only deploys after an explicit click. */
export function Publish() {
  const open = useStore(s => s.publishOpen); const project = useStore(s => s.project)
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof api.deployPlan>> | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [res, setRes] = useState<{ url: string; adminUrl: string; created: boolean } | null>(null)
  useEffect(() => { if (!open || !project) return; setPlan(null); setErr(''); setRes(null); api.deployPlan(project.path).then(setPlan).catch(e => setErr(e.message)) }, [open, project?.path])
  if (!open || !project) return null
  const close = () => setState({ publishOpen: false })
  const go = async () => { setBusy(true); setErr(''); try { setRes(await api.deployRun(project.path)); toast('Published', 'ok') } catch (e: any) { setErr(e.message) } setBusy(false) }
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center fade-in" onMouseDown={close}>
      <div className="card w-[560px] max-w-[95vw] max-h-[85vh] overflow-auto grid gap-3" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center"><h3 className="font-bold text-lg glow-text">Publish to Netlify</h3><span className="flex-1" /><button className="btn" onClick={close}>Close</button></div>
        {err && <div className="text-red-300 text-sm selectable whitespace-pre-wrap">{err}</div>}
        {res ? <div className="grid gap-2"><div className="text-emerald-400">{res.created ? '✔ Site created and published' : '✔ New version published'}</div><a className="text-accent underline break-all" href={res.url} target="_blank" rel="noreferrer">{res.url}</a><a className="text-mute underline text-xs" href={res.adminUrl} target="_blank" rel="noreferrer">Netlify dashboard (domain, deploys, delete)</a></div>
          : !plan ? (!err && <div className="text-mute">Checking the project…</div>) : <>
            <div className="text-sm">Folder: <b>{plan.rel === '.' ? 'project root' : plan.rel + '/'}</b> · {plan.count} files · {(plan.bytes / 1024).toFixed(0)} KB<br />{plan.siteId ? <>This will <b>update your existing site</b>.</> : <>This will <b>create a new site</b> on your Netlify account.</>}</div>
            <div className="text-amber-300 text-sm border border-amber-500/40 rounded-lg p-2">Everything listed here becomes <b>publicly visible on the internet</b> immediately.</div>
            <div className="text-xs font-mono text-mute max-h-28 overflow-auto selectable">{plan.sample.join('\n')}{plan.count > plan.sample.length ? `\n… and ${plan.count - plan.sample.length} more` : ''}</div>
            {plan.excluded.length > 0 && <div className="text-xs text-mute">Not published (secrets / tooling): <span className="font-mono">{plan.excluded.join(', ')}</span></div>}
            {!plan.hasToken && <div className="text-red-300 text-sm">Add your Netlify access token first: Settings → Publishing.</div>}
            <div className="flex gap-2 justify-end">{plan.siteId && <button className="btn" onClick={async () => { await api.deployForget(project.path); setPlan({ ...plan, siteId: null }) }} title="Next publish creates a brand-new site">Unlink site</button>}<button className="btn" onClick={close}>Cancel</button><button className="btn btn-primary" disabled={busy || !plan.hasToken} onClick={go}>{busy ? 'Publishing…' : 'Publish now'}</button></div></>}
      </div>
    </div>
  )
}
