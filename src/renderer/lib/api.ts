import type { Settings, DirEntry, SearchHit, Msg, FileChange, AgentEvent, Attachment, Provider, AgentMode, ProfileId, ConvInfo, MemoryItem, RunOptions, TaskItem } from '../../shared/types'

declare global { interface Window { pix: { invoke: (ch: string, ...a: any[]) => Promise<any>; on: (ch: string, cb: (...a: any[]) => void) => () => void } } }
const inv = (ch: string, ...a: any[]) => window.pix.invoke(ch, ...a).catch((e: any) => { throw new Error(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) })

export type FullSettings = Settings & { _keys: Record<string, boolean>; _secure: boolean }
export interface TemplateInfo { id: string; group: string; title: string; description: string; profile: string }
export type Reading = { binary: boolean; content: string; size: number }

export interface Account { provider: 'google' | 'discord'; id: string; name: string; firstName: string; lastName: string; email?: string; avatar?: string; signedInAt: number }
export interface UsageSummary { days: { date: string; cost: number; tokens: number }[]; byModel: { model: string; provider: string; calls: number; tokens: number; cost: number }[]; monthCost: number; monthTokens: number; unpriced: number }
export interface McpServer { id: string; name: string; command: string; args: string[]; enabled: boolean; hasEnv?: boolean; error?: string }
export interface CustomTool { id: string; name: string; description: string; icon: string; schema: any; code: string; status: 'pending' | 'approved'; created: number }
export interface Snapshot { id: string; label: string; ts: number; files: number; bytes: number }
export interface ChatHit { conv: ConvInfo; project: string | null; snippet: string; role: string }

export const api = {
  settings: (): Promise<FullSettings> => inv('settings:get'),
  setSettings: (p: Partial<Settings>): Promise<FullSettings> => inv('settings:set', p),
  setKey: (provider: Provider, key: string): Promise<Record<string, boolean>> => inv('secrets:set', provider, key),
  models: (p: Provider): Promise<string[]> => inv('ai:models', p),
  info: (): Promise<{ version: string; platform: string; home: string; docs: string }> => inv('app:info'),
  pickFolder: (): Promise<string | null> => inv('dialog:folder'),
  pickFiles: (): Promise<Attachment[]> => inv('dialog:files'),
  saveFile: (name: string, b64: string): Promise<string | null> => inv('dialog:saveFile', name, b64),
  fullscreen: (): Promise<boolean> => inv('win:fullscreen'),
  reveal: (p: string) => inv('shell:reveal', p),
  open: (p: string) => inv('shell:open', p),
  readDir: (p: string): Promise<DirEntry[]> => inv('fs:readDir', p),
  readFile: (p: string): Promise<Reading> => inv('fs:readFile', p),
  listFiles: (root: string): Promise<string[]> => inv('fs:files', root),
  readBinary: (p: string): Promise<string> => inv('fs:readBinary', p),
  writeFile: (p: string, c: string) => inv('fs:writeFile', p, c),
  mkdir: (p: string) => inv('fs:mkdir', p),
  rename: (a: string, b: string) => inv('fs:rename', a, b),
  trash: (p: string) => inv('fs:trash', p),
  search: (root: string, q: string, o: { regex?: boolean; caseSensitive?: boolean }): Promise<SearchHit[]> => inv('fs:search', root, q, o),
  replaceAll: (root: string, q: string, r: string, o: { regex?: boolean; caseSensitive?: boolean }): Promise<{ files: number; replacements: number }> => inv('fs:replaceAll', root, q, r, o),
  exportZip: (root: string): Promise<string | null> => inv('fs:exportZip', root),
  templates: (): Promise<TemplateInfo[]> => inv('templates:list'),
  createProject: (tpl: string, parent: string, name: string): Promise<string> => inv('project:create', tpl, parent, name),
  termCreate: (cwd: string): Promise<{ id: string; mode: 'pty' | 'script' | 'pipe' }> => inv('term:create', cwd),
  termWrite: (id: string, d: string) => inv('term:write', id, d),
  termResize: (id: string, c: number, r: number) => inv('term:resize', id, c, r),
  termKill: (id: string) => inv('term:kill', id),
  git: (cwd: string, op: string, arg?: string): Promise<{ ok: boolean; out: string }> => inv('git:op', cwd, op, arg),
  aiEdit: (o: { path: string; language: string; selected: string; before: string; after: string; instruction: string }): Promise<string> => inv('ai:edit', o),
  commitMessage: (cwd: string): Promise<string> => inv('git:commitmsg', cwd),
  gitClone: (url: string, parent: string): Promise<{ ok: boolean; out: string; path: string }> => inv('git:clone', url, parent),
  history: (project: string | null, conv: string): Promise<Msg[]> => inv('ai:history', project, conv),
  clearChat: (project: string | null, conv: string) => inv('ai:clear', project, conv),
  convs: (project: string | null): Promise<ConvInfo[]> => inv('conv:list', project),
  convCreate: (project: string | null, title?: string): Promise<ConvInfo> => inv('conv:create', project, title),
  convRename: (project: string | null, id: string, title: string) => inv('conv:rename', project, id, title),
  convDelete: (project: string | null, id: string) => inv('conv:delete', project, id),
  searchChats: (q: string, project: string | null): Promise<ChatHit[]> => inv('chat:search', q, project),
  tasks: (project: string | null, conv: string): Promise<TaskItem[]> => inv('tasks:get', project, conv),
  memory: (): Promise<MemoryItem[]> => inv('memory:list'),
  memoryAdd: (text: string, scope: 'global' | 'project', project?: string): Promise<MemoryItem> => inv('memory:add', text, scope, project),
  memoryUpdate: (id: string, text: string) => inv('memory:update', id, text),
  memoryDelete: (id: string) => inv('memory:delete', id),
  customTools: (): Promise<CustomTool[]> => inv('tools:list'),
  toolTest: (id: string, args: any): Promise<string> => inv('tools:test', id, args),
  toolApprove: (id: string) => inv('tools:approve', id),
  toolDelete: (id: string) => inv('tools:delete', id),
  snaps: (project: string): Promise<Snapshot[]> => inv('snap:list', project),
  snapCreate: (project: string, label: string): Promise<Snapshot | null> => inv('snap:create', project, label),
  snapDiff: (project: string, id: string): Promise<{ path: string; status: 'modified' | 'deleted' | 'added' }[]> => inv('snap:diff', project, id),
  snapRestore: (project: string, id: string, only?: string): Promise<number> => inv('snap:restore', project, id, only),
  attachFolder: (): Promise<Attachment | null> => inv('attach:folder'),
  attachLink: (url: string): Promise<Attachment> => inv('attach:link', url),
  attachScreenshot: (): Promise<Attachment> => inv('attach:screenshot'),
  transcribe: (a: { name: string; mime: string; data: string }): Promise<string> => inv('ai:transcribe', a),
  speakCloud: (text: string): Promise<string> => inv('ai:speak', text),
  account: (): Promise<Account | null> => inv('auth:get'),
  authHelp: (): Promise<{ google: string; discord: string }> => inv('auth:help'),
  signIn: (p: 'google' | 'discord'): Promise<Account> => inv('auth:signin', p),
  setName: (first: string, last: string): Promise<Account> => inv('auth:setname', first, last),
  signOut: () => inv('auth:signout'),
  deployPlan: (project: string): Promise<{ rel: string; count: number; bytes: number; excluded: string[]; siteId: string | null; hasToken: boolean; sample: string[] }> => inv('deploy:plan', project),
  deployRun: (project: string): Promise<{ siteId: string; url: string; adminUrl: string; created: boolean }> => inv('deploy:run', project),
  deployForget: (project: string) => inv('deploy:forget', project),
  runDetect: (dir: string): Promise<{ kind: string; label: string; commands: string[]; file?: string; expectsUrl: boolean }> => inv('run:detect', dir),
  mcpList: (): Promise<McpServer[]> => inv('mcp:list'),
  mcpSave: (srv: Partial<McpServer> & { name: string; command: string; args: string[]; enabled: boolean }, env: Record<string, string> | null): Promise<string> => inv('mcp:save', srv, env),
  mcpRemove: (id: string) => inv('mcp:remove', id),
  mcpTest: (id: string): Promise<{ name: string; description: string }[]> => inv('mcp:test', id),
  usage: (): Promise<UsageSummary> => inv('usage:summary'),
  clearUsage: () => inv('usage:clear'),
  version: (): Promise<string> => inv('app:version'),
  checkUpdate: () => inv('app:checkUpdate'),
  newWindow: (project?: string) => inv('win:new', project),
  changes: (root: string): Promise<FileChange[]> => inv('ai:changes', root),
  revert: (id: string) => inv('ai:revert', id),
  cancel: (runId: string) => inv('ai:cancel', runId),
  approve: (id: string, ok: boolean) => inv('ai:approve', id, ok),
  run: (o: { runId?: string; projectPath: string | null; convId: string; text: string; attachments: Attachment[]; mode: AgentMode; profile: ProfileId; provider: Provider; model: string; run: RunOptions }): Promise<string> => inv('ai:run', o),
  oneshot: (o: { provider?: Provider; model?: string; system: string; prompt: string; image?: { mime: string; data: string } }): Promise<string> => inv('ai:oneshot', o),
  image: (o: { prompt: string; size?: string; model?: string }): Promise<{ b64: string }> => inv('ai:image', o),
  on: {
    term: (cb: (id: string, d: string) => void) => window.pix.on('term:data', cb),
    termExit: (cb: (id: string, code: number | null) => void) => window.pix.on('term:exit', cb),
    ai: (cb: (runId: string, e: AgentEvent) => void) => window.pix.on('ai:event', cb),
    fs: (cb: () => void) => window.pix.on('fs:changed', cb)
  }
}
export const baseName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() || p
export const joinPath = (a: string, b: string) => a.replace(/[\\/]+$/, '') + (a.includes('\\') && !a.includes('/') ? '\\' : '/') + b
export const toB64 = (s: string) => btoa(unescape(encodeURIComponent(s)))
