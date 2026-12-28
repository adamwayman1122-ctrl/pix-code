import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useStore, setState, getState, toast } from '../lib/store'
import { Recorder, captureFrame } from '../lib/media'
import type { AgentEvent, Attachment } from '../../shared/types'

type Line = { role: 'you' | 'ai' | 'sys'; text: string }
const speakLocal = (text: string) => { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, ' code omitted. ').replace(/[*_`#]/g, '')); u.lang = /[\u0590-\u05FF]/.test(text) ? 'he-IL' : 'en-US'; speechSynthesis.speak(u) }

/** PIX LIVE: turn-based voice conversation with optional screen/camera frames. Not a streaming "realtime" API - each turn = record → transcribe → model → speak. */
export function Live() {
  const open = useStore(s => s.live); const s = useStore(s => s.settings); const project = useStore(s => s.project)
  const [stream, setStream] = useState<MediaStream | null>(null); const [kind, setKind] = useState<'screen' | 'camera' | ''>(''); const [attach, setAttach] = useState(true)
  const [lines, setLines] = useState<Line[]>([]); const [recording, setRecording] = useState(false); const [busy, setBusy] = useState(false); const [typed, setTyped] = useState(''); const [actions, setActions] = useState(false)
  const [approval, setApproval] = useState<Extract<AgentEvent, { type: 'approval' }> | null>(null); const [cloudVoice, setCloudVoice] = useState(false)
  const video = useRef<HTMLVideoElement>(null); const rec = useRef(new Recorder()); const runRef = useRef<string | null>(null); const acc = useRef('')
  useEffect(() => { if (video.current) { video.current.srcObject = stream; if (stream) video.current.play().catch(() => { }) } }, [stream])
  const stopAll = () => { stream?.getTracks().forEach(t => t.stop()); setStream(null); setKind('') }
  const emergencyStop = () => { if (runRef.current) api.cancel(runRef.current); speechSynthesis?.cancel(); rec.current.cancel(); setRecording(false); setBusy(false); setApproval(null); stopAll(); setLines(l => [...l, { role: 'sys', text: 'Stopped.' }]) }
  const close = () => { emergencyStop(); setState({ live: false }) }
  useEffect(() => () => { stream?.getTracks().forEach(t => t.stop()) }, [stream])

  useEffect(() => api.on.ai((runId, e) => {
    if (runId !== runRef.current) return
    if (e.type === 'text') acc.current += (acc.current ? '\n' : '') + e.text
    else if (e.type === 'approval') setApproval(e)
    else if (e.type === 'error') { setLines(l => [...l, { role: 'sys', text: e.message }]); setBusy(false); runRef.current = null }
    else if (e.type === 'done') {
      const t = acc.current; acc.current = ''; setBusy(false); runRef.current = null; setLines(l => [...l, { role: 'ai', text: t }])
      if (cloudVoice) api.speakCloud(t).then(b => new Audio('data:audio/mpeg;base64,' + b).play()).catch(e => { toast(e.message, 'error'); speakLocal(t) }); else speakLocal(t)
    }
  }), [cloudVoice])

  if (!open) return null
  const share = async (k: 'screen' | 'camera') => {
    stopAll()
    try { const st = k === 'screen' ? await navigator.mediaDevices.getDisplayMedia({ video: true }) : await navigator.mediaDevices.getUserMedia({ video: true }); st.getVideoTracks()[0].onended = () => { setStream(null); setKind('') }; setStream(st); setKind(k) }
    catch (e: any) { toast(k === 'screen' ? 'Screen sharing was cancelled or is not available' : 'Camera unavailable: ' + e.message, 'error') }
  }
  const ask = async (text: string, audio?: Attachment) => {
    if (!text && !audio) return; const atts: Attachment[] = []
    if (stream && attach && video.current && video.current.videoWidth) atts.push({ ...captureFrame(video.current), name: kind + '-frame.jpg' })
    if (audio) atts.push(audio)
    setLines(l => [...l, { role: 'you', text: text || '🎙 voice message' + (atts.length > 1 || (!audio && atts.length) ? ' + ' + kind + ' frame' : '') }]); setBusy(true); acc.current = ''
    const runId = crypto.randomUUID(); runRef.current = runId
    try { await api.run({ runId, projectPath: project?.path || null, convId: 'live', text: (text || 'Listen to my voice message and respond.') + '\n\n(PIX LIVE: spoken conversation - answer briefly and naturally; if a screen/camera frame is attached it is my current view.)', attachments: atts, mode: actions && project ? 'agent' : 'chat', profile: getState().profile, provider: s!.provider, model: s!.models[s!.provider], run: { ...getState().runOpts, deep: false } }) }
    catch (e: any) { setLines(l => [...l, { role: 'sys', text: e.message }]); setBusy(false) }
  }
  const talk = async () => {
    speechSynthesis?.cancel()
    if (!recording) { try { await rec.current.start(); setRecording(true) } catch (e: any) { toast('Microphone unavailable: ' + e.message, 'error') } return }
    setRecording(false); const a = await rec.current.stop(); if (!a) return
    if (s!._keys['api:openai']) { try { setBusy(true); const t = await api.transcribe(a); setBusy(false); return ask(t) } catch (e: any) { setBusy(false); return toast(e.message, 'error') } }
    if (s!.provider === 'gemini') return ask('', a)
    toast('Voice input needs an OpenAI key (Whisper transcription) or Gemini as the selected provider. You can type instead.', 'error')
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/75 grid place-items-center fade-in">
      <div className="card w-[860px] max-w-[96vw] h-[82vh] flex flex-col !p-0 overflow-hidden">
        <div className="flex items-center gap-2 px-4 h-12 border-b border-line shrink-0"><b className="glow-text text-lg">PIX LIVE</b><span className="text-mute text-xs">turn-based voice · screen &amp; camera on request</span><span className="flex-1" />
          <button className="btn btn-danger !border-red-500 font-bold" onClick={emergencyStop}>■ STOP</button><button className="btn" onClick={close}>Close</button></div>
        <div className="flex-1 min-h-0 grid md:grid-cols-[300px_1fr]">
          <div className="border-r border-line p-3 flex flex-col gap-2 overflow-auto">
            <div className="aspect-video bg-black rounded-lg overflow-hidden grid place-items-center text-mute text-xs">{stream ? <video ref={video} muted playsInline className="w-full h-full object-contain" /> : 'No screen or camera shared'}</div>
            <div className="flex gap-2"><button className="btn flex-1" onClick={() => share('screen')}>🖥 Share screen</button><button className="btn flex-1" onClick={() => share('camera')}>📷 Camera</button></div>
            {stream && <><label className="flex gap-2 text-xs"><input type="checkbox" checked={attach} onChange={e => setAttach(e.target.checked)} />Send the current frame with each message</label><button className="btn" onClick={stopAll}>Stop sharing</button></>}
            <label className="flex gap-2 text-xs"><input type="checkbox" checked={actions} onChange={e => setActions(e.target.checked)} />Allow actions in the open project (agent mode, each risky step needs your approval)</label>
            <label className="flex gap-2 text-xs"><input type="checkbox" checked={cloudVoice} onChange={e => setCloudVoice(e.target.checked)} />Natural cloud voice (OpenAI TTS, paid)</label>
            <div className="text-[11px] text-mute leading-snug">Frames are only captured when you send a message - nothing is streamed in the background. Model: {s?.provider}/{s?.models[s.provider]}.</div>
          </div>
          <div className="flex flex-col min-h-0">
            <div className="flex-1 overflow-auto p-3 flex flex-col gap-2">
              {!lines.length && <div className="m-auto text-mute text-center text-sm max-w-sm">Press the mic, speak, press again to send. Share your screen and ask “what is wrong here?”.</div>}
              {lines.map((l, i) => <div key={i} className={`max-w-[90%] px-3 py-2 rounded-xl selectable whitespace-pre-wrap ${l.role === 'you' ? 'self-end bg-accent2/30 border border-accent/40' : l.role === 'ai' ? 'bg-panel2' : 'text-mute text-xs'}`}>{l.text}</div>)}
              {busy && !approval && <div className="text-mute text-xs"><span className="dot">●</span> working…</div>}
              {approval && <div className="rounded-xl border border-amber-500/60 bg-amber-500/10 p-3"><div className="font-medium">{approval.title}</div><pre className="text-xs text-mute whitespace-pre-wrap">{approval.detail}</pre><div className="flex gap-2 mt-2"><button className="btn btn-primary" onClick={() => { api.approve(approval.id, true); setApproval(null) }}>Approve</button><button className="btn btn-danger" onClick={() => { api.approve(approval.id, false); setApproval(null) }}>Reject</button></div></div>}
            </div>
            <div className="p-3 border-t border-line flex gap-2 items-center">
              <button className={`btn !px-4 !py-2 text-lg ${recording ? 'btn-danger !border-red-500' : 'btn-primary'}`} onClick={talk} disabled={busy && !recording}>{recording ? <span className="dot">⏺ Send</span> : '🎤'}</button>
              <input className="inp" placeholder="…or type" value={typed} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && typed.trim() && !busy) { const t = typed.trim(); setTyped(''); ask(t) } }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
