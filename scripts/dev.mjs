import { spawn } from 'node:child_process'
import { createServer } from 'vite'
await import('./build-main.mjs')
const server = await createServer({ configFile: 'vite.config.ts' })
await server.listen()
const electron = spawn('npx', ['electron', '.', '--no-sandbox'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_URL: 'http://localhost:5173' }, shell: process.platform === 'win32' })
electron.on('exit', () => { server.close(); process.exit(0) })
