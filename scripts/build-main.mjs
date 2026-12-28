import { build } from 'esbuild'
const common = { bundle: true, platform: 'node', format: 'cjs', sourcemap: true, external: ['electron', '@homebridge/node-pty-prebuilt-multiarch'], logLevel: 'info' }
await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist-electron/main.js' })
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist-electron/preload.js' })
