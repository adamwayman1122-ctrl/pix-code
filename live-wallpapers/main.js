const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, screen, powerMonitor, nativeImage } = require('electron');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
// Windows would otherwise decide the wallpaper is "covered" by the icons and stop drawing it.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (!app.requestSingleInstanceLock()) app.exit();

const DATA = app.getPath('userData');
const FILE = path.join(DATA, 'settings.json'), MEDIA = path.join(DATA, 'media');
const SCENE_IDS = [...fs.readFileSync(path.join(__dirname, 'ui/scenes.js'), 'utf8').matchAll(/^\{id:'(\w+)'/gm)].map((m) => m[1]);
const IMAGES = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'], VIDEOS = ['mp4', 'webm', 'm4v'];
const DEFAULTS = { id: 'sunset', hue: 0, speed: 1, fps: 30, clock: false, rotate: 0, battery: true, autostart: false, active: false, favs: [], media: [] };

let state = { ...DEFAULTS }, main = null, tray = null, quitting = false, paused = false, locked = false;
let walls = [], rotateTimer = null, rebuildTimer = null;

function log(...a) { try { fs.appendFileSync(path.join(DATA, 'log.txt'), new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {} }
function load() { try { state = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {} }
function save() { fs.writeFileSync(FILE + '.tmp', JSON.stringify(state, null, 2)); fs.renameSync(FILE + '.tmp', FILE); }
function view() {
  return { ...state, paused, media: state.media.map((m) => ({ ...m, url: pathToFileURL(path.join(MEDIA, m.file)).href })) };
}
function broadcast() {
  for (const w of [main, ...walls]) if (w && !w.isDestroyed()) w.webContents.send('state', view());
}
function run(cmd, args) {
  return new Promise((ok, bad) => execFile(cmd, args, { windowsHide: true, timeout: 30000 }, (e, out, err) =>
    e ? bad(new Error((err || e.message).trim())) : ok(out.trim())));
}
function powershell(script, args) {
  const file = path.join(__dirname, 'windows', script).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, ...args.map(String)]);
}

// ---------- live wallpaper: one window per monitor ----------
function closeWalls() { const old = walls; walls = []; for (const w of old) if (!w.isDestroyed()) w.destroy(); return old.length; }

async function startWalls() {
  closeWalls();
  const mine = walls = screen.getAllDisplays().map((d) => {
    const w = new BrowserWindow({
      ...d.bounds, show: false, frame: false, resizable: false, movable: false, focusable: false, skipTaskbar: true,
      hasShadow: false, roundedCorners: false, enableLargerThanScreen: true, backgroundColor: '#000000',
      ...(WIN ? {} : { type: 'desktop' }),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
    });
    w.display = d;
    w.on('closed', () => { if (walls.includes(w) && !quitting) rebuild(4000); }); // e.g. Explorer restarted
    return w;
  });
  for (const w of mine) {
    try {
      await w.loadFile(path.join(__dirname, 'ui/wallpaper.html'));
      if (walls !== mine) return;
      if (WIN) {
        const buf = w.getNativeWindowHandle(), hwnd = buf.length === 8 ? buf.readBigUInt64LE() : buf.readUInt32LE();
        const r = screen.dipToScreenRect(null, w.display.bounds);
        w.showInactive();
        log(await powershell('attach.ps1', ['-Hwnd', hwnd, '-X', r.x, '-Y', r.y, '-W', r.width, '-H', r.height]));
      } else {
        w.setIgnoreMouseEvents(true);
        if (MAC) w.setVisibleOnAllWorkspaces(true);
        w.showInactive();
      }
    } catch (e) {
      if (walls !== mine) return;
      log('wallpaper failed:', e.message);
      closeWalls(); state.active = false; save(); // never leave a stray full-screen window on top
      throw new Error('לא הצלחתי להציג את הרקע החי: ' + e.message);
    }
  }
}
async function stopWalls() { if (closeWalls() && WIN) await powershell('attach.ps1', ['-Refresh']).catch((e) => log(e.message)); }
function rebuild(ms) {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => { if (state.active) startWalls().catch(() => {}).finally(refreshUi); }, ms);
}

function setPaused() { const p = locked || (state.battery && powerMonitor.isOnBatteryPower()); if (p !== paused) { paused = p; broadcast(); } }
function nextScene() {
  const pool = state.favs.length > 1 ? state.favs : [...SCENE_IDS, ...state.media.map((m) => m.id)];
  const rest = pool.filter((i) => i !== state.id);
  return apply({ id: rest[Math.floor(Math.random() * rest.length)] });
}
function setTimer() { clearInterval(rotateTimer); if (state.rotate && state.active) rotateTimer = setInterval(nextScene, state.rotate * 60000); }
function setAutostart() { if (app.isPackaged && process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: state.autostart, args: ['--hidden'] }); }

const CHECK = {
  id: (v) => SCENE_IDS.includes(v) || state.media.some((m) => m.id === v),
  hue: (v) => v >= 0 && v <= 1, speed: (v) => v >= 0.1 && v <= 3, fps: (v) => [15, 30, 60].includes(v),
  rotate: (v) => [0, 10, 60, 1440].includes(v), clock: isBool, battery: isBool, autostart: isBool, active: isBool,
  favs: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
};
function isBool(v) { return typeof v === 'boolean'; }
async function apply(patch) {
  const was = state.active;
  for (const [k, v] of Object.entries(patch)) if (CHECK[k] && CHECK[k](v)) state[k] = v;
  if ('autostart' in patch) setAutostart();
  if ('battery' in patch) setPaused();
  save();
  try {
    if (state.active && !was) await startWalls();
    if (!state.active && was) await stopWalls();
  } finally {
    if ('rotate' in patch || state.active !== was) setTimer();
    refreshUi();
  }
  return view();
}
function refreshUi() { broadcast(); menu(); }

// ---------- still picture: desktop background or lock screen ----------
async function setPicture(target, dataUrl) {
  let file;
  const own = state.media.find((m) => m.id === state.id);
  if (own) {
    if (own.kind !== 'image') throw new Error('מסרטון אפשר להפעיל רק רקע חי');
    file = path.join(MEDIA, own.file);
  } else {
    const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl || '');
    if (!m) throw new Error('התמונה לא נוצרה');
    for (const f of fs.readdirSync(DATA)) if (f.startsWith(`still-${target}-`)) fs.rmSync(path.join(DATA, f), { force: true });
    file = path.join(DATA, `still-${target}-${Date.now()}.png`); // new name each time, systems cache by path
    fs.writeFileSync(file, Buffer.from(m[1], 'base64'));
  }
  if (target === 'lock' && !WIN) throw new Error('מסך נעילה נתמך כרגע רק ב-Windows');
  if (WIN) await powershell('picture.ps1', ['-Path', file, '-Target', target]);
  else if (MAC) await run('osascript', ['-e', 'on run a', '-e', 'tell application "System Events" to set picture of every desktop to (item 1 of a)', '-e', 'end run', file]);
  else {
    const url = pathToFileURL(file).href;
    await run('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri', url]);
    await run('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri-dark', url]).catch(() => {});
  }
  if (target === 'desktop' && state.active) await apply({ active: false }); // otherwise the live one hides it
}

// ---------- windows and tray ----------
function showMain() {
  if (main && !main.isDestroyed()) { main.show(); main.focus(); return; }
  main = new BrowserWindow({
    width: 1240, height: 860, minWidth: 420, minHeight: 560, autoHideMenuBar: true, backgroundColor: '#101214', title: 'רקעים חיים',
    icon: path.join(__dirname, 'build/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  main.loadFile(path.join(__dirname, 'ui/index.html'));
  main.on('closed', () => { main = null; if (!state.active && !quitting) app.quit(); });
}
function menu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'פתיחת רקעים חיים', click: showMain },
    { label: 'רקע אקראי', click: () => nextScene().catch(() => {}) },
    { label: state.active ? 'כיבוי הרקע החי' : 'הפעלת הרקע החי', click: () => apply({ active: !state.active }).catch(() => {}) },
    { type: 'separator' }, { label: 'יציאה', click: () => app.quit() },
  ]));
}

ipcMain.handle('get', view);
ipcMain.handle('set', (_e, patch) => apply(patch));
ipcMain.handle('picture', (_e, target, url) => setPicture(target === 'lock' ? 'lock' : 'desktop', url));
ipcMain.handle('add-media', async () => {
  const r = await dialog.showOpenDialog(main, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'תמונות וסרטונים', extensions: [...IMAGES, ...VIDEOS] }] });
  fs.mkdirSync(MEDIA, { recursive: true });
  for (const src of r.filePaths) {
    const ext = path.extname(src).slice(1).toLowerCase(); if (![...IMAGES, ...VIDEOS].includes(ext)) continue;
    const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await fs.promises.copyFile(src, path.join(MEDIA, `${id}.${ext}`));
    state.media.push({ id, file: `${id}.${ext}`, name: path.basename(src, path.extname(src)), kind: VIDEOS.includes(ext) ? 'video' : 'image' });
    state.id = id;
  }
  return apply({});
});
ipcMain.handle('remove-media', (_e, id) => {
  const m = state.media.find((x) => x.id === id); if (!m) return view();
  state.media = state.media.filter((x) => x !== m); state.favs = state.favs.filter((x) => x !== id);
  if (state.id === id) state.id = DEFAULTS.id;
  const done = apply({});
  setTimeout(() => fs.rm(path.join(MEDIA, m.file), { force: true }, () => {}), 1500); // after the windows let go of it
  return done;
});

app.on('second-instance', showMain);
app.on('activate', showMain);
app.on('window-all-closed', () => { if (!state.active) app.quit(); });
app.on('before-quit', (e) => {
  if (quitting) return;
  quitting = true;
  if (walls.length) { e.preventDefault(); stopWalls().finally(() => app.quit()); }
});
app.whenReady().then(() => {
  load();
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build/icon.png')).resize({ width: MAC ? 18 : 32, height: MAC ? 18 : 32 }));
  tray.setToolTip('רקעים חיים'); tray.on('click', showMain); menu();
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, () => state.active && rebuild(1500));
  for (const ev of ['on-battery', 'on-ac']) powerMonitor.on(ev, setPaused);
  powerMonitor.on('lock-screen', () => { locked = true; setPaused(); });
  powerMonitor.on('unlock-screen', () => { locked = false; setPaused(); });
  setPaused();
  if (state.active) { setTimer(); startWalls().catch(() => {}).finally(refreshUi); }
  if (!process.argv.includes('--hidden') || !state.active) showMain();
});
