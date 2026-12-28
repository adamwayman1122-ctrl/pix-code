import { useStore, setState } from '../lib/store'
import { askAI, go, pickAndOpenProject } from '../lib/actions'
import type { StudioId } from '../lib/store'
import type { ProfileId } from '../../shared/types'
import { NewProject } from './NewProject'
import { useState } from 'react'

const STUDIOS: Record<StudioId, { title: string; group: string; blurb: string; prompts: [string, string][] }> = {
  fivem: { title: 'FiveM Studio', group: 'FiveM', blurb: 'Scripts, NUI, SQL and server tooling for ESX, QBCore, Qbox and standalone.', prompts: [
    ['Police job (MDT + duty + cuffs)', 'Create a complete police job resource: duty toggle, cuff/escort, jail, evidence, a NUI MDT with citizen search, config.lua and SQL tables. Detect and support ESX, QBCore and Qbox through a framework bridge.'],
    ['EMS / ambulance job', 'Create an EMS job: revive, heal, stretcher, dispatch call blips, duty and billing, with config and permissions for the detected framework.'],
    ['Store robbery system', 'Create a configurable robbery system for stores with cooldowns, police-count requirement, progress bar, loot table, alarm and dispatch hook.'],
    ['HUD (NUI)', 'Create a modern NUI HUD with health, armor, hunger, thirst, stamina, speedometer and fuel, toggled by command, with themeable CSS and config.'],
    ['Admin menu + permissions', 'Create an admin system: ACE/framework-group permissions, NUI menu with player list, teleport, spectate, kick/ban (SQL), announcements and logs to a Discord webhook.'],
    ['Missions / jobs framework', 'Create a missions system with a mission registry in config, objectives, rewards, cooldowns and a NUI mission board.'],
    ['Server error doctor', 'Read the server logs and resources in this project, find every script error/warning, explain the root cause and fix them.'],
    ['Anti-cheat test harness (private dev server)', 'Create a defensive anti-cheat resource for my own server (event rate limiting, entity spawn checks, weapon/give-money validation, logging) plus a separate test resource that simulates suspicious client events so I can verify the detections on my private dev environment.']
  ] },
  discord: { title: 'Discord Bot Studio', group: 'Discord Bot', blurb: 'discord.js and discord.py bots with slash commands, panels and storage.', prompts: [
    ['Ticket system', 'Build a full ticket system: panel with buttons, categories, claim/close, transcripts to a log channel, staff roles.'],
    ['Verification + captcha', 'Build member verification: button/captcha, role assignment, anti-raid join checks and logs.'],
    ['Giveaways', 'Build a giveaway system with /giveaway start|end|reroll, button entry, winners and persistence across restarts.'],
    ['Levels & ranks', 'Build an XP/level system with rank cards (canvas), leaderboards and role rewards.'],
    ['Moderation + logs', 'Build moderation: kick, ban, timeout, warns (stored), purge, and message/member/voice logs with embeds.'],
    ['Web admin panel', 'Add an Express admin dashboard (Discord OAuth2 login) to configure the bot per guild.']
  ] },
  website: { title: 'Website Builder', group: 'Website', blurb: 'Responsive sites, stores, dashboards, auth and payments.', prompts: [
    ['Landing page for a FiveM server', 'Build a stunning responsive landing page for a FiveM roleplay server: hero with join button, live player count (via the FiveM server API), rules, staff, gallery and Discord link.'],
    ['Online store', 'Build an online store with product listing, cart, checkout using Stripe test mode, an SQLite database and an admin panel to manage products.'],
    ['Login / register + dashboard', 'Build secure registration/login (hashed passwords, sessions), a user dashboard and an admin panel with a database.'],
    ['Portfolio (RTL Hebrew + English)', 'Build a bilingual portfolio site with Hebrew RTL and English, dark neon theme, animations and a contact form.'],
    ['Next.js app', 'Create a Next.js (App Router, TypeScript) project with a landing page, an API route and a database via Prisma + SQLite. Install deps and run the build.']
  ] },
  game: { title: 'Game Studio', group: 'Game', blurb: 'Unity, Unreal, Godot and web games; mods, NPCs, menus and debug tools.', prompts: [
    ['2D platformer (browser)', 'Build a polished 2D platformer in HTML5 canvas with tile levels, enemies, sounds and a menu. Make it run by opening index.html.'],
    ['Unity player controller', 'Create Unity C# scripts for a third-person controller, camera, interaction system and a debug overlay, with setup instructions.'],
    ['Godot project', 'Create a complete Godot 4 project (project.godot, scenes, GDScript) for a top-down shooter with enemies, pickups and a main menu.'],
    ['NPC dialogue + AI', 'Create an NPC system with patrol/chase state machine and a branching dialogue system, in the engine used by this project.'],
    ['Anti-cheat test cases', 'Design test cases and a simulator that exercises the anti-cheat validation of MY game server in an authorised test environment (speed, teleport, invalid inventory events), with a report.']
  ] },
  app: { title: 'App Builder', group: 'App', blurb: 'Desktop, mobile, APIs, automation and databases.', prompts: [
    ['REST API + SQLite', 'Build a REST API with authentication, CRUD for a domain I describe, SQLite persistence, validation, tests and docs.'],
    ['Electron desktop app', 'Create an Electron + React + TypeScript desktop app with a tray icon, settings storage and an installer config for Windows and macOS.'],
    ['React Native app', 'Create an Expo React Native app with navigation, a list/detail flow and local storage.'],
    ['Automation script', 'Write a Python automation tool that watches a folder, processes new files and logs results, with a config file and a README.'],
    ['Discord/Telegram AI bot', 'Create a standalone AI assistant service that connects to an LLM API, keeps conversation memory in SQLite and exposes a chat endpoint.']
  ] }
}
const PROFILE: Record<StudioId, ProfileId> = { fivem: 'fivem', discord: 'discord', website: 'website', game: 'game', app: 'app' }

export function Studio() {
  const id = useStore(s => s.studio); const project = useStore(s => s.project); const st = STUDIOS[id]
  const [creating, setCreating] = useState(false)
  if (creating) return <div className="h-full flex flex-col"><div className="p-2"><button className="btn" onClick={() => setCreating(false)}>← {st.title}</button></div><div className="flex-1 min-h-0"><NewProject preferGroup={st.group} /></div></div>
  return (
    <div className="h-full overflow-auto p-8 fade-in">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-black glow-text">{st.title}</h1>
        <p className="text-mute mb-4">{st.blurb}</p>
        <div className="flex gap-2 mb-6"><button className="btn btn-primary" onClick={() => setCreating(true)}>＋ New {st.group} project</button>{!project && <button className="btn" onClick={pickAndOpenProject}>Open existing folder</button>}{project && <button className="btn" onClick={() => go('editor')}>Back to editor ({project.name})</button>}</div>
        {!project && <div className="text-amber-400 text-xs mb-3">Open or create a project first - the agent writes its files there.</div>}
        <div className="grid md:grid-cols-2 gap-3">
          {st.prompts.map(([title, prompt]) => (
            <button key={title} className="card card-hover text-left" onClick={() => { setState({ profile: PROFILE[id] }); askAI(prompt, { mode: 'agent', profile: PROFILE[id] }) }}>
              <div className="font-medium mb-1">{title}</div><div className="text-mute text-xs line-clamp-3">{prompt}</div><div className="text-accent text-xs mt-2">Send to PIX Agent →</div>
            </button>))}
        </div>
        <p className="text-mute text-xs mt-4">The prompt is placed in the agent chat so you can edit it before sending.</p>
      </div>
    </div>
  )
}
