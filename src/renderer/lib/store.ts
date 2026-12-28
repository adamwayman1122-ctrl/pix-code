import { useSyncExternalStore } from 'react'
import type { AgentMode, ProfileId, RunOptions, Attachment } from '../../shared/types'
import type { FullSettings } from './api'

export type View = 'home' | 'new' | 'editor' | 'studio' | 'design' | 'github' | 'settings' | 'memory' | 'browser'
export type StudioId = 'fivem' | 'discord' | 'website' | 'game' | 'app'
export interface Tab { path: string; name: string; dirty: boolean; binary?: boolean }
export interface Toast { id: number; kind: 'info' | 'error' | 'ok'; text: string }

export interface State {
  settings: FullSettings | null
  view: View
  studio: StudioId
  project: { path: string; name: string } | null
  tabs: Tab[]
  active: string | null
  terminalOpen: boolean
  chatOpen: boolean
  chatMode: AgentMode
  profile: ProfileId
  explorerRev: number
  pendingPrompt: { text: string; n: number } | null
  diff: { path: string; before: string; after: string; changeId?: string } | null
  toasts: Toast[]
  focusChat: number
  sideTab: 'files' | 'search' | 'changes' | 'versions' | 'git'
  live: boolean
  palette: '' | 'files' | 'cmds'
  publishOpen: boolean
  runUrl: string | null
  running: string | null
  account: import('./api').Account | null
  runOpts: RunOptions
  pendingAttach: Attachment[]
  pendingConv: string | null
  designTab: 'generate' | 'edit' | 'gif'
  gadgetsOpen: boolean
  browserUrl: string | null
  previewOpen: boolean
  openAt: { path: string; line: number; n: number } | null
}

let state: State = {
  settings: null, view: 'home', studio: 'fivem', project: null, tabs: [], active: null, terminalOpen: true, chatOpen: true,
  chatMode: 'agent', profile: 'general', explorerRev: 0, pendingPrompt: null, diff: null, toasts: [], focusChat: 0, sideTab: 'files', openAt: null, live: false, palette: '', publishOpen: false, runUrl: null, running: null, account: null, runOpts: { deep: false, web: false, auto: false, multi: false, gadgets: [], autoTools: true }, pendingAttach: [], pendingConv: null, designTab: 'generate', gadgetsOpen: false, browserUrl: null, previewOpen: false
}
const listeners = new Set<() => void>()
export const getState = () => state
export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  listeners.forEach(l => l())
}
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => sel(state))
}
let toastId = 0
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = ++toastId
  setState(s => ({ toasts: [...s.toasts, { id, kind, text }] }))
  setTimeout(() => setState(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), kind === 'error' ? 7000 : 3500)
}
