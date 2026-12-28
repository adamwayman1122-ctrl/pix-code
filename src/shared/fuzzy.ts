/** Subsequence fuzzy score: higher is better, -1 = no match. Rewards consecutive letters, word starts and matches in the file name. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().replace(/\s+/g, ''), t = text.toLowerCase(); if (!q) return 0
  const base = t.lastIndexOf('/') + 1; let score = 0, ti = 0, prev = -2
  for (const ch of q) {
    const i = t.indexOf(ch, ti); if (i < 0) return -1
    score += 1 + (i === prev + 1 ? 5 : 0) + (i === 0 || '/._- '.includes(t[i - 1]) ? 4 : 0) + (i >= base ? 2 : 0); prev = i; ti = i + 1
  }
  return score - t.length * 0.01 + (t.slice(base).includes(q) ? 20 : 0)
}
export function fuzzyFilter<T>(items: T[], query: string, text: (x: T) => string, limit = 50): T[] {
  if (!query.trim()) return items.slice(0, limit)
  return items.map(x => ({ x, s: fuzzyScore(query, text(x)) })).filter(r => r.s >= 0).sort((a, b) => b.s - a.s).slice(0, limit).map(r => r.x)
}
