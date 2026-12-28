import * as monaco from 'monaco-editor'
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker'
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker'
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker'
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker'
import { api } from './api'
import { getState } from './store'

;(self as any).MonacoEnvironment = {
  getWorker(_: unknown, label: string) {
    if (label === 'json') return new jsonWorker()
    if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker()
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker()
    if (label === 'typescript' || label === 'javascript') return new tsWorker()
    return new editorWorker()
  }
}

monaco.languages.typescript.typescriptDefaults.setCompilerOptions({ target: monaco.languages.typescript.ScriptTarget.ES2020, allowNonTsExtensions: true, jsx: monaco.languages.typescript.JsxEmit.ReactJSX, allowJs: true })
monaco.languages.typescript.javascriptDefaults.setCompilerOptions({ target: monaco.languages.typescript.ScriptTarget.ES2020, allowNonTsExtensions: true, allowJs: true })

const EXT_LANG: Record<string, string> = { lua: 'lua', py: 'python', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', html: 'html', htm: 'html', css: 'css', scss: 'scss', c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cc: 'cpp', cs: 'csharp', java: 'java', sql: 'sql', php: 'php', rs: 'rust', go: 'go', swift: 'swift', kt: 'kotlin', kts: 'kotlin', json: 'json', yaml: 'yaml', yml: 'yaml', sh: 'shell', bash: 'shell', ps1: 'powershell', md: 'markdown', xml: 'xml', gd: 'python', toml: 'ini', env: 'ini', gitignore: 'plaintext', txt: 'plaintext', vue: 'html', svg: 'xml' }
export function languageFor(file: string): string {
  const name = file.split(/[\\/]/).pop() || ''
  if (name === 'fxmanifest.lua' || name === '__resource.lua') return 'lua'
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  return EXT_LANG[ext] || 'plaintext'
}

export function applyMonacoTheme() {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim() || '#000000'
  const light = document.documentElement.dataset.theme === 'daylight'
  monaco.editor.defineTheme('pix', {
    base: light ? 'vs' : 'vs-dark', inherit: true, rules: [],
    colors: {
      'editor.background': v('--bg'), 'editor.foreground': v('--fg'), 'editorLineNumber.foreground': v('--mute'), 'editorLineNumber.activeForeground': v('--accent'),
      'editor.lineHighlightBackground': v('--panel'), 'editorCursor.foreground': v('--accent'), 'editor.selectionBackground': v('--accent') + '44',
      'editorWidget.background': v('--panel'), 'editorSuggestWidget.background': v('--panel'), 'editorSuggestWidget.border': v('--line'), 'editorGroup.border': v('--line'),
      'scrollbarSlider.background': v('--line') + '99', 'minimap.background': v('--bg')
    }
  })
  monaco.editor.setTheme('pix')
}

// ----- model registry: one model per open file, so undo history survives tab switches
const models = new Map<string, monaco.editor.ITextModel>()
export function getModel(path: string, content?: string) {
  let m = models.get(path)
  if (!m && content !== undefined) {
    m = monaco.editor.createModel(content, languageFor(path), monaco.Uri.file(path))
    models.set(path, m)
  }
  return m
}
export function dropModel(path: string) { models.get(path)?.dispose(); models.delete(path) }
export function setModelContent(path: string, content: string) { const m = models.get(path); if (m && m.getValue() !== content) m.setValue(content) }

// ----- optional AI inline completions (uses the selected provider/model; off by default because every request is billed)
let completionTimer: ReturnType<typeof setTimeout> | undefined
monaco.languages.registerInlineCompletionsProvider({ pattern: '**' }, {
  provideInlineCompletions(model, position, _ctx, token) {
    const s = getState().settings
    if (!s || !s.aiCompletion) return { items: [] }
    return new Promise(resolve => {
      clearTimeout(completionTimer)
      completionTimer = setTimeout(async () => {
        if (token.isCancellationRequested) return resolve({ items: [] })
        const prefix = model.getValueInRange({ startLineNumber: Math.max(1, position.lineNumber - 80), startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column })
        const suffix = model.getValueInRange({ startLineNumber: position.lineNumber, startColumn: position.column, endLineNumber: Math.min(model.getLineCount(), position.lineNumber + 30), endColumn: 1000 })
        try {
          const out = await api.oneshot({ system: `You are a code completion engine for ${model.getLanguageId()}. Reply with ONLY the code that should be inserted at the cursor (marked <CURSOR>). No explanations, no markdown fences.`, prompt: `${prefix}<CURSOR>${suffix}` })
          const text = out.replace(/^```\w*\n?/, '').replace(/\n?```$/, '')
          if (!text.trim() || token.isCancellationRequested) return resolve({ items: [] })
          resolve({ items: [{ insertText: text, range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column) }] })
        } catch { resolve({ items: [] }) }
      }, 700)
    })
  },
  freeInlineCompletions() { /* nothing to free */ }
})

export { monaco }
