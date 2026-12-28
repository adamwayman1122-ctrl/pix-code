import type { Provider, ToolCall, ToolResult } from '../../shared/types'

export interface ToolDef { name: string; description: string; parameters: { type: 'object'; properties: Record<string, any>; required?: string[] } }
export interface Media { mime: string; data: string }
/** Provider-neutral conversation message used by the engine. */
export interface NMsg { role: 'user' | 'assistant' | 'tool'; text?: string; media?: Media[]; toolCalls?: ToolCall[]; toolResults?: ToolResult[] }
/** Live progress while a reply is being generated (streaming providers only). */
export interface Progress { chars: number; tail: string; tool?: string; delta?: string }
export type OnProgress = (p: Progress) => void
export interface Completion { text: string; toolCalls: ToolCall[]; usage?: { inTokens: number; outTokens: number } }
export interface ProviderConfig { provider: Provider; model: string; apiKey: string; ollamaUrl: string; openaiBaseUrl: string; customBaseUrl?: string }
/** OpenAI-compatible endpoint for a provider. */
export function compatBase(c: ProviderConfig): string {
  return c.provider === 'deepseek' ? 'https://api.deepseek.com/v1' : c.provider === 'grok' ? 'https://api.x.ai/v1' : c.provider === 'custom' ? (c.customBaseUrl || '') : c.openaiBaseUrl
}

async function post(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<any> {
  // Hard timeout so a silent/unreachable provider can never leave the UI "Thinking…" forever (local Ollama models get longer).
  const local = /^https?:\/\/(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(url)
  const ms = local ? 600_000 : 180_000
  const timer = AbortSignal.timeout(ms)
  const sig = signal ? AbortSignal.any([signal, timer]) : timer
  let res: Response, raw: string
  try { res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: sig }); raw = await res.text() }
  catch (e: any) {
    if (timer.aborted && !signal?.aborted) throw new Error(`The provider did not answer within ${ms / 1000}s (${new URL(url).host}). Check your internet connection, the API key, or try another model.`)
    if (signal?.aborted) throw e
    throw new Error(`Cannot reach ${new URL(url).host}: ${e?.cause?.code || e?.message || e}. Check your internet connection and the provider/base URL in Settings.`)
  }
  let json: any; try { json = JSON.parse(raw) } catch { json = null }
  if (!res.ok) {
    const msg = json?.error?.message || json?.error || json?.message || raw.slice(0, 400)
    throw new Error(`${res.status} ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`)
  }
  return json
}
function failMessage(status: number, raw: string): Error {
  let json: any; try { json = JSON.parse(raw) } catch { json = null }
  const msg = json?.error?.message || json?.error || json?.message || raw.slice(0, 400)
  return new Error(`${status} ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`)
}
/** Server-sent-events POST. Aborts if no byte arrives for `idleMs` (a stalled connection), not on total duration. */
async function postStream(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal | undefined, onData: (j: any) => void, format: 'sse' | 'ndjson' = 'sse') {
  const local = /^https?:\/\/(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(url); const idleMs = local ? 600_000 : 90_000
  const idle = new AbortController(); let timedOut = false; let t: any
  const kick = () => { clearTimeout(t); t = setTimeout(() => { timedOut = true; idle.abort() }, idleMs) }
  const sig = signal ? AbortSignal.any([signal, idle.signal]) : idle.signal
  kick()
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream', ...headers }, body: JSON.stringify(body), signal: sig })
    if (!res.ok) throw failMessage(res.status, await res.text())
    if ((res.headers.get('content-type') || '').includes('application/json')) { const raw = await res.text(); let j: any; try { j = JSON.parse(raw) } catch { throw new Error('Unexpected reply from provider: ' + raw.slice(0, 200)) } onData(j); return }  // server ignored stream:true
    const reader = res.body!.getReader(); const dec = new TextDecoder(); let buf = ''
    for (;;) {
      const { done, value } = await reader.read(); if (done) break
      kick(); buf += dec.decode(value, { stream: true })
      let i: number
      while ((i = format === 'ndjson' ? buf.indexOf('\n') : buf.search(/\r?\n\r?\n/)) >= 0) {
        const block = buf.slice(0, i); buf = format === 'ndjson' ? buf.slice(i + 1) : buf.slice(i).replace(/^\r?\n\r?\n/, '')
        const data = format === 'ndjson' ? block.trim() : block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n')
        if (!data || data === '[DONE]') continue
        let j: any; try { j = JSON.parse(data) } catch { continue }
        onData(j)
      }
    }
  } catch (e: any) {
    if (signal?.aborted) throw e
    if (timedOut) throw new Error(`The provider stopped responding for ${idleMs / 1000}s (${new URL(url).host}). Try again or choose another model.`)
    if (e?.message && /^\d{3} /.test(e.message)) throw e
    throw new Error(`Cannot reach ${new URL(url).host}: ${e?.cause?.code || e?.message || e}. Check your internet connection and the provider/base URL in Settings.`)
  } finally { clearTimeout(t) }
}
const isImage = (m: Media) => m.mime.startsWith('image/')

// ---------------- Anthropic ----------------
async function anthropic(c: ProviderConfig, system: string, msgs: NMsg[], tools: ToolDef[], signal?: AbortSignal, onProgress?: OnProgress): Promise<Completion> {
  const messages = msgs.map(m => {
    if (m.role === 'tool') return { role: 'user', content: (m.toolResults || []).map(r => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, is_error: !!r.isError })) }
    if (m.role === 'assistant') {
      const content: any[] = []
      if (m.text) content.push({ type: 'text', text: m.text })
      for (const t of m.toolCalls || []) content.push({ type: 'tool_use', id: t.id, name: t.name, input: t.args })
      return { role: 'assistant', content }
    }
    const content: any[] = []
    for (const md of m.media || []) if (isImage(md)) content.push({ type: 'image', source: { type: 'base64', media_type: md.mime, data: md.data } })
    content.push({ type: 'text', text: m.text || '(no text)' })
    return { role: 'user', content }
  })
  const body: any = { model: c.model, max_tokens: 16000, system, messages }
  if (tools.length) body.tools = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters }))
  body.stream = true
  let text = ''; const blocks = new Map<number, { id: string; name: string; json: string }>(); let inT = 0, outT = 0; let chars = 0
  await postStream('https://api.anthropic.com/v1/messages', { 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' }, body, signal, j => {
    if (j.type === 'message' && j.content) { for (const b of j.content) { if (b.type === 'text') text += b.text; if (b.type === 'tool_use') blocks.set(blocks.size, { id: b.id, name: b.name, json: JSON.stringify(b.input || {}) }) } inT = j.usage?.input_tokens || 0; outT = j.usage?.output_tokens || 0; return }
    if (j.type === 'message_start') inT = j.message?.usage?.input_tokens || 0
    else if (j.type === 'content_block_start' && j.content_block?.type === 'tool_use') { blocks.set(j.index, { id: j.content_block.id, name: j.content_block.name, json: '' }); onProgress?.({ chars, tail: '', tool: j.content_block.name }) }
    else if (j.type === 'content_block_delta') {
      if (j.delta?.type === 'text_delta') { text += j.delta.text; chars += j.delta.text.length; onProgress?.({ chars, tail: text.slice(-70), delta: j.delta.text }) }
      else if (j.delta?.type === 'input_json_delta') { const b = blocks.get(j.index); if (b) { b.json += j.delta.partial_json; chars += j.delta.partial_json.length; onProgress?.({ chars, tail: b.json.slice(-70), tool: b.name }) } }
    } else if (j.type === 'message_delta') outT = j.usage?.output_tokens || outT
    else if (j.type === 'error') throw new Error(j.error?.message || 'Anthropic stream error')
  })
  const toolCalls: ToolCall[] = [...blocks.values()].map(b => { let args = {}; try { args = JSON.parse(b.json || '{}') } catch { /* truncated output */ } return { id: b.id, name: b.name, args } })
  return { text, toolCalls, usage: { inTokens: inT, outTokens: outT } }
}

// ---------------- OpenAI (and compatible) ----------------
async function openai(c: ProviderConfig, system: string, msgs: NMsg[], tools: ToolDef[], signal?: AbortSignal, onProgress?: OnProgress): Promise<Completion> {
  const messages: any[] = [{ role: 'system', content: system }]
  for (const m of msgs) {
    if (m.role === 'tool') for (const r of m.toolResults || []) messages.push({ role: 'tool', tool_call_id: r.id, content: r.content })
    else if (m.role === 'assistant') {
      const o: any = { role: 'assistant', content: m.text || null }
      if (m.toolCalls?.length) o.tool_calls = m.toolCalls.map(t => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } }))
      messages.push(o)
    } else {
      const imgs = (m.media || []).filter(isImage)
      messages.push(imgs.length
        ? { role: 'user', content: [{ type: 'text', text: m.text || '(no text)' }, ...imgs.map(i => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.data}` } }))] }
        : { role: 'user', content: m.text || '(no text)' })
    }
  }
  const body: any = { model: c.model, messages, stream: true }
  if (c.provider !== 'custom') body.stream_options = { include_usage: true }
  if (tools.length) body.tools = tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
  let text = ''; const calls = new Map<number, { id: string; name: string; args: string }>(); let inT = 0, outT = 0; let chars = 0
  await postStream(`${compatBase(c).replace(/\/$/, '')}/chat/completions`, { authorization: `Bearer ${c.apiKey}` }, body, signal, j => {
    if (j.error) throw new Error(j.error.message || JSON.stringify(j.error))
    if (j.usage) { inT = j.usage.prompt_tokens || inT; outT = j.usage.completion_tokens || outT }
    const full = j.choices?.[0]?.message  // non-streaming server fallback
    if (full) { text += full.content || ''; (full.tool_calls || []).forEach((t: any, i: number) => calls.set(i, { id: t.id, name: t.function.name, args: t.function.arguments || '' })); return }
    const d = j.choices?.[0]?.delta; if (!d) return
    if (d.content) { text += d.content; chars += d.content.length; onProgress?.({ chars, tail: text.slice(-70), delta: d.content }) }
    for (const t of d.tool_calls || []) {
      const cur = calls.get(t.index ?? 0) || { id: '', name: '', args: '' }
      if (t.id) cur.id = t.id; if (t.function?.name) cur.name += t.function.name; if (t.function?.arguments) { cur.args += t.function.arguments; chars += t.function.arguments.length }
      calls.set(t.index ?? 0, cur); onProgress?.({ chars, tail: cur.args.slice(-70), tool: cur.name })
    }
  })
  const toolCalls: ToolCall[] = [...calls.values()].filter(t => t.name).map(t => { let args = {}; try { args = JSON.parse(t.args || '{}') } catch { /* keep empty */ } return { id: t.id || 'call_' + Math.random().toString(36).slice(2, 10), name: t.name, args } })
  return { text, toolCalls, usage: { inTokens: inT, outTokens: outT } }
}

// ---------------- Gemini ----------------
function geminiSchema(s: any): any {
  if (!s || typeof s !== 'object') return s
  const o: any = {}
  for (const [k, v] of Object.entries(s)) {
    if (k === 'additionalProperties') continue
    o[k] = k === 'type' && typeof v === 'string' ? v.toUpperCase() : (k === 'properties' ? Object.fromEntries(Object.entries(v as any).map(([pk, pv]) => [pk, geminiSchema(pv)])) : geminiSchema(v))
  }
  return o
}
async function gemini(c: ProviderConfig, system: string, msgs: NMsg[], tools: ToolDef[], signal?: AbortSignal, onProgress?: OnProgress): Promise<Completion> {
  const contents: any[] = []
  for (const m of msgs) {
    if (m.role === 'tool') contents.push({ role: 'user', parts: (m.toolResults || []).map(r => ({ functionResponse: { name: r.name, response: { content: r.content, error: !!r.isError } } })) })
    else if (m.role === 'assistant') {
      const parts: any[] = []
      if (m.text) parts.push({ text: m.text })
      for (const t of m.toolCalls || []) parts.push({ functionCall: { name: t.name, args: t.args } })
      contents.push({ role: 'model', parts })
    } else {
      const parts: any[] = (m.media || []).map(md => ({ inlineData: { mimeType: md.mime, data: md.data } }))
      parts.push({ text: m.text || '(no text)' })
      contents.push({ role: 'user', parts })
    }
  }
  const body: any = { systemInstruction: { parts: [{ text: system }] }, contents }
  if (tools.length) body.tools = [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, parameters: geminiSchema(t.parameters) })) }]
  let text = ''; const toolCalls: ToolCall[] = []; let inT = 0, outT = 0; let blocked = ''; let chars = 0
  await postStream(`${process.env.PIX_GEMINI_BASE || 'https://generativelanguage.googleapis.com'}/v1beta/models/${encodeURIComponent(c.model)}:streamGenerateContent?alt=sse`, { 'x-goog-api-key': c.apiKey }, body, signal, j => {
    if (j.error) throw new Error(j.error.message || JSON.stringify(j.error))
    if (j.promptFeedback?.blockReason) blocked = j.promptFeedback.blockReason
    if (j.usageMetadata) { inT = j.usageMetadata.promptTokenCount || inT; outT = j.usageMetadata.candidatesTokenCount || outT }
    for (const p of j.candidates?.[0]?.content?.parts || []) {
      if (p.text) { text += p.text; chars += p.text.length; onProgress?.({ chars, tail: text.slice(-70), delta: p.text }) }
      if (p.functionCall) { toolCalls.push({ id: 'g' + Math.random().toString(36).slice(2, 10), name: p.functionCall.name, args: p.functionCall.args || {} }); onProgress?.({ chars, tail: '', tool: p.functionCall.name }) }
    }
  })
  if (!text && !toolCalls.length && blocked) throw new Error('Blocked by Gemini: ' + blocked)
  return { text, toolCalls, usage: { inTokens: inT, outTokens: outT } }
}

// ---------------- Ollama (local) ----------------
async function ollama(c: ProviderConfig, system: string, msgs: NMsg[], tools: ToolDef[], signal?: AbortSignal, onProgress?: OnProgress): Promise<Completion> {
  const messages: any[] = [{ role: 'system', content: system }]
  for (const m of msgs) {
    if (m.role === 'tool') for (const r of m.toolResults || []) messages.push({ role: 'tool', tool_name: r.name, content: r.content })
    else if (m.role === 'assistant') messages.push({ role: 'assistant', content: m.text || '', tool_calls: m.toolCalls?.length ? m.toolCalls.map(t => ({ function: { name: t.name, arguments: t.args } })) : undefined })
    else messages.push({ role: 'user', content: m.text || '', images: (m.media || []).filter(isImage).map(i => i.data) })
  }
  const body: any = { model: c.model, messages, stream: true }
  if (tools.length) body.tools = tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
  let text = ''; const toolCalls: ToolCall[] = []; let inT = 0, outT = 0; let chars = 0
  await postStream(`${c.ollamaUrl.replace(/\/$/, '')}/api/chat`, {}, body, signal, j => {
    if (j.error) throw new Error(typeof j.error === 'string' ? j.error : JSON.stringify(j.error))
    const m = j.message; if (m?.content) { text += m.content; chars += m.content.length; onProgress?.({ chars, tail: text.slice(-70), delta: m.content }) }
    for (const t of m?.tool_calls || []) { toolCalls.push({ id: `o${Date.now()}${toolCalls.length}`, name: t.function.name, args: t.function.arguments || {} }); onProgress?.({ chars, tail: '', tool: t.function.name }) }
    if (j.done) { inT = j.prompt_eval_count || 0; outT = j.eval_count || 0 }
  }, 'ndjson')
  return { text, toolCalls, usage: { inTokens: inT, outTokens: outT } }
}

export async function complete(c: ProviderConfig, system: string, msgs: NMsg[], tools: ToolDef[], signal?: AbortSignal, onProgress?: OnProgress): Promise<Completion> {
  if (c.provider !== 'ollama' && !c.apiKey && !(c.provider === 'custom')) throw new Error(`No API key saved for ${c.provider}. Open Settings and add one.`)
  if (c.provider === 'custom' && !c.customBaseUrl) throw new Error('Set the custom provider base URL in Settings.')
  switch (c.provider) {
    case 'anthropic': return anthropic(c, system, msgs, tools, signal, onProgress)
    case 'openai': case 'deepseek': case 'grok': case 'custom': return openai(c, system, msgs, tools, signal, onProgress)
    case 'gemini': return gemini(c, system, msgs, tools, signal, onProgress)
    case 'ollama': return ollama(c, system, msgs, tools, signal, onProgress)
  }
}

export async function listModels(c: ProviderConfig): Promise<string[]> {
  const get = async (url: string, headers: Record<string, string>) => {
    const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`); return r.json() as Promise<any>
  }
  if (c.provider !== 'ollama' && c.provider !== 'custom' && !c.apiKey) throw new Error('No API key')
  switch (c.provider) {
    case 'anthropic': return ((await get('https://api.anthropic.com/v1/models?limit=100', { 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' })).data || []).map((m: any) => m.id)
    case 'openai': case 'deepseek': case 'grok': case 'custom': return ((await get(`${compatBase(c).replace(/\/$/, '')}/models`, { authorization: `Bearer ${c.apiKey}` })).data || []).map((m: any) => m.id).sort()
    case 'gemini': return ((await get('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', { 'x-goog-api-key': c.apiKey })).models || []).filter((m: any) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m: any) => String(m.name).replace('models/', ''))
    case 'ollama': return ((await get(`${c.ollamaUrl.replace(/\/$/, '')}/api/tags`, {})).models || []).map((m: any) => m.name)
  }
}
