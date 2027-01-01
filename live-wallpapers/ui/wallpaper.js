const gl = document.getElementById('gl'), media = document.getElementById('media'), clock = document.getElementById('clock');
const engine = new Engine(gl);
let s = null, t = 60 + Math.random() * 60, last = 0, shown = '';

function update(next) {
  s = next;
  const own = s.media.find((m) => m.id === s.id);
  gl.hidden = !!own; document.body.classList.toggle('paused', s.paused);
  if (shown !== s.id) {
    shown = s.id; media.replaceChildren();
    if (own) {
      const el = document.createElement(own.kind === 'video' ? 'video' : 'img');
      if (own.kind === 'video') Object.assign(el, { muted: true, loop: true, autoplay: true });
      el.src = own.url; media.append(el);
    }
  }
  media.style.filter = s.hue ? `hue-rotate(${s.hue * 360}deg)` : '';
  const v = media.querySelector('video');
  if (v) { v.playbackRate = s.speed; if (s.paused) v.pause(); else v.play().catch(() => {}); }
  clock.hidden = !s.clock; tick();
}
function tick() {
  if (!s || !s.clock) return;
  const d = new Date(), day = document.createElement('small');
  day.textContent = d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
  clock.replaceChildren(d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }), day);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!s || s.paused || gl.hidden || now - last < 1000 / s.fps - 3) return;
  t += Math.min((now - last) / 1000, 0.2) * s.speed; last = now;
  const k = Math.min(devicePixelRatio, 1920 / innerWidth); // full HD is plenty and keeps the GPU cool
  engine.draw(s.id, Math.round(innerWidth * k), Math.round(innerHeight * k), t, s.hue);
}
setInterval(tick, 1000);
native.onState(update); native.get().then(update); requestAnimationFrame(frame);
