import { useEffect, useRef, useState } from 'react'
import { monaco, getModel, applyMonacoTheme } from '../lib/monaco'
import { useStore, getState, setState, toast } from '../lib/store'
import { saveFile, closeTab, setActive } from '../lib/editor-helpers'
import { api } from '../lib/api'
import { Preview, previewKind } from './Preview'
import { InlineEdit, type InlineReq } from './InlineEdit'

export function EditorArea() {
  const tabs = useStore(s => s.tabs)
  const active = useStore(s => s.active)
  const settings = useStore(s => s.settings)
  const openAt = useStore(s => s.openAt)
  const host = useRef<HTMLDivElement>(null)
  const ed = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>()
  const [inline, setInline] = useState<(InlineReq & { range: monaco.Range }) | null>(null)
  const activeTab = tabs.find(t => t.path === active)
  const previewOpen = useStore(s => s.previewOpen)
  const canPreview = !!active && !!previewKind(active)
  const showPrev = previewOpen && canPreview

  useEffect(() => {
    if (!host.current) return
    applyMonacoTheme()
    const e = monaco.editor.create(host.current, {
      model: null, automaticLayout: true, fontSize: getState().settings?.fontSize || 14, fontFamily: 'JetBrains Mono, Fira Code, Consolas, monospace', fontLigatures: true,
      minimap: { enabled: true }, smoothScrolling: true, cursorSmoothCaretAnimation: 'on', cursorBlinking: 'smooth', bracketPairColorization: { enabled: true },
      tabSize: 2, wordWrap: 'off', scrollBeyondLastLine: false, padding: { top: 8 }, inlineSuggest: { enabled: true }, quickSuggestions: true, renderWhitespace: 'selection'
    })
    ed.current = e
    e.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => { const p = getState().active; if (p) saveFile(p) })
    e.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, () => {
      const m = e.getModel(); const sel = e.getSelection(); if (!m || !sel) return
      if (!getState().settings || !(getState().settings!._keys[`api:${getState().settings!.provider}`] || ['ollama', 'custom'].includes(getState().settings!.provider))) return toast('Add an API key for the selected provider in Settings first', 'error')
      const full = m.getValueInRange(new monaco.Range(1, 1, sel.startLineNumber, sel.startColumn)); const rest = m.getValueInRange(new monaco.Range(sel.endLineNumber, sel.endColumn, m.getLineCount(), m.getLineMaxColumn(m.getLineCount())))
      setInline({ path: m.uri.fsPath, language: m.getLanguageId(), selected: m.getValueInRange(sel), before: full, after: rest, range: new monaco.Range(sel.startLineNumber, sel.startColumn, sel.endLineNumber, sel.endColumn) })
    })
    e.onDidChangeModelContent(() => {
      const m = e.getModel(); if (!m) return
      const p = m.uri.fsPath; const s = getState()
      // mark dirty (compare to nothing: any user edit is dirty until saved)
      if (!s.tabs.find(t => t.path === p)?.dirty && e.hasTextFocus()) setState(st => ({ tabs: st.tabs.map(t => t.path === p ? { ...t, dirty: true } : t) }))
      if (s.settings?.autoSave && e.hasTextFocus()) { clearTimeout(saveTimer.current); saveTimer.current = setTimeout(() => saveFile(p), 900) }
    })
    const obs = new MutationObserver(() => applyMonacoTheme()); obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { obs.disconnect(); e.dispose(); ed.current = null }
  }, [])

  useEffect(() => { ed.current?.updateOptions({ fontSize: settings?.fontSize || 14 }) }, [settings?.fontSize])
  useEffect(() => {
    const e = ed.current; if (!e) return
    const m = active && !activeTab?.binary ? getModel(active) : null
    e.setModel(m || null)
  }, [active, activeTab?.binary, tabs.length])
  useEffect(() => {
    if (openAt && openAt.path === active && ed.current) { ed.current.revealLineInCenter(openAt.line); ed.current.setPosition({ lineNumber: openAt.line, column: 1 }); ed.current.focus() }
  }, [openAt, active])

  return (
    <div className="flex flex-col h-full min-w-0">
      <div className="flex bg-panel border-b border-line overflow-x-auto shrink-0">
        {tabs.map(t => (
          <div key={t.path} onClick={() => setActive(t.path)} onAuxClick={() => closeTab(t.path)} title={t.path}
            className={`group flex items-center gap-2 px-3 h-9 border-r border-line cursor-pointer whitespace-nowrap ${t.path === active ? 'tab-active text-white' : 'text-mute hover:text-fg'}`}>
            <span>{t.name}</span>
            <span className={`w-4 text-center rounded hover:bg-panel2 ${t.dirty ? '' : 'opacity-0 group-hover:opacity-100'}`} onClick={e => { e.stopPropagation(); closeTab(t.path) }}>{t.dirty ? '●' : '×'}</span>
          </div>
        ))}
      </div>
      {canPreview && <div className="h-7 shrink-0 flex items-center justify-end px-2 bg-panel border-b border-line"><button className={`btn !py-0 !px-2 text-xs ${showPrev ? '!border-accent' : ''}`} onClick={() => setState({ previewOpen: !previewOpen })}>{showPrev ? 'Hide preview' : '▶ Preview'}</button></div>}
      <div className="flex flex-1 min-h-0">
      <div className="relative flex-1 min-h-0 min-w-0">
        <div ref={host} className="absolute inset-0" style={{ visibility: activeTab && !activeTab.binary && !(showPrev && ['image', 'video', 'audio', '3d'].includes(previewKind(active!) || '')) ? 'visible' : 'hidden' }} />
        {!activeTab && (
          <div className="absolute inset-0 grid place-items-center text-mute">
            <div className="text-center fade-in"><div className="text-5xl font-black glow-text mb-2">PIX</div><div>Open a file from the explorer, or ask PIX Agent to build something.</div><div className="mt-1 text-xs">Ctrl+S save · Ctrl+F find · Ctrl+H replace · Ctrl+P commands (F1)</div></div>
          </div>
        )}
        {activeTab?.binary && (
          <div className="absolute inset-0 grid place-items-center text-mute bg-bg"><div className="text-center"><div className="mb-3">Binary or very large file - cannot be edited as text.</div><div className="flex gap-2 justify-center">{canPreview && !showPrev && <button className="btn btn-primary" onClick={() => setState({ previewOpen: true })}>Preview</button>}<button className="btn" onClick={() => api.open(activeTab.path)}>Open with system app</button></div></div></div>
        )}
      </div>
      {showPrev && <div className="w-[45%] border-l border-line min-w-0"><Preview path={active!} /></div>}
      </div>
      {inline && <InlineEdit req={inline} onClose={() => { setInline(null); ed.current?.focus() }} onApply={text => { ed.current?.executeEdits('pix-ai', [{ range: inline.range, text, forceMoveMarkers: true }]); setInline(null); ed.current?.focus(); toast('Applied - Ctrl+Z undoes it', 'ok') }} />}
    </div>
  )
}
