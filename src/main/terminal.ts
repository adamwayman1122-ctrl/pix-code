import { spawn, type ChildProcess } from 'node:child_process'
import os from 'node:os'
import fs from 'node:fs'
import type { WebContents } from 'electron'

let ptyLib: any = null
try { ptyLib = require('@homebridge/node-pty-prebuilt-multiarch') } catch { ptyLib = null }

interface Session { write(d: string): void; resize(c: number, r: number): void; kill(): void }
const sessions = new Map<string, Session>()
let counter = 0

function shellFor() {
  if (process.platform === 'win32') return { cmd: process.env.COMSPEC && fs.existsSync('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe') ? 'powershell.exe' : (process.env.COMSPEC || 'cmd.exe'), args: [] as string[] }
  return { cmd: process.env.SHELL || (fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh'), args: [] as string[] }
}

/** mode: 'pty' (real pseudo-terminal), 'script' (posix pty via python), 'pipe' (plain pipes, renderer does local echo) */
export function createTerminal(wc: WebContents, cwd: string): { id: string; mode: 'pty' | 'script' | 'pipe' } {
  const id = 't' + ++counter
  const { cmd, args } = shellFor()
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' } as Record<string, string>
  const send = (d: string) => { if (!wc.isDestroyed()) wc.send('term:data', id, d) }
  const exit = (code: number | null) => { sessions.delete(id); if (!wc.isDestroyed()) wc.send('term:exit', id, code) }
  const dir = cwd && fs.existsSync(cwd) ? cwd : os.homedir()

  if (ptyLib) {
    try {
      const p = ptyLib.spawn(cmd, args, { name: 'xterm-256color', cols: 80, rows: 24, cwd: dir, env })
      p.onData(send); p.onExit((e: any) => exit(e.exitCode))
      sessions.set(id, { write: d => p.write(d), resize: (c, r) => { try { p.resize(c, r) } catch { /* closed */ } }, kill: () => { try { p.kill() } catch { /* closed */ } } })
      return { id, mode: 'pty' }
    } catch { /* fall through */ }
  }
  let proc: ChildProcess
  let mode: 'script' | 'pipe' = 'pipe'
  if (process.platform !== 'win32') {
    // posix pty through python's stdlib so that interactive programs, colours and line editing work
    const py = `import pty,os,sys\nos.environ['TERM']='xterm-256color'\npty.spawn([${JSON.stringify(cmd)}])`
    try { proc = spawn('python3', ['-c', py], { cwd: dir, env }); mode = 'script' } catch { proc = spawn(cmd, args, { cwd: dir, env }) }
  } else proc = spawn(cmd, args, { cwd: dir, env })
  proc.on('error', () => { if (mode === 'script') { /* python missing */ send('\r\n[terminal] python3 not available - install node-pty for full terminal support\r\n') } })
  proc.stdout?.on('data', d => send(d.toString()))
  proc.stderr?.on('data', d => send(d.toString()))
  proc.on('exit', code => exit(code))
  sessions.set(id, { write: d => proc.stdin?.write(d), resize: () => { /* no-op without pty */ }, kill: () => { try { proc.kill() } catch { /* gone */ } } })
  return { id, mode }
}
export const termWrite = (id: string, d: string) => sessions.get(id)?.write(d)
export const termResize = (id: string, c: number, r: number) => sessions.get(id)?.resize(c, r)
export const termKill = (id: string) => { sessions.get(id)?.kill(); sessions.delete(id) }
export const killAllTerminals = () => { for (const s of sessions.values()) s.kill(); sessions.clear() }
