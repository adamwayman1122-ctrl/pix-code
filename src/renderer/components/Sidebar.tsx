import { useStore, setState, type View, type StudioId } from '../lib/store'
import { tr } from '../lib/i18n'
import { go } from '../lib/actions'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="PIX">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--accent)" /><stop offset="1" stopColor="var(--accent2)" /></linearGradient></defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#0b0b10" stroke="url(#lg)" strokeWidth="3" />
      <path d="M18 46V18h13a9 9 0 0 1 0 18H18" fill="none" stroke="url(#lg)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="40" y="40" width="8" height="8" rx="2" fill="url(#lg)" />
    </svg>
  )
}

const I = (d: string) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
const ICONS: Record<string, string> = {
  memory: 'M9 3a3 3 0 0 0-3 3v1a3 3 0 0 0-2 5 3 3 0 0 0 2 5v1a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM15 3a3 3 0 0 1 3 3v1a3 3 0 0 1 2 5 3 3 0 0 1-2 5v1a3 3 0 0 1-6 0', browser: 'M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01',
  home: 'M3 11l9-8 9 8M5 10v10h14V10', new: 'M12 5v14M5 12h14', chat: 'M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z', agent: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
  editor: 'M16 18l6-6-6-6M8 6l-6 6 6 6', fivem: 'M5 17h14l-1.5-6h-11zM7 17v2M17 17v2M8 11l1.5-4h5L16 11', discord: 'M7 8c3-1.5 7-1.5 10 0 1.5 3 2.5 6 2 9-2 1.5-4 1.5-4 1.5l-1-2M7 8c-1.500 3-2.500 6-2 9 2 1.500 4 1.500 4 1.500l1-2',
  website: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', game: 'M6 9h12a3 3 0 0 1 3 3v3a3 3 0 0 1-5 2l-1-1H9l-1 1a3 3 0 0 1-5-2v-3a3 3 0 0 1 3-3zM8 12v3M6.500 13.500h3M15 13h.01M17 14.500h.01',
  app: 'M4 5h16v11H4zM8 20h8M12 16v4', design: 'M12 3a9 9 0 0 0 0 18c1.500 0 2-1 1.500-2s0-2 1.500-2h2a4 4 0 0 0 4-4 9 9 0 0 0-9-10zM7.500 11h.01M10 7.500h.01M14.500 7.500h.01', terminal: 'M4 17l6-5-6-5M12 19h8',
  github: 'M9 19c-4 1.500-4-2-6-2.500M15 21v-3.500c0-1 .1-1.500-.5-2.500 3-.3 6-1.500 6-6.500a5 5 0 0 0-1.300-3.500 4.700 4.700 0 0 0-.1-3.500s-1.100-.3-3.600 1.400a12.300 12.300 0 0 0-6.500 0C6.500 2.900 5.400 3.200 5.400 3.200a4.700 4.700 0 0 0-.1 3.500A5 5 0 0 0 4 10c0 5 3 6.200 6 6.500-.6 1-.6 1.500-.5 2.500V21', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.100a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.100a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.100a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.100a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z'
}

export function Sidebar() {
  const view = useStore(s => s.view); const studio = useStore(s => s.studio); const lang = useStore(s => s.settings?.language || 'en'); const mode = useStore(s => s.chatMode); const chatOpen = useStore(s => s.chatOpen); const termOpen = useStore(s => s.terminalOpen)
  const item = (key: string, label: string, active: boolean, onClick: () => void) => <button key={key} title={label} aria-label={label} className={`nav-btn ${active ? 'active' : ''}`} onClick={onClick}>{I(ICONS[key])}</button>
  const studioBtn = (id: StudioId) => item(id, tr(lang, id === 'fivem' ? 'fivem' : id === 'discord' ? 'discord' : id === 'website' ? 'website' : id === 'game' ? 'game' : 'app'), view === 'studio' && studio === id, () => setState({ view: 'studio', studio: id }))
  const v = (k: View, key: string, label: string) => item(key, label, view === k, () => go(k))
  return (
    <div className="w-[60px] shrink-0 bg-panel border-r border-line flex flex-col items-center py-2 gap-1 overflow-y-auto">
      <div className="mb-2 mt-1"><Logo /></div>
      {v('home', 'home', tr(lang, 'home'))}{v('new', 'new', tr(lang, 'newProject'))}
      {item('chat', tr(lang, 'aiChat'), chatOpen && mode === 'chat', () => setState({ chatOpen: true, chatMode: 'chat', focusChat: Date.now() }))}
      {item('agent', tr(lang, 'agent'), chatOpen && mode === 'agent', () => setState({ chatOpen: true, chatMode: 'agent', focusChat: Date.now() }))}
      {v('editor', 'editor', tr(lang, 'editor'))}
      <div className="w-6 border-t border-line my-1" />
      {(['fivem', 'discord', 'website', 'game', 'app'] as StudioId[]).map(studioBtn)}
      {v('design', 'design', tr(lang, 'design'))}{v('browser', 'browser', 'Browser')}{v('memory', 'memory', 'Memory')}
      <div className="w-6 border-t border-line my-1" />
      {item('terminal', tr(lang, 'terminal'), false, () => setState(s => ({ view: 'editor', terminalOpen: s.view === 'editor' ? !s.terminalOpen : true })))}
      {v('github', 'github', tr(lang, 'github'))}
      <div className="flex-1" />
      <AccountChip />
      {v('settings', 'settings', tr(lang, 'settings'))}
    </div>
  )
}

function AccountChip() {
  const acc = useStore(s => s.account)
  return <button className="nav-btn" title={acc ? `${acc.name} (${acc.provider})` : 'Sign in'} aria-label="Account" onClick={() => setState({ view: 'settings' })}>
    {acc?.avatar ? <img src={acc.avatar} className="w-6 h-6 rounded-full object-cover" /> : <span className={`w-6 h-6 rounded-full grid place-items-center text-[11px] font-bold ${acc ? 'bg-accent text-white' : 'border border-line text-mute'}`}>{acc ? acc.firstName.slice(0, 1).toUpperCase() : '?'}</span>}
  </button>
}
