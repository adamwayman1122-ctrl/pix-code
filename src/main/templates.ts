import fs from 'node:fs'
import path from 'node:path'

export interface TemplateInfo { id: string; group: string; title: string; description: string; profile: string }
type Files = Record<string, string>

const fxmanifest = (extra = '') => `fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'PIX CODE'
description 'Generated with PIX CODE'
version '1.0.0'

shared_scripts { 'config.lua' }
client_scripts { 'client/main.lua' }
server_scripts { '@oxmysql/lib/MySQL.lua', 'server/main.lua' }
${extra}`

const fivem = (fw: 'standalone' | 'esx' | 'qb' | 'qbox'): Files => {
  const getCore = {
    standalone: '-- Standalone: no framework required',
    esx: "local ESX = exports['es_extended']:getSharedObject()",
    qb: "local QBCore = exports['qb-core']:GetCoreObject()",
    qbox: "-- Qbox: use exports.qbx_core (e.g. exports.qbx_core:GetPlayer(source))"
  }[fw]
  return {
    'fxmanifest.lua': fxmanifest() + (fw === 'esx' ? "\ndependencies { 'es_extended' }\n" : fw === 'qb' ? "\ndependencies { 'qb-core' }\n" : fw === 'qbox' ? "\ndependencies { 'qbx_core', 'ox_lib' }\n" : ''),
    'config.lua': `Config = {}\nConfig.Framework = '${fw}'\nConfig.Debug = false\nConfig.Command = 'pixhello'\n`,
    'client/main.lua': `${getCore}\n\nRegisterNetEvent('pix:client:hello', function(msg)\n    if Config.Debug then print('[pix] ' .. tostring(msg)) end\n    TriggerEvent('chat:addMessage', { args = { 'PIX', tostring(msg) } })\nend)\n`,
    'server/main.lua': `${getCore}\n\nRegisterCommand(Config.Command, function(source)\n    if source == 0 then return print('Run this command in game.') end\n    TriggerClientEvent('pix:client:hello', source, 'Hello from PIX CODE (' .. Config.Framework .. ')')\nend, false)\n`,
    'README.md': `# FiveM resource (${fw})\n\nCopy this folder into your server's \`resources\` directory and add \`ensure ${'<folder-name>'}\` to server.cfg.\n`
  }
}

const TEMPLATES: Array<TemplateInfo & { files: (name: string) => Files }> = [
  { id: 'empty', group: 'General', title: 'Empty project', description: 'Blank folder with a README. Let PIX Agent build everything.', profile: 'general', files: n => ({ 'README.md': `# ${n}\n` }) },
  {
    id: 'website-html', group: 'Website', title: 'Static website (HTML/CSS/JS)', description: 'Responsive landing page that opens directly in the browser.', profile: 'website',
    files: n => ({
      'index.html': `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${n}</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <header><h1>${n}</h1><nav><a href="#about">About</a><a href="#contact">Contact</a></nav></header>\n  <main>\n    <section id="about"><h2>About</h2><p>Edit me or ask PIX Agent to redesign this page.</p></section>\n    <section id="contact"><h2>Contact</h2><button id="btn">Say hi</button><p id="out"></p></section>\n  </main>\n  <script src="script.js"></script>\n</body>\n</html>\n`,
      'style.css': `*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0b0b10;color:#eee}\nheader{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid #2a2a35}\nnav a{color:#b388ff;margin-inline-start:16px;text-decoration:none}\nmain{max-width:760px;margin:auto;padding:24px}\nbutton{background:#8b5cf6;color:#fff;border:0;padding:10px 18px;border-radius:8px;cursor:pointer}\n@media(max-width:600px){header{flex-direction:column;gap:8px}}\n`,
      'script.js': `document.getElementById('btn').addEventListener('click', () => {\n  document.getElementById('out').textContent = 'Hello from ${n}!'\n})\n`
    })
  },
  {
    id: 'website-react', group: 'Website', title: 'React + Vite + TypeScript', description: 'Run "npm install" then "npm run dev".', profile: 'website',
    files: n => ({
      'package.json': JSON.stringify({ name: n.toLowerCase().replace(/[^a-z0-9-]/g, '-'), private: true, version: '0.0.0', type: 'module', scripts: { dev: 'vite', build: 'tsc && vite build', preview: 'vite preview' }, dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1' }, devDependencies: { '@types/react': '^18.3.12', '@types/react-dom': '^18.3.1', '@vitejs/plugin-react': '^4.3.4', typescript: '^5.7.2', vite: '^5.4.11' } }, null, 2),
      'vite.config.ts': `import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\nexport default defineConfig({ plugins: [react()] })\n`,
      'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, skipLibCheck: true, noEmit: true, lib: ['ES2022', 'DOM'] }, include: ['src'] }, null, 2),
      'index.html': `<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${n}</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n`,
      'src/main.tsx': `import { createRoot } from 'react-dom/client'\nimport App from './App'\ncreateRoot(document.getElementById('root')!).render(<App />)\n`,
      'src/App.tsx': `import { useState } from 'react'\nexport default function App() {\n  const [n, setN] = useState(0)\n  return <div style={{ fontFamily: 'sans-serif', padding: 24 }}><h1>${n}</h1><button onClick={() => setN(n + 1)}>Clicked {n}</button></div>\n}\n`
    })
  },
  {
    id: 'discord-js', group: 'Discord Bot', title: 'Discord bot (discord.js v14)', description: 'Slash-command handler structure with .env token.', profile: 'discord',
    files: n => ({
      'package.json': JSON.stringify({ name: n.toLowerCase().replace(/[^a-z0-9-]/g, '-'), version: '1.0.0', main: 'src/index.js', scripts: { start: 'node src/index.js', deploy: 'node src/deploy-commands.js' }, dependencies: { 'discord.js': '^14.16.3', dotenv: '^16.4.5' } }, null, 2),
      '.env.example': 'DISCORD_TOKEN=\nCLIENT_ID=\nGUILD_ID=\n',
      '.gitignore': 'node_modules\n.env\n',
      'src/commands/ping.js': `const { SlashCommandBuilder } = require('discord.js')\nmodule.exports = {\n  data: new SlashCommandBuilder().setName('ping').setDescription('Replies with Pong!'),\n  async execute(interaction) { await interaction.reply({ content: 'Pong! ' + interaction.client.ws.ping + 'ms', ephemeral: true }) }\n}\n`,
      'src/index.js': `require('dotenv').config()\nconst fs = require('node:fs'); const path = require('node:path')\nconst { Client, Collection, Events, GatewayIntentBits } = require('discord.js')\nconst client = new Client({ intents: [GatewayIntentBits.Guilds] })\nclient.commands = new Collection()\nfor (const f of fs.readdirSync(path.join(__dirname, 'commands')).filter(f => f.endsWith('.js'))) {\n  const c = require('./commands/' + f); client.commands.set(c.data.name, c)\n}\nclient.once(Events.ClientReady, c => console.log('Logged in as ' + c.user.tag))\nclient.on(Events.InteractionCreate, async i => {\n  if (!i.isChatInputCommand()) return\n  const cmd = client.commands.get(i.commandName); if (!cmd) return\n  try { await cmd.execute(i) } catch (e) { console.error(e); const m = { content: 'Something went wrong.', ephemeral: true }; i.replied || i.deferred ? i.followUp(m) : i.reply(m) }\n})\nclient.login(process.env.DISCORD_TOKEN)\n`,
      'src/deploy-commands.js': `require('dotenv').config()\nconst fs = require('node:fs'); const path = require('node:path'); const { REST, Routes } = require('discord.js')\nconst cmds = fs.readdirSync(path.join(__dirname, 'commands')).filter(f => f.endsWith('.js')).map(f => require('./commands/' + f).data.toJSON())\nconst rest = new REST().setToken(process.env.DISCORD_TOKEN)\nconst route = process.env.GUILD_ID ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID) : Routes.applicationCommands(process.env.CLIENT_ID)\nrest.put(route, { body: cmds }).then(() => console.log('Registered ' + cmds.length + ' commands')).catch(console.error)\n`,
      'README.md': `# ${n}\n\n1. Create an application at https://discord.com/developers, add a bot, copy the token.\n2. Copy \`.env.example\` to \`.env\` and fill it in.\n3. \`npm install\`, \`npm run deploy\`, \`npm start\`.\n4. Invite with scopes \`bot applications.commands\`.\n`
    })
  },
  {
    id: 'discord-py', group: 'Discord Bot', title: 'Discord bot (discord.py)', description: 'Slash commands with app_commands, .env token.', profile: 'discord',
    files: n => ({
      'requirements.txt': 'discord.py>=2.4\npython-dotenv>=1.0\n',
      '.env.example': 'DISCORD_TOKEN=\nGUILD_ID=\n',
      '.gitignore': '.env\n__pycache__/\n.venv/\n',
      'bot.py': `import os\nimport discord\nfrom discord import app_commands\nfrom dotenv import load_dotenv\n\nload_dotenv()\nintents = discord.Intents.default()\n\nclass Bot(discord.Client):\n    def __init__(self):\n        super().__init__(intents=intents)\n        self.tree = app_commands.CommandTree(self)\n\n    async def setup_hook(self):\n        guild = os.getenv('GUILD_ID')\n        if guild:\n            g = discord.Object(id=int(guild))\n            self.tree.copy_global_to(guild=g)\n            await self.tree.sync(guild=g)\n        else:\n            await self.tree.sync()\n\nbot = Bot()\n\n@bot.tree.command(name='ping', description='Replies with Pong!')\nasync def ping(interaction: discord.Interaction):\n    await interaction.response.send_message(f'Pong! {round(bot.latency * 1000)}ms', ephemeral=True)\n\n@bot.event\nasync def on_ready():\n    print(f'Logged in as {bot.user}')\n\nbot.run(os.getenv('DISCORD_TOKEN'))\n`,
      'README.md': `# ${n}\n\n\`pip install -r requirements.txt\`, copy \`.env.example\` to \`.env\`, then \`python bot.py\`.\n`
    })
  },
  { id: 'fivem-standalone', group: 'FiveM', title: 'FiveM resource - Standalone', description: 'fxmanifest + client/server/config.', profile: 'fivem', files: () => fivem('standalone') },
  { id: 'fivem-esx', group: 'FiveM', title: 'FiveM resource - ESX', description: 'ESX shared object bootstrap.', profile: 'fivem', files: () => fivem('esx') },
  { id: 'fivem-qb', group: 'FiveM', title: 'FiveM resource - QBCore', description: 'QBCore GetCoreObject bootstrap.', profile: 'fivem', files: () => fivem('qb') },
  { id: 'fivem-qbox', group: 'FiveM', title: 'FiveM resource - Qbox', description: 'Qbox (qbx_core + ox_lib) bootstrap.', profile: 'fivem', files: () => fivem('qbox') },
  {
    id: 'game-canvas', group: 'Game', title: 'HTML5 canvas game', description: 'Playable 2D game loop that runs in any browser.', profile: 'game',
    files: n => ({
      'index.html': `<!doctype html><html><head><meta charset="utf-8"><title>${n}</title><style>body{margin:0;background:#0b0b10;display:grid;place-items:center;height:100vh}canvas{border:2px solid #8b5cf6;background:#111}</style></head><body><canvas id="c" width="640" height="400"></canvas><script src="game.js"></script></body></html>\n`,
      'game.js': `const c = document.getElementById('c'), g = c.getContext('2d')\nconst keys = {}; addEventListener('keydown', e => keys[e.key] = true); addEventListener('keyup', e => keys[e.key] = false)\nconst p = { x: 300, y: 180, s: 24 }; const coin = { x: 100, y: 100 }; let score = 0\nfunction loop() {\n  if (keys.ArrowLeft || keys.a) p.x -= 4; if (keys.ArrowRight || keys.d) p.x += 4\n  if (keys.ArrowUp || keys.w) p.y -= 4; if (keys.ArrowDown || keys.s) p.y += 4\n  p.x = Math.max(0, Math.min(c.width - p.s, p.x)); p.y = Math.max(0, Math.min(c.height - p.s, p.y))\n  if (Math.abs(p.x - coin.x) < p.s && Math.abs(p.y - coin.y) < p.s) { score++; coin.x = Math.random() * (c.width - 16); coin.y = Math.random() * (c.height - 16) }\n  g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#8b5cf6'; g.fillRect(p.x, p.y, p.s, p.s)\n  g.fillStyle = '#facc15'; g.beginPath(); g.arc(coin.x + 8, coin.y + 8, 8, 0, 7); g.fill()\n  g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText('Score: ' + score + '  (WASD / arrows)', 10, 22)\n  requestAnimationFrame(loop)\n}\nloop()\n`
    })
  },
  {
    id: 'node-api', group: 'App', title: 'Node.js REST API (Express)', description: 'Express server with health route.', profile: 'app',
    files: n => ({
      'package.json': JSON.stringify({ name: n.toLowerCase().replace(/[^a-z0-9-]/g, '-'), version: '1.0.0', main: 'server.js', scripts: { start: 'node server.js' }, dependencies: { express: '^4.21.1' } }, null, 2),
      'server.js': `const express = require('express')\nconst app = express(); app.use(express.json())\napp.get('/health', (_req, res) => res.json({ ok: true }))\nconst port = process.env.PORT || 3000\napp.listen(port, () => console.log('Listening on http://localhost:' + port))\n`
    })
  },
  {
    id: 'python-cli', group: 'App', title: 'Python application', description: 'main.py + requirements.txt', profile: 'app',
    files: n => ({ 'main.py': `def main():\n    print('Hello from ${n}')\n\nif __name__ == '__main__':\n    main()\n`, 'requirements.txt': '' })
  }
]

export const listTemplates = (): TemplateInfo[] => TEMPLATES.map(({ files: _f, ...i }) => i)

export function createProject(templateId: string, parentDir: string, name: string): string {
  const t = TEMPLATES.find(x => x.id === templateId); if (!t) throw new Error('Unknown template')
  const clean = name.trim().replace(/[\\/:*?"<>|]/g, '-'); if (!clean) throw new Error('Project name is required')
  const dir = path.join(parentDir, clean)
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error('Folder already exists and is not empty')
  for (const [rel, content] of Object.entries(t.files(clean))) {
    const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content)
  }
  return dir
}
