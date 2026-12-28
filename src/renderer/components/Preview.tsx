import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { api, baseName } from '../lib/api'
import { useStore } from '../lib/store'

const ext = (p: string) => (p.split('.').pop() || '').toLowerCase()
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4' }
export const previewKind = (p: string): 'html' | 'image' | 'video' | 'audio' | '3d' | 'md' | null => {
  const e = ext(p); if (['html', 'htm'].includes(e)) return 'html'; if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(e)) return 'image'; if (['mp4', 'webm'].includes(e)) return 'video'
  if (['mp3', 'wav', 'ogg', 'm4a'].includes(e)) return 'audio'; if (['glb', 'gltf', 'obj', 'stl'].includes(e)) return '3d'; if (['md', 'markdown'].includes(e)) return 'md'; return null
}
const bin = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0))

function Viewer3D({ path }: { path: string }) {
  const host = useRef<HTMLDivElement>(null); const [err, setErr] = useState('')
  useEffect(() => {
    const el = host.current!; let raf = 0; let disposed = false
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(devicePixelRatio); el.appendChild(r.domElement)
    const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(45, 1, 0.01, 10000); cam.position.set(2, 1.5, 3)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(3, 5, 2); scene.add(dl)
    const ctl = new OrbitControls(cam, r.domElement); ctl.enableDamping = true
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; r.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix() }; resize(); const ro = new ResizeObserver(resize); ro.observe(el)
    const frame = (o: THREE.Object3D) => { const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3()); const s = b.getSize(new THREE.Vector3()).length() || 1; o.position.sub(c); cam.position.set(s * 0.8, s * 0.6, s * 1.1); cam.near = s / 1000; cam.far = s * 100; cam.updateProjectionMatrix(); ctl.update(); scene.add(o) }
    ;(async () => {
      try {
        const data = bin(await api.readBinary(path)); const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer; const e = ext(path)
        if (e === 'glb' || e === 'gltf') new GLTFLoader().parse(e === 'gltf' ? new TextDecoder().decode(buf) : buf, '', g => !disposed && frame(g.scene), er => setErr(String((er as any).message || er)))
        else if (e === 'obj') frame(new OBJLoader().parse(new TextDecoder().decode(buf)))
        else { const g = new STLLoader().parse(buf); frame(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.5, metalness: 0.2 }))) }
      } catch (er: any) { setErr(er.message) }
    })()
    const loop = () => { raf = requestAnimationFrame(loop); ctl.update(); r.render(scene, cam) }; loop()
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); r.dispose(); r.domElement.remove() }
  }, [path])
  return <div ref={host} className="absolute inset-0">{err && <div className="absolute inset-0 grid place-items-center text-red-300 p-4 text-center">3D model could not be loaded: {err}<br />(.gltf files that reference external textures need the .glb form)</div>}</div>
}

export function Preview({ path }: { path: string }) {
  const kind = previewKind(path); const rev = useStore(s => s.explorerRev); const [blob, setBlob] = useState(''); const [md, setMd] = useState(''); const [n, setN] = useState(0); const wv = useRef<any>(null)
  useEffect(() => {
    let url = ''; setBlob('')
    if (kind === 'image' || kind === 'video' || kind === 'audio') api.readBinary(path).then(b => { url = URL.createObjectURL(new Blob([bin(b)], { type: MIME[ext(path)] })); setBlob(url) }).catch(() => { })
    if (kind === 'md') api.readFile(path).then(r => setMd(r.content))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [path, kind, rev])
  const wvReady = useRef(false)
  useEffect(() => { wvReady.current = false; const w = wv.current; if (!w) return; const r = () => { wvReady.current = true }; w.addEventListener('dom-ready', r); return () => w.removeEventListener('dom-ready', r) }, [path, kind])
  useEffect(() => { try { if (wvReady.current) wv.current?.reload?.() } catch { /* webview not attached yet */ } }, [rev, n])   // calling reload before dom-ready throws
  if (!kind) return <div className="h-full grid place-items-center text-mute text-center p-6">No preview for .{ext(path)} files.<br />Previews: HTML, images, video, audio, Markdown, 3D (.glb .gltf .obj .stl).</div>
  return (
    <div className="h-full flex flex-col bg-bg">
      <div className="h-8 shrink-0 flex items-center px-2 gap-2 border-b border-line bg-panel text-mute text-xs"><span className="truncate flex-1">Preview · {baseName(path)}</span>{kind === 'html' && <button className="btn !py-0 !px-2" onClick={() => setN(x => x + 1)}>⟳</button>}</div>
      <div className="flex-1 min-h-0 relative">
        {kind === 'html' && <webview ref={wv} src={'file://' + (path.startsWith('/') ? '' : '/') + path.replace(/\\/g, '/')} partition="pixpreview" style={{ position: 'absolute', inset: 0, background: '#fff' }} />}
        {kind === 'image' && <div className="absolute inset-0 grid place-items-center p-4" style={{ backgroundImage: 'conic-gradient(#222 25%, #2c2c2c 0 50%, #222 0 75%, #2c2c2c 0)', backgroundSize: '20px 20px' }}>{blob && <img src={blob} className="max-w-full max-h-full" />}</div>}
        {kind === 'video' && <div className="absolute inset-0 grid place-items-center">{blob && <video src={blob} controls className="max-w-full max-h-full" />}</div>}
        {kind === 'audio' && <div className="absolute inset-0 grid place-items-center">{blob && <audio src={blob} controls />}</div>}
        {kind === 'md' && <pre className="absolute inset-0 overflow-auto p-4 whitespace-pre-wrap selectable font-sans leading-relaxed">{md}</pre>}
        {kind === '3d' && <Viewer3D path={path} />}
      </div>
    </div>
  )
}
