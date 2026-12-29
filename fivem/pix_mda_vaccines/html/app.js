const $ = (id) => document.getElementById(id);
const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'pix_mda_vaccines';
const post = (name, data = {}) => fetch(`https://${resource}/${name}`, { method: 'POST', body: JSON.stringify(data) }).catch(() => {});

const STATUS = { none: 'לא מחוסן', partial: 'חלקי', full: 'מחוסן', expired: 'פג תוקף' };
let shownTimer;

// Player names are untrusted, so text only ever goes in through textContent.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const date = (unix) => new Date(unix * 1000).toLocaleDateString('he-IL');

function wait(seconds) {
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} דק'`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} שע' ו-${minutes % 60} דק'` : `${hours} שע'`;
}

function detail(v, now) {
  if (v.status === 'none') return v.description;
  if (v.status === 'partial') return v.canGive ? 'אפשר לתת את המנה הבאה' : `המנה הבאה בעוד ${wait(v.nextTime - now)}`;
  if (v.status === 'expired') return `פג ב-${date(v.expires)}, צריך מנת חידוש`;
  return `ניתן ב-${date(v.lastTime)} ע"י ${v.lastMedic}, ${v.expires ? `בתוקף עד ${date(v.expires)}` : 'תקף לתמיד'}`;
}

function rows(card) {
  return card.vaccines.map((v) => {
    const row = el('div', 'row');
    const info = el('div', 'info');
    const title = el('strong', '', v.label);
    const doses = el('span', 'doses');
    doses.title = `${v.doses} מתוך ${v.required} מנות`;
    for (let i = 0; i < v.required; i++) doses.append(el('i', i < v.doses ? 'on' : ''));
    info.append(title, doses, el('p', '', detail(v, card.now)));
    row.append(info, el('span', `tag ${v.status}`, STATUS[v.status]));
    return row;
  });
}

function keys(...pairs) {
  return pairs.map(([key, text]) => {
    const item = el('span');
    item.append(el('kbd', '', key), ` ${text}`);
    return item;
  });
}

function run(bar, ms) {
  bar.getAnimations().forEach((a) => a.cancel());
  return bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, fill: 'forwards' });
}

function hideWindows() { $('kit').hidden = $('card').hidden = true; }

const actions = {
  kit(vaccines) {
    hideWindows();
    $('kitBody').replaceChildren(...vaccines.map((v) => {
      const row = el('div', 'row');
      const info = el('div', 'info');
      info.append(el('strong', '', v.label), el('p', '', v.description));
      const button = el('button', 'primary', 'קח מזרק');
      button.onclick = () => post('take', { vaccine: v.id });
      row.append(info, button);
      return row;
    }));
    $('kit').hidden = false;
  },
  // No data: the syringe is no longer being carried.
  hint(data) {
    $('hint').hidden = !data;
    if (!data) return;
    $('hint').querySelector('strong').textContent = data.text;
    $('hint').querySelector('.keys').replaceChildren(...keys(...(data.keys || [])));
  },
  card(data) {
    hideWindows();
    $('cardBody').replaceChildren(el('h2', '', data.name), ...rows(data));
    $('card').hidden = false;
  },
  shownCard(data) {
    $('shownBody').replaceChildren(el('h2', '', data.name), ...rows(data));
    $('shown').hidden = false;
    clearTimeout(shownTimer);
    shownTimer = setTimeout(() => { $('shown').hidden = true; }, 10000);
  },
  close: hideWindows,
  consent(data) {
    $('consentTitle').textContent = `חיסון נגד ${data.vaccine}`;
    $('consentText').textContent = `${data.medic} ממד"א רוצה לחסן אותך.${data.price ? ` מחיר: $${data.price}` : ''}`;
    $('consent').hidden = false;
    run($('consent').querySelector('i'), data.seconds * 1000);
  },
  consentEnd() { $('consent').hidden = true; },
  treat(data) {
    const medic = data.role === 'medic';
    $('hint').hidden = true;
    $('treat').hidden = false;
    $('treat').querySelector('ol').replaceChildren(...data.steps.map((label, i) => {
      const n = i + 1;
      return el('li', n < data.current ? 'done' : n === data.current ? 'now' : '', label);
    }));
    $('treat').querySelector('.keys').replaceChildren(...keys(...(medic ? [['E', 'החזק לחוץ']] : []), ['X', 'הפסק']));
    $('treat').querySelector('.bar').hidden = !medic;
    actions.bar(0);
  },
  bar(value) { $('treat').querySelector('.bar i').style.transform = `scaleX(${value})`; },
  stop() { $('consent').hidden = $('treat').hidden = $('hint').hidden = true; },
  notify(data) {
    const toast = el('div', `toast ${data.kind}`, data.text);
    $('toasts').append(toast);
    setTimeout(() => toast.remove(), 5000);
  },
};

window.addEventListener('message', ({ data }) => actions[data.action]?.(data.data));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') post('close'); });
document.querySelectorAll('.close').forEach((b) => { b.onclick = () => post('close'); });
$('show').onclick = () => post('showCard');
