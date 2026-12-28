import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import type { ToolDef } from './ai/providers'

export interface McpServerCfg { id: string; name: string; command: string; args: string[]; enabled: boolean }
export interface McpTool { name: string; description: string; inputSchema: any }
const TIMEOUT = 15_000

/** Minimal Model Context Protocol client over stdio (newline-delimited JSON-RPC 2.0). */
export class McpClient {
  private p?: ChildProcessWithoutNullStreams; private buf = ''; private id = 0; private pending = new Map<number, { res: (v: any) => void; rej: (e: Error) => void; t: NodeJS.Timeout }>()
  tools: McpTool[] = []; ready = false; stderr = ''
  constructor(private cfg: { command: string; args: string[]; env?: Record<string, string>; cwd?: string }) { }
  async start(): Promise<McpTool[]> {
    this.p = spawn(this.cfg.command, this.cfg.args, { cwd: this.cfg.cwd, env: { ...process.env, ...(this.cfg.env || {}) }, stdio: 'pipe', shell: false, windowsHide: true })
    this.p.stdout.on('data', d => { this.buf += d.toString('utf8'); let i: number; while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (line) this.onLine(line) } })
    this.p.stderr.on('data', d => { this.stderr = (this.stderr + d.toString('utf8')).slice(-2000) })
    const dead = new Promise<never>((_, rej) => { this.p!.on('error', e => rej(new Error(`Cannot start "${this.cfg.command}": ${e.message}`))); this.p!.on('exit', c => { this.ready = false; const err = new Error(`MCP server exited (code ${c}). ${this.stderr.trim().slice(-300)}`); for (const q of this.pending.values()) { clearTimeout(q.t); q.rej(err) } this.pending.clear(); rej(err) }) })
    dead.catch(() => { /* surfaced through pending requests */ })
    await Promise.race([this.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'pix-code', version: '1' } }), dead])
    this.send({ jsonrpc: '2.0', method: 'notifications/initialized' })
    const r = await this.rpc('tools/list', {}); this.tools = (r.tools || []).map((t: any) => ({ name: String(t.name), description: String(t.description || ''), inputSchema: t.inputSchema || { type: 'object', properties: {} } })); this.ready = true; return this.tools
  }
  private send(o: any) { this.p?.stdin.write(JSON.stringify(o) + '\n') }
  private onLine(line: string) {
    let m: any; try { m = JSON.parse(line) } catch { return }
    if (m.id !== undefined && this.pending.has(m.id)) { const q = this.pending.get(m.id)!; this.pending.delete(m.id); clearTimeout(q.t); m.error ? q.rej(new Error(m.error.message || 'MCP error')) : q.res(m.result) }
    else if (m.id !== undefined && m.method) this.send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Not supported by this client' } })   // server->client requests (sampling etc.) are declined
  }
  rpc(method: string, params: any, ms = TIMEOUT): Promise<any> {
    return new Promise((res, rej) => { const id = ++this.id; const t = setTimeout(() => { this.pending.delete(id); rej(new Error(`MCP "${method}" timed out after ${ms / 1000}s`)) }, ms); this.pending.set(id, { res, rej, t }); this.send({ jsonrpc: '2.0', id, method, params }) })
  }
  async call(name: string, args: any): Promise<{ text: string; isError: boolean }> {
    const r = await this.rpc('tools/call', { name, arguments: args || {} }, 120_000)
    const text = (r.content || []).map((c: any) => c.type === 'text' ? c.text : c.type === 'image' ? '[image omitted]' : c.type === 'resource' ? (c.resource?.text || '[resource]') : '').filter(Boolean).join('\n')
    return { text: text.slice(0, 60000), isError: !!r.isError }
  }
  stop() { try { this.p?.stdin.end(); this.p?.kill() } catch { /* already gone */ } this.ready = false }
}

export const safeName = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24) || 'x'
export const toolId = (server: string, tool: string) => `mcp__${safeName(server)}__${safeName(tool)}`.slice(0, 64)

/** Keeps one running client per enabled server and maps namespaced tool names back to (server, tool). */
export class McpManager {
  private clients = new Map<string, { c: McpClient; sig: string }>(); private map = new Map<string, { id: string; tool: string }>(); errors = new Map<string, string>()
  constructor(private getCfg: () => McpServerCfg[], private getEnv: (id: string) => Record<string, string>) { }
  private async ensure(s: McpServerCfg) {
    const sig = JSON.stringify([s.command, s.args, this.getEnv(s.id)]); const cur = this.clients.get(s.id)
    if (cur && cur.sig === sig && cur.c.ready) return cur.c
    cur?.c.stop(); const c = new McpClient({ command: s.command, args: s.args, env: this.getEnv(s.id) })
    try { await c.start(); this.clients.set(s.id, { c, sig }); this.errors.delete(s.id); return c } catch (e: any) { c.stop(); this.clients.delete(s.id); this.errors.set(s.id, e.message); throw e }
  }
  async defs(): Promise<ToolDef[]> {
    const out: ToolDef[] = []; this.map.clear()
    await Promise.all(this.getCfg().filter(s => s.enabled).map(async s => {
      try { const c = await this.ensure(s); for (const t of c.tools) { const id = toolId(s.name, t.name); this.map.set(id, { id: s.id, tool: t.name }); out.push({ name: id, description: `[MCP: ${s.name}] ${t.description}`.slice(0, 900), parameters: t.inputSchema.type === 'object' ? t.inputSchema : { type: 'object', properties: {} } }) } } catch { /* reported in the Settings list */ }
    }))
    return out
  }
  serverOf(toolName: string) { const m = this.map.get(toolName); return m ? this.getCfg().find(s => s.id === m.id) || null : null }
  async call(toolName: string, args: any) { const m = this.map.get(toolName); if (!m) throw new Error('Unknown MCP tool'); const s = this.getCfg().find(x => x.id === m.id); if (!s) throw new Error('MCP server was removed'); return (await this.ensure(s)).call(m.tool, args) }
  async test(s: McpServerCfg) { const c = new McpClient({ command: s.command, args: s.args, env: this.getEnv(s.id) }); try { return await c.start() } finally { c.stop() } }
  stopAll() { for (const v of this.clients.values()) v.c.stop(); this.clients.clear() }
}
