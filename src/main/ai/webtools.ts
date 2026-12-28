import dns from 'node:dns/promises'
import net from 'node:net'

export function htmlToText(html: string, max = 20000): string {
  let t = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  t = t.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/pre)\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<[^>]+>/g, ' ')
  const ent: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&apos;': "'" }
  t = t.replace(/&(amp|lt|gt|quot|nbsp|apos|#39);/g, m => ent[m]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  t = t.replace(/[ \t\f\v]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return t.length > max ? t.slice(0, max) + `\n…[truncated ${t.length - max} chars]` : t
}

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase(); if (l === '::1' || l === '::' || l.startsWith('fe80') || l.startsWith('fc') || l.startsWith('fd')) return true
    const m = l.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/); return m ? isPrivateIp(m[1]) : false
  }
  const [a, b] = ip.split('.').map(Number)
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
}

/** Only public http(s) hosts; blocks localhost / private ranges so a prompt-injected page cannot make the agent probe your network. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL; try { u = new URL(raw) } catch { throw new Error('Invalid URL') }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) URLs are allowed')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('Local addresses are blocked')
  if (net.isIP(host)) { if (isPrivateIp(host)) throw new Error('Private addresses are blocked'); return u }
  const addrs = await dns.lookup(host, { all: true }).catch(() => { throw new Error('Could not resolve ' + host) })
  if (addrs.some(a => isPrivateIp(a.address))) throw new Error('Host resolves to a private address - blocked')
  return u
}

export interface Fetched { url: string; status: number; contentType: string; text: string }
export async function webFetch(url: string, opts: { max?: number; allowLocal?: boolean } = {}): Promise<Fetched> {
  let cur = url
  for (let i = 0; i < 5; i++) {
    const u = opts.allowLocal ? new URL(cur) : await assertPublicUrl(cur)
    const res = await fetch(u, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (compatible; PIX-CODE/0.2)', accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5' }, signal: AbortSignal.timeout(20000) })
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { cur = new URL(res.headers.get('location')!, u).toString(); continue }
    const ct = res.headers.get('content-type') || ''
    const buf = Buffer.from(await res.arrayBuffer()).subarray(0, 3_000_000)
    if (/^(image|video|audio)\//.test(ct) || /zip|octet-stream|pdf/.test(ct)) return { url: cur, status: res.status, contentType: ct, text: `[binary content ${ct}, ${buf.length} bytes - not readable as text]` }
    const raw = buf.toString('utf8')
    return { url: cur, status: res.status, contentType: ct, text: /html/.test(ct) || /^\s*<(!doctype|html)/i.test(raw) ? htmlToText(raw, opts.max || 20000) : raw.slice(0, opts.max || 20000) }
  }
  throw new Error('Too many redirects')
}

export interface SearchResult { title: string; url: string; snippet: string }
export function parseDdg(html: string): SearchResult[] {
  const out: SearchResult[] = []
  const re = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>)?/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html)) && out.length < 10) {
    let href = m[1].replace(/&amp;/g, '&'); const q = href.match(/[?&]uddg=([^&]+)/); if (q) href = decodeURIComponent(q[1]); if (href.startsWith('//')) href = 'https:' + href
    if (!/^https?:/.test(href)) continue
    out.push({ title: htmlToText(m[2], 200), url: href, snippet: htmlToText(m[3] || '', 400) })
  }
  return out
}
export async function webSearch(query: string, provider: 'ddg' | 'brave', braveKey = ''): Promise<SearchResult[]> {
  if (provider === 'brave') {
    if (!braveKey) throw new Error('No Brave Search API key saved (Settings).')
    const r = await fetch('https://api.search.brave.com/res/v1/web/search?count=8&q=' + encodeURIComponent(query), { headers: { 'x-subscription-token': braveKey, accept: 'application/json' }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(`Brave search failed: ${r.status}`)
    const j: any = await r.json(); return (j.web?.results || []).map((x: any) => ({ title: x.title, url: x.url, snippet: htmlToText(x.description || '', 400) }))
  }
  const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), { headers: { 'user-agent': 'Mozilla/5.0 (compatible; PIX-CODE/0.2)' }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`Search failed: HTTP ${r.status}`)
  const res = parseDdg(await r.text()); if (!res.length) throw new Error('No results parsed (the search page may have changed or blocked the request). Try again or use a Brave API key.')
  return res
}

export async function packageInfo(eco: string, name: string): Promise<string> {
  if (!/^[@a-zA-Z0-9._\/-]+$/.test(name)) throw new Error('Invalid package name')
  const get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`${eco} registry: ${r.status} for ${name}`); return r.json() as Promise<any> }
  if (eco === 'npm') { const j = await get(`https://registry.npmjs.org/${name.replace('/', '%2F')}`); const v = j['dist-tags']?.latest; return `npm ${name}: latest ${v} (published ${j.time?.[v]}), license ${j.versions?.[v]?.license}, ${j.description || ''}\nhomepage: ${j.homepage || '-'}` }
  if (eco === 'pypi') { const j = await get(`https://pypi.org/pypi/${name}/json`); return `pypi ${name}: latest ${j.info.version}, requires python ${j.info.requires_python || 'any'}, ${j.info.summary}\nhome: ${j.info.home_page || j.info.project_urls?.Homepage || '-'}` }
  if (eco === 'crates') { const j = await get(`https://crates.io/api/v1/crates/${name}`); return `crates.io ${name}: latest ${j.crate.max_stable_version || j.crate.max_version}, ${j.crate.description}` }
  throw new Error('ecosystem must be npm, pypi or crates')
}
export async function githubSearch(query: string, kind: 'repositories' | 'code' | 'issues' = 'repositories'): Promise<string> {
  const r = await fetch(`https://api.github.com/search/${kind}?per_page=8&q=${encodeURIComponent(query)}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'PIX-CODE' }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`GitHub API ${r.status} (unauthenticated search is rate-limited and code search needs a token)`)
  const j: any = await r.json()
  return (j.items || []).map((x: any) => kind === 'repositories' ? `${x.full_name} ★${x.stargazers_count} (${x.language || '-'}) updated ${x.pushed_at?.slice(0, 10)} - ${x.description || ''}\n  ${x.html_url}` : kind === 'issues' ? `${x.title} [${x.state}] ${x.html_url}` : `${x.repository?.full_name}/${x.path} ${x.html_url}`).join('\n') || 'No results'
}
