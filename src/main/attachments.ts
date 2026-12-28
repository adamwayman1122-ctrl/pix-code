import fs from 'node:fs'
import path from 'node:path'
import AdmZip from 'adm-zip'
import { htmlToText } from './ai/webtools'
import { walk } from './fsops'
import type { Attachment } from '../shared/types'
import type { Media } from './ai/providers'

const TEXT_EXT = /\.(txt|md|json|ya?ml|toml|ini|env|csv|tsv|log|xml|html?|css|scss|js|jsx|ts|tsx|mjs|cjs|py|lua|sql|php|java|kt|swift|rs|go|c|h|cpp|hpp|cs|sh|bat|ps1|gd|vue|svelte|rb|cfg|conf|gitignore|svg)$/i
const isText = (name: string, mime: string) => mime.startsWith('text/') || mime === 'application/json' || TEXT_EXT.test(name)
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + `\n…[truncated ${s.length - n} chars]` : s)

export function xmlText(xml: string): string {
  return xml.replace(/<\/(w:p|a:p|row|si)>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim()
}
export function extractOffice(buf: Buffer, ext: string): string {
  const zip = new AdmZip(buf); const get = (n: string) => zip.getEntry(n)?.getData().toString('utf8') || ''
  if (ext === 'docx') return xmlText(get('word/document.xml'))
  if (ext === 'pptx') return zip.getEntries().filter(e => /^ppt\/slides\/slide\d+\.xml$/.test(e.entryName)).sort((a, b) => parseInt(a.entryName.replace(/\D/g, '')) - parseInt(b.entryName.replace(/\D/g, ''))).map((e, i) => `--- slide ${i + 1} ---\n${xmlText(e.getData().toString('utf8'))}`).join('\n')
  if (ext === 'xlsx') {
    const shared = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => xmlText(m[1]))
    return zip.getEntries().filter(e => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.entryName)).map(e => {
      const rows = [...e.getData().toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r => [...r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(c => { const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1] ?? ''; return /t="s"/.test(c[1]) ? shared[+v] ?? '' : v }).join('\t'))
      return `--- ${e.entryName} ---\n${rows.join('\n')}`
    }).join('\n')
  }
  return ''
}
export async function extractPdf(buf: Buffer): Promise<string> {
  const pdf = require('pdf-parse/lib/pdf-parse.js'); const r = await pdf(buf); return String(r.text || '').trim()
}
export function zipBundle(buf: Buffer, budget = 150_000): string {
  const zip = new AdmZip(buf); const entries = zip.getEntries().filter(e => !e.isDirectory && !/(^|\/)(node_modules|\.git|__MACOSX)\//.test(e.entryName))
  let out = `ZIP archive with ${entries.length} files:\n` + entries.slice(0, 300).map(e => `  ${e.entryName} (${e.header.size} B)`).join('\n') + '\n'
  let used = 0
  for (const e of entries) { if (!isText(e.entryName, '') || e.header.size > 200_000) continue; const t = e.getData().toString('utf8'); if (used + t.length > budget) { out += `\n[budget reached - remaining files not inlined; ask for a specific file]\n`; break }; used += t.length; out += `\n=== ${e.entryName} ===\n${t}\n` }
  return out
}
export function folderBundle(dir: string, budget = 150_000): string {
  const files = [...walk(dir, 3000)].sort(); let out = `Folder ${path.basename(dir)} with ${files.length} files:\n` + files.slice(0, 400).map(f => '  ' + path.relative(dir, f)).join('\n') + '\n'
  let used = 0
  for (const f of files) { if (!isText(f, '')) continue; let st; try { st = fs.statSync(f) } catch { continue }; if (st.size > 200_000) continue; const t = fs.readFileSync(f, 'utf8'); if (used + t.length > budget) { out += '\n[budget reached - remaining files not inlined]\n'; break }; used += t.length; out += `\n=== ${path.relative(dir, f)} ===\n${t}\n` }
  return out
}

export async function transcribe(att: { name: string; mime: string; data: string }, openaiKey: string, baseUrl: string): Promise<string> {
  const fd = new FormData(); fd.append('model', 'whisper-1'); fd.append('file', new Blob([Buffer.from(att.data, 'base64')], { type: att.mime }), att.name)
  const r = await fetch(`${baseUrl.replace(/\/$/, '')}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${openaiKey}` }, body: fd })
  const j: any = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`Transcription failed: ${r.status} ${j?.error?.message || ''}`); return j.text as string
}
export async function speak(text: string, openaiKey: string, baseUrl: string, voice = 'alloy'): Promise<string> {
  const r = await fetch(`${baseUrl.replace(/\/$/, '')}/audio/speech`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${openaiKey}` }, body: JSON.stringify({ model: 'tts-1', voice, input: text.slice(0, 4000), response_format: 'mp3' }) })
  if (!r.ok) throw new Error(`Speech failed: ${r.status} ${(await r.text()).slice(0, 200)}`)
  return Buffer.from(await r.arrayBuffer()).toString('base64')
}

/** Turn attachments into extra prompt text + media for the chosen provider. Never fabricates: unreadable files are reported as such. */
export async function expandAttachments(atts: Attachment[], ctx: { provider: string; openaiKey: string; openaiBase: string }): Promise<{ text: string; media: Media[]; notes: string[] }> {
  let text = ''; const media: Media[] = []; const notes: string[] = []
  for (const a of atts) {
    const ext = (a.name.split('.').pop() || '').toLowerCase(); const buf = Buffer.from(a.data, 'base64')
    try {
      if (a.mime.startsWith('image/')) media.push({ mime: a.mime, data: a.data })
      else if (a.mime.startsWith('video/')) {
        if (ctx.provider === 'gemini') media.push({ mime: a.mime, data: a.data })
        else if (a.frames?.length) { for (const f of a.frames) media.push({ mime: 'image/jpeg', data: f }); text += `\n\n[Video "${a.name}" was sampled into ${a.frames.length} evenly spaced frames (images below); audio is not included.]` }
        else notes.push(`Video "${a.name}" could not be analysed with ${ctx.provider} (no frames). Use Gemini or re-attach.`)
      } else if (a.mime.startsWith('audio/')) {
        if (ctx.provider === 'gemini') media.push({ mime: a.mime, data: a.data })
        else if (ctx.openaiKey) { const t = await transcribe(a, ctx.openaiKey, ctx.openaiBase); text += `\n\n--- Transcript of audio "${a.name}" (OpenAI Whisper) ---\n${t}` }
        else notes.push(`Audio "${a.name}" needs Gemini as provider, or an OpenAI key for transcription.`)
      } else if (ext === 'pdf' || a.mime === 'application/pdf') {
        const t = await extractPdf(buf); text += t ? `\n\n--- PDF "${a.name}" (extracted text) ---\n${clip(t, 80000)}` : `\n\n[PDF "${a.name}" contains no extractable text - probably scanned images. Not analysed.]`
      } else if (['docx', 'pptx', 'xlsx'].includes(ext)) { const t = extractOffice(buf, ext); text += t ? `\n\n--- ${ext.toUpperCase()} "${a.name}" ---\n${clip(t, 80000)}` : `\n\n[Could not read text from "${a.name}".]` }
      else if (ext === 'zip' || a.mime === 'application/zip') text += `\n\n--- ${a.name} ---\n${zipBundle(buf)}`
      else if (isText(a.name, a.mime) || a.mime === 'text/plain') text += `\n\n--- Attached file: ${a.name} ---\n${clip(buf.toString('utf8'), 80000)}`
      else notes.push(`Unsupported file type: ${a.name}`)
    } catch (e: any) { notes.push(`Could not process "${a.name}": ${e.message}`) }
  }
  return { text, media, notes }
}
export { htmlToText }
