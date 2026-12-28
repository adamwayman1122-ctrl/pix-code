import { useStore, setState } from '../lib/store'
import { openProject, pickAndOpenProject, askAI, go } from '../lib/actions'
import { tr } from '../lib/i18n'
import { Logo } from '../components/Sidebar'

export function Home() {
  const s = useStore(x => x.settings); const lang = s?.language || 'en'
  const hasKey = s && (Object.keys(s._keys).length > 0 || s.provider === 'ollama')
  const tiles: [string, string, () => void][] = [
    ['＋', tr(lang, 'newProject'), () => go('new')], ['📂', tr(lang, 'openFolder'), pickAndOpenProject],
    ['🤖', tr(lang, 'agent'), () => { setState({ chatMode: 'agent', chatOpen: true, focusChat: Date.now() }) }], ['🎨', tr(lang, 'design'), () => go('design')]
  ]
  return (
    <div className="h-full overflow-auto p-10 fade-in">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-2"><Logo size={56} /><div><h1 className="text-4xl font-black glow-text tracking-tight">PIX CODE</h1><div className="text-mute">Ultimate AI Development Studio</div></div></div>
        {!hasKey && <div className="card border-amber-500/50 my-5 flex items-center justify-between"><span>No AI provider is configured yet. Add an API key (Claude / OpenAI / Gemini) or use a local Ollama model.</span><button className="btn btn-primary" onClick={() => go('settings')}>{tr(lang, 'settings')}</button></div>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-6">{tiles.map(([i, l, f]) => <button key={l} onClick={f} className="card card-hover text-left"><div className="text-2xl mb-2">{i}</div><div className="font-medium">{l}</div></button>)}</div>
        <h2 className="text-mute uppercase text-[11px] tracking-wider mb-2">{tr(lang, 'recent')}</h2>
        <div className="flex flex-col gap-2">
          {s?.recent.length ? s.recent.map(r => (
            <button key={r.path} className="card card-hover !py-3 flex items-center justify-between text-left" onClick={() => openProject(r.path)}>
              <div><div className="font-medium">{r.name}</div><div className="text-mute text-xs">{r.path}</div></div><div className="text-mute text-xs">{new Date(r.openedAt).toLocaleString()}</div>
            </button>)) : <div className="text-mute">{tr(lang, 'noRecent')}</div>}
        </div>
        <h2 className="text-mute uppercase text-[11px] tracking-wider mt-8 mb-2">Try asking PIX Agent</h2>
        <div className="flex flex-wrap gap-2">{['Create a Discord ticket bot with slash commands', 'Build a responsive landing page for my FiveM server', 'Write a QBCore bank robbery script with config and NUI', 'צור לי אתר חנות עם עגלת קניות'].map(p => <button key={p} className="btn" onClick={() => askAI(p, { mode: 'agent' })}>{p}</button>)}</div>
      </div>
    </div>
  )
}
