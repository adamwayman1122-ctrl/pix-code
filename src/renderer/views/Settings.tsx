import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, toast } from '../lib/store'
import { PROVIDERS, PROVIDER_LABEL, type Provider, type Settings as S } from '../../shared/types'
import { refreshSettings } from '../lib/actions'

const THEMES = [['neon-purple', 'Neon Purple'], ['cyber-cyan', 'Cyber Cyan'], ['matrix-green', 'Matrix Green'], ['ember', 'Ember'], ['daylight', 'Daylight']]


export function Settings() {
  const s = useStore(x => x.settings)!; const [keys, setKeys] = useState<Record<string, string>>({})
  const patch = async (p: Partial<S>) => setState({ settings: await api.setSettings(p) })
  const saveKey = async (p: Provider) => { try { await api.setKey(p, keys[p] || ''); setKeys({ ...keys, [p]: '' }); await refreshSettings(); toast(keys[p] ? `${p} key saved` : `${p} key removed`, 'ok') } catch (e: any) { toast(e.message, 'error') } }
  const test = async (p: Provider) => { try { const m = await api.models(p); toast(`${p}: connected, ${m.length} models available`, 'ok') } catch (e: any) { toast(`${p}: ${e.message}`, 'error') } }
  return (
    <div className="h-full overflow-auto p-8 fade-in">
      <div className="max-w-3xl mx-auto grid gap-4">
        <h1 className="text-2xl font-bold glow-text">Settings</h1>
        <AccountCard />
        <div className="card"><div className="font-medium mb-1">AI providers</div>
          <div className="text-xs mb-3 text-mute">Keys are encrypted with your OS keychain (Electron safeStorage) and never sent to the UI process again.{!s._secure && <span className="text-amber-400"> OS encryption is unavailable on this machine - keys are stored base64-encoded with owner-only file permissions.</span>}</div>
          {PROVIDERS.map(p => (
            <div key={p} className="mb-3">
              <div className="flex items-center gap-2 mb-1"><span className="w-56">{PROVIDER_LABEL[p]}</span>{p !== 'ollama' && (s._keys[`api:${p}`] ? <span className="text-emerald-400 text-xs">● key saved</span> : <span className="text-mute text-xs">no key</span>)}<button className="btn !py-0.5 ml-auto" onClick={() => test(p)}>Test / list models</button></div>
              {p === 'ollama' ? <input className="inp" value={s.ollamaUrl} onChange={e => patch({ ollamaUrl: e.target.value })} placeholder="http://localhost:11434" /> : (
                <div className="flex gap-2"><input className="inp" type="password" placeholder={s._keys[`api:${p}`] ? '•••••••• (enter a new key to replace)' : p === 'custom' ? 'API key (optional for local servers)' : 'API key'} value={keys[p] || ''} onChange={e => setKeys({ ...keys, [p]: e.target.value })} /><button className="btn" onClick={() => saveKey(p)}>{keys[p] ? 'Save' : s._keys[`api:${p}`] ? 'Remove' : 'Save'}</button></div>)}
              {p === 'openai' && <input className="inp mt-1" value={s.openaiBaseUrl} onChange={e => patch({ openaiBaseUrl: e.target.value })} placeholder="Base URL (OpenRouter, LM Studio, Azure…)" />}
              {p === 'custom' && <div className="flex gap-2 mt-1"><input className="inp !w-40" value={s.customName} onChange={e => patch({ customName: e.target.value })} placeholder="Name" /><input className="inp" value={s.customBaseUrl} onChange={e => patch({ customBaseUrl: e.target.value })} placeholder="https://host/v1 (any OpenAI-compatible API: Groq, Together, Mistral, OpenRouter, LM Studio…)" /></div>}
            </div>))}
          <div className="border-t border-line pt-3 mt-2"><div className="font-medium mb-1">Web search</div>
            <label className="flex items-center justify-between mb-2">Search engine<select className="inp !w-auto" value={s.searchProvider} onChange={e => patch({ searchProvider: e.target.value as S['searchProvider'] })}><option value="ddg">DuckDuckGo (no key, best effort)</option><option value="brave">Brave Search API (key)</option></select></label>
            <div className="flex gap-2"><input className="inp" type="password" placeholder={s._keys['api:brave'] ? '•••••••• Brave key saved' : 'Brave Search API key (optional)'} value={keys.brave || ''} onChange={e => setKeys({ ...keys, brave: e.target.value })} /><button className="btn" onClick={async () => { try { await api.setKey('brave' as any, keys.brave || ''); setKeys({ ...keys, brave: '' }); await refreshSettings(); toast('Saved', 'ok') } catch (e: any) { toast(e.message, 'error') } }}>{keys.brave ? 'Save' : s._keys['api:brave'] ? 'Remove' : 'Save'}</button></div></div>
        </div>
        <div className="card grid gap-3"><div className="font-medium">Intelligence</div>
          <label className="flex items-center justify-between">AUTO routing preference<select className="inp !w-auto" value={s.routingBias} onChange={e => patch({ routingBias: e.target.value as S['routingBias'] })}><option value="quality">Best quality</option><option value="balanced">Balanced</option><option value="cost">Lowest cost</option></select></label>
          <label className="flex items-center justify-between">Use saved memory in conversations<input type="checkbox" checked={s.memoryEnabled} onChange={e => patch({ memoryEnabled: e.target.checked })} /></label>
          <label className="flex items-center justify-between">Open files in the editor as the AI writes them<input type="checkbox" checked={s.followAI} onChange={e => patch({ followAI: e.target.checked })} /></label>
          <label className="flex items-center justify-between">Check for updates on start (asks before installing anything)<input type="checkbox" checked={s.autoUpdate !== false} onChange={e => patch({ autoUpdate: e.target.checked })} /></label>
          <div className="flex items-center justify-between"><span>PIX CODE <VersionLabel /></span><button className="btn" onClick={() => api.checkUpdate()}>Check for updates now</button></div>
          <label className="flex items-center justify-between">Automatic backup before every agent run<input type="checkbox" checked={s.autoBackup} onChange={e => patch({ autoBackup: e.target.checked })} /></label>
          <div className="text-xs text-mute">Costs shown in chat are estimates from approximate public list prices (they can be outdated); the provider's own billing page is authoritative. Local Ollama models are free.</div></div>
        <div className="card grid gap-3"><div className="font-medium">Agent safety</div>
          <label className="flex items-center justify-between">Shell commands<select className="inp !w-auto" value={s.commandApproval} onChange={e => patch({ commandApproval: e.target.value as S['commandApproval'] })}><option value="risky">Ask only for risky commands (rm, curl, sudo, git push…)</option><option value="always">Ask for every command</option><option value="never">Never ask (dangerous)</option></select></label>
          <label className="flex items-center justify-between">Review every file edit before it is written<input type="checkbox" checked={s.reviewEdits} onChange={e => patch({ reviewEdits: e.target.checked })} /></label>
          <div className="text-xs text-mute">Deleting files and paid actions (image generation) always ask. Every AI file change can be diffed and reverted from the “AI changes” panel.</div></div>
        <div className="card grid gap-3"><div className="font-medium">Appearance & editor</div>
          <label className="flex items-center justify-between">Theme<select className="inp !w-auto" value={s.theme} onChange={e => { document.documentElement.dataset.theme = e.target.value; patch({ theme: e.target.value }) }}>{THEMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="flex items-center justify-between">Interface language<select className="inp !w-auto" value={s.language} onChange={e => patch({ language: e.target.value as 'en' | 'he' })}><option value="en">English</option><option value="he">עברית</option></select></label>
          <label className="flex items-center justify-between">Editor font size<input className="inp !w-20" type="number" min={10} max={28} value={s.fontSize} onChange={e => patch({ fontSize: +e.target.value || 14 })} /></label>
          <label className="flex items-center justify-between">Auto-save<input type="checkbox" checked={s.autoSave} onChange={e => patch({ autoSave: e.target.checked })} /></label>
          <label className="flex items-center justify-between"><span>AI inline completions in the editor <span className="text-amber-400 text-xs">(each suggestion is a billed API call)</span></span><input type="checkbox" checked={s.aiCompletion} onChange={e => patch({ aiCompletion: e.target.checked })} /></label>
          <div className="text-xs text-mute">Fullscreen: F11. Window menu is hidden; use the sidebar.</div></div>
      </div>
    </div>
  )
}

function VersionLabel() { const [v, setV] = useState(''); useEffect(() => { api.version().then(setV) }, []); return <span className="text-mute">v{v}</span> }

function AccountCard() {
  const s = useStore(x => x.settings)!; const acc = useStore(x => x.account); const [busy, setBusy] = useState<string>(''); const [secret, setSecret] = useState(''); const [help, setHelp] = useState<{ google: string; discord: string } | null>(null); const [setup, setSetup] = useState(false)
  useEffect(() => { api.authHelp().then(setHelp) }, [])
  const patch = async (p: Partial<typeof s>) => setState({ settings: await api.setSettings(p) })
  const go = async (p: 'google' | 'discord') => { setBusy(p); try { const a = await api.signIn(p); setState({ account: a }); toast(`Signed in as ${a.name}`, 'ok') } catch (e: any) { toast(e.message, 'error') } setBusy('') }
  const ready = { google: !!s.googleClientId && !!s._keys['oauth:google'], discord: !!s.discordClientId }
  if (acc) return (
    <div className="card flex items-center gap-3">
      {acc.avatar ? <img src={acc.avatar} className="w-12 h-12 rounded-full" /> : <span className="w-12 h-12 rounded-full bg-accent grid place-items-center text-xl font-bold">{acc.name.slice(0, 1)}</span>}
      <div className="flex-1"><div className="font-medium">{acc.name}</div><div className="text-mute text-xs">{acc.email || ''} · signed in with {acc.provider === 'google' ? 'Google' : 'Discord'}</div></div>
      <button className="btn" onClick={async () => { await api.signOut(); setState({ account: null }) }}>Sign out</button>
    </div>)
  return (
    <div className="card">
      <div className="font-medium mb-1">Account</div>
      <div className="text-mute text-xs mb-3">Signing in shows your name and picture and is saved on this computer only. It does not unlock AI models - those use the API keys below. No token is stored.</div>
      <div className="flex gap-2 flex-wrap">
        <button className="btn btn-primary" disabled={!ready.google || !!busy} onClick={() => go('google')} title={ready.google ? '' : 'Set up the Google client first (below)'}>{busy === 'google' ? 'Waiting for browser…' : 'Continue with Google'}</button>
        <button className="btn btn-primary" disabled={!ready.discord || !!busy} onClick={() => go('discord')} title={ready.discord ? '' : 'Set up the Discord client first (below)'}>{busy === 'discord' ? 'Waiting for browser…' : 'Continue with Discord'}</button>
        <button className="btn" onClick={() => setSetup(!setup)}>{setup ? 'Hide setup' : 'Set up sign-in'}</button>
      </div>
      {setup && help && (
        <div className="mt-3 grid gap-3 text-sm">
          <div className="text-mute text-xs">Sign-in providers need an app registration that only you can create (free). Paste the IDs here; they stay on this computer.</div>
          <div><b>Google</b> · <a className="text-accent underline" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Google Cloud Console → Credentials</a> → Create OAuth client ID → type <b>Desktop app</b>.
            <input className="inp mt-1" placeholder="Google client ID" value={s.googleClientId} onChange={e => patch({ googleClientId: e.target.value.trim() })} />
            <div className="flex gap-2 mt-1"><input className="inp" type="password" placeholder={s._keys['oauth:google'] ? '•••••••• client secret saved' : 'Google client secret'} value={secret} onChange={e => setSecret(e.target.value)} /><button className="btn" onClick={async () => { await api.setKey('oauth:google' as any, secret); setSecret(''); await refreshSettings(); toast('Saved', 'ok') }}>{secret ? 'Save' : s._keys['oauth:google'] ? 'Remove' : 'Save'}</button></div></div>
          <div><b>Discord</b> · <a className="text-accent underline" href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">Discord Developer Portal</a> → New Application → OAuth2 → add redirect <code className="inline">{help.discord}</code>.
            <input className="inp mt-1" placeholder="Discord client ID" value={s.discordClientId} onChange={e => patch({ discordClientId: e.target.value.trim() })} /></div>
        </div>)}
    </div>
  )
}
