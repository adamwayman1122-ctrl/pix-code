import type { Attachment } from '../../shared/types'

export const MAX_BYTES = 25 * 1024 * 1024
export const toB64 = (buf: ArrayBuffer) => { let bin = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(bin) }
const MIME: Record<string, string> = { pdf: 'application/pdf', zip: 'application/zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac', webm: 'video/webm', mp4: 'video/mp4', mov: 'video/quicktime' }

export async function fileToAttachment(f: File): Promise<Attachment> {
  if (f.size > MAX_BYTES) throw new Error(`${f.name} is larger than 25 MB`)
  const ext = f.name.split('.').pop()?.toLowerCase() || ''
  const mime = f.type || MIME[ext] || 'text/plain'
  const a: Attachment = { name: f.name || 'file', mime, data: toB64(await f.arrayBuffer()), size: f.size }
  if (mime.startsWith('video/')) a.frames = await sampleVideoFrames(f).catch(() => undefined)
  return a
}

/** Evenly spaced JPEG frames (base64) so providers without native video support can still "see" a clip. */
export async function sampleVideoFrames(file: Blob, count = 6, width = 768): Promise<string[]> {
  const url = URL.createObjectURL(file); const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url
  try {
    await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error('Cannot decode this video')) })
    const frames: string[] = []; const c = document.createElement('canvas'); const ratio = v.videoHeight / v.videoWidth || 0.5625; c.width = width; c.height = Math.round(width * ratio)
    for (let i = 0; i < count; i++) {
      v.currentTime = (v.duration * (i + 0.5)) / count
      await new Promise<void>(res => { v.onseeked = () => res() })
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height); frames.push(c.toDataURL('image/jpeg', 0.8).split(',')[1])
    }
    return frames
  } finally { URL.revokeObjectURL(url) }
}

export function captureFrame(video: HTMLVideoElement, maxW = 1600): Attachment {
  const c = document.createElement('canvas'); const r = Math.min(1, maxW / (video.videoWidth || maxW)); c.width = Math.round(video.videoWidth * r); c.height = Math.round(video.videoHeight * r)
  c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height)
  const data = c.toDataURL('image/jpeg', 0.85).split(',')[1]; return { name: 'capture.jpg', mime: 'image/jpeg', data, size: data.length }
}

/** Reads a dropped directory (webkit entries) into one text bundle, bounded in size. */
export async function readDroppedEntry(entry: any, budget = { left: 150_000 }, prefix = '', out: string[] = []): Promise<string[]> {
  if (entry.isFile) {
    const file: File = await new Promise((res, rej) => entry.file(res, rej))
    if (file.size < 200_000 && !/\.(png|jpe?g|gif|webp|mp4|zip|exe|dll|bin|pdf|mp3|wav)$/i.test(file.name) && budget.left > 0) { const t = await file.text(); if (!t.includes('\u0000')) { budget.left -= t.length; out.push(`=== ${prefix}${file.name} ===\n${t}`) } }
  } else if (entry.isDirectory && !/^(node_modules|\.git|dist|build)$/.test(entry.name)) {
    const reader = entry.createReader(); const kids: any[] = []
    for (;;) { const batch: any[] = await new Promise((res, rej) => reader.readEntries(res, rej)); if (!batch.length) break; kids.push(...batch) }
    for (const k of kids) await readDroppedEntry(k, budget, prefix + entry.name + '/', out)
  }
  return out
}

export class Recorder {
  private rec?: MediaRecorder; private chunks: Blob[] = []; private stream?: MediaStream
  async start() { this.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); this.chunks = []; this.rec = new MediaRecorder(this.stream); this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data); this.rec.start() }
  stop(): Promise<Attachment | null> {
    return new Promise(res => {
      if (!this.rec) return res(null)
      this.rec.onstop = async () => { this.stream?.getTracks().forEach(t => t.stop()); const b = new Blob(this.chunks, { type: this.rec!.mimeType || 'audio/webm' }); res(b.size ? { name: 'voice-message.webm', mime: 'audio/webm', data: toB64(await b.arrayBuffer()), size: b.size } : null) }
      this.rec.stop()
    })
  }
  cancel() { try { this.rec?.stop() } catch { /* idle */ } this.stream?.getTracks().forEach(t => t.stop()) }
}
