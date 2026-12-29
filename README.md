# PIX CODE — AI Development Studio

Electron + React + TypeScript + Monaco + xterm.js + Tailwind. An editor, terminal and autonomous AI agent in one desktop app,
with studios for FiveM, Discord bots, websites, games and apps, plus PIX Design (image/SVG/GIF).

## Install & run
```bash
npm install          # Node 18+; builds the optional native PTY module for Electron when possible
npm run dev          # hot-reload development
npm start            # build + run
```
## Build installers
```bash
npm run dist:win     # NSIS installer  (run on Windows)
npm run dist:mac     # .dmg            (run on macOS)
npm run dist:linux   # AppImage
```
Installers land in `release/`. electron-builder cannot cross-compile reliably, so build each on its own OS (or in CI).

## First steps
1. **Settings → AI providers**: add a Claude / OpenAI / Gemini key (stored encrypted with the OS keychain), or point to a local **Ollama**.
2. **New Project** (pick a template, optionally describe what to build) or **Open folder**.
3. Use the right-hand panel: **Chat** = answers only, **Agent** = creates files, installs, runs, fixes. Attach images/files with 📎 (video: Gemini only).

## Safety model
* The agent can only touch files inside the open project folder (paths are resolved and checked).
* Always asks before: deleting files, paid actions (image generation), and — by default — risky shell commands (rm, sudo, curl, git push…).
  Settings can switch to "ask for every command" or "review every file edit first".
* Every file the AI writes is recorded: view a diff or **Revert** from the chat or the *AI changes* tab.
* API keys never reach the UI process; only "key saved" flags do.

## Tests
`npm run test:unit` (zip/path-safety/search) · `npm run test:e2e` (launches the real app with Xvfb, creates a project, edits in Monaco,
types into the terminal, runs the agent loop against a local mock model, approves/reverts a delete).

## Layout
`src/main` Electron main (fs, terminal, git, AI providers, agent loop, templates) · `src/preload` IPC bridge ·
`src/renderer` React UI · `src/shared` types and expert system prompts (FiveM, Discord, …).

## Known limits (v0.1)
* Chat history and settings are JSON files in the app data folder (not SQLite yet). No extension system yet.
* Responses arrive when complete (no token streaming yet).
* Background removal is a colour-key tool (best on flat backgrounds), not a neural matting model.
* Smart completion: TS/JS/JSON/CSS/HTML use Monaco language services; every language gets word completion; optional AI inline completion (billed) in Settings.
* Unity / Unreal / Godot, mobile, etc. are handled by the agent writing project files — PIX CODE does not embed those engines' editors.

## Download for Windows
Tag a version (`git tag v0.1.0 && git push --tags`) or run the **Release** workflow: GitHub Actions builds the NSIS installer
(`PIX-CODE-Setup-x.y.z.exe`, with the full native terminal), plus macOS and Linux builds, and attaches them to the repository's Releases page.
A portable ZIP (no install) can also be built anywhere with `npx electron-builder --win zip -c.win.signAndEditExecutable=false`.

## PIX Intelligence (v0.2)

| Area | What it does | Needs |
|---|---|---|
| Smart chat | Any topic, not only code. Fast mode, 🧠 deep-thinking mode, 🌐 web toggle, parallel conversations per project (tabs above the chat). | one provider |
| Providers | Claude, OpenAI, Gemini, DeepSeek, Grok, Ollama (local, free) and any OpenAI-compatible endpoint (Groq, Together, Mistral, OpenRouter, LM Studio…). Keys are encrypted (OS keychain via Electron safeStorage) and never reach the UI. | key per provider |
| AUTO / MULTI AI | AUTO picks the best available model per request (quality, speed, cost; preference in Settings). MULTI sends the draft to other models for review, then the main model revises. | 2+ providers for MULTI |
| Attachments (＋) | Files, images, video (native on Gemini, otherwise 6 sampled frames), audio (native on Gemini, otherwise OpenAI Whisper), PDF, docx/xlsx/pptx text, ZIP, whole folder, website link, screenshot, camera photo, voice message, Ctrl+V paste, drag & drop. Anything that cannot be read is reported to the AI as unreadable - never faked. | Whisper = OpenAI key |
| Gadgets 🧰 | 19 tools you can force on, or leave to the AI (AUTO tools). Each opens the real feature or enables the real tool group. | - |
| Internet | Search (DuckDuckGo, or Brave API), page reading, npm/PyPI/crates versions, GitHub search. Web text is treated as untrusted data; localhost/private networks are blocked (SSRF guard). Sources are listed under the answer. | network |
| Memory | Personal vs per-project memory; view, edit, delete, search all past chats (sidebar → Memory). Can be switched off. | - |
| Vision | Image/screenshot/video understanding by vision-capable models, OCR by the model. Screen watching happens only through PIX LIVE with your approval, one frame per message. | vision model |
| PIX LIVE | Turn-based voice: mic → Whisper (or Gemini) → model → speech (system voice, or OpenAI TTS). Share screen/camera (OS/browser asks), big STOP button, project actions only if you enable them, and still with approvals. | OpenAI key or Gemini for voice input |
| Workspace | Several windows/projects in parallel ("New window"), per-project chats, task checklist with progress, "follow AI" file opening, preview panel (HTML, images, video, audio, Markdown, 3D .glb/.gltf/.obj/.stl), built-in browser with "page → AI", versions tab with automatic backups and one-file or full restore. | - |
| Custom tools | The AI proposes a tool (sandboxed JS); it stays pending until you read, test and approve it. | - |
| Costs | Tokens and an *estimated* price after each answer (approximate public list prices; provider billing is authoritative; Ollama = free). | - |

**Not included (no real, reliable integration to build on):** video generation, computer/desktop control, true streaming realtime voice (PIX LIVE is turn-based), neural background removal, token-by-token streaming.

Tests: `npm run typecheck`, `node tests/unit.mjs`, `node tests/unit2.mjs`, `xvfb-run -a node tests/e2e.mjs` (Linux) - the e2e launches the real app against a mock OpenAI server.

### Engineering playbook & commands (v0.2.4)
The agent follows a senior-engineer workflow built into its prompt: explore → plan (task checklist) → minimal diffs → **verify by actually running** build/tests → root-cause debugging → security by default → honest report. New tools: `find_files` (glob), `read_file` with line ranges, `edit_file` with several edits per call (all-or-nothing) and `replace_all`.
Type `/` in the chat for commands: `/review` `/fix` `/test` `/explain` `/refactor` `/security` `/plan` `/build` `/optimize` `/docs` `/commit` `/research`.
The quality of the answers still depends on the model you pick (Claude Sonnet/Opus-class models are recommended for agent work).

Guided commands (ask questions first, then build): `/bot` (Discord, Telegram, WhatsApp, Slack, Twitch…), `/site`, `/fivem`, `/game`, `/app`, `/api`.

### Updates
Installed builds (the installer from GitHub Releases) check for a new version on start and ask before downloading or installing anything (Settings → "Check for updates now"). The portable ZIP can only tell you a new version exists and open the download page. To publish a version: bump `version` in `package.json`, then `git tag v0.2.7 && git push --tags` - the GitHub Action builds the Windows installer, macOS and Linux packages and attaches them to a Release.

### Sign-in (Google / Discord)
First launch (or after signing out) shows the sign-in screen: Continue with Google / Discord, then a name step with first and last name taken from the account and editable (also later in Settings → Account). "Continue without an account" skips it. Real OAuth 2.0 (authorization code + PKCE, loopback redirect, `state` check). It gives a local identity (name + picture) stored only on your computer; no token is kept and it does not unlock AI models. You register your own free OAuth app: Google "Desktop app" client (ID + secret) and a Discord application with redirect `http://127.0.0.1:53682/callback`. Apple is not included (Sign in with Apple needs a server and a paid developer account).

## What's new in v0.3

- **Live typing** – answers appear word by word in chat (Anthropic, OpenAI-compatible, Gemini and Ollama all stream).
- **Ctrl+K in the editor** – describe a change, review the diff, Accept or Reject (undoable).
- **Git panel** – branch, stage/unstage per file, diff, discard (asks first), AI commit message, commit/push/pull, history.
- **Usage & budget** (Settings) – 30-day cost chart, per-model table, monthly budget. When the limit is reached the agent stops and asks before spending more.
- **MCP** (Settings → MCP tools) – connect stdio MCP servers; the agent uses their tools after you approve each server per session.
- **▶ Run** – detects the project (npm dev/start, node, python, static HTML), installs, runs it in the terminal and offers a preview when it prints a localhost address.
- **Publish** – deploys a website to Netlify (token in Settings → Publishing). A dialog lists exactly what becomes public (secrets such as `.env` are never included) and nothing is sent before you click *Publish now*. GitHub Pages is not implemented.
- **Command palette** – Ctrl+P go to file, Ctrl+Shift+P commands.
- **More image models** – Gemini and Stability AI besides OpenAI (choose in Settings or PIX Design).

Untested against the real services in development: Netlify, Gemini/Stability image APIs, real MCP servers and the installer auto-update (all verified only against local mock servers).

## Bundled FiveM resource: Rabbanut
`fivem/pix_rabbanut` is a ready-to-use Hebrew rabbinate roleplay system (kashrut certificates, kippah and prayer at the synagogue, weddings, court, holidays, kosher meat, burial, Shabbat) for ESX, QBCore, Qbox and standalone. See its README for installation.
