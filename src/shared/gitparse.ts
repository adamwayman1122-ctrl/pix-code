export interface GitFile { path: string; x: string; y: string; staged: boolean; unstaged: boolean; untracked: boolean; label: string }
export interface GitStatus { branch: string; upstream: string; ahead: number; behind: number; files: GitFile[] }
const LABEL: Record<string, string> = { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', U: 'conflict', '?': 'new' }
/** Parses `git status --porcelain=v1 -b` output. */
export function parseStatus(out: string): GitStatus {
  const st: GitStatus = { branch: '', upstream: '', ahead: 0, behind: 0, files: [] }
  for (const line of out.split('\n')) {
    if (!line.trim()) continue
    if (line.startsWith('## ')) {
      const m = /^## (?:No commits yet on |Initial commit on )?([^.\s]+(?:\.[^.\s]+)*?)(?:\.\.\.(\S+))?(?: \[(.*)\])?$/.exec(line)
      if (m) { st.branch = m[1]; st.upstream = m[2] || ''; const a = /ahead (\d+)/.exec(m[3] || ''), b = /behind (\d+)/.exec(m[3] || ''); st.ahead = a ? +a[1] : 0; st.behind = b ? +b[1] : 0 }
      continue
    }
    const x = line[0], y = line[1]; let p = line.slice(3); if (p.includes(' -> ')) p = p.split(' -> ')[1]; p = p.replace(/^"|"$/g, '')
    const untracked = x === '?' ; const staged = !untracked && x !== ' ' && x !== '!'; const unstaged = untracked || (y !== ' ' && y !== '!')
    const k = untracked ? '?' : (x === 'U' || y === 'U' ? 'U' : (y !== ' ' ? y : x))
    st.files.push({ path: p, x, y, staged, unstaged, untracked, label: LABEL[k] || 'changed' })
  }
  return st
}
