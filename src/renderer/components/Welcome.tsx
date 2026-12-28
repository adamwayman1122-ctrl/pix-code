import { useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, toast } from '../lib/store'
import { OAuthSetup } from '../views/Settings'

const GoogleLogo = () => <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" /><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
const DiscordLogo = () => <svg width="20" height="16" viewBox="0 0 71 55" fill="#5865F2"><path d="M60.1 4.9A58.5 58.5 0 0 0 45.5.4a40.7 40.7 0 0 0-1.9 3.8 54.2 54.2 0 0 0-16.2 0A40.6 40.6 0 0 0 25.5.4 58.4 58.4 0 0 0 10.9 4.9C1.600 18.700-.9 32.200.3 45.500a58.800 58.800 0 0 0 17.900 9 43.700 43.700 0 0 0 3.800-6.200 38.200 38.200 0 0 1-6-2.900c.5-.4 1-.8 1.400-1.100a41.900 41.900 0 0 0 35.900 0c.5.4.9.8 1.400 1.100a38.400 38.400 0 0 1-6 2.900 43.500 43.500 0 0 0 3.800 6.200 58.700 58.700 0 0 0 17.900-9C71.500 30 67.600 16.600 60.100 4.900zM23.700 37.300c-3.500 0-6.400-3.200-6.400-7.200s2.800-7.200 6.400-7.200 6.500 3.300 6.400 7.200c0 4-2.800 7.200-6.400 7.200zm23.600 0c-3.500 0-6.400-3.200-6.400-7.200s2.800-7.200 6.400-7.200 6.500 3.300 6.400 7.200c0 4-2.800 7.200-6.400 7.200z" /></svg>
const AppleLogo = () => <svg width="16" height="18" viewBox="0 0 384 512" fill="currentColor"><path d="M318.700 268.700c-.2-36.700 16.400-64.400 50-84.800-18.800-26.900-47.200-41.700-84.700-44.600-35.500-2.800-74.300 20.700-88.500 20.700-15 0-49.400-19.700-76.400-19.700C63.300 141.200 4 184.800 4 273.500q0 39.300 14.400 81.200c12.800 36.700 59 126.700 107.200 125.200 25.200-.6 43-17.900 75.800-17.900 31.800 0 48.300 17.900 76.400 17.900 48.600-.7 90.400-82.500 102.600-119.300-65.200-30.700-61.700-90-61.700-91.900zm-56.600-164.200c27.300-32.400 24.800-61.900 24-72.500-24.100 1.400-52 16.400-67.900 34.900-17.500 19.800-27.800 44.300-25.600 71.900 26.100 2 49.900-11.400 69.500-34.300z" /></svg>

/** First-launch / signed-out screen: provider buttons, then a name step prefilled from the account. */
export function Welcome() {
  const acc = useStore(s => s.account); const s = useStore(x => x.settings)!
  const [busy, setBusy] = useState(''); const [need, setNeed] = useState<'google' | 'discord' | ''>(''); const [first, setFirst] = useState(acc?.firstName || ''); const [last, setLast] = useState(acc?.lastName || ''); const [step, setStep] = useState<'in' | 'name'>(acc ? 'name' : 'in')
  const done = async () => setState({ settings: await api.setSettings({ welcomeDone: true }) })
  const ready = (p: 'google' | 'discord') => p === 'google' ? !!s.googleClientId && !!s._keys['oauth:google'] : !!s.discordClientId
  const go = async (p: 'google' | 'discord') => {
    if (!ready(p)) { setNeed(p); return }
    setNeed(''); setBusy(p)
    try { const a = await api.signIn(p); setState({ account: a }); setFirst(a.firstName); setLast(a.lastName); setStep('name') } catch (e: any) { toast(e.message, 'error') }
    setBusy('')
  }
  const saveName = async () => { try { setState({ account: await api.setName(first, last) }); await done() } catch (e: any) { toast(e.message, 'error') } }
  const row = 'w-full h-11 rounded-lg flex items-center justify-center gap-2 font-medium border border-line bg-panel2 hover:border-accent transition disabled:opacity-50'

  return (
    <div className="fixed inset-0 z-[60] bg-bg grid place-items-center overflow-auto p-4 fade-in" style={{ backgroundImage: 'radial-gradient(60% 50% at 50% 0%, rgba(168,85,247,.18), transparent)' }}>
      <div className="w-[400px] max-w-full text-center">
        <div className="text-4xl font-black glow-text mb-1">PIX CODE</div>
        {step === 'in' ? <>
          <h1 className="text-2xl font-semibold mb-6">Sign in</h1>
          <div className="card !p-5 grid gap-3">
            <button className={row} disabled={!!busy} onClick={() => go('google')}><GoogleLogo />{busy === 'google' ? 'Waiting for your browser…' : 'Continue with Google'}</button>
            <button className={row} disabled={!!busy} onClick={() => go('discord')}><DiscordLogo />{busy === 'discord' ? 'Waiting for your browser…' : 'Continue with Discord'}</button>
            <button className={row} disabled title="Sign in with Apple needs a web server with an HTTPS address and a paid Apple developer account, which a desktop app cannot provide on its own."><AppleLogo />Continue with Apple <span className="text-[11px] text-mute font-normal">(not available)</span></button>
            {need && <div className="text-left border border-accent/40 rounded-lg p-3 bg-accent/5"><div className="text-amber-300 text-xs mb-2">{need === 'google' ? 'Google' : 'Discord'} sign-in needs a one-time setup:</div><OAuthSetup which={need} /><button className="btn btn-primary w-full mt-3" disabled={!ready(need)} onClick={() => go(need)}>Continue with {need === 'google' ? 'Google' : 'Discord'}</button></div>}
            <div className="text-mute text-[11px] leading-snug">Your name and picture are saved on this computer only. Signing in does not give access to any AI model - add your API keys in Settings.</div>
          </div>
          <button className="text-mute hover:text-fg underline mt-5" onClick={done}>Continue without an account</button>
        </> : <>
          <h1 className="text-2xl font-semibold mb-1">Your name</h1>
          <div className="text-mute text-sm mb-5">{acc?.provider === 'discord' ? 'We took this from your Discord name.' : 'We took this from your Google account.'} You can change it.</div>
          <div className="card !p-5 grid gap-3 text-left">
            <div className="flex items-center gap-3">{acc?.avatar ? <img src={acc.avatar} className="w-14 h-14 rounded-full" /> : <span className="w-14 h-14 rounded-full bg-accent grid place-items-center text-2xl font-bold">{(first || '?').slice(0, 1)}</span>}<div className="text-mute text-xs">{acc?.email || (acc?.provider === 'discord' ? 'Discord account' : '')}</div></div>
            <label className="text-sm">First name<input className="inp mt-1" value={first} onChange={e => setFirst(e.target.value)} autoFocus /></label>
            <label className="text-sm">Last name<input className="inp mt-1" value={last} onChange={e => setLast(e.target.value)} onKeyDown={e => e.key === 'Enter' && first.trim() && saveName()} /></label>
            <button className="btn btn-primary h-11" disabled={!first.trim()} onClick={saveName}>Continue</button>
          </div>
        </>}
      </div>
    </div>
  )
}
