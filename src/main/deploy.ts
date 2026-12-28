import fs from 'node:fs'; import path from 'node:path'
import AdmZip from 'adm-zip'

const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '.idea', '.vscode', '.next', '.cache'])
const SECRET = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx|keystore)|id_rsa.*|secrets?\.(json|ya?ml)|credentials(\.json)?|\.npmrc|\.netrc)$/i
export interface DeployPlan { folder: string; rel: string; files: string[]; bytes: number; excluded: string[] }

/** Chooses what to publish: a build output folder if there is one, otherwise the project root. Secrets and tooling folders are never included. */
export function planDeploy(project: string): DeployPlan {
  const pick = ['dist', 'build', 'out', 'public_html', '_site'].find(d => fs.existsSync(path.join(project, d, 'index.html')))
  if (!pick && !fs.existsSync(path.join(project, 'index.html'))) throw new Error('Nothing to publish: no index.html found (for React/Vite projects run the build first so a dist folder exists).')
  const folder = pick ? path.join(project, pick) : project; const files: string[] = []; const excluded: string[] = []; let bytes = 0
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name); const rel = path.relative(folder, full).replace(/\\/g, '/')
    if (e.isSymbolicLink()) { excluded.push(rel + ' (link)'); continue }
    if (e.isDirectory()) { if (SKIP_DIRS.has(e.name) || (!pick && ['release', 'dist-electron', 'docs'].includes(e.name) && d === folder)) { excluded.push(rel + '/'); continue } walk(full) }
    else if (SECRET.test(e.name)) excluded.push(rel)
    else { files.push(rel); bytes += fs.statSync(full).size } } }
  walk(folder)
  if (files.length > 5000) throw new Error('Too many files (' + files.length + ') - publish a build folder instead.'); if (bytes > 200 * 1024 * 1024) throw new Error('Site is larger than 200 MB.')
  return { folder, rel: pick || '.', files, bytes, excluded }
}
export function zipPlan(plan: DeployPlan): Buffer { const z = new AdmZip(); for (const f of plan.files) { const dir = path.posix.dirname(f); z.addLocalFile(path.join(plan.folder, f), dir === '.' ? '' : dir) } return z.toBuffer() }

export async function deployNetlify(plan: DeployPlan, token: string, siteId?: string, base = process.env.PIX_NETLIFY_API || 'https://api.netlify.com'): Promise<{ siteId: string; url: string; adminUrl: string; created: boolean }> {
  if (!token) throw new Error('Add your Netlify access token in Settings → Publishing first.')
  const url = siteId ? `${base}/api/v1/sites/${encodeURIComponent(siteId)}/deploys` : `${base}/api/v1/sites`
  const r = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/zip' }, body: zipPlan(plan), signal: AbortSignal.timeout(180_000) })
  const j: any = await r.json().catch(() => ({}))
  if (r.status === 401) throw new Error('Netlify rejected the token (401). Create a new personal access token.')
  if (r.status === 404 && siteId) throw new Error('The Netlify site no longer exists. Remove it from the project and publish again.')
  if (!r.ok) throw new Error(`Netlify error ${r.status}: ${j.message || j.error || JSON.stringify(j).slice(0, 200)}`)
  const id = String(siteId || j.id || j.site_id); return { siteId: id, url: String(j.ssl_url || j.url || j.deploy_ssl_url || ''), adminUrl: String(j.admin_url || `https://app.netlify.com/sites/${id}`), created: !siteId }
}
const mapFile = (dir: string) => path.join(dir, 'deploys.json')
export const getSite = (dir: string, project: string): string | undefined => { try { return JSON.parse(fs.readFileSync(mapFile(dir), 'utf8'))[project] } catch { return undefined } }
export const setSite = (dir: string, project: string, id: string | null) => { let m: Record<string, string> = {}; try { m = JSON.parse(fs.readFileSync(mapFile(dir), 'utf8')) } catch { /* new */ } id ? (m[project] = id) : delete m[project]; fs.writeFileSync(mapFile(dir), JSON.stringify(m)) }
