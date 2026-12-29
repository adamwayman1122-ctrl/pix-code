const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'pix_falafel'
const $ = s => document.querySelector(s)
const el = { panel: $('#panel'), prompt: $('#prompt'), work: $('#work'), toasts: $('#toasts') }
let menu = null, mode = null, mine = [], state = null, picked = null, sending = false
let dish = { base: 'pita', extras: [], sides: [] }

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const find = (list, id) => list.find(x => x.id === id)
const list = v => Array.isArray(v) ? v : Object.values(v || {}) // Lua sends an empty table as {}
const post = (name, body = {}) => fetch(`https://${RES}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({}))
const price = n => n ? `${n}$` : ''

function dishPrice(d) {
  return find(menu.bases, d.base).price + d.extras.reduce((s, id) => s + find(menu.extras, id).price, 0) + d.sides.reduce((s, id) => s + find(menu.sides, id).price, 0)
}
function lines(d, withPrice) {
  return [find(menu.bases, d.base), ...menu.extras.filter(e => d.extras.includes(e.id)), ...menu.sides.filter(s => d.sides.includes(s.id))]
    .map(x => `<li><span>${esc(x.label)}</span><span dir="ltr">${withPrice ? price(x.price) : ''}</span></li>`).join('')
}
const option = (group, x, on) => `<button class="opt ${on ? 'on' : ''}" aria-pressed="${on}" data-do="${group}" data-id="${x.id}"><span>${esc(x.label)}</span><small dir="ltr">${mode === 'order' && x.price ? '+' + price(x.price) : ''}</small></button>`

function choices() {
  return `<section><h2>איזו מנה?</h2><div class="bases">${menu.bases.map(b => `<button class="opt ${dish.base === b.id ? 'on' : ''}" aria-pressed="${dish.base === b.id}" data-do="base" data-id="${b.id}">
      ${mode === 'order' ? renderFood(b.id, ['salad', 'tahini'], [], b.balls) : ''}<span class="row"><span>${esc(b.label)}</span><small dir="ltr">${mode === 'order' ? price(b.price) : ''}</small></span></button>`).join('')}</div></section>
    <section><h2>מה בפנים?</h2><div class="grid">${menu.extras.map(x => option('extras', x, dish.extras.includes(x.id))).join('')}</div></section>
    <section><h2>ליד המנה</h2><div class="grid">${menu.sides.map(x => option('sides', x, dish.sides.includes(x.id))).join('')}</div></section>`
}
const picture = () => `<div class="dish">${renderFood(dish.base, dish.extras, dish.sides, find(menu.bases, dish.base).balls)}</div>`

function render() {
  if (!mode || !menu) return
  const scroll = $('.choices')?.scrollTop || 0
  const head = title => `<header><h1>${title}</h1><button class="close" data-do="close">סגירה (Esc)</button></header>`
  el.panel.className = mode === 'build' ? 'assembly' : ''
  if (mode === 'order') {
    const open = mine.length ? `<section><h2>ההזמנות שלך</h2><div class="mine">${mine.map(o => `<div><span class="num">${o.number}</span><span>${o.status === 'ready' ? 'מוכנה לאיסוף' : 'בהכנה'}</span>${o.status === 'waiting' ? `<button data-do="cancel" data-id="${o.number}">ביטול</button>` : ''}</div>`).join('')}</div></section>` : ''
    el.panel.innerHTML = head(esc(menu.name)) + `<div class="choices">${open}${choices()}</div>
      <aside class="ticket">${picture()}<h2>ההזמנה שלך</h2><ul>${lines(dish, true)}</ul>
      <div class="total"><span>סך הכול</span><span class="num" dir="ltr">${dishPrice(dish)}$</span></div>
      <div class="pay"><button class="go" data-do="pay" data-id="cash">לשלם במזומן</button><button class="go alt" data-do="pay" data-id="bank">לשלם באשראי</button></div></aside>`
  } else {
    const waiting = list(state.orders).filter(o => o.status === 'waiting')
    const order = waiting.find(o => o.number === picked)
    el.panel.innerHTML = head('הרכבת מנה') + `<div class="choices">
      <div class="rail">${waiting.length ? waiting.map(o => `<button class="slip ${o.number === picked ? 'on' : ''}" data-do="ticket" data-id="${o.number}"><span class="num">${o.number}</span>${esc(find(menu.bases, o.base).label)}</button>`).join('') : '<p>אין כרגע הזמנות שמחכות.</p>'}</div>
      <div class="stock"><span>על המגש:</span><span><span class="num">${state.stock.balls}</span> כדורי פלאפל</span><span><span class="num">${state.stock.chips}</span> מנות צ׳יפס</span></div>
      ${choices()}</div>
      <aside class="ticket">${picture()}${order ? `<h2>הזמנה ${order.number}</h2><ul>${lines({ base: order.base, extras: list(order.extras), sides: list(order.sides) })}</ul>` : '<p>בוחרים הזמנה מהפתקים למעלה כדי לראות מה הלקוח ביקש.</p>'}
      <div class="note"><button class="go" style="width:100%" data-do="serve" ${order ? '' : 'disabled'}>להגיש ללקוח</button></div></aside>`
  }
  $('.choices').scrollTop = scroll
}

function open(next) {
  mode = next
  sending = false
  dish = next === 'order'
    ? { base: 'pita', extras: menu.extras.filter(e => e.default).map(e => e.id), sides: [] }
    : { base: 'pita', extras: [], sides: [] }
  el.panel.hidden = false
  render()
}
function close(tell) {
  if (!mode) return
  mode = null
  el.panel.hidden = true
  el.panel.innerHTML = ''
  if (tell) post('close')
}

async function send(name, body) {
  if (sending) return {}
  sending = true
  const r = await post(name, body)
  sending = false
  return r || {}
}

el.panel.addEventListener('click', async e => {
  const b = e.target.closest('[data-do]')
  if (!b || b.disabled) return
  const { do: what, id } = b.dataset
  if (what === 'close') return close(true)
  if (what === 'base') dish.base = id
  if (what === 'extras' || what === 'sides') dish[what] = dish[what].includes(id) ? dish[what].filter(x => x !== id) : [...dish[what], id]
  if (what === 'ticket') { picked = Number(id); dish = { base: 'pita', extras: [], sides: [] } }
  if (what === 'pay') return void send('order', { ...dish, method: id })
  if (what === 'cancel') return void send('cancel', { number: Number(id) })
  if (what === 'serve') {
    const r = await send('build', { ...dish, number: picked })
    if (!r.ok) return
    picked = null
    dish = { base: 'pita', extras: [], sides: [] }
  }
  render()
})
addEventListener('keydown', e => { if (e.key === 'Escape') close(true) })

function toast(text, kind) {
  const t = document.createElement('div')
  t.className = `toast ${kind}`
  t.textContent = text
  el.toasts.append(t)
  setTimeout(() => t.remove(), 4500)
}
function showWork(html, cls = '') { el.work.className = cls; el.work.innerHTML = html; el.work.hidden = false }
const cancelKey = '<span><b class="key">Backspace</b>ביטול</span>'

const on = {
  toast: d => toast(d.text, d.kind),
  prompt: d => { el.prompt.innerHTML = list(d.keys).map(k => `<div class="hint"><span class="key">${esc(k.key)}</span><span>${esc(k.text)}</span></div>`).join('') },
  order: d => { mine = list(d.mine); open('order') },
  build: d => { state = d.state; picked = list(state.orders).find(o => o.status === 'waiting')?.number ?? null; open('build') },
  mine: d => { const next = list(d.mine); if (JSON.stringify(next) !== JSON.stringify(mine)) { mine = next; render() } },
  state: d => {
    if (JSON.stringify(d.state) === JSON.stringify(state)) return
    state = d.state
    if (!list(state.orders).some(o => o.number === picked && o.status === 'waiting')) picked = null
    render()
  },
  close: () => close(false),
  press: d => showWork(`<h2>${esc(d.text)}</h2><div class="dots">${Array.from({ length: d.total }, (_, i) => `<div class="dot ${i < d.done ? 'on' : ''}"></div>`).join('')}</div><p><span><b class="key">E</b>${d.kind === 'cut' ? 'לחתוך' : 'לגלגל כדור'}</span>${cancelKey}</p>`, d.kind === 'cut' ? 'cut' : ''),
  fry: d => {
    const a = d.from * 100, b = d.to * 100
    showWork(`<h2>${esc(d.text)}</h2><div class="bar"><div class="zone" style="right:${a}%;width:${b - a}%;background:#c8801f"></div><div class="zone" style="right:${b}%;width:${100 - b}%;background:#2d1c12"></div><div class="needle" style="animation:needle ${d.ms}ms linear forwards"></div></div>
      <div class="scale"><span style="right:0">נא</span><span style="right:${a}%">זהוב, להוציא!</span><span style="left:0">שרוף</span></div><p><span><b class="key">E</b>להוציא מהשמן</span>${cancelKey}</p>`)
  },
  progress: d => d.ms ? showWork(`<h2>${esc(d.text)}</h2><div class="bar"><div class="fill" style="animation:fill ${d.ms}ms linear forwards"></div></div>`) : (el.work.hidden = true),
  work: () => { el.work.hidden = true },
}
addEventListener('message', e => { const f = e.data && on[e.data.action]; if (f && (menu || ['toast', 'prompt'].includes(e.data.action))) f(e.data) })

;(async function boot() {
  // retried because the page can load before the client script is ready
  while (!menu) {
    const m = await post('ready')
    if (m && m.bases) menu = m
    else await new Promise(r => setTimeout(r, 500))
  }
})()
