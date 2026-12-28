import { execFile } from 'node:child_process'

export function git(cwd: string, args: string[], timeout = 60000): Promise<{ ok: boolean; out: string }> {
  return new Promise(resolve => {
    execFile('git', args, { cwd, timeout, maxBuffer: 10 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout, stderr) => {
      const out = (stdout || '') + (stderr ? (stdout ? '\n' : '') + stderr : '')
      resolve({ ok: !err, out: out.trim() || (err ? String(err.message) : '') })
    })
  })
}

export async function gitOp(cwd: string, op: string, arg?: string) {
  switch (op) {
    case 'status': return git(cwd, ['status', '--porcelain=v1', '-b'])
    case 'log': return git(cwd, ['log', '--oneline', '--decorate', '-n', '30'])
    case 'init': return git(cwd, ['init'])
    case 'add': return git(cwd, ['add', '-A'])
    case 'commit': { await git(cwd, ['add', '-A']); return git(cwd, ['commit', '-m', arg || 'Update']) }
    case 'push': return git(cwd, ['push'], 120000)
    case 'push-upstream': return git(cwd, ['push', '-u', 'origin', 'HEAD'], 120000)
    case 'pull': return git(cwd, ['pull'], 120000)
    case 'diff': return git(cwd, ['diff', '--stat'])
    case 'branches': return git(cwd, ['branch', '-a'])
    case 'checkout': return git(cwd, ['checkout', arg || ''])
    case 'new-branch': return git(cwd, ['checkout', '-b', arg || ''])
    case 'remote-set': {
      const has = await git(cwd, ['remote'])
      return git(cwd, has.out.split(/\s+/).includes('origin') ? ['remote', 'set-url', 'origin', arg || ''] : ['remote', 'add', 'origin', arg || ''])
    }
    case 'remote': return git(cwd, ['remote', '-v'])
    default: return { ok: false, out: 'Unknown git operation' }
  }
}
