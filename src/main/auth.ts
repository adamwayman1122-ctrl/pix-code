import http from 'node:http'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'
import { app, shell } from 'electron'
import { getSecret } from './store'

export type AuthProvider = 'google' | 'discord'
export interface Account { provider: AuthProvider; id: string; name: string; firstName: string; lastName: string; email?: string; avatar?: string; signedInAt: number }
export interface AuthEndpoints { auth: string; token: string; user: string; scope: string; fixedPort?: number; needsSecret: boolean }

/** Real OAuth 2.0 authorization-code + PKCE endpoints. Only identity scopes are requested; tokens are discarded after the profile is read. */
export const ENDPOINTS: Record<AuthProvider, AuthEndpoints> = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', user: 'https://openidconnect.googleapis.com/v1/userinfo', scope: 'openid email profile', needsSecret: true },
  discord: { auth: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token', user: 'https://discord.com/api/users/@me', scope: 'identify', fixedPort: 53682, needsSecret: false },
}
export const redirectHelp = { google: 'http://127.0.0.1 (any port - a "Desktop app" client allows this automatically)', discord: 'http://127.0.0.1:53682/callback' }

/** "Jane Q Doe" -> { first: 'Jane', last: 'Q Doe' }. Used when a provider gives only one display name. */
export function splitName(full: string): { first: string; last: string } { const p = full.trim().split(/\s+/).filter(Boolean); return { first: p[0] || '', last: p.slice(1).join(' ') } }
export function setName(first: string, last: string): Account | null {
  const a = getAccount(); if (!a) return null; first = first.trim().slice(0, 60); last = last.trim().slice(0, 60); if (!first) throw new Error('First name is required')
  const n: Account = { ...a, firstName: first, lastName: last, name: [first, last].filter(Boolean).join(' ') }; fs.writeFileSync(file(), JSON.stringify(n), { mode: 0o600 }); return n
}
const b64u = (b: Buffer) => b.toString('base64url')
export function pkce() { const verifier = b64u(crypto.randomBytes(48)); return { verifier, challenge: b64u(crypto.createHash('sha256').update(verifier).digest()) } }
export function buildAuthUrl(ep: AuthEndpoints, clientId: string, redirect: string, state: string, challenge: string) {
  const u = new URL(ep.auth); u.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: ep.scope, state, code_challenge: challenge, code_challenge_method: 'S256', ...(ep.auth.includes('google') ? { access_type: 'online', prompt: 'select_account' } : { prompt: 'consent' }) }).toString(); return u.toString()
}
const file = () => path.join(app.getPath('userData'), 'account.json')
export const getAccount = (): Account | null => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')) } catch { return null } }
export const signOut = () => { try { fs.unlinkSync(file()) } catch { /* already signed out */ } }

const PAGE = (ok: boolean, msg: string) => `<!doctype html><meta charset=utf-8><title>PIX CODE</title><body style="background:#0b0b10;color:#e7e7f2;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1 style="color:#a855f7">PIX CODE</h1><p>${ok ? '✅ ' : '⚠ '}${msg.replace(/</g, '&lt;')}</p><p style="color:#8a8aa3">You can close this tab and return to the app.</p></div>`

async function avatarData(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined
  try { const u = new URL(url); if (u.protocol !== 'https:' && u.hostname !== '127.0.0.1') return undefined; const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return undefined
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 1_000_000) return undefined; return `data:${(r.headers.get('content-type') || 'image/png').split(';')[0]};base64,${buf.toString('base64')}` } catch { return undefined }
}

export interface SignInOpts { clientId: string; clientSecret?: string; endpoints?: AuthEndpoints; openUrl?: (u: string) => void; timeoutMs?: number }
/** Runs the whole browser sign-in. The local callback server only accepts one request with the matching `state`. */
export async function signIn(provider: AuthProvider, o: SignInOpts): Promise<Account> {
  const ep = o.endpoints || ENDPOINTS[provider]; if (!o.clientId) throw new Error(`Set the ${provider} client ID in Settings first.`)
  if (ep.needsSecret && !o.clientSecret) throw new Error(`Google desktop clients also need the client secret (Google issues one even for desktop apps - it is not confidential). Paste it in Settings.`)
  const { verifier, challenge } = pkce(); const state = b64u(crypto.randomBytes(16))
  let server!: http.Server
  const code = await new Promise<{ code: string; redirect: string }>((resolve, reject) => {
    const timer = setTimeout(() => { server.close(); reject(new Error('Sign-in timed out (3 minutes). Try again.')) }, o.timeoutMs ?? 180_000)
    server = http.createServer((req, res) => {
      const u = new URL(req.url || '/', 'http://127.0.0.1'); if (u.pathname !== '/callback') { res.statusCode = 404; return res.end() }
      const finish = (ok: boolean, msg: string, err?: Error, c?: string) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(PAGE(ok, msg)); clearTimeout(timer); server.close(); err ? reject(err) : resolve({ code: c!, redirect: `http://127.0.0.1:${(server.address() as any)?.port ?? ep.fixedPort}/callback` }) }
      if (u.searchParams.get('state') !== state) return finish(false, 'Invalid sign-in state - request ignored.', new Error('Sign-in rejected: state mismatch'))
      if (u.searchParams.get('error')) return finish(false, 'Sign-in was cancelled or denied.', new Error('Sign-in cancelled: ' + u.searchParams.get('error')))
      const c = u.searchParams.get('code'); if (!c) return finish(false, 'No code received.', new Error('No authorization code received'))
      finish(true, 'Signed in successfully.', undefined, c)
    })
    server.on('error', e => { clearTimeout(timer); reject(new Error((e as any).code === 'EADDRINUSE' ? `Port ${ep.fixedPort} is busy - close the other program and retry.` : e.message)) })
    server.listen(ep.fixedPort ?? 0, '127.0.0.1', () => {
      const redirect = `http://127.0.0.1:${(server.address() as any).port}/callback`
      const url = buildAuthUrl(ep, o.clientId, redirect, state, challenge); (o.openUrl || ((x: string) => shell.openExternal(x)))(url)
    })
  })
  const body = new URLSearchParams({ grant_type: 'authorization_code', code: code.code, redirect_uri: code.redirect, client_id: o.clientId, code_verifier: verifier, ...(o.clientSecret ? { client_secret: o.clientSecret } : {}) })
  const tr = await fetch(ep.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body, signal: AbortSignal.timeout(15000) })
  const tj: any = await tr.json().catch(() => ({})); if (!tr.ok || !tj.access_token) throw new Error(`Token exchange failed: ${tj.error_description || tj.error || tr.status}`)
  const ur = await fetch(ep.user, { headers: { authorization: `Bearer ${tj.access_token}` }, signal: AbortSignal.timeout(15000) }); const uj: any = await ur.json().catch(() => ({}))
  if (!ur.ok) throw new Error('Could not read your profile (' + ur.status + ')')
  // tj.access_token is intentionally never stored: this is identity only.
  let acc: Account
  if (provider === 'google') {
    const sp = splitName(uj.name || ''); const first = uj.given_name || sp.first || String(uj.email || 'Google user').split('@')[0]; const last = uj.family_name ?? sp.last
    acc = { provider, id: String(uj.sub), firstName: first, lastName: last, name: [first, last].filter(Boolean).join(' '), email: uj.email, avatar: await avatarData(uj.picture), signedInAt: Date.now() }
  } else {
    const sp = splitName(uj.global_name || uj.username || 'Discord user')
    acc = { provider, id: String(uj.id), firstName: sp.first, lastName: sp.last, name: [sp.first, sp.last].filter(Boolean).join(' '), avatar: await avatarData(uj.avatar ? `https://cdn.discordapp.com/avatars/${uj.id}/${uj.avatar}.png?size=128` : undefined), signedInAt: Date.now() }
  }
  if (!acc.id || acc.id === 'undefined') throw new Error('The provider returned no account id')
  fs.writeFileSync(file(), JSON.stringify(acc), { mode: 0o600 }); return acc
}
export const clientSecretFor = (p: AuthProvider) => getSecret(`oauth:${p}`)
