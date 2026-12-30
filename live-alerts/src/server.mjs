import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from 'node:fs';
import { Engine, ALERT_TYPES, TEST_EVENTS, mergeConfig } from './engine.mjs';
import { TikTokSource } from './tiktok.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = {
  '/': 'dashboard.html',
  '/overlay/alerts': 'alerts.html',
  '/overlay/goal': 'goal.html',
  '/overlay/top': 'top.html',
};
const MEDIA = {
  sound: { 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg' },
  image: { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' },
};
const MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const MAX_MEDIA = 15 * 1024 * 1024;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createApp({ dataDir = path.join(ROOT, 'data'), createConnection } = {}) {
  const mediaDir = path.join(dataDir, 'media');
  mkdirSync(mediaDir, { recursive: true });

  const load = (name) => {
    const file = path.join(dataDir, name);
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.error(`${name} is unreadable, keeping a copy and starting fresh:`, err.message);
        try { renameSync(file, `${file}.broken`); } catch {}
      }
      return {};
    }
  };
  const save = (name, value) => {
    const file = path.join(dataDir, name);
    try {
      writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2), { mode: 0o600 });
      renameSync(`${file}.tmp`, file);
    } catch (err) {
      console.error(`could not save ${name}:`, err.message);
    }
  };

  const clients = new Set();
  const send = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const broadcast = (event, data) => clients.forEach((res) => send(res, event, data));

  // Likes arrive many times a second: update pages and disk at most every 300ms.
  let statsTimer = null;
  const flushStats = () => {
    clearTimeout(statsTimer);
    statsTimer = null;
    broadcast('stats', engine.stats());
    save('state.json', engine.state);
  };

  let alertId = Date.now();
  const engine = new Engine({
    config: load('config.json'),
    state: load('state.json'),
    onAlert: (a) => broadcast('alert', { ...a, id: ++alertId, media: mediaUrls()[a.type] }),
    onStats: () => { statsTimer ??= setTimeout(flushStats, 300); },
  });
  const source = new TikTokSource({
    onEvent: (ev) => engine.handle(ev),
    onStatus: (s) => broadcast('status', s),
    ...(createConnection && { createConnection }),
  });

  // Files are named <type>.<kind>.<version>.<ext>; a new version avoids stale browser caches.
  const mediaFiles = () => readdirSync(mediaDir).filter((f) => /^\w+\.(sound|image)\.\d+\.\w+$/.test(f));
  const mediaUrls = () => {
    const out = Object.fromEntries(ALERT_TYPES.map((t) => [t, {}]));
    for (const f of mediaFiles()) {
      const [type, kind] = f.split('.');
      if (out[type]) out[type][kind] = `/media/${f}`;
    }
    return out;
  };
  const removeMedia = (type, kind) => mediaFiles().filter((f) => f.startsWith(`${type}.${kind}.`)).forEach((f) => rmSync(path.join(mediaDir, f)));

  // The saved API key itself is never sent to a page.
  const publicConfig = () => ({ ...engine.config, apiKey: '', hasApiKey: !!engine.config.apiKey, media: mediaUrls() });
  const configChanged = () => {
    broadcast('config', publicConfig());
    broadcast('stats', engine.stats());
    return publicConfig();
  };

  const readBody = async (req, max) => {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      if ((size += c.length) > max) throw new HttpError(413, 'הקובץ גדול מדי (עד 15MB)');
      chunks.push(c);
    }
    return Buffer.concat(chunks);
  };
  const readJson = async (req) => {
    const body = await readBody(req, 100_000);
    try {
      return JSON.parse(body.toString() || '{}') ?? {};
    } catch {
      throw new HttpError(400, 'בקשה לא תקינה');
    }
  };
  const mediaTarget = (url) => {
    const type = url.searchParams.get('type');
    const kind = url.searchParams.get('kind');
    if (!ALERT_TYPES.includes(type) || !Object.hasOwn(MEDIA, kind)) throw new HttpError(400, 'סוג לא מוכר');
    return { type, kind };
  };

  const api = {
    async config(req) {
      const input = await readJson(req);
      if (!input.apiKey) delete input.apiKey; // an empty field means "keep the saved key"
      engine.config = mergeConfig(engine.config, input);
      if (input.clearApiKey === true) engine.config.apiKey = '';
      save('config.json', engine.config);
      return configChanged();
    },
    async connect() {
      if (!engine.config.username) throw new HttpError(400, 'צריך להזין שם משתמש בטיקטוק');
      engine.newSession();
      source.start(engine.config.username, engine.config.apiKey);
      return {};
    },
    async disconnect() {
      source.stop();
      return {};
    },
    async test(req) {
      const { type } = await readJson(req);
      if (!Object.hasOwn(TEST_EVENTS, type)) throw new HttpError(400, 'סוג לא מוכר');
      engine.handle(TEST_EVENTS[type], { test: true });
      return {};
    },
    async reset() {
      engine.reset();
      return {};
    },
    async skip() {
      broadcast('skip', {});
      return {};
    },
    async upload(req, url) {
      const { type, kind } = mediaTarget(url);
      const ext = MEDIA[kind][(req.headers['content-type'] || '').split(';')[0]];
      if (!ext) throw new HttpError(415, kind === 'sound' ? 'אפשר להעלות MP3, WAV או OGG' : 'אפשר להעלות PNG, JPG, GIF או WEBP');
      const body = await readBody(req, MAX_MEDIA);
      if (!body.length) throw new HttpError(400, 'הקובץ ריק');
      removeMedia(type, kind);
      writeFileSync(path.join(mediaDir, `${type}.${kind}.${Date.now()}.${ext}`), body);
      return configChanged();
    },
    async 'remove-media'(req, url) {
      const { type, kind } = mediaTarget(url);
      removeMedia(type, kind);
      return configChanged();
    },
  };

  const serveFile = (res, file, type, cache = 'no-cache') => {
    let body;
    try {
      body = readFileSync(file);
    } catch {
      throw new HttpError(404, 'לא נמצא');
    }
    res.writeHead(200, { 'content-type': type, 'cache-control': cache });
    res.end(body);
  };

  const server = http.createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    try {
      // Only this computer may use the app: a foreign Host means another site points its domain here.
      const { port } = server.address();
      if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host)) throw new HttpError(403, 'אין גישה');
      const url = new URL(req.url, `http://${req.headers.host}`);
      const p = url.pathname;

      if (req.method === 'POST' && p.startsWith('/api/')) {
        // Other websites cannot send this header without a CORS preflight, which is never granted.
        if (req.headers['x-pix-alerts'] !== '1') throw new HttpError(403, 'אין גישה');
        const name = p.slice(5);
        if (!Object.hasOwn(api, name)) throw new HttpError(404, 'לא נמצא');
        const out = JSON.stringify(await api[name](req, url));
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(out);
      }
      if (req.method !== 'GET') throw new HttpError(405, 'לא נתמך');

      if (p === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
        send(res, 'config', publicConfig());
        send(res, 'status', source.status);
        send(res, 'stats', engine.stats());
        clients.add(res);
        return res.on('close', () => clients.delete(res));
      }
      if (Object.hasOwn(PAGES, p)) return serveFile(res, path.join(ROOT, 'public', PAGES[p]), 'text/html; charset=utf-8');
      if (p === '/sounds.js') return serveFile(res, path.join(ROOT, 'public/sounds.js'), 'text/javascript; charset=utf-8');
      if (p.startsWith('/media/')) {
        const f = p.slice(7);
        if (!mediaFiles().includes(f)) throw new HttpError(404, 'לא נמצא');
        return serveFile(res, path.join(mediaDir, f), MIME[f.split('.').pop()], 'max-age=31536000, immutable');
      }
      throw new HttpError(404, 'לא נמצא');
    } catch (err) {
      if (!err.status) console.error(err);
      if (res.headersSent) return res.end();
      res.writeHead(err.status || 500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: err.status ? err.message : 'שגיאה פנימית' }));
    }
  });

  const heartbeat = setInterval(() => clients.forEach((res) => res.write(':\n\n')), 20_000);
  const close = () => {
    source.stop();
    clearInterval(heartbeat);
    if (statsTimer) flushStats();
    clients.forEach((res) => res.end());
    server.close();
    server.closeAllConnections();
  };
  return { server, engine, source, close };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4747;
  const address = `http://localhost:${port}`;
  const openBrowser = () => {
    if (process.env.NO_OPEN) return;
    const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', address]]
      : process.platform === 'darwin' ? ['open', [address]] : ['xdg-open', [address]];
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  };
  const app = createApp({ dataDir: process.env.PIX_ALERTS_DATA });
  app.server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is in use. PIX Alerts is probably already running: ${address}`);
      openBrowser();
    } else console.error(err);
    app.close();
    process.exit(1);
  });
  app.server.listen(port, '127.0.0.1', () => {
    console.log(`\n  PIX Alerts is running: ${address}\n  Keep this window open while you are live.\n`);
    openBrowser();
  });
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { app.close(); process.exit(0); });
}
