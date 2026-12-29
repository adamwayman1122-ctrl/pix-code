const inGame = typeof GetParentResourceName === 'function'
const $ = id => document.getElementById(id)

// בונה אלמנטים עם textContent בלבד, כך שטקסט של שחקנים לא יכול להזריק HTML
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k.startsWith('on')) el[k] = v
    else if (k === 'class') el.className = v
    else if (k === 'value' || k === 'checked' || k === 'disabled') el[k] = v
    else el.setAttribute(k, v)
  }
  el.append(...kids.flat().filter(k => k != null && k !== false))
  return el
}

const post = async (event, data = {}) => {
  if (!inGame) return window.demoPost(event, data)
  try {
    const r = await fetch(`https://${GetParentResourceName()}/${event}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    return await r.json()
  } catch { return { err: 'שגיאת תקשורת' } }
}

const STATUS = { none: 'אין תעודה', pending: 'ממתין למשגיח', approved: 'בתוקף', rejected: 'הבקשה נדחתה', revoked: 'בוטלה', expired: 'פג תוקף' }
const date = t => t ? new Date(t * 1000).toLocaleDateString('he-IL') : ''
const money = n => '$' + Number(n || 0).toLocaleString('en-US')
const list = x => Array.isArray(x) ? x : [] // טבלה ריקה בלואה יכולה להגיע כאובייקט

let S = null, C = null, view = null, id = null, tab = null, working = false

function toast(text, kind = 'info') {
  const el = h('div', { class: `toast ${kind}` }, text)
  $('toasts').append(el)
  setTimeout(() => el.remove(), 5500)
}

async function act(name, data = {}) {
  if (working) return
  working = true
  const r = await post('action', { name, data })
  working = false
  if (r.err) { toast(r.err, 'error'); return }
  if (r.msg) toast(r.msg, 'success')
  if (r.close || $('panel').hidden) return
  const fresh = await post('action', { name: 'state' })
  if (fresh.ok) { S = fresh; render() }
}
function closePanel() { $('panel').hidden = true; $('panel').replaceChildren(); post('close') }

const btn = (text, onclick, cls = '', extra = {}) => h('button', { type: 'button', class: cls, onclick, ...extra }, text)
const level = l => C.levels[l]?.label || ''
const tag = r => h('span', { class: `tag ${r.status}` }, r.status === 'approved' ? level(r.level) : STATUS[r.status])
const empty = text => h('p', { class: 'muted' }, text)

// כפתור שפותח שדה טקסט ושולח
function ask(label, placeholder, send, max = 200, cls = 'main') {
  const input = h('textarea', { placeholder, maxlength: max, 'aria-label': placeholder })
  return h('div', { class: 'content', style: 'padding:0;gap:8px' }, input, h('div', { class: 'actions' }, btn(label, () => send(input.value), cls)))
}

// ===== תעודה =====
function certCard(r) {
  const has = r.status === 'approved'
  return h('div', { class: `cert ${has ? '' : 'none'}` },
    h('h3', {}, r.label),
    h('h2', {}, has ? level(r.level) : r.valid ? 'התעודה בחידוש' : STATUS[r.status]),
    has && h('dl', {},
      h('div', {}, h('dt', {}, 'מספר'), h('dd', {}, String(r.certNo))),
      h('div', {}, h('dt', {}, 'משגיח'), h('dd', {}, r.inspector)),
      h('div', {}, h('dt', {}, 'בתוקף עד'), h('dd', {}, date(r.expiresAt)))),
    r.notes && h('p', { class: 'muted' }, r.notes))
}

function certificateView() {
  const r = list(S.restaurants).find(x => x.id === id)
  const out = [certCard(r)]
  if (S.duty && r.status === 'pending') out.push(inspectForm(r))
  else if (S.duty && r.status === 'approved') out.push(h('h2', {}, 'ביטול תעודה'), ask('בטל תעודה', 'סיבת הביטול', reason => act('revoke', { id, reason }), 200, 'bad'))
  else if (!S.duty) out.push(h('h2', {}, 'ראית משהו לא כשר?'), ask('שלח דיווח בעילום שם', 'מה ראית?', text => act('report', { id, text })))
  return out
}

function inspectForm(r) {
  const checks = {}
  const notes = h('input', { placeholder: 'הערות (לא חובה)', maxlength: 200, 'aria-label': 'הערות' })
  const approve = btn('אשר', () => act('inspect', { id, checks, notes: notes.value, approve: true }), 'main')
  const update = () => {
    const critical = C.checklist.every(c => !c.critical || checks[c.id])
    const all = C.checklist.every(c => checks[c.id])
    approve.disabled = !critical
    approve.textContent = !critical ? 'חסר סעיף חובה' : `תן תעודת "${level(r.level === 'mehadrin' && all ? 'mehadrin' : 'kosher')}"`
  }
  update()
  return h('div', {}, h('h2', {}, `בדיקה: ביקשו "${level(r.level)}"`),
    C.checklist.map(c => h('label', { class: 'check' },
      h('input', { type: 'checkbox', onchange: e => { checks[c.id] = e.target.checked; update() } }), c.label, c.critical && h('em', {}, 'חובה'))),
    notes, h('div', { class: 'actions', style: 'margin-top:12px' }, approve, btn('דחה בקשה', () => act('inspect', { id, checks, notes: notes.value, approve: false }), 'bad')))
}

// ===== משרד =====
const officeTabs = {
  kashrut: ['כשרות למסעדה', () => [
    h('h2', {}, 'תעודות כשרות'),
    empty(`כשר: ${price(C.levels.kosher.fee)}. למהדרין: ${price(C.levels.mehadrin.fee)}, וכל סעיפי הבדיקה חייבים לעבור.`),
    h('div', {}, list(S.restaurants).map(r => h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('strong', {}, r.label), r.notes && h('p', { class: 'muted' }, r.notes)), tag(r),
      r.canRequest && r.status !== 'pending' && h('div', { class: 'actions' },
        btn('בקש כשר', () => act('request', { id: r.id, level: 'kosher' })), btn('בקש למהדרין', () => act('request', { id: r.id, level: 'mehadrin' }))))))
  ]],
  ask: ['שאל את הרב', () => [
    h('h2', {}, 'שאל את הרב'), ask('שלח שאלה', 'מה השאלה?', text => act('ask', { text }), 300),
    h('div', {}, list(S.myQuestions).slice().reverse().map(q => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('strong', {}, q.text),
      h('p', { class: 'muted' }, q.answer ? `${q.rabbi}: ${q.answer}` : 'ממתין לתשובה')))))
  ]],
  family: ['נישואין', () => [
    h('h2', {}, 'מצב משפחתי'),
    h('p', {}, S.spouse ? `נשוי/אה ל${S.spouse} מתאריך ${date(S.marriedAt)}` : 'לא נשוי/אה'),
    empty(`לחתונה או גט מגיעים שני בני הזוג לבית הכנסת עם רב במשמרת. אגרת נישואין: ${price(C.weddingFee)}. אגרת גט: ${price(C.divorceFee)}.`)
  ]]
}
const price = n => S.money ? money(n) : 'חינם'

// ===== צוות =====
const staffTabs = {
  pending: ['בקשות', () => {
    const p = list(S.restaurants).filter(r => r.status === 'pending')
    return [h('h2', {}, 'מסעדות שמחכות לבדיקה'), p.length ? h('div', {}, p.map(r => h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('strong', {}, r.label), h('p', { class: 'muted' }, `ביקש/ה: ${r.requestedBy}`)), h('span', { class: 'tag' }, level(r.level)))),
    empty('סעו למסעדה ולחצו E בכניסה כדי להתחיל בבדיקה.')) : empty('אין בקשות כרגע.')]
  }, () => list(S.restaurants).filter(r => r.status === 'pending').length],
  certs: ['תעודות', () => {
    const reason = h('input', { placeholder: 'סיבת ביטול', maxlength: 200, 'aria-label': 'סיבת ביטול' })
    return [h('h2', {}, 'כל המסעדות'), S.chief && reason, h('div', {}, list(S.restaurants).map(r => h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('strong', {}, r.label), h('p', { class: 'muted' }, r.status === 'approved' ? `מס' ${r.certNo}, ${r.inspector}, עד ${date(r.expiresAt)}` : r.notes || '')),
      tag(r), S.chief && r.status === 'approved' && btn('בטל', () => act('revoke', { id: r.id, reason: reason.value }), 'bad'))))]
  }],
  reports: ['דיווחים', () => [h('h2', {}, 'דיווחים מהציבור'), list(S.reports).length ? h('div', {}, list(S.reports).map(r => h('div', { class: 'row' },
    h('div', { class: 'grow' }, h('strong', {}, r.label), h('p', {}, r.text), h('p', { class: 'muted' }, date(r.at))), btn('סגור דיווח', () => act('closeReport', { id: r.id }))))) : empty('אין דיווחים פתוחים.')],
  () => list(S.reports).length],
  questions: ['שאלות', () => [h('h2', {}, 'שאלות לרב'), list(S.questions).length ? list(S.questions).map(q => h('div', { class: 'row' }, h('div', { class: 'grow' },
    h('p', { class: 'muted' }, q.name), h('strong', {}, q.text), ask('שלח תשובה', 'התשובה', text => act('answer', { id: q.id, text }), 500)))) : empty('אין שאלות פתוחות.')],
  () => list(S.questions).length],
  couple: ['חתונה וגט', () => {
    const a = h('input', { type: 'number', min: 1 }), b = h('input', { type: 'number', min: 1 })
    const send = kind => act('couple', { kind, a: Number(a.value), b: Number(b.value) })
    return [h('h2', {}, 'עריכת חתונה או גט'), empty(`כולם צריכים להיות בבית הכנסת. שני הצדדים יקבלו בקשת הסכמה. נשואים רשומים: ${S.marriages}.`),
      h('label', {}, 'מספר שחקן ראשון (משלם את האגרה)', a), h('label', {}, 'מספר שחקן שני', b),
      h('div', { class: 'actions' }, btn('ערוך חתונה', () => send('wedding'), 'main'), btn('סדר גט', () => send('divorce'), 'bad'))]
  }],
  chief: ['רב ראשי', () => {
    const amount = h('input', { type: 'number', min: 1, 'aria-label': 'סכום למשיכה', placeholder: 'סכום למשיכה' })
    return [S.money && h('h2', {}, `בקופה: ${money(S.treasury)}`), S.money && amount, S.money && h('div', { class: 'actions' }, btn('משוך מהקופה', () => act('withdraw', { amount: Number(amount.value) }), 'main')),
      h('h2', {}, 'מצב שבת'), h('div', { class: 'actions' }, [['auto', 'אוטומטי'], ['on', 'שבת עכשיו'], ['off', 'חול']].map(([m, t]) => btn(t, () => act('shabbat', { mode: m }), S.shabbatMode === m ? 'main' : ''))),
      h('h2', {}, 'יומן'), h('div', {}, list(S.log).map(l => h('div', { class: 'row' }, h('span', { class: 'grow' }, l.text), h('span', { class: 'muted' }, date(l.at)))))]
  }]
}

// ===== בית כנסת =====
function synagogueView() {
  const amount = h('input', { type: 'number', min: 1, placeholder: 'סכום', 'aria-label': 'סכום לצדקה' })
  return [
    h('h2', {}, 'קח כיפה'),
    h('div', { class: 'kippot' }, C.kippot.map(k => btn([h('i', { style: `background:${k.color}` }), k.label], () => act('kippah', { id: k.id }), '', { 'aria-pressed': S.kippah === k.id }))),
    S.kippah && h('div', { class: 'actions' }, btn('החזר כיפה', () => act('kippah'))),
    h('h2', {}, 'תפילה'), empty(`למניין צריך ${C.minyan} מתפללים. מי שמגיע באמצע מצטרף לתפילה.`),
    h('div', { class: 'actions' }, btn('התחל להתפלל', () => act('pray'), 'main'), btn('הנח תפילין', () => act('tefillin'), '', { disabled: S.shabbat })),
    S.money && h('h2', {}, 'קופת צדקה'),
    S.money && h('div', { class: 'row', style: 'padding:0' }, h('div', { class: 'grow' }, amount), btn('תרום', () => act('donate', { amount: Number(amount.value) })))
  ]
}

const TITLES = { office: 'משרד הרבנות', staff: 'טאבלט רבנות', synagogue: 'בית הכנסת', certificate: 'תעודת כשרות' }

function render() {
  const tabs = view === 'office' ? officeTabs : view === 'staff' && S.duty ? staffTabs : null
  const names = tabs && Object.keys(tabs).filter(k => k !== 'chief' || S.chief)
  if (names && !names.includes(tab)) tab = names[0]
  const content = tabs ? tabs[tab][1]() : view === 'staff' ? [h('h2', {}, `שלום ${S.name}`), empty('כדי לטפל בבקשות צריך להיכנס למשמרת.'), h('div', { class: 'actions' }, btn('כניסה למשמרת', () => act('duty'), 'main'))]
    : view === 'synagogue' ? synagogueView() : certificateView()
  const old = $('panel').querySelector('.content')?.scrollTop || 0
  $('panel').className = tabs ? '' : 'small'
  $('panel').replaceChildren(
    h('header', { class: 'top' }, h('h1', {}, TITLES[view]), tabs && h('small', {}, S.name),
      h('div', { class: 'end' }, view === 'staff' && S.duty && btn('סיום משמרת', () => act('duty')), btn('סגור', closePanel))),
    h('div', { class: `body ${tabs ? '' : 'single'}` },
      tabs && h('nav', {}, names.map(k => { const n = tabs[k][2]?.(); return btn([tabs[k][0], n ? h('b', {}, String(n)) : null].filter(Boolean), () => { tab = k; render(); $('panel').querySelector('.content').scrollTop = 0 }, '', { 'aria-current': tab === k }) })),
      h('div', { class: 'content' }, S.shabbat && h('p', { class: 'notice' }, 'שבת שלום. אין תשלומים, בדיקות וחתונות עד מוצאי שבת.'), content)))
  $('panel').querySelector('.content').scrollTop = old
  $('panel').hidden = false
}

function showConsent(c) {
  const send = accept => { act('consent', { id: c.id, accept }); if (accept) $('consent').querySelectorAll('button').forEach(b => b.disabled = true) }
  $('consent').replaceChildren(h('section', { role: 'dialog', 'aria-modal': 'true' },
    h('h2', {}, c.kind === 'wedding' ? `להתחתן עם ${c.partner}?` : `להתגרש מ${c.partner}?`),
    h('p', {}, `הרב ${c.rabbi} ירשום את זה ברבנות אם שניכם תסכימו.`), c.fee > 0 && h('p', {}, `אגרה שתרד מהחשבון שלך: ${money(c.fee)}`),
    h('div', { class: 'actions' }, btn('מסכים/ה', () => send(true), 'main'), btn('לא', () => send(false), 'bad'))))
  $('consent').dataset.id = c.id
  $('consent').hidden = false
}

let bannerTimer, progressTimer
const handlers = {
  open(m) { S = m.state; C = m.config; C.checklist = list(C.checklist); view = m.view; id = m.id; tab = null; render() },
  close() { $('panel').hidden = true },
  toast(m) { toast(m.text, m.kind) },
  prompt(m) { $('prompt').hidden = !m.text; $('prompt').lastElementChild.textContent = m.text },
  consent(m) { showConsent(m.consent) },
  consentClosed(m) { if ($('consent').dataset.id === String(m.id)) $('consent').hidden = true },
  banner(m) {
    $('banner').replaceChildren(h('h1', {}, m.title), h('p', {}, m.text)); $('banner').hidden = false
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { $('banner').hidden = true }, 8000)
  },
  progress(m) {
    const bar = $('progress').querySelector('i')
    $('progress').firstElementChild.textContent = m.title; $('progress').hidden = false
    bar.style.transition = 'none'; bar.style.width = '0'; bar.offsetWidth
    bar.style.transition = `width ${m.seconds}s linear`; bar.style.width = '100%'
    clearTimeout(progressTimer); progressTimer = setTimeout(() => { $('progress').hidden = true }, m.seconds * 1000)
  }
}
addEventListener('message', e => handlers[e.data?.type]?.(e.data))
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('panel').hidden && $('consent').hidden) closePanel() })
