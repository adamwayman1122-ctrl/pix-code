import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, toast } from '../lib/store'
import { confirmDialog } from './Dialogs'
import { bumpExplorer, syncOpenTabs } from '../lib/actions'
import { parseStatus, type GitStatus, type GitFile } from '../../shared/gitparse'

export function GitPanel() {
  const project = useStore(s => s.project)!; const rev = useStore(s => s.explorerRev); const cwd = project.path
  const [st, setSt] = useState<GitStatus | null>(null); const [repo, setRepo] = useState(true); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(''); const [log, setLog] = useState('')
  const refresh = useCallback(async () => {
    const r = await api.git(cwd, 'files'); if (!r.ok) { setRepo(false); setSt(null); return }
    setRepo(true); setSt(parseStatus(r.out)); const l = await api.git(cwd, 'log'); setLog(l.ok ? l.out : '')
  }, [cwd])
  useEffect(() => { refresh() }, [refresh, rev])
  const run = async (label: string, op: string, arg?: string, quiet = false) => { setBusy(label); const r = await api.git(cwd, op, arg); setBusy(''); if (!r.ok) toast(`${label} failed: ${r.out.slice(0, 300)}`, 'error'); else if (!quiet) toast(r.out.split('\n')[0] || `${label} done`, 'ok'); await refresh(); return r }
  const openDiff = async (f: GitFile) => {
    let before = ''; if (!f.untracked && f.x !== 'A') { const h = await api.git(cwd, 'show-head', f.path); before = h.ok ? h.out : '' }
    let after = ''; try { after = (await api.readFile(cwd.replace(/[\\/]$/, '') + '/' + f.path)).content } catch { /* deleted */ }
    setState({ diff: { path: f.path, before, after } })
  }
  const aiMessage = async () => { setBusy('msg'); try { setMsg(await api.commitMessage(cwd)) } catch (e: any) { toast(e.message, 'error') } setBusy('') }
  const commit = async () => {
    if (!st) return; if (!msg.trim()) return toast('Write a commit message first', 'error')
    if (!st.files.some(f => f.staged)) { if (!(await confirmDialog('Nothing is staged. Stage and commit ALL changes?'))) return; await api.git(cwd, 'stage-all') }
    const r = await run('Commit', 'commit-staged', msg.trim()); if (r.ok) setMsg('')
  }
  if (!repo) return (
    <div className="p-3 grid gap-2"><div className="text-mute">This project is not a git repository yet.</div><button className="btn btn-primary" onClick={() => run('Init', 'init')}>git init</button><div className="text-mute text-xs">Remotes, cloning and GitHub are in the GitHub view.</div></div>)
  if (!st) return <div className="p-3 text-mute">Loading…</div>
  const staged = st.files.filter(f => f.staged), changes = st.files.filter(f => f.unstaged)
  const Row = ({ f, isStaged }: { f: GitFile; isStaged: boolean }) => (
    <div className="group flex items-center gap-1 px-2 py-0.5 hover:bg-panel2">
      <input type="checkbox" checked={isStaged} title={isStaged ? 'Unstage' : 'Stage'} onChange={() => run(isStaged ? 'Unstage' : 'Stage', isStaged ? 'unstage' : 'stage', f.path, true)} />
      <button className="truncate flex-1 text-left font-mono text-[12px]" title={f.path} onClick={() => openDiff(f)}>{f.path}</button>
      <span className={`text-[10px] ${f.label === 'deleted' ? 'text-red-400' : f.label === 'new' || f.label === 'added' ? 'text-emerald-400' : 'text-amber-400'}`}>{f.label}</span>
      {!isStaged && <button className="opacity-0 group-hover:opacity-100 text-red-400" title="Discard changes" onClick={async () => { if (!(await confirmDialog(f.untracked ? `Delete the new file ${f.path}? This cannot be undone.` : `Discard all changes to ${f.path}? This cannot be undone.`))) return; await run('Discard', f.untracked ? 'clean-file' : 'discard', f.path, true); bumpExplorer(); syncOpenTabs() }}>↺</button>}
    </div>)
  return (
    <div className="h-full overflow-auto flex flex-col text-[13px]">
      <div className="px-2 py-1.5 border-b border-line flex items-center gap-2"><b className="truncate">⎇ {st.branch || '(detached)'}</b>{st.ahead > 0 && <span className="text-accent" title="commits to push">↑{st.ahead}</span>}{st.behind > 0 && <span className="text-amber-400" title="commits to pull">↓{st.behind}</span>}<span className="flex-1" />
        <button className="btn !py-0 !px-1.5" disabled={!!busy} onClick={() => run('Pull', 'pull')}>Pull</button><button className="btn !py-0 !px-1.5" disabled={!!busy} onClick={() => run('Push', st.upstream ? 'push' : 'push-upstream')}>Push</button><button className="btn !py-0 !px-1.5" onClick={refresh} title="Refresh">⟳</button></div>
      <div className="p-2 border-b border-line grid gap-1.5">
        <textarea className="inp resize-none" rows={3} placeholder="Commit message" value={msg} onChange={e => setMsg(e.target.value)} />
        <div className="flex gap-1.5"><button className="btn btn-primary flex-1" disabled={!!busy || !st.files.length} onClick={commit}>{busy === 'Commit' ? 'Committing…' : `Commit${staged.length ? ` (${staged.length})` : ''}`}</button><button className="btn" disabled={!!busy || !st.files.length} onClick={aiMessage} title="Let the AI write the message from your changes (uses your selected model)">{busy === 'msg' ? '…' : '✨ AI'}</button></div>
      </div>
      <div className="flex-1 min-h-0 overflow-auto">
        {!st.files.length && <div className="p-3 text-mute">Working tree clean.</div>}
        {staged.length > 0 && <><div className="px-2 pt-2 text-mute text-[11px] uppercase flex items-center">Staged ({staged.length})</div>{staged.map(f => <Row key={'s' + f.path} f={f} isStaged />)}</>}
        {changes.length > 0 && <><div className="px-2 pt-2 text-mute text-[11px] uppercase flex items-center">Changes ({changes.length})<span className="flex-1" /><button className="normal-case text-accent" onClick={() => run('Stage all', 'stage-all', undefined, true)}>stage all</button></div>{changes.map(f => <Row key={'c' + f.path} f={f} isStaged={false} />)}</>}
        {log && <details className="mt-2 border-t border-line"><summary className="px-2 py-1 cursor-pointer text-mute">History</summary><pre className="px-2 pb-2 text-[11px] font-mono whitespace-pre-wrap selectable text-mute">{log}</pre></details>}
      </div>
    </div>
  )
}
