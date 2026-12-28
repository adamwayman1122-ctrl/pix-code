import fs from 'node:fs'; import path from 'node:path'

export interface RunPlan { kind: 'node-dev' | 'node-start' | 'node-file' | 'static' | 'python' | 'unknown'; label: string; commands: string[]; file?: string; expectsUrl: boolean }
const has = (d: string, f: string) => fs.existsSync(path.join(d, f))
const pickPython = () => (process.platform === 'win32' ? 'python' : 'python3')

/** Works out how to run a project from the files it contains. Pure apart from reading the folder. */
export function detectRun(dir: string): RunPlan {
  if (has(dir, 'package.json')) {
    let pkg: any = {}; try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) } catch { return { kind: 'unknown', label: 'package.json is not valid JSON', commands: [], expectsUrl: false } }
    const sc = pkg.scripts || {}; const install = has(dir, 'node_modules') ? [] : [has(dir, 'package-lock.json') ? 'npm ci' : 'npm install']
    const web = /vite|next|react-scripts|webpack-dev-server|nuxt|astro|svelte|parcel|express|fastify|koa/.test(JSON.stringify({ ...pkg.dependencies, ...pkg.devDependencies }))
    if (sc.dev) return { kind: 'node-dev', label: 'npm run dev', commands: [...install, 'npm run dev'], expectsUrl: true }
    if (sc.start) return { kind: 'node-start', label: 'npm start', commands: [...install, 'npm start'], expectsUrl: web }
    const main = pkg.main || ['index.js', 'main.js', 'bot.js', 'app.js', 'server.js'].find(f => has(dir, f))
    if (main) return { kind: 'node-file', label: `node ${main}`, commands: [...install, `node ${main}`], file: main, expectsUrl: web }
    return { kind: 'unknown', label: 'package.json has no dev/start script or entry file', commands: [], expectsUrl: false }
  }
  const py = ['main.py', 'app.py', 'bot.py', 'server.py', 'run.py'].find(f => has(dir, f))
  if (py) { const req = has(dir, 'requirements.txt') ? [`${pickPython()} -m pip install -r requirements.txt`] : []; return { kind: 'python', label: `python ${py}`, commands: [...req, `${pickPython()} ${py}`], file: py, expectsUrl: /flask|fastapi|django|uvicorn/i.test(has(dir, 'requirements.txt') ? fs.readFileSync(path.join(dir, 'requirements.txt'), 'utf8') : '') } }
  if (has(dir, 'index.html')) return { kind: 'static', label: 'open index.html', commands: [], file: 'index.html', expectsUrl: false }
  const html = fs.existsSync(dir) ? fs.readdirSync(dir).find(f => f.endsWith('.html')) : undefined
  if (html) return { kind: 'static', label: `open ${html}`, commands: [], file: html, expectsUrl: false }
  return { kind: 'unknown', label: 'Nothing runnable found (no package.json, main.py or index.html)', commands: [], expectsUrl: false }
}
export { findLocalUrl } from '../shared/localurl'
