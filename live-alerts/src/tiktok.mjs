import {
  TikTokLiveConnection, SignConfig, createEulerClients,
  UserOfflineError, InvalidUniqueIdError, SignatureRateLimitError,
} from 'tiktok-live-connector';
import { GiftCombiner, toUser } from './events.mjs';

const OFFLINE_RETRY_S = 60;
const MAX_RETRY_S = 120;

function defaultConnection(username, apiKey) {
  SignConfig.apiKey = apiKey || undefined;
  SignConfig.cachedInstances = undefined; // otherwise a changed key only applies after a restart
  return new TikTokLiveConnection(username, {
    apiClients: createEulerClients(),
    processInitialData: false, // do not replay gifts from before we connected
  });
}

/** Keeps one TikTok LIVE connection open: waits for the live to start and reconnects when it drops. */
export class TikTokSource {
  constructor({ onEvent, onStatus, createConnection = defaultConnection }) {
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.createConnection = createConnection;
    this.run = 0; // bumped by start/stop; callbacks from an older run are ignored
    this.status = { state: 'idle', message: 'לא מחובר' };
  }

  setStatus(state, message) {
    this.status = { state, message };
    this.onStatus(this.status);
  }

  start(username, apiKey) {
    this.stop();
    this.failures = 0;
    this.seen = new Set();
    this.connect(this.run, username, apiKey);
  }

  stop() {
    this.run++;
    clearTimeout(this.timer);
    this.combiner?.flush();
    this.combiner = null;
    const old = this.connection;
    this.connection = null;
    if (old) Promise.resolve().then(() => old.disconnect()).catch(() => {});
    this.setStatus('idle', 'לא מחובר');
  }

  async connect(run, username, apiKey) {
    this.setStatus('connecting', `מתחבר אל @${username}…`);
    const retry = (seconds, state, message) => {
      if (run !== this.run) return;
      this.setStatus(state, message);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.connect(run, username, apiKey), seconds * 1000);
    };
    const backoff = () => Math.min(MAX_RETRY_S, 5 * 2 ** this.failures++);

    let conn;
    try {
      conn = this.createConnection(username, apiKey);
      this.connection = conn;
      this.listen(conn, run);
      await conn.connect();
      if (run !== this.run) return void conn.disconnect().catch(() => {});
      this.failures = 0;
      conn.on('disconnected', () => {
        if (run !== this.run) return;
        this.combiner?.flush();
        retry(backoff(), 'connecting', 'החיבור נותק, מתחבר מחדש…');
      });
      this.setStatus('live', `מחובר ללייב של @${username}`);
    } catch (err) {
      conn?.removeAllListeners?.();
      if (run !== this.run) return;
      console.error('[tiktok]', err?.message);
      if (err instanceof UserOfflineError) {
        return retry(OFFLINE_RETRY_S, 'offline', `@${username} לא בלייב כרגע. בודק שוב כל דקה.`);
      }
      if (err instanceof InvalidUniqueIdError) {
        return this.setStatus('error', 'שם המשתמש לא תקין');
      }
      if (err instanceof SignatureRateLimitError) {
        const wait = Math.min(3600, Math.max(30, Math.ceil(err.retryAfter / 1000) || 60));
        return retry(wait, 'error', 'יותר מדי ניסיונות חיבור. ממתין ומנסה שוב. מפתח Euler Stream יכול להגדיל את המכסה.');
      }
      const wait = backoff();
      retry(wait, 'error', `החיבור נכשל. מנסה שוב בעוד ${wait} שניות. בדקו את שם המשתמש ושהלייב פעיל.`);
    }
  }

  listen(conn, run) {
    const combiner = new GiftCombiner((gift) => this.onEvent(gift));
    this.combiner = combiner;
    const on = (name, handler) => conn.on(name, (msg) => {
      if (run !== this.run || this.isDuplicate(msg)) return;
      handler(msg);
    });
    on('gift', (m) => combiner.push(m));
    on('follow', (m) => this.onEvent({ type: 'follow', user: toUser(m.user) }));
    on('share', (m) => this.onEvent({ type: 'share', user: toUser(m.user) }));
    on('superFanJoin', (m) => this.onEvent({ type: 'superfan', user: toUser(m.user) }));
    on('like', (m) => this.onEvent({ type: 'like', user: toUser(m.user), count: m.count || 0, total: Number(m.total) || 0 }));
    on('roomUser', (m) => this.onEvent({ type: 'viewers', count: Number(m.total) || 0 }));
    conn.on('error', (e) => console.error('[tiktok]', e?.info, e?.exception?.message));
  }

  isDuplicate(msg) {
    const id = msg?.common?.msgId;
    if (!id || id === '0') return false;
    if (this.seen.has(id)) return true;
    this.seen.add(id);
    if (this.seen.size > 5000) this.seen.delete(this.seen.values().next().value);
    return false;
  }
}
