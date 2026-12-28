/** Slash commands: short triggers that expand into a complete, expert prompt. */
export interface Skill { cmd: string; title: string; hint: string; agent: boolean; prompt: (arg: string) => string }
const withArg = (a: string, fallback: string) => a.trim() || fallback
export const SKILLS: Skill[] = [
  { cmd: 'review', title: 'Code review', hint: 'find bugs, security issues, risks', agent: true, prompt: a => `Review ${withArg(a, 'the code in this project (start with the most recently changed / most important files)')}. Read the actual code first. Report findings ordered by severity (bug → security → performance → maintainability) with file:line, why it is a problem, and a concrete fix. Do not invent problems; say clearly if an area looks fine. Do not change files unless I ask.` },
  { cmd: 'fix', title: 'Fix a bug', hint: 'reproduce, find root cause, fix, verify', agent: true, prompt: a => `Fix this problem: ${withArg(a, 'the errors in this project (run the build/tests/app to find them)')}\nProcess: reproduce it by running the code, read the real error, find the ROOT CAUSE, fix it with a minimal change, re-run to prove it is fixed, and add a regression test if the project has tests. Summarise cause, fix and verification.` },
  { cmd: 'test', title: 'Write & run tests', hint: 'add real tests and run them', agent: true, prompt: a => `Write meaningful automated tests for ${withArg(a, 'the main logic of this project')} using the project's existing test tooling (or the standard one for this stack if none). Cover normal cases, edge cases and failures. Run them, fix any failures in the code or the tests (never weaken a test just to pass), and report the real results.` },
  { cmd: 'explain', title: 'Explain code', hint: 'understand how something works', agent: false, prompt: a => `Explain ${withArg(a, 'this project: structure, main flow, key files and how to run it')} clearly, step by step, for someone who is new to it. Read the code before explaining and point to file names and functions.` },
  { cmd: 'refactor', title: 'Refactor safely', hint: 'clean up without changing behaviour', agent: true, prompt: a => `Refactor ${withArg(a, 'the messiest part of this project')} to be simpler and more maintainable WITHOUT changing behaviour: remove duplication and dead code, clearer names, smaller functions. Run the tests/build before and after to prove nothing broke. Keep the diff focused.` },
  { cmd: 'security', title: 'Security audit', hint: 'secrets, injection, auth, dependencies', agent: true, prompt: a => `Do a security audit of ${withArg(a, 'this project')}: hard-coded secrets, injection (SQL/command/XSS), authentication & authorization gaps, unsafe file/path handling, insecure defaults, vulnerable or outdated dependencies (check real versions), and for FiveM/Discord projects: unvalidated client events and exposed tokens. For each finding give severity, file:line, impact and the fix. Offer to apply fixes; do not change anything yet.` },
  { cmd: 'plan', title: 'Plan first', hint: 'a step-by-step plan before coding', agent: true, prompt: a => `Plan this before writing any code: ${withArg(a, 'my next feature')}\nExplore the project, then give: goal, assumptions/questions, architecture and files to create or change, step-by-step checklist, risks, and how we will verify it. Put the checklist into update_tasks. Wait for my OK before implementing.` },
  { cmd: 'build', title: 'Build it end to end', hint: 'full working implementation + verification', agent: true, prompt: a => `Build this completely: ${a.trim() || '(describe what to build)'}\nFollow the engineering playbook: explore, plan with update_tasks, implement full working code (no stubs), install dependencies, run it / run the tests, fix every error, and finish with a short report of what exists, how to run it and what you could not verify.` },
  { cmd: 'optimize', title: 'Optimize performance', hint: 'measure first, then speed up', agent: true, prompt: a => `Improve the performance of ${withArg(a, 'this project')}. Measure first (profile, timing or benchmark you actually run), identify the real bottleneck, fix it, and measure again. Report before/after numbers honestly; do not guess.` },
  { cmd: 'docs', title: 'Write documentation', hint: 'README and code comments', agent: true, prompt: a => `Write clear documentation for ${withArg(a, 'this project')}: README with what it is, setup, usage examples that you verified by running them, configuration, and troubleshooting. Add comments only where the code is non-obvious.` },
  { cmd: 'commit', title: 'Commit message', hint: 'summarise the changes', agent: true, prompt: () => `Look at the current changes (run git status and git diff) and write a clear commit message: a short imperative subject line, then a body explaining what and why. Do not commit unless I ask.` },
  { cmd: 'research', title: 'Deep research', hint: 'multiple sources, cited', agent: false, prompt: a => `Research in depth: ${a.trim() || '(topic)'}. Search several independent sources, read the important ones, compare them, flag disagreements and weak sources, and give a structured answer with source URLs and a confidence level.` },
]
/** Expands "/cmd args" to its prompt; returns null when the text is not a known command. */
export function expandSkill(text: string): { skill: Skill; prompt: string } | null {
  const m = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(text.trim()); if (!m) return null
  const skill = SKILLS.find(s => s.cmd === m[1].toLowerCase()); return skill ? { skill, prompt: skill.prompt(m[2] || '') } : null
}

// ---------------- Guided wizards (/bot, /site, ...) ----------------
export interface WField { id: string; label: string; kind: 'text' | 'long' | 'choice' | 'multi'; options?: string[]; placeholder?: string; required?: boolean; def?: string }
export interface Wizard { cmd: string; title: string; hint: string; profile: 'general' | 'fivem' | 'discord' | 'website' | 'game' | 'app'; fields: WField[]; build: (a: Record<string, string>) => string }
const line = (label: string, v?: string) => v && v.trim() ? `- ${label}: ${v.trim()}\n` : ''
const tail = `\nBefore coding: if something essential is still unclear, ask me ONE short question; otherwise decide sensibly and say what you assumed. Then follow the engineering playbook: plan with update_tasks, build everything as complete working code, install dependencies, run it / run tests, fix errors, and finish with exact steps to run it (and where to put tokens/keys - never hard-code secrets, use a .env file with an .env.example).`

export const WIZARDS: Wizard[] = [
  { cmd: 'bot', title: 'Build a bot', hint: 'Discord / Telegram / WhatsApp / other - asks what you need', profile: 'discord',
    fields: [
      { id: 'platform', label: 'Which platform is the bot for?', kind: 'choice', options: ['Discord', 'Telegram', 'WhatsApp', 'Slack', 'Twitch', 'Other'], required: true, def: 'Discord' },
      { id: 'lang', label: 'Language / library', kind: 'choice', options: ['Node.js (discord.js / grammY)', 'Python (discord.py / python-telegram-bot)', 'You decide'], def: 'You decide' },
      { id: 'server', label: 'What is the server/community? (name, topic, size)', kind: 'text', placeholder: 'e.g. a gaming community of ~500 members, FiveM RP server', required: true },
      { id: 'purpose', label: 'What do you need the bot for?', kind: 'long', placeholder: 'e.g. welcome new members, verification, tickets, moderation, music, economy, giveaways…', required: true },
      { id: 'features', label: 'Features to include', kind: 'multi', options: ['Slash commands', 'Moderation (kick/ban/mute/warn)', 'Ticket system', 'Welcome + verification', 'Roles & reaction roles', 'Logs channel', 'Leveling / XP', 'Economy', 'Music', 'Giveaways', 'AI chat (uses an API key)', 'Dashboard (web)', 'Database (SQLite)'] },
      { id: 'extra', label: 'Anything else? (names of channels/roles, language of messages, style)', kind: 'long', placeholder: 'e.g. messages in Hebrew, purple embeds, admin role named "Staff"' },
    ],
    build: a => `Build a ${a.platform} bot for me.\n${line('Language/library', a.lang)}${line('Server/community', a.server)}${line('Purpose', a.purpose)}${line('Features', a.features)}${line('Extra requirements', a.extra)}\nInclude: project structure, command/event handlers, permission checks, error handling, a README with how to create the bot application/token and invite it, and a .env.example.${tail}` },
  { cmd: 'site', title: 'Build a website', hint: 'landing page, portfolio, store, dashboard…', profile: 'website',
    fields: [
      { id: 'type', label: 'What kind of website?', kind: 'choice', options: ['Landing page', 'Portfolio', 'Online store', 'Blog', 'Dashboard / admin', 'Web app', 'Other'], required: true },
      { id: 'about', label: 'What is it for? (business/topic, audience)', kind: 'long', required: true, placeholder: 'e.g. a barber shop in Tel Aviv, customers book appointments' },
      { id: 'pages', label: 'Pages / sections', kind: 'text', placeholder: 'Home, About, Prices, Contact…' },
      { id: 'tech', label: 'Technology', kind: 'choice', options: ['Plain HTML/CSS/JS', 'React + Vite', 'Next.js', 'You decide'], def: 'You decide' },
      { id: 'style', label: 'Style / colours', kind: 'text', placeholder: 'e.g. dark neon purple, modern, minimal' },
      { id: 'lang', label: 'Site language', kind: 'choice', options: ['Hebrew (RTL)', 'English', 'Both'], def: 'Hebrew (RTL)' },
      { id: 'extra', label: 'Extra features', kind: 'multi', options: ['Contact form', 'Booking', 'Shopping cart', 'Login', 'Blog/CMS', 'Dark/light toggle', 'Animations', 'SEO basics', 'Backend + database'] },
    ],
    build: a => `Build a ${a.type} website.\n${line('Purpose/audience', a.about)}${line('Pages', a.pages)}${line('Technology', a.tech)}${line('Style', a.style)}${line('Language', a.lang)}${line('Features', a.extra)}\nIt must be responsive (mobile first), accessible, fast, and look professionally designed - not a generic template.${tail}` },
  { cmd: 'fivem', title: 'FiveM resource', hint: 'script, job, UI, admin tools, anti-cheat', profile: 'fivem',
    fields: [
      { id: 'what', label: 'What do you want to build?', kind: 'choice', options: ['Job / profession', 'Crime / robbery system', 'Admin menu & tools', 'Inventory / items', 'HUD / NUI interface', 'Vehicles / garage / dealership', 'Housing', 'Anti-cheat / server protection', 'Other'], required: true },
      { id: 'fw', label: 'Framework', kind: 'choice', options: ['ESX', 'QBCore', 'Qbox', 'Standalone', 'You decide'], required: true, def: 'You decide' },
      { id: 'details', label: 'Describe exactly how it should work', kind: 'long', required: true, placeholder: 'Steps, locations, payouts, cooldowns, permissions…' },
      { id: 'db', label: 'Database', kind: 'choice', options: ['oxmysql', 'mysql-async', 'None', 'You decide'], def: 'oxmysql' },
      { id: 'ui', label: 'Interface', kind: 'choice', options: ['None', 'ox_lib menus', 'Custom NUI (HTML/CSS/JS)'], def: 'None' },
    ],
    build: a => `Create a FiveM resource: ${a.what}.\n${line('Framework', a.fw)}${line('How it should work', a.details)}${line('Database', a.db)}${line('Interface', a.ui)}\nProduce a complete resource: fxmanifest.lua, client/server/shared scripts, config.lua, SQL file if needed, locales, and an install README. Validate everything server-side (never trust client events), add rate limits/cooldowns and permission checks, and log important actions.${tail}` },
  { cmd: 'game', title: 'Build a game', hint: '2D/3D game, prototype, mechanics', profile: 'game',
    fields: [
      { id: 'genre', label: 'Game idea / genre', kind: 'long', required: true, placeholder: 'e.g. top-down zombie shooter, endless runner, tower defense' },
      { id: 'engine', label: 'Engine / platform', kind: 'choice', options: ['Browser (HTML5 canvas)', 'Phaser', 'Three.js (3D web)', 'Godot', 'Unity', 'You decide'], def: 'Browser (HTML5 canvas)' },
      { id: 'mech', label: 'Core mechanics & controls', kind: 'long', placeholder: 'movement, enemies, scoring, power-ups…' },
      { id: 'art', label: 'Art style', kind: 'text', placeholder: 'pixel art, neon, low-poly…' },
      { id: 'extra', label: 'Extras', kind: 'multi', options: ['Sound effects', 'Save high score', 'Levels', 'Mobile touch controls', 'Multiplayer', 'Menu & settings'] },
    ],
    build: a => `Build a game.\n${line('Idea', a.genre)}${line('Engine', a.engine)}${line('Mechanics/controls', a.mech)}${line('Art style', a.art)}${line('Extras', a.extra)}\nIt must be actually playable and fun: game loop, collision, scoring, game over/restart, and a short "how to play". Generate any needed assets in code (SVG/canvas) or with generate_image if I have an OpenAI key (ask first - it is paid).${tail}` },
  { cmd: 'app', title: 'Build an app', hint: 'desktop / mobile / CLI tool', profile: 'app',
    fields: [
      { id: 'kind', label: 'Type of app', kind: 'choice', options: ['Desktop (Electron)', 'Mobile (React Native / Expo)', 'Mobile (Flutter)', 'Command-line tool', 'Browser extension', 'Other'], required: true },
      { id: 'what', label: 'What does it do?', kind: 'long', required: true },
      { id: 'users', label: 'Who uses it?', kind: 'text' },
      { id: 'data', label: 'Where is data stored?', kind: 'choice', options: ['Local files / SQLite', 'Cloud API', 'No storage', 'You decide'], def: 'You decide' },
    ],
    build: a => `Build an app: ${a.kind}.\n${line('What it does', a.what)}${line('Users', a.users)}${line('Data', a.data)}\nInclude a clean UI, input validation, error states, and build/package instructions.${tail}` },
  { cmd: 'api', title: 'Build an API / backend', hint: 'REST API with database and auth', profile: 'general',
    fields: [
      { id: 'what', label: 'What does the API manage?', kind: 'long', required: true, placeholder: 'e.g. users, products, orders' },
      { id: 'stack', label: 'Stack', kind: 'choice', options: ['Node.js + Express', 'Node.js + Fastify', 'Python + FastAPI', 'You decide'], def: 'You decide' },
      { id: 'db', label: 'Database', kind: 'choice', options: ['SQLite', 'PostgreSQL', 'MongoDB', 'You decide'], def: 'You decide' },
      { id: 'auth', label: 'Authentication', kind: 'choice', options: ['None', 'JWT', 'API keys', 'You decide'], def: 'You decide' },
    ],
    build: a => `Build a REST API.\n${line('Manages', a.what)}${line('Stack', a.stack)}${line('Database', a.db)}${line('Auth', a.auth)}\nInclude validation, consistent error responses, pagination, rate limiting, tests that you run, and OpenAPI/README docs.${tail}` },
]
export const findWizard = (text: string) => { const m = /^\/([a-z]+)\s*$/i.exec(text.trim()); return m ? WIZARDS.find(w => w.cmd === m[1].toLowerCase()) || null : null }
/** Validates answers; returns the labels of required fields that are empty. */
export const missingFields = (w: Wizard, a: Record<string, string>) => w.fields.filter(f => f.required && !(a[f.id] || '').trim()).map(f => f.label)
