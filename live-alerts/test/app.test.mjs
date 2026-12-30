import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  WebcastGiftMessage, WebcastLikeMessage, WebcastSocialMessage, CommonMessageData, User, Gift, ImageModel,
  UserOfflineError, TikTokLiveConnection,
} from 'tiktok-live-connector';
import { GiftCombiner } from '../src/events.mjs';
import { Engine, mergeConfig, DEFAULT_CONFIG, cleanUsername } from '../src/engine.mjs';
import { TikTokSource } from '../src/tiktok.mjs';
import { createApp } from '../src/server.mjs';

// Encode + decode with the library's real protobuf schema, so a wrong field name fails here.
const make = (type, value) => ({ ...type.decode(new Uint8Array()), ...value });
const wire = (type, value) => type.decode(type.encode(make(type, value)).finish());
let msgId = 0;
const image = (url) => make(ImageModel, { urlList: [url] });
const common = (displayKey = '') => make(CommonMessageData, { msgId: String(++msgId), displayText: { key: displayKey, defaultPattern: '', pieces: [] } });
const user = (id, nickname) => make(User, { id, nickname, avatarThumb: image('https://example.com/a.webp') });
const giftMsg = ({ gift, ...o } = {}) => wire(WebcastGiftMessage, {
  common: common(), giftId: '5655', groupId: '1', repeatCount: 1, repeatEnd: 0, user: user('7', 'דנה'),
  gift: make(Gift, { name: 'Rose', type: 1, diamondCount: 1, image: image('https://example.com/rose.png'), ...gift }), ...o,
});

test('a combo is reported once, with the final count', () => {
  const out = [];
  const c = new GiftCombiner((g) => out.push(g));
  for (const n of [1, 2, 5]) c.push(giftMsg({ repeatCount: n }));
  assert.equal(out.length, 0);
  c.push(giftMsg({ repeatCount: 5, repeatEnd: 1 }));
  assert.deepEqual(out, [{
    type: 'gift', user: { id: '7', name: 'דנה', avatar: 'https://example.com/a.webp' },
    gift: 'Rose', image: 'https://example.com/rose.png', price: 1, count: 5, coins: 5,
  }]);
});

test('a non-combo gift is reported immediately', () => {
  const out = [];
  new GiftCombiner((g) => out.push(g)).push(giftMsg({ gift: { type: 2, name: 'Galaxy', diamondCount: 1000 } }));
  assert.equal(out[0].coins, 1000);
});

test('a combo without a closing message times out, and a late one adds only the rest', async () => {
  const out = [];
  const c = new GiftCombiner((g) => out.push(g.count), 20);
  c.push(giftMsg({ repeatCount: 3 }));
  await sleep(50);
  assert.deepEqual(out, [3]);
  c.push(giftMsg({ repeatCount: 5, repeatEnd: 1 }));
  assert.deepEqual(out, [3, 2]);
});

const makeEngine = (config) => {
  const alerts = [];
  return { alerts, engine: new Engine({ config, onAlert: (a) => alerts.push(a), onStats() {} }) };
};
const gift = (coins, id = '1') => ({ type: 'gift', user: { id, name: `u${id}`, avatar: '' }, gift: 'Rose', count: 1, price: coins, coins });

test('gifts below the minimum count toward the goal but show no alert', () => {
  const { engine, alerts } = makeEngine({ alerts: { gift: { min: 10 } } });
  engine.handle(gift(5));
  engine.handle(gift(10, '2'));
  assert.equal(alerts.length, 1);
  assert.equal(engine.stats().goal.value, 15);
  assert.deepEqual(engine.stats().top.map((g) => g.name), ['u2', 'u1']);
});

test('like milestones: no alert on joining, one per step, and a new live starts over', () => {
  const { engine, alerts } = makeEngine({ alerts: { like: { min: 100 } } });
  const like = (total) => engine.handle({ type: 'like', user: { id: '1', name: 'a', avatar: '' }, count: 1, total });
  like(950); like(990); assert.equal(alerts.length, 0);
  like(1001); like(998); like(1002);
  assert.deepEqual(alerts.map((a) => a.vars.count), ['1,000']);
  like(5); like(101);
  assert.equal(alerts.at(-1).vars.count, '100');
});

test('test alerts do not change totals', () => {
  const { engine, alerts } = makeEngine();
  engine.handle(gift(500), { test: true });
  assert.equal(alerts.length, 1);
  assert.equal(engine.stats().coins, 0);
});

test('config rejects invalid values', () => {
  const c = mergeConfig(DEFAULT_CONFIG, { accent: 'red;}', alerts: { gift: { min: '', volume: 900, sound: '../x' } }, goal: { target: 0 } });
  assert.equal(c.accent, DEFAULT_CONFIG.accent);
  assert.deepEqual([c.alerts.gift.min, c.alerts.gift.volume, c.alerts.gift.sound, c.goal.target], [1, 100, 'coins', 1]);
  assert.equal(cleanUsername(' https://www.tiktok.com/@some.user/live '), 'some.user');
});

class FakeConnection extends EventEmitter {
  constructor(fail) { super(); this.fail = fail; }
  async connect() { if (this.fail) throw this.fail; }
  async disconnect() { this.emit('disconnected', {}); }
}

test('an offline streamer is a wait, not an error', async () => {
  const s = new TikTokSource({ onEvent() {}, onStatus() {}, createConnection: () => new FakeConnection(new UserOfflineError('x')) });
  s.start('someone');
  await sleep(10);
  assert.equal(s.status.state, 'offline');
  s.stop();
  assert.equal(s.status.state, 'idle');
});

async function withApp(createConnection, fn) {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'pix-alerts-'));
  const app = createApp({ dataDir, createConnection });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = (p, body, headers = { 'x-pix-alerts': '1' }) => fetch(`${base}/api/${p}`, { method: 'POST', headers, body: Buffer.isBuffer(body) ? body : JSON.stringify(body ?? {}) });
  try {
    await fn({ app, base, post, dataDir });
  } finally {
    app.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
}

test('real library dispatch → server → overlay stream', async () => {
  let conn;
  // The real connection class with only the network part replaced.
  const create = (name) => {
    conn = new TikTokLiveConnection(name);
    conn.connect = async () => {};
    return conn;
  };
  await withApp(create, async ({ base, post, app }) => {
    const stream = (await fetch(`${base}/events`)).body.pipeThrough(new TextDecoderStream()).getReader();
    await post('config', { username: '@me' });
    assert.equal((await post('connect')).status, 200);
    await sleep(20);
    assert.equal(app.source.status.state, 'live');

    const social = (key, name) => wire(WebcastSocialMessage, { common: common(key), user: user('9', name) });
    const closing = giftMsg({ repeatCount: 5, repeatEnd: 1 });
    await conn.processDecodedData({ type: 'WebcastGiftMessage', data: closing });
    await conn.processDecodedData({ type: 'WebcastGiftMessage', data: closing }); // delivered twice
    await conn.processDecodedData({ type: 'WebcastSocialMessage', data: social('pm_main_follow_message_viewer_2', 'רון') });
    await conn.processDecodedData({ type: 'WebcastLikeMessage', data: wire(WebcastLikeMessage, { common: common(), count: 15, total: '2015', user: user('9', 'רון') }) });

    let text = '';
    while (!text.includes('"likes":15')) text += (await stream.read()).value;
    const alerts = [...text.matchAll(/event: alert\ndata: (.+)/g)].map((m) => JSON.parse(m[1]));
    assert.deepEqual(alerts.map((a) => [a.type, a.vars.name, a.vars.count]), [['gift', 'דנה', '5'], ['follow', 'רון', '1']]);
    assert.deepEqual({ ...app.engine.stats(), top: 0, goal: 0 }, { coins: 5, follows: 1, likes: 15, viewers: 0, top: 0, goal: 0 });
    await stream.cancel();
  });
});

test('the API is closed to other sites and never returns the saved key', async () => {
  await withApp(undefined, async ({ app, base, post, dataDir }) => {
    assert.equal((await post('test', { type: 'gift' }, {})).status, 403);
    const foreignHost = await new Promise((resolve) => {
      http.get({ port: app.server.address().port, host: '127.0.0.1', path: '/events', headers: { host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); });
    });
    assert.equal(foreignHost, 403);
    const res = await (await post('config', { apiKey: 'secret-key' })).text();
    assert.ok(!res.includes('secret-key') && res.includes('"hasApiKey":true'));
    await post('config', { apiKey: '' });
    assert.equal(JSON.parse(readFileSync(path.join(dataDir, 'config.json'))).apiKey, 'secret-key');
    assert.equal((await fetch(`${base}/media/..%2fconfig.json`)).status, 404);
  });
});

test('media upload, replace and remove', async () => {
  await withApp(undefined, async ({ base, post }) => {
    const up = (type) => post('upload?type=gift&kind=image', Buffer.from('GIF89a'), { 'x-pix-alerts': '1', 'content-type': type });
    assert.equal((await up('text/html')).status, 415);
    const url = (await (await up('image/gif')).json()).media.gift.image;
    const file = await fetch(base + url);
    assert.deepEqual([file.headers.get('content-type'), await file.text()], ['image/gif', 'GIF89a']);
    assert.deepEqual((await (await post('remove-media?type=gift&kind=image')).json()).media.gift, {});
    assert.equal((await fetch(base + url)).status, 404);
  });
});
