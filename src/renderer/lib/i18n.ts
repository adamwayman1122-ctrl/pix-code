export type Lang = 'en' | 'he'
const D: Record<string, { en: string; he: string }> = {
  home: { en: 'Home', he: 'בית' }, newProject: { en: 'New Project', he: 'פרויקט חדש' }, aiChat: { en: 'AI Chat', he: 'צ׳אט AI' },
  agent: { en: 'PIX Agent', he: 'PIX Agent' }, editor: { en: 'Code Editor', he: 'עורך קוד' }, fivem: { en: 'FiveM Studio', he: 'FiveM Studio' },
  discord: { en: 'Discord Bot Studio', he: 'סטודיו בוטים' }, website: { en: 'Website Builder', he: 'בניית אתרים' }, game: { en: 'Game Studio', he: 'סטודיו משחקים' },
  app: { en: 'App Builder', he: 'בניית אפליקציות' }, design: { en: 'PIX Design', he: 'PIX Design' }, terminal: { en: 'Terminal', he: 'טרמינל' },
  github: { en: 'GitHub', he: 'GitHub' }, settings: { en: 'Settings', he: 'הגדרות' },
  openFolder: { en: 'Open folder', he: 'פתח תיקייה' }, recent: { en: 'Recent projects', he: 'פרויקטים אחרונים' }, noRecent: { en: 'No recent projects yet.', he: 'אין פרויקטים אחרונים עדיין.' },
  send: { en: 'Send', he: 'שלח' }, stop: { en: 'Stop', he: 'עצור' }, placeholder: { en: 'Describe what you want to build or fix…', he: 'תאר מה לבנות או לתקן…' },
  chat: { en: 'Chat', he: 'צ׳אט' }, agentMode: { en: 'Agent', he: 'סוכן' }, clear: { en: 'Clear', he: 'נקה' }, approve: { en: 'Approve', he: 'אשר' }, reject: { en: 'Reject', he: 'דחה' },
  save: { en: 'Save', he: 'שמור' }, explorer: { en: 'Explorer', he: 'סייר' }, search: { en: 'Search', he: 'חיפוש' }, changes: { en: 'AI changes', he: 'שינויי AI' },
  revert: { en: 'Revert', he: 'בטל' }, exportZip: { en: 'Export ZIP', he: 'ייצא ZIP' }, noProject: { en: 'No project open', he: 'אין פרויקט פתוח' }
}
export const tr = (lang: Lang, k: string) => D[k]?.[lang] ?? k
