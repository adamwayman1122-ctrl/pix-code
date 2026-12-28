import { useEffect, useState } from 'react'
import { api, type TemplateInfo } from '../lib/api'
import { toast, setState, useStore } from '../lib/store'
import { openProject, askAI } from '../lib/actions'
import type { ProfileId } from '../../shared/types'

export function NewProject({ preferGroup }: { preferGroup?: string }) {
  const [tpls, setTpls] = useState<TemplateInfo[]>([]); const [sel, setSel] = useState('empty'); const [name, setName] = useState('my-project'); const [parent, setParent] = useState('')
  const [desc, setDesc] = useState(''); const [busy, setBusy] = useState(false); const lang = useStore(s => s.settings?.language)
  useEffect(() => { api.templates().then(t => { setTpls(t); const g = t.find(x => x.group === preferGroup); if (g) setSel(g.id) }); api.info().then(i => setParent(i.docs)) }, [preferGroup])
  const groups = [...new Set(tpls.map(t => t.group))]
  const chosen = tpls.find(t => t.id === sel)
  const create = async () => {
    setBusy(true)
    try {
      const dir = await api.createProject(sel, parent, name)
      await openProject(dir)
      if (chosen) setState({ profile: chosen.profile as ProfileId })
      if (desc.trim()) askAI(`Project "${name}" was scaffolded from the "${chosen?.title}" template. Build this on top of it:\n\n${desc.trim()}`, { mode: 'agent', profile: chosen?.profile })
      toast('Project created', 'ok')
    } catch (e: any) { toast(e.message, 'error') }
    setBusy(false)
  }
  return (
    <div className="h-full overflow-auto p-8 fade-in" dir={lang === 'he' ? 'rtl' : 'ltr'}>
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold glow-text mb-4">New Project</h1>
        {groups.map(g => (
          <div key={g} className="mb-4"><div className="text-mute uppercase text-[11px] tracking-wider mb-2">{g}</div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">{tpls.filter(t => t.group === g).map(t => (
              <button key={t.id} onClick={() => setSel(t.id)} className={`card card-hover text-left !p-3 ${sel === t.id ? '!border-accent shadow-[0_0_24px_-10px_var(--accent)]' : ''}`}><div className="font-medium">{t.title}</div><div className="text-mute text-xs mt-1">{t.description}</div></button>))}</div></div>))}
        <div className="card mt-4 grid gap-3">
          <label>Project name<input className="inp mt-1" value={name} onChange={e => setName(e.target.value)} /></label>
          <label>Location<div className="flex gap-2 mt-1"><input className="inp" value={parent} onChange={e => setParent(e.target.value)} /><button className="btn" onClick={async () => { const p = await api.pickFolder(); if (p) setParent(p) }}>Browse…</button></div></label>
          <label>Describe what PIX Agent should build (optional)<textarea className="inp mt-1" rows={4} value={desc} onChange={e => setDesc(e.target.value)} placeholder="e.g. A ticket system with panels, transcripts and staff roles…" /></label>
          <div><button className="btn btn-primary" disabled={busy || !name.trim() || !parent} onClick={create}>{busy ? 'Creating…' : desc.trim() ? 'Create & start agent' : 'Create project'}</button></div>
        </div>
      </div>
    </div>
  )
}
