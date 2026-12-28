import type { Provider, Settings } from '../../shared/types'

export interface ModelInfo { provider: Provider; model: string; quality: number; speed: number; inPer1M: number; outPer1M: number; vision: boolean; video?: boolean }
/** Approximate public list prices (USD / 1M tokens) and rough capability scores. Estimates only - they can be outdated. */
export const CATALOG: ModelInfo[] = [
  { provider: 'anthropic', model: 'claude-opus-5-6', quality: 10, speed: 4, inPer1M: 15, outPer1M: 75, vision: true },
  { provider: 'anthropic', model: 'claude-sonnet-5-6', quality: 9, speed: 7, inPer1M: 3, outPer1M: 15, vision: true },
  { provider: 'anthropic', model: 'claude-haiku-5-5', quality: 6, speed: 10, inPer1M: 1, outPer1M: 5, vision: true },
  { provider: 'openai', model: 'gpt-4o', quality: 8, speed: 7, inPer1M: 2.5, outPer1M: 10, vision: true },
  { provider: 'openai', model: 'gpt-4o-mini', quality: 6, speed: 9, inPer1M: 0.15, outPer1M: 0.6, vision: true },
  { provider: 'gemini', model: 'gemini-2.5-pro', quality: 9, speed: 6, inPer1M: 1.25, outPer1M: 10, vision: true, video: true },
  { provider: 'gemini', model: 'gemini-2.5-flash', quality: 7, speed: 9, inPer1M: 0.3, outPer1M: 2.5, vision: true, video: true },
  { provider: 'deepseek', model: 'deepseek-chat', quality: 8, speed: 7, inPer1M: 0.27, outPer1M: 1.1, vision: false },
  { provider: 'deepseek', model: 'deepseek-reasoner', quality: 9, speed: 3, inPer1M: 0.55, outPer1M: 2.19, vision: false },
  { provider: 'grok', model: 'grok-4', quality: 9, speed: 6, inPer1M: 3, outPer1M: 15, vision: true },
  { provider: 'grok', model: 'grok-3-mini', quality: 7, speed: 9, inPer1M: 0.3, outPer1M: 0.5, vision: false }
]

export interface TaskProfile { complexity: 'simple' | 'medium' | 'hard'; needsVision: boolean; needsVideo: boolean; needsTools: boolean; deep: boolean }

export function classifyTask(text: string, o: { images: boolean; video: boolean; agent: boolean; deep: boolean; historyChars?: number }): TaskProfile {
  const t = text.toLowerCase()
  let score = 0
  if (text.length > 600) score += 1
  if (text.length > 2000) score += 1
  if ((o.historyChars || 0) > 120000) score += 1
  if (/(architect|refactor|debug|optimi[sz]e|security|algorithm|prove|design a system|migrate|from scratch|full project|entire|end[- ]to[- ]end|multi[- ]step|compare|analy[sz]e|research|plan)/.test(t)) score += 2
  if (/(אדריכלות|ארכיטקטורה|תקן באג|שפר|אלגוריתם|מאפס|פרויקט שלם|נתח|מחקר|תכנן|השווה)/.test(text)) score += 2
  if (o.agent) score += 1
  if (o.deep) score += 2
  if (text.length < 120 && !o.agent && !o.deep && !/```/.test(text)) score = Math.min(score, 0)
  return { complexity: score >= 4 ? 'hard' : score >= 2 ? 'medium' : 'simple', needsVision: o.images, needsVideo: o.video, needsTools: o.agent, deep: o.deep }
}

/** Pick the best available model. `available` = providers that have a key (or are local). Pure function, unit-tested. */
export function pickModel(profile: TaskProfile, available: Provider[], bias: Settings['routingBias'], userModels: Settings['models']): { provider: Provider; model: string; reason: string } | null {
  let cands = CATALOG.filter(m => available.includes(m.provider))
  for (const p of available) if (p === 'ollama' || p === 'custom') cands.push({ provider: p, model: userModels[p], quality: p === 'ollama' ? 5 : 6, speed: 5, inPer1M: 0, outPer1M: 0, vision: false })
  if (profile.needsVision) { const v = cands.filter(m => m.vision); if (v.length) cands = v }
  if (profile.needsVideo) { const v = cands.filter(m => m.video); if (v.length) cands = v }
  if (!cands.length) return null
  const wq = { simple: 0.6, medium: 1.4, hard: 3 }[profile.complexity] * (bias === 'quality' ? 1.6 : bias === 'cost' ? 0.6 : 1)
  const ws = { simple: 1.6, medium: 0.8, hard: 0.3 }[profile.complexity]
  const wc = { quality: 0.05, balanced: 0.25, cost: 0.9 }[bias]
  const blended = (m: ModelInfo) => (m.inPer1M * 3 + m.outPer1M) / 4
  const score = (m: ModelInfo) => m.quality * wq + m.speed * ws - Math.log2(1 + blended(m)) * wc * 3 + (profile.deep && /reason/.test(m.model) ? 2 : 0)
  const best = cands.map(m => ({ m, s: score(m) })).sort((a, b) => b.s - a.s)[0].m
  const reason = `${profile.complexity} task${profile.needsVision ? ', vision' : ''}${profile.needsVideo ? ', video' : ''}${profile.deep ? ', deep' : ''} → ${best.provider}/${best.model} (bias: ${bias})`
  return { provider: best.provider, model: best.model, reason }
}

export function estimateCost(provider: Provider, model: string, inTok: number, outTok: number): number | null {
  if (provider === 'ollama') return 0
  const m = CATALOG.find(c => c.provider === provider && (c.model === model || model.startsWith(c.model)))
  if (!m) return null
  return (inTok * m.inPer1M + outTok * m.outPer1M) / 1_000_000
}
