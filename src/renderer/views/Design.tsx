import { useEffect, useRef, useState } from 'react'
import { GIFEncoder, quantize, applyPalette } from 'gifenc'
import { api, baseName } from '../lib/api'
import { toast, useStore, setState } from '../lib/store'
import { confirmDialog } from '../components/Dialogs'

type Tab = 'generate' | 'edit' | 'gif'
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load image')); i.src = src })
const b64Of = (dataUrl: string) => dataUrl.split(',')[1]

const SVG_KINDS: Record<string, string> = {
  Logo: 'a modern vector logo, simple shapes, 512x512 viewBox, no external fonts or images', Icon: 'a clean flat app icon, 128x128 viewBox', Banner: 'a wide banner 1200x400 viewBox',
  'Discord avatar': 'a square profile avatar 512x512 viewBox, bold and recognisable at small size', 'Game texture': 'a seamless tileable texture 256x256 viewBox built from vector shapes/patterns'
}

export function Design() {
  const storeTab = useStore(s => s.designTab)
  const [tab, setTab] = useState<Tab>(storeTab)
  useEffect(() => setTab(storeTab), [storeTab])
  const [src, setSrc] = useState<string | null>(null)   // shared working image (data URL)
  const [svg, setSvg] = useState<string | null>(null)
  const tabs: [Tab, string][] = [['generate', 'Image Generator'], ['edit', 'Edit & Export'], ['gif', 'GIF Creator']]
  return (
    <div className="h-full overflow-auto p-6 fade-in">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold glow-text mb-1">PIX Design</h1>
        <p className="text-mute mb-4">Generate with real AI models, edit, and export PNG / JPG / WebP / SVG / GIF. Nothing here is mocked - generation uses your API keys.</p>
        <div className="flex gap-2 mb-4">{tabs.map(([id, l]) => <button key={id} className={`btn ${tab === id ? 'btn-primary' : ''}`} onClick={() => setTab(id)}>{l}</button>)}</div>
        {tab === 'generate' && <Generate setSrc={s => { setSrc(s); setTab('edit') }} svg={svg} setSvg={setSvg} />}
        {tab === 'edit' && <Edit src={src} setSrc={setSrc} svg={svg} goGif={() => setTab('gif')} />}
        {tab === 'gif' && <Gif src={src} setSrc={setSrc} />}
      </div>
    </div>
  )
}

function Generate({ setSrc, svg, setSvg }: { setSrc: (s: string) => void; svg: string | null; setSvg: (s: string | null) => void }) {
  const keys = useStore(s => s.settings?._keys) || {}; const ip = useStore(s => s.settings?.imageProvider) || 'openai'
  const IP_LABEL = { openai: 'OpenAI', gemini: 'Google Gemini', stability: 'Stability AI' } as const; const IP_KEY = { openai: 'api:openai', gemini: 'api:gemini', stability: 'api:stability' } as const
  const [prompt, setPrompt] = useState(''); const [size, setSize] = useState('1024x1024'); const [model, setModel] = useState('gpt-image-1')
  const [busy, setBusy] = useState(false); const [out, setOut] = useState<string | null>(null)
  const [kind, setKind] = useState('Logo'); const [sprompt, setSprompt] = useState(''); const [sbusy, setSbusy] = useState(false)
  const gen = async () => {
    if (!prompt.trim()) return
    if (!(await confirmDialog(`This calls the ${IP_LABEL[ip]} image API${ip === 'openai' ? ` (${model})` : ''} and is billed to your ${IP_LABEL[ip]} account.\nContinue?`))) return
    setBusy(true)
    try { const r = await api.image({ prompt, size, model }); setOut('data:image/png;base64,' + r.b64) } catch (e: any) { toast(e.message, 'error') }
    setBusy(false)
  }
  const genSvg = async () => {
    if (!sprompt.trim()) return; setSbusy(true)
    try {
      const t = await api.oneshot({ system: 'You are an expert vector graphic designer. Reply with ONLY one valid, self-contained SVG document (starting with <svg ... xmlns="http://www.w3.org/2000/svg" viewBox=...>). No markdown, no explanations, no scripts, no external references. Use gradients and shapes for a polished look.', prompt: `Create ${SVG_KINDS[kind]}. Brief: ${sprompt}` })
      const m = t.match(/<svg[\s\S]*<\/svg>/i); if (!m) throw new Error('The model did not return an SVG. Try again or pick a stronger model.')
      if (/<script|on\w+\s*=|href\s*=\s*["']https?:/i.test(m[0])) throw new Error('Generated SVG contained unsafe content and was discarded.')
      setSvg(m[0])
    } catch (e: any) { toast(e.message, 'error') }
    setSbusy(false)
  }
  const svgUrl = svg ? 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))) : null
  const rasterize = async () => { if (!svgUrl) return; const i = await loadImg(svgUrl); const c = document.createElement('canvas'); const r = i.naturalWidth || 512; c.width = Math.min(r, 1024) * (r < 512 ? 2 : 1); c.height = c.width * ((i.naturalHeight || r) / r); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); setSrc(c.toDataURL('image/png')) }
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="card">
        <div className="font-medium mb-2">AI image <select className="inp !w-auto !py-0 ml-1" value={ip} onChange={async e => setState({ settings: await api.setSettings({ imageProvider: e.target.value as 'openai' | 'gemini' | 'stability' }) })}><option value="openai">OpenAI</option><option value="gemini">Google Gemini</option><option value="stability">Stability AI</option></select> <span className="text-[11px] text-amber-400 ml-1">paid</span></div>
        {!keys[IP_KEY[ip]] && <div className="text-amber-400 text-xs mb-2">Add a {IP_LABEL[ip]} API key in Settings first.</div>}
        <textarea className="inp mb-2" rows={4} placeholder="Describe the image…" value={prompt} onChange={e => setPrompt(e.target.value)} />
        <div className="flex gap-2 mb-2">{ip === 'openai' && <select className="inp" value={model} onChange={e => setModel(e.target.value)}><option>gpt-image-1</option><option>dall-e-3</option></select>}
          <select className="inp" value={size} onChange={e => setSize(e.target.value)}><option>1024x1024</option><option>1536x1024</option><option>1024x1536</option></select></div>
        <button className="btn btn-primary" disabled={busy} onClick={gen}>{busy ? 'Generating…' : 'Generate image'}</button>
        {out && <div className="mt-3"><img src={out} className="rounded-lg border border-line max-h-72" /><button className="btn mt-2" onClick={() => setSrc(out)}>Edit this image →</button></div>}
      </div>
      <div className="card">
        <div className="font-medium mb-2">AI vector graphics (SVG via your selected chat model)</div>
        <select className="inp mb-2" value={kind} onChange={e => setKind(e.target.value)}>{Object.keys(SVG_KINDS).map(k => <option key={k}>{k}</option>)}</select>
        <textarea className="inp mb-2" rows={3} placeholder="e.g. neon purple fox head for a gaming clan called PIX" value={sprompt} onChange={e => setSprompt(e.target.value)} />
        <button className="btn btn-primary" disabled={sbusy} onClick={genSvg}>{sbusy ? 'Designing…' : 'Generate SVG'}</button>
        {svgUrl && <div className="mt-3"><img src={svgUrl} className="rounded-lg border border-line bg-white/5 max-h-72" />
          <div className="flex gap-2 mt-2"><button className="btn" onClick={async () => { const p = await api.saveFile('design.svg', btoa(unescape(encodeURIComponent(svg!)))); if (p) toast('Saved ' + baseName(p), 'ok') }}>Save SVG</button><button className="btn" onClick={rasterize}>Edit as bitmap →</button></div></div>}
      </div>
    </div>
  )
}

function Edit({ src, setSrc, svg, goGif }: { src: string | null; setSrc: (s: string) => void; svg: string | null; goGif: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null); const base = useRef<HTMLImageElement | null>(null)
  const [f, setF] = useState({ hue: 0, sat: 100, bri: 100, con: 100, gray: 0, invert: 0 }); const [tol, setTol] = useState(40); const [q, setQ] = useState(0.92)
  const draw = () => {
    const c = canvas.current, i = base.current; if (!c || !i) return
    c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d')!
    g.filter = `hue-rotate(${f.hue}deg) saturate(${f.sat}%) brightness(${f.bri}%) contrast(${f.con}%) grayscale(${f.gray}%) invert(${f.invert}%)`; g.drawImage(i, 0, 0)
  }
  useEffect(() => { if (src) loadImg(src).then(i => { base.current = i; draw() }).catch(e => toast(e.message, 'error')) }, [src])
  useEffect(draw, [f])
  const commit = () => { const c = canvas.current; if (!c) return; setSrc(c.toDataURL('image/png')); setF({ hue: 0, sat: 100, bri: 100, con: 100, gray: 0, invert: 0 }) }
  const removeBg = () => {
    const c = canvas.current; if (!c) return; const g = c.getContext('2d')!; const d = g.getImageData(0, 0, c.width, c.height); const px = d.data
    const [r0, g0, b0] = [px[0], px[1], px[2]]  // background colour = top-left pixel
    for (let i = 0; i < px.length; i += 4) { const dist = Math.hypot(px[i] - r0, px[i + 1] - g0, px[i + 2] - b0); if (dist < tol) px[i + 3] = 0; else if (dist < tol * 1.5) px[i + 3] = Math.round(px[i + 3] * (dist - tol) / (tol * .5)) }
    g.putImageData(d, 0, 0); commit()
  }
  const pick = (file?: File) => { if (!file) return; const r = new FileReader(); r.onload = () => setSrc(String(r.result)); r.readAsDataURL(file) }
  const exp = async (type: 'png' | 'jpeg' | 'webp') => {
    const c = canvas.current; if (!c) return; let t = c
    if (type === 'jpeg') { t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const g = t.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.drawImage(c, 0, 0) }
    const p = await api.saveFile(`image.${type === 'jpeg' ? 'jpg' : type}`, b64Of(t.toDataURL('image/' + type, q))); if (p) toast('Saved ' + baseName(p), 'ok')
  }
  const sl = (k: keyof typeof f, label: string, min: number, max: number) => <label className="flex items-center gap-2"><span className="w-20 text-mute">{label}</span><input type="range" className="flex-1" min={min} max={max} value={f[k]} onChange={e => setF({ ...f, [k]: +e.target.value })} /><span className="w-10 text-right">{f[k]}</span></label>
  return (
    <div className="grid md:grid-cols-[1fr_320px] gap-4">
      <div className="card grid place-items-center min-h-[360px]" style={{ backgroundImage: 'conic-gradient(#222 25%, #2c2c2c 0 50%, #222 0 75%, #2c2c2c 0)', backgroundSize: '20px 20px' }}>
        {src ? <canvas ref={canvas} className="max-w-full max-h-[520px]" /> : <div className="text-mute text-center">Load an image or send one from the Generator.</div>}
      </div>
      <div className="card flex flex-col gap-2">
        <label className="btn justify-center cursor-pointer">Open image…<input type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} /></label>
        {sl('hue', 'Hue', -180, 180)}{sl('sat', 'Saturation', 0, 300)}{sl('bri', 'Brightness', 0, 200)}{sl('con', 'Contrast', 0, 200)}{sl('gray', 'Grayscale', 0, 100)}{sl('invert', 'Invert', 0, 100)}
        <button className="btn" disabled={!src} onClick={commit}>Apply colour changes</button>
        <div className="border-t border-line pt-2 flex items-center gap-2"><span className="text-mute w-20">BG tolerance</span><input type="range" className="flex-1" min={5} max={120} value={tol} onChange={e => setTol(+e.target.value)} /></div>
        <button className="btn" disabled={!src} onClick={removeBg} title="Makes pixels similar to the top-left pixel transparent">Remove background (colour key)</button>
        <div className="border-t border-line pt-2 flex items-center gap-2"><span className="text-mute w-20">Quality</span><input type="range" className="flex-1" min={0.3} max={1} step={0.01} value={q} onChange={e => setQ(+e.target.value)} /></div>
        <div className="flex gap-2 flex-wrap"><button className="btn btn-primary" disabled={!src} onClick={() => exp('png')}>PNG</button><button className="btn btn-primary" disabled={!src} onClick={() => exp('jpeg')}>JPG</button><button className="btn btn-primary" disabled={!src} onClick={() => exp('webp')}>WebP</button>
          <button className="btn" disabled={!svg} title={svg ? '' : 'Generate an SVG first'} onClick={async () => { const p = await api.saveFile('design.svg', btoa(unescape(encodeURIComponent(svg!)))); if (p) toast('Saved ' + baseName(p), 'ok') }}>SVG</button></div>
        <button className="btn" disabled={!src} onClick={goGif}>Make GIF from this →</button>
      </div>
    </div>
  )
}

const EFFECTS = ['spin', 'bounce', 'pulse', 'fade', 'shake', 'hue-cycle'] as const
function Gif({ src, setSrc }: { src: string | null; setSrc: (s: string) => void }) {
  const [effect, setEffect] = useState<typeof EFFECTS[number]>('pulse'); const [frames, setFrames] = useState(20); const [delay, setDelay] = useState(60); const [size, setSize] = useState(256)
  const [bg, setBg] = useState('#0b0b10'); const [transparent, setTransparent] = useState(false); const [out, setOut] = useState<{ url: string; b64: string } | null>(null); const [busy, setBusy] = useState(false)
  const make = async () => {
    if (!src) return; setBusy(true)
    try {
      const img = await loadImg(src); const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true })!
      const enc = GIFEncoder(); const fit = Math.min(size / img.naturalWidth, size / img.naturalHeight) * 0.8; const w = img.naturalWidth * fit, h = img.naturalHeight * fit
      for (let i = 0; i < frames; i++) {
        const t = i / frames, a = t * Math.PI * 2
        g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.globalAlpha = 1; g.clearRect(0, 0, size, size)
        if (!transparent) { g.fillStyle = bg; g.fillRect(0, 0, size, size) }
        g.translate(size / 2, size / 2)
        if (effect === 'spin') g.rotate(a); if (effect === 'bounce') g.translate(0, -Math.abs(Math.sin(a / 2)) * size * 0.25 + size * 0.1)
        if (effect === 'pulse') { const s = 1 + Math.sin(a) * 0.12; g.scale(s, s) } if (effect === 'fade') g.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(a))
        if (effect === 'shake') g.translate(Math.sin(a * 4) * size * 0.03, Math.cos(a * 5) * size * 0.02); if (effect === 'hue-cycle') g.filter = `hue-rotate(${t * 360}deg)`
        g.drawImage(img, -w / 2, -h / 2, w, h)
        const data = g.getImageData(0, 0, size, size).data
        const pal = quantize(data, 256, transparent ? { format: 'rgba4444' } : undefined)
        const idx = applyPalette(data, pal, transparent ? 'rgba4444' : undefined)
        enc.writeFrame(idx, size, size, { palette: pal, delay, transparent, transparentIndex: transparent ? Math.max(0, pal.findIndex(p => p[3] === 0)) : 0 })
      }
      enc.finish(); const bytes = enc.bytes(); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      const b64 = btoa(bin); setOut({ b64, url: 'data:image/gif;base64,' + b64 })
    } catch (e: any) { toast(e.message, 'error') }
    setBusy(false)
  }
  return (
    <div className="grid md:grid-cols-[1fr_320px] gap-4">
      <div className="card grid place-items-center min-h-[360px]">{out ? <img src={out.url} className="max-w-full max-h-[480px]" /> : <div className="text-mute text-center">{src ? 'Choose an effect and press Create GIF.' : 'No image yet - generate or open one in the other tabs first.'}</div>}</div>
      <div className="card flex flex-col gap-2">
        {src && <img src={src} className="h-20 object-contain rounded border border-line" />}
        <label className="btn justify-center cursor-pointer">Open image…<input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { const r = new FileReader(); r.onload = () => setSrc(String(r.result)); r.readAsDataURL(f) } }} /></label>
        <select className="inp" value={effect} onChange={e => setEffect(e.target.value as any)}>{EFFECTS.map(x => <option key={x}>{x}</option>)}</select>
        <label className="flex gap-2 items-center"><span className="w-20 text-mute">Frames</span><input type="range" className="flex-1" min={6} max={48} value={frames} onChange={e => setFrames(+e.target.value)} /><span className="w-8">{frames}</span></label>
        <label className="flex gap-2 items-center"><span className="w-20 text-mute">Delay ms</span><input type="range" className="flex-1" min={20} max={200} value={delay} onChange={e => setDelay(+e.target.value)} /><span className="w-8">{delay}</span></label>
        <label className="flex gap-2 items-center"><span className="w-20 text-mute">Size</span><select className="inp" value={size} onChange={e => setSize(+e.target.value)}>{[128, 256, 384, 512].map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="flex gap-2 items-center"><span className="w-20 text-mute">Background</span><input type="color" value={bg} onChange={e => setBg(e.target.value)} disabled={transparent} /><label className="flex gap-1 ml-2"><input type="checkbox" checked={transparent} onChange={e => setTransparent(e.target.checked)} />transparent</label></label>
        <button className="btn btn-primary" disabled={!src || busy} onClick={make}>{busy ? 'Encoding…' : 'Create GIF'}</button>
        <button className="btn" disabled={!out} onClick={async () => { const p = await api.saveFile('animation.gif', out!.b64); if (p) toast('Saved ' + baseName(p), 'ok') }}>Save GIF</button>
      </div>
    </div>
  )
}
