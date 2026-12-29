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
  el.append(...kids.flat(Infinity).filter(k => k != null && k !== false))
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
// כפתור למחיקה: לחיצה ראשונה מבקשת אישור
const confirmBtn = (text, onclick) => {
  const b = btn(text, () => { if (b.dataset.sure) return onclick(); b.dataset.sure = 1; b.textContent = 'בטוח?'; setTimeout(() => { delete b.dataset.sure; b.textContent = text }, 3000) }, 'bad')
  return b
}
const field = (placeholder, props = {}) => h('input', { placeholder, 'aria-label': placeholder, ...props })
const num = (placeholder, props = {}) => field(placeholder, { type: 'number', min: 0, ...props })
const row = (title, sub, ...end) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('strong', {}, title), [].concat(sub).filter(Boolean).map(t => h('p', { class: 'muted' }, t))), end)
const actions = (...kids) => h('div', { class: 'actions' }, kids)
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
    r.warnings && h('span', { class: 'tag pending' }, `אזהרות על פתיחה בשבת: ${r.warnings}`),
    r.notes && h('p', { class: 'muted' }, r.notes))
}

function certificateView() {
  const r = list(S.restaurants).find(x => x.id === id)
  if (!r) return [empty('המסעדה הוסרה.')]
  const out = [certCard(r)]
  if (S.shochet && !r.dairy) out.push(h('h2', {}, 'אספקת בשר'), row(`במלאי: ${r.stock} נתחים`, `יש לך ${S.meat.stamped} נתחים חתומים${S.money ? `, ${money(C.meatPrice)} לנתח` : ''}`, btn('ספק בשר', () => act('sellMeat', { id }), 'main')))
  if (S.duty && r.status === 'pending') out.push(inspectForm(r))
  else if (S.duty && r.status === 'approved') out.push(h('h2', {}, 'ביטול תעודה'), ask('בטל תעודה', 'סיבת הביטול', reason => act('revoke', { id, reason }), 200, 'bad'))
  else if (!S.duty) out.push(h('h2', {}, 'ראית משהו לא כשר?'), ask('שלח דיווח בעילום שם', 'מה ראית?', text => act('report', { id, text })))
  if (S.duty) {
    if (S.shabbat && r.status === 'approved') out.push(h('h2', {}, 'פתוח בשבת?'), actions(btn(r.warnings >= C.warnings ? 'רשום הפרה ובטל תעודה' : 'רשום אזהרה', () => act('violation', { id }), 'bad')))
    if (S.money) {
      const amount = num('סכום'), reason = field('סיבת הקנס', { maxlength: 200 })
      out.push(h('h2', {}, 'קנס'), h('div', { class: 'pair' }, amount, reason), actions(btn('תן קנס', () => act('fine', { id, amount: Number(amount.value), reason: reason.value }), 'bad')))
    }
  }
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
    !r.dairy && empty(r.stock > 0 ? `בשר חתום במלאי: ${r.stock} נתחים.` : 'אין במסעדה בשר חתום. אם השרת דורש זאת, אי אפשר לאשר עד ששוחט יספק.'),
    C.checklist.map(c => h('label', { class: 'check' },
      h('input', { type: 'checkbox', onchange: e => { checks[c.id] = e.target.checked; update() } }), c.label, c.critical && h('em', {}, 'חובה'))),
    notes, h('div', { class: 'actions', style: 'margin-top:12px' }, approve, btn('דחה בקשה', () => act('inspect', { id, checks, notes: notes.value, approve: false }), 'bad')))
}

// ===== משרד =====
const officeTabs = {
  kashrut: ['כשרות למסעדה', () => [
    h('h2', {}, 'תעודות כשרות'),
    empty(`כשר: ${price(C.levels.kosher.fee)}. למהדרין: ${price(C.levels.mehadrin.fee)}, וכל סעיפי הבדיקה חייבים לעבור.`),
    list(S.fines).length > 0 && h('h2', {}, 'קנסות פתוחים'),
    h('div', {}, list(S.fines).map(f => row(`${f.label}: ${money(f.amount)}`, f.reason, btn('שלם', () => act('payFine', { id: f.id }), 'main')))),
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
    S.ketubah ? ketubah(S.ketubah) : h('p', {}, 'לא נשוי/אה'),
    empty(`לחתונה או גט מגיעים שני בני הזוג לבית הכנסת עם רב במשמרת. אגרת נישואין: ${price(C.weddingFee)}. אגרת גט: ${price(C.divorceFee)}.`)
  ]],
  court: ['בית דין', () => {
    const target = num('מספר השחקן שתובעים'), text = h('textarea', { placeholder: 'על מה התביעה?', maxlength: 300, 'aria-label': 'על מה התביעה' }), amount = num('סכום הפיצוי שמבקשים')
    return [h('h2', {}, 'הגשת תביעה'), empty(`אגרה: ${price(C.caseFee)}. השחקן השני צריך להיות מחובר.`), target, S.money && amount, text,
      actions(btn('פתח תיק', () => act('fileCase', { target: Number(target.value), amount: Number(amount.value), text: text.value }), 'main')),
      h('h2', {}, 'התיקים שלי'), list(S.myCases).length ? h('div', {}, list(S.myCases).slice().reverse().map(c => caseRow(c,
        c.canPay && btn(`שלם ${money(c.award)}`, () => act('payCase', { id: c.id }), 'main'), c.canCollect && btn(`קבל ${money(c.award)}`, () => act('collectCase', { id: c.id }), 'main')))) : empty('אין לך תיקים.')]
  }],
  observe: ['בשר וחלב', () => [
    h('h2', {}, 'שמירת כשרות'), empty(`מי ששומר מקבל תזכורת להמתין ${C.meatWait} דקות אחרי בשר לפני שאוכלים חלבי.`),
    S.meatUntil && h('p', { class: 'notice' }, `אתה בשרי עד ${new Date(S.meatUntil * 1000).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`),
    actions(btn(S.observant ? 'כבה תזכורות' : 'אני שומר כשרות', () => act('observant'), S.observant ? '' : 'main'))
  ]]
}
const ketubah = k => h('div', { class: 'cert' }, h('h2', {}, 'כתובה'), h('h3', {}, `${k.a} ו${k.b}`),
  h('p', {}, 'נישאו זה לזה כדת משה וישראל'), h('dl', {}, h('div', {}, h('dt', {}, 'מסדר הקידושין'), h('dd', {}, k.rabbi)), h('div', {}, h('dt', {}, 'תאריך'), h('dd', {}, date(k.at)))))
const caseRow = (c, ...end) => row(`תיק ${c.id}: ${c.plaintiff} נגד ${c.defendant}`, [c.claim, c.amount > 0 && `סכום: ${money(c.amount)}`, c.status === 'open' && 'ממתין לקביעת דיון', c.status === 'scheduled' && `דיון: ${c.when}`,
  c.ruling && `פסק הדין (${c.dayan}): ${c.ruling}`, c.award > 0 && `פיצוי: ${money(c.award)}, ${c.paid ? 'שולם' : 'לא שולם'}`], ...end)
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
  court: ['בית דין', () => [h('h2', {}, 'תיקים פתוחים'), list(S.cases).length ? list(S.cases).map(c => {
    if (c.status === 'open') { const when = field('מתי ואיפה הדיון?', { maxlength: 60 }); return h('div', {}, caseRow(c), when, actions(btn('קבע דיון', () => act('schedule', { id: c.id, when: when.value }), 'main'))) }
    const award = num('פיצוי לתובע (0 = התביעה נדחתה)', { max: c.amount })
    return h('div', {}, caseRow(c), S.money && c.amount > 0 && award, ask('תן פסק דין', 'פסק הדין והנימוק', text => act('rule', { id: c.id, text, award: Number(award.value) }), 300))
  }) : empty('אין תיקים פתוחים.')], () => list(S.cases).length],
  community: ['קהילה', () => {
    const target = num('מספר שחקן'), name = field('שם הנפטר/ת', { maxlength: 40 }), text = field('כיתוב על המצבה', { maxlength: 160 })
    return [h('h2', {}, 'עלייה לתורה'), empty('השחקן צריך להיות בבית הכנסת, עם כיפה.'), target,
      actions(btn('העלה לתורה', () => act('aliyah', { target: Number(target.value) }), 'main'), btn('בר מצווה', () => act('aliyah', { target: Number(target.value), bar: true }))),
      S.holiday?.id === 'rosh' && h('h2', {}, 'ראש השנה'), S.holiday?.id === 'rosh' && actions(btn('תקע בשופר', () => act('shofar'), 'main')),
      h('h2', {}, 'קבורה'), empty('המצבה תוקם במקום שבו אתה עומד בבית העלמין.'), name, text, actions(btn('קיים לוויה', () => act('bury', { name: name.value, text: text.value }), 'main'))]
  }],
  admin: ['ניהול', () => {
    const label = field('שם המסעדה', { maxlength: 40 }), job = field('שם העבודה בשרת (לא חובה)', { maxlength: 40 }), dairy = h('input', { type: 'checkbox' })
    const minyan = num('', { value: S.settings.minyan, 'aria-label': 'מניין' }), offset = num('', { value: S.settings.utcOffset, 'aria-label': 'שעון' })
    const mode = h('select', { 'aria-label': 'חג' }, Object.entries(HOLIDAYS).map(([k, t]) => h('option', { value: k }, t))); mode.value = S.holidayMode
    return [h('h2', {}, 'הזזת מקומות'), empty('עומדים במקום הרצוי ולוחצים. המיקום נשמר מיד לכל השחקנים.'),
      actions(Object.entries(PLACES).map(([key, t]) => btn(t, () => act('movePlace', { key })))),
      h('h2', {}, 'מסעדה חדשה כאן'), label, job, h('label', { class: 'check' }, dairy, 'חלבית (לא צריכה בשר חתום)'),
      actions(btn('הוסף מסעדה', () => act('addRestaurant', { label: label.value, job: job.value, dairy: dairy.checked }), 'main')),
      h('div', {}, list(S.restaurants).map(r => row(r.label, r.dairy ? 'חלבית' : 'בשרית', btn('העבר לכאן', () => act('moveRestaurant', { id: r.id })), confirmBtn('מחק', () => act('removeRestaurant', { id: r.id }))))),
      h('h2', {}, 'הגדרות'), h('label', {}, 'כמה מתפללים למניין', minyan), h('label', {}, 'הפרש שעות מ-UTC (ישראל: 2 בחורף, 3 בקיץ)', offset),
      actions(btn('שמור', () => act('settings', { minyan: Number(minyan.value), utcOffset: Number(offset.value) }), 'main')),
      h('h2', {}, 'חג'), mode, actions(btn('הפעל', () => act('holiday', { mode: mode.value }), 'main'))]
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
    S.hebrew && empty(`היום ${S.hebrew}${S.holiday ? `, ${S.holiday.name}` : ''}`), ...holidayView(),
    h('h2', {}, 'קח כיפה'),
    h('div', { class: 'kippot' }, C.kippot.map(k => btn([h('i', { style: `background:${k.color}` }), k.label], () => act('kippah', { id: k.id }), '', { 'aria-pressed': S.kippah === k.id }))),
    S.kippah && h('div', { class: 'actions' }, btn('החזר כיפה', () => act('kippah'))),
    h('h2', {}, 'תפילה'), empty(`למניין צריך ${S.minyan} מתפללים. מי שמגיע באמצע מצטרף לתפילה.`),
    h('div', { class: 'actions' }, btn('התחל להתפלל', () => act('pray'), 'main'), btn('הנח תפילין', () => act('tefillin'), '', { disabled: S.shabbat }), btn('פתח או סגור דוכן תפילין כאן', () => act('stand'))),
    empty(`דוכן ברחוב: פקודה \u2066/duchan\u2069. יש לך ${S.points} נקודות.${list(S.leaders).length ? ` מובילים: ${S.leaders.map(l => `${l.name} (${l.n})`).join(', ')}` : ''}`),
    S.money && h('h2', {}, 'קופת צדקה'),
    S.money && h('div', { class: 'row', style: 'padding:0' }, h('div', { class: 'grow' }, amount), btn('תרום', () => act('donate', { amount: Number(amount.value) })))
  ]
}

function holidayView() {
  const day = S.holiday
  if (day?.id === 'hanukkah') {
    const lit = S.candleLit ? day.day : 0
    return [h('div', { class: 'menorah', role: 'img', 'aria-label': `חנוכייה, נר ${day.day}` }, [1, 2, 3, 4, 0, 5, 6, 7, 8].map(n => h('i', { class: n === 0 ? 'shamash lit' : n <= lit ? 'lit' : n <= day.day ? 'ready' : '' }))),
      actions(btn(S.candleLit ? 'הדלקת היום' : `הדלק נר ${day.day} של חנוכה`, () => act('candle'), 'main', { disabled: S.candleLit }))]
  }
  if (day?.id === 'purim') { const target = num('מספר השחקן שעומד לידך'); return [h('h2', {}, 'משלוח מנות'), target, actions(btn('תן משלוח מנות', () => act('mishloach', { target: Number(target.value) }), 'main'))] }
  if (day?.id === 'chametz') return [h('h2', {}, 'בדיקת חמץ'), empty(`${C.chametz} פתיתים מפוזרים סביב בית הכנסת.`), actions(btn('התחל לחפש', () => act('chametz'), 'main'))]
  if (day?.id === 'rosh') return [h('p', { class: 'notice' }, 'שנה טובה! חכו לרב שיתקע בשופר.')]
  return []
}
const slaughterView = () => S.shochet ? [
  h('div', { class: 'numbers' }, h('div', {}, h('b', {}, String(S.meat.raw)), 'נתחים לבדיקה'), h('div', {}, h('b', {}, String(S.meat.stamped)), 'נתחים חתומים')),
  actions(btn('שחיטה', () => act('slaughter'), 'main'), btn('בדוק והחתם', () => act('stamp'), '', { disabled: S.meat.raw < 1 })),
  empty('בשר חתום מוכרים בכניסה למסעדות הבשריות.')] : [empty('המקום מיועד לשוחטים מוסמכים.')]
const graveCard = g => h('div', { class: 'cert stone' }, h('p', {}, 'פ"נ'), h('h2', {}, g.name), g.text && h('p', {}, g.text), h('p', { class: 'muted' }, date(g.at)), h('p', {}, 'תנצב"ה'), g.kaddish > 0 && h('p', { class: 'muted' }, `נאמרו ${g.kaddish} קדישים`))
const graveView = () => {
  const g = list(S.graves).find(x => x.id === id)
  return g ? [graveCard(g), actions(btn('אמור קדיש', () => act('kaddish', { id }), 'main'), S.chief && S.duty && confirmBtn('פנה מצבה', () => act('removeGrave', { id })))] : [empty('המצבה פונתה.')]
}
const cemeteryView = () => [h('h2', {}, 'הטמונים כאן'), list(S.graves).length ? h('div', {}, S.graves.map(g => row(g.name, [g.text, date(g.at)]))) : empty('אין עדיין מצבות. את הלוויה מקיים רב במשמרת, מהטאבלט.')]

const BOARD = new URL('img/board.png', document.currentScript?.src || location.href).href
function nanachView() {
  const b = S.breslov, songs = list(C.songs)
  const player = (on, title) => b[on] && [h('h2', {}, title), h('div', { class: 'songs' }, songs.map((s, i) => btn(s.label, () => act('music', { on, song: i + 1 }), '', { 'aria-pressed': b[on].song === i + 1 }))),
    b[on].song && actions(btn('עצור מוזיקה', () => act('music', { on }), 'bad'))]
  const target = num('מספר השחקן שעומד לידך')
  return [
    h('img', { src: BOARD, alt: 'נ נח נחמ נחמן מאומן', class: 'board' }),
    b.atCenter && h('h2', {}, 'רכב נ נח'), b.atCenter && actions(b.hasVan ? btn('החזר את הרכב', () => act('van')) : list(C.vans).map((v, i) => btn(`קח ${v.label}`, () => act('van', { model: i + 1 }), 'main'))),
    player('van', 'שירים ברכב'), player('speaker', 'שירים ברמקול'),
    actions(btn(b.speaker ? 'אסוף את הרמקול' : 'שים רמקול כאן', () => act('speaker'), b.speaker || b.van ? '' : 'main'), btn('השתק או החזר שירים אצלי', async () => toast((await post('mute')).msg)),
      S.duty && b.music && btn('כבה מוזיקה שמפריעה כאן', () => act('silence'), 'bad')),
    h('h2', {}, 'ריקודים'), empty(b.music ? 'ככל שיותר רוקדים יחד, מקבלים יותר חיים.' : 'צריך מוזיקה פועלת בקרבת מקום.'),
    actions(btn('לרקוד', () => act('dance'), 'main', { disabled: !b.music }), btn('לרקוד על גג הרכב', () => act('dance', { roof: true }), '', { disabled: !b.music })),
    h('h2', {}, 'הפצה והתבודדות'), h('div', { class: 'row', style: 'padding:0' }, h('div', { class: 'grow' }, target), btn('תן ספר', () => act('book', { target: Number(target.value) }))),
    actions(btn('התבודדות', () => act('alone')))
  ]
}

const PLACES = { breslov: 'מרכז ברסלב', office: 'משרד הרבנות', synagogue: 'בית הכנסת', mikveh: 'מקווה', slaughter: 'בית המטבחיים', cemetery: 'בית העלמין' }
const HOLIDAYS = { auto: 'אוטומטי לפי הלוח העברי', none: 'בלי חגים', rosh: 'ראש השנה', kippur: 'יום כיפור', sukkot: 'סוכות', simchat: 'שמחת תורה', hanukkah: 'חנוכה', purim: 'פורים', chametz: 'ערב פסח', pesach: 'פסח', shavuot: 'שבועות' }
const VIEWS = { nanach: nanachView, synagogue: () => synagogueView(), certificate: () => certificateView(), slaughter: slaughterView, grave: graveView, cemetery: cemeteryView }
const TITLES = { nanach: 'נ נח נחמ נחמן מאומן', slaughter: 'בית המטבחיים', grave: 'מצבה', cemetery: 'בית העלמין', office: 'משרד הרבנות', staff: 'טאבלט רבנות', synagogue: 'בית הכנסת', certificate: 'תעודת כשרות' }

function render() {
  const tabs = view === 'office' ? officeTabs : view === 'staff' && S.duty ? staffTabs : null
  const names = tabs && Object.keys(tabs).filter(k => (view !== 'staff' || !['chief', 'admin'].includes(k) || S.chief) && (view !== 'staff' || k !== 'court' || S.dayan))
  if (names && !names.includes(tab)) tab = names[0]
  const content = tabs ? tabs[tab][1]() : view === 'staff' ? [h('h2', {}, `שלום ${S.name}`), empty('כדי לטפל בבקשות צריך להיכנס למשמרת.'), h('div', { class: 'actions' }, btn('כניסה למשמרת', () => act('duty'), 'main'))]
    : VIEWS[view]()
  const old = $('panel').querySelector('.content')?.scrollTop || 0
  $('panel').className = tabs ? '' : 'small'
  $('panel').replaceChildren(
    h('header', { class: 'top' }, h('h1', {}, TITLES[view]), tabs && h('small', {}, S.name),
      h('div', { class: 'end' }, view === 'staff' && S.duty && btn('סיום משמרת', () => act('duty')), btn('סגור', closePanel))),
    h('div', { class: `body ${tabs ? '' : 'single'}` },
      tabs && h('nav', {}, names.map(k => { const n = tabs[k][2]?.(); return btn([tabs[k][0], n ? h('b', {}, String(n)) : null].filter(Boolean), () => { tab = k; render(); $('panel').querySelector('.content').scrollTop = 0 }, '', { 'aria-current': tab === k }) })),
      h('div', { class: 'content' }, S.shabbat && h('p', { class: 'notice' }, `${S.shabbatName || 'שבת'} היום. אין תשלומים, בדיקות וחתונות עד צאת הכוכבים.`), content)))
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

// צלילים שנוצרים בקוד, בלי קבצים
let audio
function tone(freq, at, length, type, volume, slideTo) {
  const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + at
  osc.type = type; osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t + length)
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(volume, t + 0.03); gain.gain.setValueAtTime(volume, t + length * 0.8); gain.gain.linearRampToValueAtTime(0, t + length)
  osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + length)
}
const SOUNDS = {
  shofar() { // תקיעה, שברים, תרועה, תקיעה
    tone(330, 0, 2, 'sawtooth', .12, 440); [2.4, 3.2, 4].forEach(t => tone(330, t, .65, 'sawtooth', .12, 400))
    for (let i = 0; i < 9; i++) tone(392, 5 + i * .17, .13, 'sawtooth', .12); tone(330, 6.9, 2.8, 'sawtooth', .12, 440)
  },
  glass() { [2100, 3150, 4200, 5400, 6700].forEach((f, i) => tone(f, i * .035, .3, 'triangle', .08, f * .8)) },
  music() { // מנגינה קצרה בסולם פריגי מז'ורי
    const E = 330, F = 349, G = 415, A = 440, B = 494, C5 = 523
    const tune = [E, E, G, F, E, G, G, B, A, G, A, A, C5, B, A, G, F, G, E, E]
    for (let r = 0; r < 3; r++) tune.forEach((f, i) => { const t = (r * tune.length + i) * .23; tone(f, t, .2, 'triangle', .13); if (i % 2 === 0) tone(E / 2, t, .1, 'square', .03) })
  }
}

// ===== מוזיקת ברסלב =====
// ניגונים מקוריים. כל מספר הוא חצי טון מעל רה, null = שקט
const TUNES = {
  simcha: { step: .17, notes: [0, 0, 7, 7, 8, 7, 5, 4, 5, 5, 4, 5, 7, null, 7, null, 12, 12, 10, 8, 7, 8, 7, 5, 4, 5, 4, 1, 0, null, 0, null] },
  rikud: { step: .15, notes: [7, 7, 7, 10, 8, 7, 5, 3, 5, 5, 5, 8, 7, 5, 3, 2, 3, 5, 7, 8, 10, 12, 10, 8, 7, 5, 3, 2, 0, null, 0, null] },
  dvekut: { step: .42, notes: [0, 3, 5, 7, null, 7, 8, 7, 5, 3, 5, null, 3, 2, 3, null, 7, 10, 12, 10, 8, 7, null, 5, 7, 5, 3, 2, 0, null, null, null] }
}
let music = null
function stopMusic() {
  if (!music) return
  clearInterval(music.timer); music.el?.pause(); music.gain?.disconnect(); music = null
}
function playMusic(m) {
  if (!m.key || !(m.volume > 0)) return stopMusic()
  if (music?.key !== m.key) {
    stopMusic()
    music = { key: m.key }
    if (m.file) {
      const el = music.el = new Audio(/^https:/.test(m.file) ? m.file : `songs/${m.file}`), born = performance.now()
      el.loop = true
      el.onloadedmetadata = () => { if (isFinite(el.duration)) el.currentTime = (m.elapsed + (performance.now() - born) / 1000) % el.duration }
      el.onerror = () => console.log(`[pix_rabbanut] song failed to load: ${m.file}`)
      el.play().catch(() => {})
    } else if (TUNES[m.tune]) startTune(TUNES[m.tune], m.elapsed)
  }
  if (music.el) music.el.volume = Math.min(1, m.volume)
  if (music.gain) music.gain.gain.setTargetAtTime(m.volume, audio.currentTime, .1)
}
function startTune({ step, notes }, elapsed) {
  audio ||= new AudioContext(); audio.resume()
  const out = music.gain = audio.createGain(), zero = audio.currentTime - elapsed
  out.gain.value = 0; out.connect(audio.destination)
  const beep = (freq, t, len, type, vol) => {
    const o = audio.createOscillator(), g = audio.createGain()
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len)
    o.connect(g).connect(out); o.start(t); o.stop(t + len)
  }
  let i = Math.ceil(elapsed / step)
  const fill = () => { // מתזמנים קצת קדימה כדי שהקצב יהיה יציב
    if (zero + i * step < audio.currentTime - 1) i = Math.ceil((audio.currentTime - zero) / step)
    for (; zero + i * step < audio.currentTime + .6; i++) {
      const t = Math.max(audio.currentTime, zero + i * step), n = notes[i % notes.length]
      if (n != null) { const f = 293.66 * 2 ** (n / 12); beep(f, t, step * 1.6, 'sawtooth', .16); beep(f * 2, t, step, 'square', .04) }
      if (i % 4 === 0) beep(i % 8 ? 110 : 73.4, t, .22, 'triangle', .5)
      if (i % 4 === 2) beep(1800, t, .04, 'square', .05)
    }
  }
  fill(); music.timer = setInterval(fill, 200)
}

let bannerTimer, progressTimer
const handlers = {
  music: playMusic,
  sound(m) { audio ||= new AudioContext(); audio.resume(); SOUNDS[m.name]?.() },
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
