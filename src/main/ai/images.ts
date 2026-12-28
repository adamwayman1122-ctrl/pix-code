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
