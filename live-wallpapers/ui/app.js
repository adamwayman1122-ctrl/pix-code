{
const $ = (id) => document.getElementById(id);
const api = window.native; // missing when the page is opened in a browser: then it is a preview only
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let s = { id: 'sunset', hue: 0, speed: 1, fps: 30, clock: false, rotate: 0, battery: true, autostart: false, active: false, favs: [], media: [] };
let cat = 'all', cards = [], builtFor = '', shownMedia = '', time = 61, last = 0, busy = false;

const engine = new Engine($('big')), thumbs = new Engine(document.createElement('canvas'));
const items = () => [...s.media, ...SCENES];
const current = () => items().find((i) => i.id === s.id) || SCENES[0];
const isOwn = (i) => !!i.kind;

async function set(patch) {
  s = { ...s, ...patch }; render();
  if (api) { try { s = await api.set(patch); } catch (e) { say(clean(e)); s = await api.get(); } render(); }
}
function say(text) { $('msg').textContent = text; }
function clean(e) { return String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }

function mediaEl(m) {
  const el = document.createElement(m.kind === 'video' ? 'video' : 'img');
  if (m.kind === 'video') Object.assign(el, { muted: true, loop: true, autoplay: !calm, playsInline: true }); else el.alt = '';
  el.src = m.url; return el;
}
const seen = new IntersectionObserver((es) => es.forEach((e) => { e.target.visible = e.isIntersecting; }), { rootMargin: '80px' });

function buildGrid() {
  const list = items().filter((i) => cat === 'all' || (cat === 'fav' ? s.favs.includes(i.id) : cat === 'mine' ? isOwn(i) : i.cat === cat));
  const key = cat + list.map((i) => i.id).join(); if (key === builtFor) return; builtFor = key;
  seen.disconnect(); cards = [];
  $('grid').replaceChildren(...list.map((i) => {
    const card = document.createElement('div'), b = document.createElement('button'), label = document.createElement('span');
    card.className = 'card'; card.item = i; label.textContent = i.name; b.onclick = () => { say(''); set({ id: i.id }); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); };
    if (isOwn(i)) b.append(mediaEl(i));
    else { card.cv = document.createElement('canvas'); card.cv.width = 320; card.cv.height = 200; card.ctx = card.cv.getContext('2d'); b.append(card.cv); }
    b.append(label); card.append(b);
    if (isOwn(i)) {
      const d = document.createElement('button'); d.className = 'del'; d.setAttribute('aria-label', 'הסרת ' + i.name);
      d.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      d.onclick = async () => { if (api) s = await api.removeMedia(i.id); else { URL.revokeObjectURL(i.url); s.media = s.media.filter((m) => m !== i); s.favs = s.favs.filter((f) => f !== i.id); if (s.id === i.id) s.id = 'sunset'; } render(); };
      card.append(d);
    }
    cards.push(card); seen.observe(card); return card;
  }));
  if (!list.length) { const p = document.createElement('p'); p.textContent = cat === 'fav' ? 'עדיין אין מועדפים. לוחצים על הלב ליד שם הרקע כדי לשמור אותו כאן.' : 'עדיין אין תמונות משלך. לוחצים על "הוספת תמונה או סרטון".'; $('grid').append(p); }
}
function render() {
  const c = current(), own = isOwn(c);
  $('name').textContent = c.name; $('fav').setAttribute('aria-pressed', s.favs.includes(c.id));
  $('big').hidden = own;
  const key = own ? c.id : ''; if (key !== shownMedia) { shownMedia = key; $('bigmedia').replaceChildren(...(own ? [mediaEl(c)] : [])); }
  $('bigmedia').style.filter = s.hue ? `hue-rotate(${s.hue * 360}deg)` : '';
  const v = $('bigmedia').querySelector('video'); if (v) v.playbackRate = s.speed;
  for (const k of ['hue', 'speed', 'rotate', 'fps']) if (document.activeElement !== $(k)) $(k).value = s[k];
  for (const k of ['clock', 'autostart', 'battery']) $(k).checked = s[k];
  $('live').textContent = s.active ? 'כיבוי הרקע החי' : 'הפעלה כרקע חי';
  $('status').textContent = !api ? 'תצוגה בדפדפן. כדי לשים את הרקע על המחשב צריך את התוכנה המותקנת.' : s.active ? (s.paused ? 'הרקע החי בהשהיה כי המחשב על סוללה' : 'הרקע החי פועל על המחשב') : 'בוחרים רקע ומפעילים אותו על המחשב';
  $('live').disabled = busy; $('desk').disabled = busy || c.kind === 'video'; $('lock').disabled = busy || c.kind === 'video' || (api && api.platform !== 'win32');
  buildGrid();
  for (const x of cards) x.classList.toggle('on', x.item.id === c.id);
  for (const b of $('cats').querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', b.dataset.c === cat);
}

$('cats').append(...[...CATS, ['fav', 'מועדפים'], ['mine', 'שלי']].map(([id, name]) => {
  const b = document.createElement('button'); b.dataset.c = id; b.textContent = name; b.onclick = () => { cat = id; render(); }; return b;
}));
const add = document.createElement('button'); add.id = 'add'; add.textContent = 'הוספת תמונה או סרטון'; $('cats').append(add);
add.onclick = async () => { if (!api) return $('file').click(); try { s = await api.addMedia(); } catch (e) { say(clean(e)); } render(); };
$('file').onchange = (e) => {
  for (const f of e.target.files) { const m = { id: 'm' + Math.random().toString(36).slice(2), name: f.name.replace(/\.\w+$/, ''), kind: f.type.startsWith('video') ? 'video' : 'image', url: URL.createObjectURL(f) }; s.media.push(m); s.id = m.id; }
  e.target.value = ''; render();
};

for (const k of ['hue', 'speed']) {
  $(k).oninput = () => { s[k] = +$(k).value; $('bigmedia').style.filter = s.hue ? `hue-rotate(${s.hue * 360}deg)` : ''; };
  $(k).onchange = () => set({ [k]: +$(k).value });
}
for (const k of ['rotate', 'fps']) $(k).onchange = () => set({ [k]: +$(k).value });
for (const k of ['clock', 'autostart', 'battery']) $(k).onchange = () => set({ [k]: $(k).checked });
$('fav').onclick = () => { const id = current().id; set({ favs: s.favs.includes(id) ? s.favs.filter((f) => f !== id) : [...s.favs, id] }); };
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen()).catch(() => say('המסך המלא לא זמין כאן'));
$('stage').ondblclick = () => $('full').click();

const needApp = () => say('זה עובד רק בתוכנה המותקנת על המחשב. כאן אפשר לראות את הרקע במסך מלא.');
async function work(text, fn) { busy = true; say(text); render(); try { say((await fn()) || ''); } catch (e) { say(clean(e)); } busy = false; render(); }
$('live').onclick = () => { if (!api) return needApp(); const on = !s.active;
  work(on ? 'מפעיל…' : 'מכבה…', async () => { try { s = await api.set({ active: on }); } catch (e) { s = await api.get(); throw e; } return on ? 'הרקע החי פועל. אפשר לסגור את החלון והוא ימשיך.' : ''; }); };
function still(target, done) {
  if (!api) return needApp();
  work('מכין תמונה…', async () => {
    let url; const c = current();
    if (!isOwn(c)) { const k = Math.min(1, 3840 / (screen.width * devicePixelRatio)) * devicePixelRatio;
      engine.draw(c.id, Math.round(screen.width * k), Math.round(screen.height * k), time, s.hue); url = $('big').toDataURL('image/png'); }
    await api.picture(target, url); s = await api.get(); return done;
  });
}
$('desk').onclick = () => still('desktop', 'התמונה הוגדרה כרקע של שולחן העבודה.');
$('lock').onclick = () => still('lock', 'התמונה הוגדרה במסך הנעילה.');

// The stage runs at up to 30 frames a second; thumbnails take turns so the page stays light.
let turn = 0, broken = new Set();
function thumb(x) { if (broken.has(x.item.id)) return; try { thumbs.draw(x.item.id, 320, 200, time + 7, 0); x.ctx.drawImage(thumbs.canvas, 0, 0); x.done = true; } catch (e) { broken.add(x.item.id); console.error(e); } }
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < 30) return;
  time += calm ? 0 : Math.min((now - last) / 1000, .2) * s.speed; last = now;
  const c = current(), r = $('stage').getBoundingClientRect();
  if (!isOwn(c) && r.bottom > 0) { const k = Math.min(devicePixelRatio, 1600 / r.width); engine.draw(c.id, Math.round(r.width * k), Math.round(r.height * k), time, s.hue); }
  const list = cards.filter((x) => x.ctx && x.visible && (!calm || !x.done));
  for (let n = Math.min(4, list.length); n--;) thumb(list[turn++ % list.length]);
}
if (api) { api.onState((n) => { s = n; render(); }); api.get().then((n) => { s = n; render(); }); }
render(); requestAnimationFrame(frame);
}
