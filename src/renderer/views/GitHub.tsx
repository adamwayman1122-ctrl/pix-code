import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useStore, toast } from '../lib/store'
import { openProject, bumpExplorer } from '../lib/actions'

export function GitHub() {
  const project = useStore(s => s.project)
  const [out, setOut] = useState(''); const [status, setStatus] = useState(''); const [msg, setMsg] = useState(''); const [remote, setRemote] = useState(''); const [cloneUrl, setCloneUrl] = useState(''); const [busy, setBusy] = useState(false)
  const run = async (op: string, arg?: string) => {
    if (!project) return; setBusy(true)
    const r = await api.git(project.path, op, arg); setOut(`$ git ${op}${arg ? ' ' + arg : ''}\n${r.out}`); if (!r.ok) toast(`git ${op} failed`, 'error'); await refresh(); setBusy(false); bumpExplorer(); return r
  }
  const refresh = async () => { if (!project) return; const r = await api.git(project.path, 'status'); setStatus(r.ok ? r.out : 'Not a git repository (use Initialise).') }
  useEffect(() => { refresh() }, [project])
  const clone = async () => {
    const parent = await api.pickFolder(); if (!parent) return; setBusy(true)
    const r = await api.gitClone(cloneUrl, parent).catch(e => ({ ok: false, out: e.message, path: '' })); setOut(r.out); setBusy(false)
    if (r.ok) openProject(r.path); else toast('Clone failed', 'error')
  }
  return (
    <div className="h-full overflow-auto p-8 fade-in">
      <div className="max-w-4xl mx-auto grid gap-4">
        <h1 className="text-2xl font-bold glow-text">GitHub / Git</h1>
        <div className="card"><div className="font-medium mb-2">Clone a repository</div><div className="flex gap-2"><input className="inp" placeholder="https://github.com/user/repo.git" value={cloneUrl} onChange={e => setCloneUrl(e.target.value)} /><button className="btn btn-primary" disabled={!cloneUrl || busy} onClick={clone}>Clone…</button></div>
          <div className="text-mute text-xs mt-2">Private repos use your system git credentials (credential manager / SSH keys). Prompts are disabled, so make sure you are already signed in.</div></div>
        {!project ? <div className="text-mute">Open a project to use git operations.</div> : <>
          <div className="card"><div className="font-medium mb-2">Status — {project.name}</div><pre className="font-mono text-[12px] whitespace-pre-wrap selectable text-mute">{status}</pre>
            <div className="flex gap-2 mt-3 flex-wrap"><button className="btn" onClick={() => run('init')}>Initialise</button><button className="btn" onClick={refresh}>Refresh</button><button className="btn" onClick={() => run('log')}>Log</button><button className="btn" onClick={() => run('diff')}>Diff stat</button><button className="btn" onClick={() => run('pull')}>Pull</button><button className="btn" onClick={() => run('push')}>Push</button><button className="btn" onClick={() => run('push-upstream')}>Push (set upstream)</button></div></div>
          <div className="card"><div className="font-medium mb-2">Commit</div><div className="flex gap-2"><input className="inp" placeholder="Commit message" value={msg} onChange={e => setMsg(e.target.value)} /><button className="btn btn-primary" disabled={!msg.trim() || busy} onClick={async () => { const r = await run('commit', msg); if (r?.ok) setMsg('') }}>Stage all & commit</button></div></div>
          <div className="card"><div className="font-medium mb-2">Remote</div><div className="flex gap-2"><input className="inp" placeholder="https://github.com/user/repo.git" value={remote} onChange={e => setRemote(e.target.value)} /><button className="btn" disabled={!remote} onClick={() => run('remote-set', remote)}>Set origin</button><button className="btn" onClick={() => run('remote')}>Show</button></div></div>
        </>}
        {out && <pre className="card font-mono text-[12px] whitespace-pre-wrap selectable max-h-72 overflow-auto">{out}</pre>}
      </div>
    </div>
  )
}
