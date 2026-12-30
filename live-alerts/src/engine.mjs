// Settings, running totals and the decision of which events become on-screen alerts.

export const ALERT_TYPES = ['gift', 'follow', 'superfan', 'share', 'like'];
export const SOUNDS = ['coins', 'chime', 'fanfare', 'pop', 'none'];
export const ANIMATIONS = ['bounce', 'slide', 'zoom'];
export const GOAL_TYPES = ['coins', 'follows', 'likes'];

const alert = (text, sound, extra) => ({ enabled: true, text, sound, volume: 70, seconds: 6, animation: 'bounce', ...extra });

export const DEFAULT_CONFIG = {
  username: '',
  apiKey: '',
  accent: '#ff2e63',
  alerts: {
    gift: alert('{name} שלח/ה {count}× {gift}!', 'coins', { min: 1 }),
    follow: alert('{name} התחיל/ה לעקוב!', 'chime', { seconds: 4 }),
    superfan: alert('{name} הצטרף/ה לסופר פאן!', 'fanfare'),
    share: alert('{name} שיתף/ה את הלייב!', 'pop', { enabled: false, seconds: 4 }),
    like: alert('הגענו ל-{count} לייקים!', 'fanfare', { min: 1000 }),
  },
  goal: { type: 'coins', title: 'יעד הלייב', target: 1000 },
};

const newState = () => ({ coins: 0, follows: 0, likes: 0, gifters: {} });

const num = (v, min, max, fallback) => {
  const n = Number(v);
  return v !== '' && v != null && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const str = (v, max, fallback) => (typeof v === 'string' ? v.trim().slice(0, max) : fallback);
const pick = (v, options, fallback) => (options.includes(v) ? v : fallback);

export const cleanUsername = (v) => {
  const s = String(v || '').trim();
  return (s.match(/tiktok\.com\/@([\w.]+)/i)?.[1] || s.replace(/^@/, '')).slice(0, 40);
};

/** Merges untrusted input over `base`; anything missing or invalid keeps the base value. */
export function mergeConfig(base, input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = structuredClone(base);
  if (typeof src.username === 'string') out.username = cleanUsername(src.username);
  out.apiKey = str(src.apiKey, 300, base.apiKey);
  if (/^#[0-9a-f]{6}$/i.test(src.accent)) out.accent = src.accent;
  for (const type of ALERT_TYPES) {
    const a = src.alerts?.[type];
    const b = out.alerts[type];
    if (!a || typeof a !== 'object') continue;
    if (typeof a.enabled === 'boolean') b.enabled = a.enabled;
    b.text = str(a.text, 200, b.text);
    b.sound = pick(a.sound, SOUNDS, b.sound);
    b.animation = pick(a.animation, ANIMATIONS, b.animation);
    b.volume = num(a.volume, 0, 100, b.volume);
    b.seconds = num(a.seconds, 1, 30, b.seconds);
    if ('min' in b) b.min = num(a.min, 1, 10_000_000, b.min);
  }
  if (src.goal && typeof src.goal === 'object') {
    out.goal.type = pick(src.goal.type, GOAL_TYPES, out.goal.type);
    out.goal.title = str(src.goal.title, 60, out.goal.title);
    out.goal.target = num(src.goal.target, 1, 1_000_000_000, out.goal.target);
  }
  return out;
}

export class Engine {
  constructor({ config, state, onAlert, onStats }) {
    this.config = mergeConfig(DEFAULT_CONFIG, config);
    this.state = { ...newState(), ...state };
    this.viewers = 0;
    this.onAlert = onAlert;
    this.onStats = onStats;
    this.newSession();
  }

  /** The first like total after connecting is only a baseline, so joining mid-live fires no alert. */
  newSession() {
    this.likeTotal = null;
  }

  reset() {
    this.state = newState();
    this.onStats();
  }

  stats() {
    const top = Object.values(this.state.gifters).sort((a, b) => b.coins - a.coins).slice(0, 5);
    const { coins, follows, likes } = this.state;
    return { coins, follows, likes, viewers: this.viewers, top, goal: { ...this.config.goal, value: this.state[this.config.goal.type] } };
  }

  /** `test` events show an alert, but never change the totals. */
  handle(ev, { test = false } = {}) {
    if (ev.type === 'viewers') {
      this.viewers = ev.count;
      return this.onStats();
    }
    const rule = this.config.alerts[ev.type];
    let show = rule.enabled || test;
    let count = ev.count ?? 1;

    if (!test) {
      if (ev.type === 'gift') {
        this.state.coins += ev.coins;
        const g = (this.state.gifters[`u${ev.user.id}`] ||= { coins: 0 });
        g.name = ev.user.name;
        g.avatar = ev.user.avatar;
        g.coins += ev.coins;
        show &&= ev.coins >= rule.min;
      } else if (ev.type === 'follow') {
        this.state.follows++;
      } else if (ev.type === 'like') {
        this.state.likes += ev.count;
        // A total that fell by half is a new live; slightly lower ones are just out of order.
        if (ev.total < this.likeTotal / 2) this.likeTotal = null;
        const before = this.likeTotal;
        this.likeTotal = Math.max(before ?? 0, ev.total);
        const step = Math.floor(this.likeTotal / rule.min);
        show &&= before !== null && step > Math.floor(before / rule.min);
        count = step * rule.min;
      }
      this.onStats();
    }
    if (!show) return;
    const { text, sound, volume, seconds, animation } = rule;
    this.onAlert({
      type: ev.type, text, sound, volume, seconds, animation, test,
      vars: { name: ev.user.name, gift: ev.gift || '', count: count.toLocaleString('en-US'), coins: (ev.coins || 0).toLocaleString('en-US') },
      image: ev.image || (ev.type === 'like' ? '' : ev.user.avatar),
    });
  }
}

const tester = { id: 'test', name: 'נועה', avatar: '' };
export const TEST_EVENTS = {
  gift: { type: 'gift', user: tester, gift: 'Rose', count: 10, price: 1, coins: 10, image: '' },
  follow: { type: 'follow', user: tester },
  superfan: { type: 'superfan', user: tester },
  share: { type: 'share', user: tester },
  like: { type: 'like', user: tester, count: 1000, total: 1000 },
};
