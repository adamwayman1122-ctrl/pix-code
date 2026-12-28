export async function generateImage(o: { apiKey: string; baseUrl: string; prompt: string; size?: string; model?: string }): Promise<{ b64: string }> {
  const model = o.model || 'gpt-image-1'
  const body: any = { model, prompt: o.prompt, n: 1, size: o.size || '1024x1024' }
  if (model.startsWith('dall-e')) body.response_format = 'b64_json'
  const res = await fetch(`${o.baseUrl.replace(/\/$/, '')}/images/generations`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${o.apiKey}` }, body: JSON.stringify(body) })
  const j: any = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${res.status} ${j?.error?.message || 'image generation failed'}`)
  const b64 = j.data?.[0]?.b64_json
  if (!b64) throw new Error('The image API returned no image data')
  return { b64 }
}

export type ImageProvider = 'openai' | 'gemini' | 'stability'
export const IMAGE_PROVIDER_LABEL: Record<ImageProvider, string> = { openai: 'OpenAI (gpt-image-1 / DALL·E)', gemini: 'Google Gemini (image model)', stability: 'Stability AI' }
const sizeToAspect = (size?: string) => { const m = /^(\d+)x(\d+)$/.exec(size || ''); if (!m) return '1:1'; const r = +m[1] / +m[2]; return r > 1.6 ? '16:9' : r > 1.2 ? '3:2' : r < 0.62 ? '9:16' : r < 0.83 ? '2:3' : '1:1' }

async function geminiImage(o: { apiKey: string; prompt: string; model?: string }): Promise<{ b64: string }> {
  const base = process.env.PIX_GEMINI_BASE || 'https://generativelanguage.googleapis.com'; const model = o.model || 'gemini-2.5-flash-image'
  const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': o.apiKey }, body: JSON.stringify({ contents: [{ parts: [{ text: o.prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }), signal: AbortSignal.timeout(120_000) })
  const j: any = await res.json().catch(() => ({})); if (!res.ok) throw new Error(`${res.status} ${j?.error?.message || 'Gemini image generation failed'}`)
  const part = (j.candidates?.[0]?.content?.parts || []).find((p: any) => p.inlineData?.data || p.inline_data?.data)
  const b64 = part?.inlineData?.data || part?.inline_data?.data
  if (!b64) throw new Error(j.promptFeedback?.blockReason ? 'Blocked by Gemini: ' + j.promptFeedback.blockReason : (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text).filter(Boolean).join(' ').slice(0, 300) || 'Gemini returned no image (this model may not support image output)')
  return { b64 }
}
async function stabilityImage(o: { apiKey: string; prompt: string; size?: string }): Promise<{ b64: string }> {
  const base = process.env.PIX_STABILITY_BASE || 'https://api.stability.ai'; const f = new FormData()
  f.append('prompt', o.prompt); f.append('output_format', 'png'); f.append('aspect_ratio', sizeToAspect(o.size))
  const res = await fetch(`${base}/v2beta/stable-image/generate/core`, { method: 'POST', headers: { authorization: `Bearer ${o.apiKey}`, accept: 'application/json' }, body: f, signal: AbortSignal.timeout(120_000) })
  const j: any = await res.json().catch(() => ({})); if (!res.ok) throw new Error(`${res.status} ${(j?.errors || []).join?.('; ') || j?.message || 'Stability image generation failed'}`)
  if (j.finish_reason === 'CONTENT_FILTERED') throw new Error('Stability filtered this prompt/result. Try a different prompt.')
  if (!j.image) throw new Error('Stability returned no image'); return { b64: j.image }
}
/** One entry point for every image provider; each needs its own API key. */
export async function generateImageWith(provider: ImageProvider, keys: { openai: string; gemini: string; stability: string }, o: { prompt: string; size?: string; model?: string; openaiBase: string }): Promise<{ b64: string }> {
  const key = keys[provider]; if (!key) throw new Error(`No ${IMAGE_PROVIDER_LABEL[provider].split(' (')[0]} API key saved. Add one in Settings.`)
  if (provider === 'gemini') return geminiImage({ apiKey: key, prompt: o.prompt, model: o.model })
  if (provider === 'stability') return stabilityImage({ apiKey: key, prompt: o.prompt, size: o.size })
  return generateImage({ apiKey: key, baseUrl: o.openaiBase, prompt: o.prompt, size: o.size, model: o.model })
}
