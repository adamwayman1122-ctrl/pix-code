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
    // --- per-file operations for the Git panel (paths always follow "--", so a name can never be read as an option)
    case 'files': return git(cwd, ['-c', 'core.quotepath=false', 'status', '--porcelain=v1', '-uall', '-b'])
    case 'stage': return git(cwd, ['add', '--', arg || ''])
    case 'unstage': { const r = await git(cwd, ['restore', '--staged', '--', arg || '']); return r.ok ? r : git(cwd, ['rm', '--cached', '-r', '-q', '--', arg || '']) }
    case 'stage-all': return git(cwd, ['add', '-A'])
    case 'commit-staged': return git(cwd, ['commit', '-m', arg || 'Update'])
    case 'show-head': return git(cwd, ['show', `HEAD:${(arg || '').replace(/\\/g, '/')}`])
    case 'discard': return git(cwd, ['restore', '--source=HEAD', '--staged', '--worktree', '--', arg || ''])
    case 'clean-file': return git(cwd, ['clean', '-f', '--', arg || ''])
    case 'staged-diff': return git(cwd, ['diff', '--staged', '--no-color', '-U2'])
    case 'work-diff': return git(cwd, ['diff', 'HEAD', '--no-color', '-U2'])
    default: return { ok: false, out: 'Unknown git operation' }
  }
}
