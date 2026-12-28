import { useEffect, useState } from 'react'
import { api, type UsageSummary, type McpServer } from '../lib/api'
import { confirmDialog } from '../components/Dialogs'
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
        <UsageCard />
        <McpCard />
        <PublishCard />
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
          <div className="border-t border-line pt-3 mt-2"><div className="font-medium mb-1">Image generation</div>
            <label className="flex items-center justify-between mb-2">Default image provider<select className="inp !w-auto" value={s.imageProvider || 'openai'} onChange={e => patch({ imageProvider: e.target.value as S['imageProvider'] })}><option value="openai">OpenAI (uses your OpenAI key)</option><option value="gemini">Google Gemini (uses your Gemini key)</option><option value="stability">Stability AI (own key)</option></select></label>
            <div className="flex gap-2"><input className="inp" type="password" placeholder={s._keys['api:stability'] ? '•••••••• Stability key saved' : 'Stability AI API key (optional)'} value={keys.stability || ''} onChange={e => setKeys({ ...keys, stability: e.target.value })} /><button className="btn" onClick={async () => { try { await api.setKey('stability' as any, keys.stability || ''); setKeys({ ...keys, stability: '' }); await refreshSettings(); toast('Saved', 'ok') } catch (e: any) { toast(e.message, 'error') } }}>{keys.stability ? 'Save' : s._keys['api:stability'] ? 'Remove' : 'Save'}</button></div></div>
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

/** Client-ID / secret fields for the sign-in providers. Shared by Settings and the welcome screen. */
export function OAuthSetup({ which }: { which?: 'google' | 'discord' }) {
  const s = useStore(x => x.settings)!; const [secret, setSecret] = useState(''); const [help, setHelp] = useState<{ google: string; discord: string } | null>(null)
  useEffect(() => { api.authHelp().then(setHelp) }, [])
  const patch = async (p: Partial<typeof s>) => setState({ settings: await api.setSettings(p) })
  if (!help) return null
  return (
    <div className="grid gap-3 text-sm text-left">
      <div className="text-mute text-xs">Google and Discord need a free app registration that only you can create. Paste the IDs here; they stay on this computer.</div>
      {(!which || which === 'google') && <div><b>Google</b> · <a className="text-accent underline" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Google Cloud Console → Credentials</a> → Create OAuth client ID → type <b>Desktop app</b>.
        <input className="inp mt-1" placeholder="Google client ID" value={s.googleClientId} onChange={e => patch({ googleClientId: e.target.value.trim() })} />
        <div className="flex gap-2 mt-1"><input className="inp" type="password" placeholder={s._keys['oauth:google'] ? '•••••••• client secret saved' : 'Google client secret'} value={secret} onChange={e => setSecret(e.target.value)} /><button className="btn" onClick={async () => { await api.setKey('oauth:google' as any, secret); setSecret(''); await refreshSettings(); toast('Saved', 'ok') }}>{secret ? 'Save' : s._keys['oauth:google'] ? 'Remove' : 'Save'}</button></div></div>}
      {(!which || which === 'discord') && <div><b>Discord</b> · <a className="text-accent underline" href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">Discord Developer Portal</a> → New Application → OAuth2 → add redirect <code className="inline">{help.discord}</code>.
        <input className="inp mt-1" placeholder="Discord client ID" value={s.discordClientId} onChange={e => patch({ discordClientId: e.target.value.trim() })} /></div>}
    </div>
  )
}

function AccountCard() {
  const acc = useStore(x => x.account); const [setup, setSetup] = useState(false); const [f, setF] = useState(acc?.firstName || ''); const [l, setL] = useState(acc?.lastName || '')
  useEffect(() => { setF(acc?.firstName || ''); setL(acc?.lastName || '') }, [acc?.id, acc?.firstName, acc?.lastName])
  if (acc) return (
    <div className="card">
      <div className="flex items-center gap-3">
        {acc.avatar ? <img src={acc.avatar} className="w-12 h-12 rounded-full" /> : <span className="w-12 h-12 rounded-full bg-accent grid place-items-center text-xl font-bold">{acc.firstName.slice(0, 1)}</span>}
        <div className="flex-1"><div className="font-medium">{acc.name}</div><div className="text-mute text-xs">{acc.email || ''} · signed in with {acc.provider === 'google' ? 'Google' : 'Discord'}</div></div>
        <button className="btn" onClick={async () => { await api.signOut(); setState({ account: null }); setState({ settings: await api.setSettings({ welcomeDone: false }) }) }}>Sign out</button>
      </div>
      <div className="flex gap-2 mt-3"><input className="inp" placeholder="First name" value={f} onChange={e => setF(e.target.value)} /><input className="inp" placeholder="Last name" value={l} onChange={e => setL(e.target.value)} />
        <button className="btn" disabled={!f.trim() || (f === acc.firstName && l === acc.lastName)} onClick={async () => { try { setState({ account: await api.setName(f, l) }); toast('Name updated', 'ok') } catch (e: any) { toast(e.message, 'error') } }}>Save name</button></div>
    </div>)
  return (
    <div className="card">
      <div className="font-medium mb-1">Account</div>
      <div className="text-mute text-xs mb-3">Signing in shows your name and picture and is saved on this computer only. It does not unlock AI models - those use the API keys below. No token is stored.</div>
      <button className="btn btn-primary" onClick={() => api.setSettings({ welcomeDone: false }).then(st => setState({ settings: st }))}>Open sign-in screen</button>
      <button className="btn ml-2" onClick={() => setSetup(!setup)}>{setup ? 'Hide setup' : 'Set up sign-in'}</button>
      {setup && <div className="mt-3"><OAuthSetup /></div>}
    </div>
  )
}

function UsageCard() {
  const s = useStore(x => x.settings)!; const [u, setU] = useState<UsageSummary | null>(null); const [b, setB] = useState(String(s.budgetUsd || ''))
  const load = () => api.usage().then(setU); useEffect(() => { load() }, [])
  if (!u) return null
  const max = Math.max(0.0001, ...u.days.map(d => d.cost)); const W = 560, H = 110, bw = W / u.days.length
  const pct = s.budgetUsd > 0 ? Math.min(100, (u.monthCost / s.budgetUsd) * 100) : 0
  return (
    <div className="card grid gap-3">
      <div className="font-medium">Usage &amp; budget</div>
      <div className="text-xs text-mute">Estimated from approximate public list prices (providers' own billing is authoritative). Only token counts are stored - never your prompts. Local Ollama models cost nothing.</div>
      <div className="flex gap-6 flex-wrap"><div><div className="text-2xl font-bold">${u.monthCost.toFixed(2)}</div><div className="text-mute text-xs">this month · {(u.monthTokens / 1000).toFixed(1)}k tokens</div></div>
        {u.unpriced > 0 && <div className="text-amber-400 text-xs self-center">{u.unpriced} call(s) this month used models with no known price (not counted).</div>}</div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label="Daily cost, last 30 days">
        {u.days.map((d, i) => <g key={d.date}><rect x={i * bw + 1} y={H - (d.cost / max) * H} width={bw - 2} height={Math.max(d.cost > 0 ? 2 : 0, (d.cost / max) * H)} rx="2" fill="var(--accent)" opacity={d.cost ? 1 : 0.2}><title>{d.date}: ${d.cost.toFixed(3)} · {d.tokens} tokens</title></rect></g>)}
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line)" /><text x="0" y={H + 13} fontSize="10" fill="var(--mute)">{u.days[0].date.slice(5)}</text><text x={W} y={H + 13} fontSize="10" textAnchor="end" fill="var(--mute)">{u.days[u.days.length - 1].date.slice(5)}  (max ${max.toFixed(2)}/day)</text>
      </svg>
      {u.byModel.length > 0 && <table className="text-xs w-full"><thead><tr className="text-mute text-left"><th>Model (30 days)</th><th>Calls</th><th>Tokens</th><th className="text-right">Est. cost</th></tr></thead><tbody>{u.byModel.slice(0, 8).map(m => <tr key={m.provider + m.model} className="border-t border-line"><td>{m.provider}/{m.model}</td><td>{m.calls}</td><td>{(m.tokens / 1000).toFixed(1)}k</td><td className="text-right">${m.cost.toFixed(3)}</td></tr>)}</tbody></table>}
      <div className="flex items-center gap-2"><span className="text-sm">Monthly budget (USD, 0 = none)</span><input className="inp !w-28" type="number" min="0" step="1" value={b} onChange={e => setB(e.target.value)} /><button className="btn" onClick={async () => { const n = Math.max(0, Number(b) || 0); setState({ settings: await api.setSettings({ budgetUsd: n }) }); toast(n ? `Budget set to $${n}` : 'Budget removed', 'ok') }}>Save</button><span className="flex-1" /><button className="btn btn-danger" onClick={async () => { if (await confirmDialog('Delete the usage history?')) { await api.clearUsage(); load() } }}>Clear history</button></div>
      {s.budgetUsd > 0 && <div><div className="h-2 rounded bg-panel2 overflow-hidden"><div className={`h-full ${pct >= 100 ? 'bg-red-500' : pct > 80 ? 'bg-amber-400' : 'bg-accent'}`} style={{ width: pct + '%' }} /></div><div className="text-xs text-mute mt-1">{pct.toFixed(0)}% of the budget used. At 100% the AI stops and asks before continuing.</div></div>}
    </div>
  )
}

/** Splits a command line into args, honouring simple "double quotes". */
export const splitArgs = (t: string) => (t.match(/"[^"]*"|\S+/g) || []).map(x => x.replace(/^"|"$/g, ''))
function McpCard() {
  const [list, setList] = useState<McpServer[]>([]); const [f, setF] = useState({ name: '', cmd: '', env: '' }); const [info, setInfo] = useState<Record<string, string>>({})
  const load = () => api.mcpList().then(setList); useEffect(() => { load() }, [])
  const add = async () => {
    const parts = splitArgs(f.cmd); if (!f.name.trim() || !parts.length) return toast('Give it a name and a command', 'error')
    if (!(await confirmDialog(`Add MCP server "${f.name}"?\n\nIt will run this program on your computer:\n${f.cmd}\n\nOnly add servers you trust. Each session you will be asked again before the AI may use its tools.`))) return
    const env: Record<string, string> = {}; for (const l of f.env.split('\n')) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(l); if (m) env[m[1]] = m[2] }
    try { await api.mcpSave({ name: f.name, command: parts[0], args: parts.slice(1), enabled: true }, Object.keys(env).length ? env : null); setF({ name: '', cmd: '', env: '' }); load() } catch (e: any) { toast(e.message, 'error') }
  }
  const test = async (s: McpServer) => { setInfo({ ...info, [s.id]: 'Connecting…' }); try { const t = await api.mcpTest(s.id); setInfo(i => ({ ...i, [s.id]: `✔ ${t.length} tools: ${t.map(x => x.name).join(', ')}` })) } catch (e: any) { setInfo(i => ({ ...i, [s.id]: '✖ ' + e.message })) } load() }
  return (
    <div className="card grid gap-3">
      <div className="font-medium">MCP tools (connect external tools to the AI)</div>
      <div className="text-xs text-mute">MCP servers give the AI extra abilities: databases, Slack, GitHub, Figma, browsers… Add a server by its start command, e.g. <code className="inline">npx -y @modelcontextprotocol/server-filesystem C:\projects</code>. Needs Node.js for npx-based servers. Environment variables (API keys) are stored encrypted.</div>
      {list.map(s => (
        <div key={s.id} className="border border-line rounded-lg p-2">
          <div className="flex items-center gap-2"><b>{s.name}</b><span className="text-mute font-mono text-[11px] truncate flex-1">{s.command} {s.args.join(' ')}</span>
            <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={s.enabled} onChange={async e => { await api.mcpSave({ ...s, enabled: e.target.checked }, null); load() }} />on</label>
            <button className="btn !py-0.5" onClick={() => test(s)}>Test</button><button className="btn btn-danger !py-0.5" onClick={async () => { if (await confirmDialog(`Remove MCP server "${s.name}"?`)) { await api.mcpRemove(s.id); load() } }}>Remove</button></div>
          {(info[s.id] || s.error) && <div className={`text-xs mt-1 selectable break-words ${(info[s.id] || '').startsWith('✔') ? 'text-emerald-400' : 'text-red-300'}`}>{info[s.id] || '✖ ' + s.error}</div>}
        </div>))}
      <div className="grid gap-2"><div className="flex gap-2"><input className="inp !w-40" placeholder="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /><input className="inp" placeholder='Command, e.g. npx -y @modelcontextprotocol/server-memory' value={f.cmd} onChange={e => setF({ ...f, cmd: e.target.value })} /></div>
        <textarea className="inp resize-none" rows={2} placeholder={'Optional environment, one per line:\nAPI_KEY=…'} value={f.env} onChange={e => setF({ ...f, env: e.target.value })} /><button className="btn btn-primary w-fit" onClick={add}>Add server</button></div>
    </div>
  )
}

function PublishCard() {
  const s = useStore(x => x.settings)!; const [tok, setTok] = useState('')
  return (
    <div className="card grid gap-2">
      <div className="font-medium">Publishing</div>
      <div className="text-xs text-mute">Publish websites to Netlify from the Publish button. Create a free <a className="text-accent underline" href="https://app.netlify.com/user/applications#personal-access-tokens" target="_blank" rel="noreferrer">personal access token</a> and paste it here (stored encrypted). Nothing is ever published without your confirmation.</div>
      <div className="flex gap-2"><input className="inp" type="password" placeholder={s._keys['netlify'] ? '•••••••• Netlify token saved' : 'Netlify personal access token'} value={tok} onChange={e => setTok(e.target.value)} /><button className="btn" onClick={async () => { await api.setKey('netlify' as any, tok); setTok(''); await refreshSettings(); toast('Saved', 'ok') }}>{tok ? 'Save' : s._keys['netlify'] ? 'Remove' : 'Save'}</button></div>
    </div>
  )
}
