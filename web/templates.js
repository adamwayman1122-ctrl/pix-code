window.PIX_TEMPLATES = {
 "empty": {
  "id": "empty",
  "group": "General",
  "title": "Empty project",
  "description": "Blank folder with a README. Let PIX Agent build everything.",
  "profile": "general",
  "files": {
   "README.md": "# my-project\n"
  }
 },
 "website-html": {
  "id": "website-html",
  "group": "Website",
  "title": "Static website (HTML/CSS/JS)",
  "description": "Responsive landing page that opens directly in the browser.",
  "profile": "website",
  "files": {
   "index.html": "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>my-project</title>\n  <link rel=\"stylesheet\" href=\"style.css\">\n</head>\n<body>\n  <header><h1>my-project</h1><nav><a href=\"#about\">About</a><a href=\"#contact\">Contact</a></nav></header>\n  <main>\n    <section id=\"about\"><h2>About</h2><p>Edit me or ask PIX Agent to redesign this page.</p></section>\n    <section id=\"contact\"><h2>Contact</h2><button id=\"btn\">Say hi</button><p id=\"out\"></p></section>\n  </main>\n  <script src=\"script.js\"></script>\n</body>\n</html>\n",
   "script.js": "document.getElementById('btn').addEventListener('click', () => {\n  document.getElementById('out').textContent = 'Hello from my-project!'\n})\n",
   "style.css": "*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0b0b10;color:#eee}\nheader{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid #2a2a35}\nnav a{color:#b388ff;margin-inline-start:16px;text-decoration:none}\nmain{max-width:760px;margin:auto;padding:24px}\nbutton{background:#8b5cf6;color:#fff;border:0;padding:10px 18px;border-radius:8px;cursor:pointer}\n@media(max-width:600px){header{flex-direction:column;gap:8px}}\n"
  }
 },
 "website-react": {
  "id": "website-react",
  "group": "Website",
  "title": "React + Vite + TypeScript",
  "description": "Run \"npm install\" then \"npm run dev\".",
  "profile": "website",
  "files": {
   "index.html": "<!doctype html>\n<html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>my-project</title></head><body><div id=\"root\"></div><script type=\"module\" src=\"/src/main.tsx\"></script></body></html>\n",
   "package.json": "{\n  \"name\": \"my-project\",\n  \"private\": true,\n  \"version\": \"0.0.0\",\n  \"type\": \"module\",\n  \"scripts\": {\n    \"dev\": \"vite\",\n    \"build\": \"tsc && vite build\",\n    \"preview\": \"vite preview\"\n  },\n  \"dependencies\": {\n    \"react\": \"^18.3.1\",\n    \"react-dom\": \"^18.3.1\"\n  },\n  \"devDependencies\": {\n    \"@types/react\": \"^18.3.12\",\n    \"@types/react-dom\": \"^18.3.1\",\n    \"@vitejs/plugin-react\": \"^4.3.4\",\n    \"typescript\": \"^5.7.2\",\n    \"vite\": \"^5.4.11\"\n  }\n}",
   "src/App.tsx": "import { useState } from 'react'\nexport default function App() {\n  const [n, setN] = useState(0)\n  return <div style={{ fontFamily: 'sans-serif', padding: 24 }}><h1>my-project</h1><button onClick={() => setN(n + 1)}>Clicked {n}</button></div>\n}\n",
   "src/main.tsx": "import { createRoot } from 'react-dom/client'\nimport App from './App'\ncreateRoot(document.getElementById('root')!).render(<App />)\n",
   "tsconfig.json": "{\n  \"compilerOptions\": {\n    \"target\": \"ES2022\",\n    \"module\": \"ESNext\",\n    \"moduleResolution\": \"Bundler\",\n    \"jsx\": \"react-jsx\",\n    \"strict\": true,\n    \"skipLibCheck\": true,\n    \"noEmit\": true,\n    \"lib\": [\n      \"ES2022\",\n      \"DOM\"\n    ]\n  },\n  \"include\": [\n    \"src\"\n  ]\n}",
   "vite.config.ts": "import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\nexport default defineConfig({ plugins: [react()] })\n"
  }
 },
 "discord-js": {
  "id": "discord-js",
  "group": "Discord Bot",
  "title": "Discord bot (discord.js v14)",
  "description": "Slash-command handler structure with .env token.",
  "profile": "discord",
  "files": {
   ".env.example": "DISCORD_TOKEN=\nCLIENT_ID=\nGUILD_ID=\n",
   ".gitignore": "node_modules\n.env\n",
   "README.md": "# my-project\n\n1. Create an application at https://discord.com/developers, add a bot, copy the token.\n2. Copy `.env.example` to `.env` and fill it in.\n3. `npm install`, `npm run deploy`, `npm start`.\n4. Invite with scopes `bot applications.commands`.\n",
   "package.json": "{\n  \"name\": \"my-project\",\n  \"version\": \"1.0.0\",\n  \"main\": \"src/index.js\",\n  \"scripts\": {\n    \"start\": \"node src/index.js\",\n    \"deploy\": \"node src/deploy-commands.js\"\n  },\n  \"dependencies\": {\n    \"discord.js\": \"^14.16.3\",\n    \"dotenv\": \"^16.4.5\"\n  }\n}",
   "src/commands/ping.js": "const { SlashCommandBuilder } = require('discord.js')\nmodule.exports = {\n  data: new SlashCommandBuilder().setName('ping').setDescription('Replies with Pong!'),\n  async execute(interaction) { await interaction.reply({ content: 'Pong! ' + interaction.client.ws.ping + 'ms', ephemeral: true }) }\n}\n",
   "src/deploy-commands.js": "require('dotenv').config()\nconst fs = require('node:fs'); const path = require('node:path'); const { REST, Routes } = require('discord.js')\nconst cmds = fs.readdirSync(path.join(__dirname, 'commands')).filter(f => f.endsWith('.js')).map(f => require('./commands/' + f).data.toJSON())\nconst rest = new REST().setToken(process.env.DISCORD_TOKEN)\nconst route = process.env.GUILD_ID ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID) : Routes.applicationCommands(process.env.CLIENT_ID)\nrest.put(route, { body: cmds }).then(() => console.log('Registered ' + cmds.length + ' commands')).catch(console.error)\n",
   "src/index.js": "require('dotenv').config()\nconst fs = require('node:fs'); const path = require('node:path')\nconst { Client, Collection, Events, GatewayIntentBits } = require('discord.js')\nconst client = new Client({ intents: [GatewayIntentBits.Guilds] })\nclient.commands = new Collection()\nfor (const f of fs.readdirSync(path.join(__dirname, 'commands')).filter(f => f.endsWith('.js'))) {\n  const c = require('./commands/' + f); client.commands.set(c.data.name, c)\n}\nclient.once(Events.ClientReady, c => console.log('Logged in as ' + c.user.tag))\nclient.on(Events.InteractionCreate, async i => {\n  if (!i.isChatInputCommand()) return\n  const cmd = client.commands.get(i.commandName); if (!cmd) return\n  try { await cmd.execute(i) } catch (e) { console.error(e); const m = { content: 'Something went wrong.', ephemeral: true }; i.replied || i.deferred ? i.followUp(m) : i.reply(m) }\n})\nclient.login(process.env.DISCORD_TOKEN)\n"
  }
 },
 "discord-py": {
  "id": "discord-py",
  "group": "Discord Bot",
  "title": "Discord bot (discord.py)",
  "description": "Slash commands with app_commands, .env token.",
  "profile": "discord",
  "files": {
   ".env.example": "DISCORD_TOKEN=\nGUILD_ID=\n",
   ".gitignore": ".env\n__pycache__/\n.venv/\n",
   "README.md": "# my-project\n\n`pip install -r requirements.txt`, copy `.env.example` to `.env`, then `python bot.py`.\n",
   "bot.py": "import os\nimport discord\nfrom discord import app_commands\nfrom dotenv import load_dotenv\n\nload_dotenv()\nintents = discord.Intents.default()\n\nclass Bot(discord.Client):\n    def __init__(self):\n        super().__init__(intents=intents)\n        self.tree = app_commands.CommandTree(self)\n\n    async def setup_hook(self):\n        guild = os.getenv('GUILD_ID')\n        if guild:\n            g = discord.Object(id=int(guild))\n            self.tree.copy_global_to(guild=g)\n            await self.tree.sync(guild=g)\n        else:\n            await self.tree.sync()\n\nbot = Bot()\n\n@bot.tree.command(name='ping', description='Replies with Pong!')\nasync def ping(interaction: discord.Interaction):\n    await interaction.response.send_message(f'Pong! {round(bot.latency * 1000)}ms', ephemeral=True)\n\n@bot.event\nasync def on_ready():\n    print(f'Logged in as {bot.user}')\n\nbot.run(os.getenv('DISCORD_TOKEN'))\n",
   "requirements.txt": "discord.py>=2.4\npython-dotenv>=1.0\n"
  }
 },
 "fivem-standalone": {
  "id": "fivem-standalone",
  "group": "FiveM",
  "title": "FiveM resource - Standalone",
  "description": "fxmanifest + client/server/config.",
  "profile": "fivem",
  "files": {
   "README.md": "# FiveM resource (standalone)\n\nCopy this folder into your server's `resources` directory and add `ensure <folder-name>` to server.cfg.\n",
   "client/main.lua": "-- Standalone: no framework required\n\nRegisterNetEvent('pix:client:hello', function(msg)\n    if Config.Debug then print('[pix] ' .. tostring(msg)) end\n    TriggerEvent('chat:addMessage', { args = { 'PIX', tostring(msg) } })\nend)\n",
   "config.lua": "Config = {}\nConfig.Framework = 'standalone'\nConfig.Debug = false\nConfig.Command = 'pixhello'\n",
   "fxmanifest.lua": "fx_version 'cerulean'\ngame 'gta5'\nlua54 'yes'\n\nauthor 'PIX CODE'\ndescription 'Generated with PIX CODE'\nversion '1.0.0'\n\nshared_scripts { 'config.lua' }\nclient_scripts { 'client/main.lua' }\nserver_scripts { '@oxmysql/lib/MySQL.lua', 'server/main.lua' }\n",
   "server/main.lua": "-- Standalone: no framework required\n\nRegisterCommand(Config.Command, function(source)\n    if source == 0 then return print('Run this command in game.') end\n    TriggerClientEvent('pix:client:hello', source, 'Hello from PIX CODE (' .. Config.Framework .. ')')\nend, false)\n"
  }
 },
 "fivem-esx": {
  "id": "fivem-esx",
  "group": "FiveM",
  "title": "FiveM resource - ESX",
  "description": "ESX shared object bootstrap.",
  "profile": "fivem",
  "files": {
   "README.md": "# FiveM resource (esx)\n\nCopy this folder into your server's `resources` directory and add `ensure <folder-name>` to server.cfg.\n",
   "client/main.lua": "local ESX = exports['es_extended']:getSharedObject()\n\nRegisterNetEvent('pix:client:hello', function(msg)\n    if Config.Debug then print('[pix] ' .. tostring(msg)) end\n    TriggerEvent('chat:addMessage', { args = { 'PIX', tostring(msg) } })\nend)\n",
   "config.lua": "Config = {}\nConfig.Framework = 'esx'\nConfig.Debug = false\nConfig.Command = 'pixhello'\n",
   "fxmanifest.lua": "fx_version 'cerulean'\ngame 'gta5'\nlua54 'yes'\n\nauthor 'PIX CODE'\ndescription 'Generated with PIX CODE'\nversion '1.0.0'\n\nshared_scripts { 'config.lua' }\nclient_scripts { 'client/main.lua' }\nserver_scripts { '@oxmysql/lib/MySQL.lua', 'server/main.lua' }\n\ndependencies { 'es_extended' }\n",
   "server/main.lua": "local ESX = exports['es_extended']:getSharedObject()\n\nRegisterCommand(Config.Command, function(source)\n    if source == 0 then return print('Run this command in game.') end\n    TriggerClientEvent('pix:client:hello', source, 'Hello from PIX CODE (' .. Config.Framework .. ')')\nend, false)\n"
  }
 },
 "fivem-qb": {
  "id": "fivem-qb",
  "group": "FiveM",
  "title": "FiveM resource - QBCore",
  "description": "QBCore GetCoreObject bootstrap.",
  "profile": "fivem",
  "files": {
   "README.md": "# FiveM resource (qb)\n\nCopy this folder into your server's `resources` directory and add `ensure <folder-name>` to server.cfg.\n",
   "client/main.lua": "local QBCore = exports['qb-core']:GetCoreObject()\n\nRegisterNetEvent('pix:client:hello', function(msg)\n    if Config.Debug then print('[pix] ' .. tostring(msg)) end\n    TriggerEvent('chat:addMessage', { args = { 'PIX', tostring(msg) } })\nend)\n",
   "config.lua": "Config = {}\nConfig.Framework = 'qb'\nConfig.Debug = false\nConfig.Command = 'pixhello'\n",
   "fxmanifest.lua": "fx_version 'cerulean'\ngame 'gta5'\nlua54 'yes'\n\nauthor 'PIX CODE'\ndescription 'Generated with PIX CODE'\nversion '1.0.0'\n\nshared_scripts { 'config.lua' }\nclient_scripts { 'client/main.lua' }\nserver_scripts { '@oxmysql/lib/MySQL.lua', 'server/main.lua' }\n\ndependencies { 'qb-core' }\n",
   "server/main.lua": "local QBCore = exports['qb-core']:GetCoreObject()\n\nRegisterCommand(Config.Command, function(source)\n    if source == 0 then return print('Run this command in game.') end\n    TriggerClientEvent('pix:client:hello', source, 'Hello from PIX CODE (' .. Config.Framework .. ')')\nend, false)\n"
  }
 },
 "fivem-qbox": {
  "id": "fivem-qbox",
  "group": "FiveM",
  "title": "FiveM resource - Qbox",
  "description": "Qbox (qbx_core + ox_lib) bootstrap.",
  "profile": "fivem",
  "files": {
   "README.md": "# FiveM resource (qbox)\n\nCopy this folder into your server's `resources` directory and add `ensure <folder-name>` to server.cfg.\n",
   "client/main.lua": "-- Qbox: use exports.qbx_core (e.g. exports.qbx_core:GetPlayer(source))\n\nRegisterNetEvent('pix:client:hello', function(msg)\n    if Config.Debug then print('[pix] ' .. tostring(msg)) end\n    TriggerEvent('chat:addMessage', { args = { 'PIX', tostring(msg) } })\nend)\n",
   "config.lua": "Config = {}\nConfig.Framework = 'qbox'\nConfig.Debug = false\nConfig.Command = 'pixhello'\n",
   "fxmanifest.lua": "fx_version 'cerulean'\ngame 'gta5'\nlua54 'yes'\n\nauthor 'PIX CODE'\ndescription 'Generated with PIX CODE'\nversion '1.0.0'\n\nshared_scripts { 'config.lua' }\nclient_scripts { 'client/main.lua' }\nserver_scripts { '@oxmysql/lib/MySQL.lua', 'server/main.lua' }\n\ndependencies { 'qbx_core', 'ox_lib' }\n",
   "server/main.lua": "-- Qbox: use exports.qbx_core (e.g. exports.qbx_core:GetPlayer(source))\n\nRegisterCommand(Config.Command, function(source)\n    if source == 0 then return print('Run this command in game.') end\n    TriggerClientEvent('pix:client:hello', source, 'Hello from PIX CODE (' .. Config.Framework .. ')')\nend, false)\n"
  }
 },
 "game-canvas": {
  "id": "game-canvas",
  "group": "Game",
  "title": "HTML5 canvas game",
  "description": "Playable 2D game loop that runs in any browser.",
  "profile": "game",
  "files": {
   "game.js": "const c = document.getElementById('c'), g = c.getContext('2d')\nconst keys = {}; addEventListener('keydown', e => keys[e.key] = true); addEventListener('keyup', e => keys[e.key] = false)\nconst p = { x: 300, y: 180, s: 24 }; const coin = { x: 100, y: 100 }; let score = 0\nfunction loop() {\n  if (keys.ArrowLeft || keys.a) p.x -= 4; if (keys.ArrowRight || keys.d) p.x += 4\n  if (keys.ArrowUp || keys.w) p.y -= 4; if (keys.ArrowDown || keys.s) p.y += 4\n  p.x = Math.max(0, Math.min(c.width - p.s, p.x)); p.y = Math.max(0, Math.min(c.height - p.s, p.y))\n  if (Math.abs(p.x - coin.x) < p.s && Math.abs(p.y - coin.y) < p.s) { score++; coin.x = Math.random() * (c.width - 16); coin.y = Math.random() * (c.height - 16) }\n  g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#8b5cf6'; g.fillRect(p.x, p.y, p.s, p.s)\n  g.fillStyle = '#facc15'; g.beginPath(); g.arc(coin.x + 8, coin.y + 8, 8, 0, 7); g.fill()\n  g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText('Score: ' + score + '  (WASD / arrows)', 10, 22)\n  requestAnimationFrame(loop)\n}\nloop()\n",
   "index.html": "<!doctype html><html><head><meta charset=\"utf-8\"><title>my-project</title><style>body{margin:0;background:#0b0b10;display:grid;place-items:center;height:100vh}canvas{border:2px solid #8b5cf6;background:#111}</style></head><body><canvas id=\"c\" width=\"640\" height=\"400\"></canvas><script src=\"game.js\"></script></body></html>\n"
  }
 },
 "node-api": {
  "id": "node-api",
  "group": "App",
  "title": "Node.js REST API (Express)",
  "description": "Express server with health route.",
  "profile": "app",
  "files": {
   "package.json": "{\n  \"name\": \"my-project\",\n  \"version\": \"1.0.0\",\n  \"main\": \"server.js\",\n  \"scripts\": {\n    \"start\": \"node server.js\"\n  },\n  \"dependencies\": {\n    \"express\": \"^4.21.1\"\n  }\n}",
   "server.js": "const express = require('express')\nconst app = express(); app.use(express.json())\napp.get('/health', (_req, res) => res.json({ ok: true }))\nconst port = process.env.PORT || 3000\napp.listen(port, () => console.log('Listening on http://localhost:' + port))\n"
  }
 },
 "python-cli": {
  "id": "python-cli",
  "group": "App",
  "title": "Python application",
  "description": "main.py + requirements.txt",
  "profile": "app",
  "files": {
   "main.py": "def main():\n    print('Hello from my-project')\n\nif __name__ == '__main__':\n    main()\n",
   "requirements.txt": ""
  }
 }
}
