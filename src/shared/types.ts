export type Provider = 'anthropic' | 'openai' | 'gemini' | 'deepseek' | 'grok' | 'ollama' | 'custom'
export const PROVIDERS: Provider[] = ['anthropic', 'openai', 'gemini', 'deepseek', 'grok', 'ollama', 'custom']
export const PROVIDER_LABEL: Record<Provider, string> = { anthropic: 'Claude', openai: 'OpenAI / ChatGPT', gemini: 'Gemini', deepseek: 'DeepSeek', grok: 'Grok (xAI)', ollama: 'Ollama (local)', custom: 'Custom (OpenAI-compatible)' }
export type ProfileId = 'general' | 'fivem' | 'discord' | 'website' | 'game' | 'app'
export type AgentMode = 'chat' | 'agent'

export interface RecentProject { path: string; name: string; openedAt: number }

export interface Settings {
  theme: string
  language: 'en' | 'he'
  fontSize: number
  autoSave: boolean
  provider: Provider
  models: Record<Provider, string>
  ollamaUrl: string
  openaiBaseUrl: string
  commandApproval: 'risky' | 'always' | 'never'
  reviewEdits: boolean
  aiCompletion: boolean
  customName: string
  customBaseUrl: string
  searchProvider: 'ddg' | 'brave'
  routingBias: 'quality' | 'balanced' | 'cost'
  followAI: boolean
  memoryEnabled: boolean
  autoUpdate: boolean
  welcomeDone: boolean
  imageProvider: 'openai' | 'gemini' | 'stability'
  mcpServers: { id: string; name: string; command: string; args: string[]; enabled: boolean }[]
  budgetUsd: number
  googleClientId: string
  discordClientId: string
  autoBackup: boolean
  recent: RecentProject[]
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'neon-purple',
  language: 'en',
  fontSize: 14,
  autoSave: true,
  provider: 'anthropic',
  models: { anthropic: 'claude-sonnet-5-6', openai: 'gpt-4o', gemini: 'gemini-2.5-pro', deepseek: 'deepseek-chat', grok: 'grok-4', ollama: 'llama3.1', custom: 'default' },
  ollamaUrl: 'http://localhost:11434',
  openaiBaseUrl: 'https://api.openai.com/v1',
  commandApproval: 'risky',
  reviewEdits: false,
  aiCompletion: false,
  customName: 'Custom',
  customBaseUrl: 'http://localhost:1234/v1',
  searchProvider: 'ddg',
  routingBias: 'balanced',
  followAI: true,
  memoryEnabled: true, autoUpdate: true, welcomeDone: false, imageProvider: 'openai', mcpServers: [], budgetUsd: 0, googleClientId: '', discordClientId: '',
  autoBackup: true,
  recent: []
}

export interface Attachment { name: string; mime: string; data: string /* base64 */; size: number; frames?: string[] /* base64 jpeg frames sampled from a video */ }

export interface ToolCall { id: string; name: string; args: Record<string, any> }
export interface ToolResult { id: string; name: string; content: string; isError?: boolean }
export interface Msg {
  role: 'user' | 'assistant' | 'tool'
  text?: string
  attachments?: { name: string; mime: string; data?: string }[]
  toolCalls?: ToolCall[]
  toolResults?: ToolResult[]
}

export interface FileChange { id: string; path: string; rel: string; before: string | null; after: string | null; ts: number }

export type AgentEvent =
  | { type: 'text'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'tool'; call: ToolCall }
  | { type: 'tool_result'; result: ToolResult }
  | { type: 'change'; change: FileChange }
  | { type: 'approval'; id: string; kind: 'delete' | 'command' | 'edit' | 'paid'; title: string; detail: string; diff?: { path: string; before: string; after: string } }
  | { type: 'status'; text: string }
  | { type: 'usage'; inTokens: number; outTokens: number; costUsd: number | null; model: string; provider: Provider }
  | { type: 'routed'; provider: Provider; model: string; reason: string }
  | { type: 'tasks'; tasks: TaskItem[] }
  | { type: 'sources'; sources: { title: string; url: string }[] }
  | { type: 'done' }
  | { type: 'error'; message: string }

export interface DirEntry { name: string; path: string; isDir: boolean }
export interface SearchHit { file: string; line: number; text: string }

export interface TaskItem { id: string; title: string; status: 'todo' | 'doing' | 'done' }
export interface MemoryItem { id: string; text: string; scope: 'global' | 'project'; project?: string; created: number }
export interface ConvInfo { id: string; title: string; updated: number }
export interface RunOptions {
  deep: boolean            // deep reasoning mode
  web: boolean             // internet tools enabled
  auto: boolean            // AUTO model routing
  multi: boolean           // MULTI AI cross-review
  gadgets: string[]        // manually enabled gadget ids
  autoTools: boolean       // let the AI pick tools itself
}
