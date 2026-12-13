// The Cloudflare room server (cloudflare/worker.mjs) with stand-ins for Cloudflare's WebSockets:
// create + join a room, the {"t":"ping"} heartbeat, stray and oversized messages.
import assert from 'node:assert/strict';
process.env.ROOM_AUTH = 'off';

class FakeWS {
  constructor() { this.closed = false; this.peer = null; this.inbox = []; this.note = null; }
  serializeAttachment(v) { this.note = v === null ? null : JSON.parse(JSON.stringify(v)); }
  deserializeAttachment() { return this.note; }
  send(t) { if (this.closed) throw new Error('closed'); this.peer.inbox.push(JSON.parse(t)); }
  close() { this.closed = true; }
}
globalThis.WebSocketPair = class { constructor() { const c = new FakeWS(), s = new FakeWS(); s.peer = c; c.peer = s; return { 0: c, 1: s }; } };
globalThis.Response = class { constructor(body, init = {}) { this.status = init.status || 200; this.webSocket = init.webSocket; this.body = body; } };

const mod = await import('../cloudflare/worker.mjs');
const hub = (await import('../hub.js')).default;
const accepted = [];
const alarms = [], store = new Map();
const storage = {
  setAlarm: async (t) => { alarms.push(t); },
  list: async ({ prefix }) => new Map([...store].filter(([k]) => k.startsWith(prefix))),
  put: async (o, v) => { if (typeof o === "string") { store.set(o, v); return; } for (const [k, x] of Object.entries(o)) store.set(k, x); },
  delete: async (keys) => { for (const k of keys) store.delete(k); },
  get: async (k) => store.get(k),
};
const fakeCtx = () => ({ acceptWebSocket: (ws) => accepted.push(ws), getWebSockets: () => accepted.filter((w) => !w.closed), storage, blockConcurrencyWhile: (fn) => fn() });
let dobj = new mod.Rooms(fakeCtx(), {});
const env = { ROOMS: { idFromName: (n) => n, get: (_id, opt) => { assert.equal(opt.locationHint, 'apac'); return dobj; } } };
const req = (upgrade, path = '/') => ({ url: 'https://rooms.test' + path, headers: { get: (h) => (h === 'Upgrade' ? upgrade : null) } });
const open = async () => { const r = await mod.default.fetch(req('websocket'), env); assert.equal(r.status, 101); return { client: r.webSocket, server: accepted.at(-1) }; };
const say = (c, o) => dobj.webSocketMessage(c.server, JSON.stringify(o));
const last = (c, t) => [...c.client.inbox].reverse().find((m) => m.t === t);
const tick = () => new Promise((r) => setTimeout(r, 20));

assert.equal((await mod.default.fetch(req(null, '/healthz'), env)).body, 'ok');

const a = await open(), b = await open();
say(a, { t: 'create', game: 'ludo', token: 'tokenAAAAAAAA', passcode: '1234', name: 'Ravi' }); await tick();
const code = last(a, 'state').code;
assert.match(code, /^[A-Z]{4}$/);
say(b, { t: 'join', game: 'ludo', code, token: 'tokenBBBBBBBB', passcode: '1234', name: 'Priya' }); await tick();
assert.deepEqual(last(a, 'state').seats.filter(Boolean).map((s) => s.name), ['Ravi', 'Priya']);

const c = await open();
say(c, { t: 'join', game: 'ludo', code, token: 'tokenCCCCCCCC', passcode: '9999' }); await tick();
assert.match(last(c, 'err').msg, /passcode is wrong/);

hub.heartbeat();
assert.ok(last(a, 'ping'), 'the heartbeat sends {"t":"ping"}');
say(a, { t: 'pong' }); say(c, { t: 'pong' });
hub.heartbeat();                                   // b never answered
assert.equal(b.server.closed, true);
assert.equal(a.server.closed, false);
assert.equal(last(a, 'state').seats[1].connected, false, 'the silent player shows as offline');

const stray = new FakeWS();
dobj.webSocketMessage(stray, '{"t":"hello"}');
assert.equal(stray.closed, true, 'a socket from before a restart is closed so the game reconnects');

dobj.webSocketMessage(a.server, 'x'.repeat(9000));
assert.equal(a.server.closed, true, 'oversized messages close the connection');

assert.ok(hub.busy() && dobj.alarmSet && alarms.length === 1, 'the room is kept (for rejoining) and an alarm keeps it in memory');

// the room is saved a moment after it changes, and comes back after a restart / deploy
await new Promise((r) => setTimeout(r, 400));
assert.ok(store.has('room:' + code), 'the room is saved in storage');
for (const r of hub.rooms.values()) r.destroy();
hub.rooms.clear();
for (const ws of [...dobj.sockets.keys()]) dobj.webSocketClose(ws);
hub.takeChanged();
dobj = new mod.Rooms(fakeCtx(), {});                // a new object starts after the deploy
await tick();
assert.ok(hub.rooms.has(code), 'the room is back after the restart');
const back = await open();
say(back, { t: 'hello', game: 'ludo', code, token: 'tokenAAAAAAAA' }); await tick();
assert.equal(last(back, 'state').code, code, 'the player reconnects to the same room');
assert.equal(last(back, 'state').seats.filter(Boolean).length, 2, 'with the same players');
alarms.length = 1;
await dobj.alarm();
assert.equal(alarms.length, 2, 'while rooms exist each alarm sets the next one');

// the object sleeps while players stay connected (Cloudflare hibernation): it wakes with an empty memory when a
// friend joins. The creator must stay in their seat, see the friend and stay host.
for (const r of hub.rooms.values()) r.destroy();
hub.rooms.clear(); hub.takeChanged(); store.clear();
for (const ws of [...dobj.sockets.keys()]) dobj.webSocketClose(ws);
accepted.length = 0;
const h1 = await open();
say(h1, { t: 'create', game: 'snakes', token: 'tokenHHHHHHHH', passcode: '4321', name: 'Host' }); await tick();
const hcode = last(h1, 'state').code;
assert.equal(last(h1, 'state').host, true);
await new Promise((r) => setTimeout(r, 400));          // saved
for (const variant of ['fresh', 'kept']) {
  if (variant === 'fresh') {                           // the whole memory is gone (nothing is closed)
    for (const r of hub.rooms.values()) { for (const x of r.seats) if (x) x.ws = null; r.destroy(); }
    hub.rooms.clear(); hub.sockets.clear(); hub.takeChanged();
  }                                                    // 'kept': the code stayed loaded, only the object is new
  dobj = new mod.Rooms(fakeCtx(), {});
  await tick();
  assert.equal(last(h1, 'state').seats[0].connected, true, variant + ': the creator is back in their seat after the wake');
  assert.equal(h1.server.closed, false, variant + ': the creator\'s connection is kept');
}
const g1 = await open();
say(g1, { t: 'join', game: 'snakes', code: hcode, token: 'tokenGGGGGGGG', passcode: '4321', name: 'Guest' }); await tick();
assert.deepEqual(last(h1, 'state').seats.filter(Boolean).map((x) => x.name), ['Host', 'Guest'], 'the creator sees the friend who joined');
assert.equal(last(h1, 'state').host, true, 'the creator stays host');
assert.equal(last(g1, 'state').host, false, 'the friend is not made host');
for (const r of hub.rooms.values()) r.destroy();
hub.rooms.clear();
for (const ws of [...dobj.sockets.keys()]) dobj.webSocketClose(ws);
const before = alarms.length;
await dobj.alarm();
assert.equal(alarms.length, before, 'no rooms: no new alarm, the object can sleep');
// games by turns over HTTP: started with the player's sign-in; with no live rooms the object sleeps until the next
// deadline (an alarm hours away, not every 20 s); the phone list for alerts is kept per player
const auth = (await import('../auth.js')).default;
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
auth.setVerifier(async (t) => ({ id: t === 'tk-a' ? A : B, username: t === 'tk-a' ? 'Priya' : 'Ravi' }));
auth.setFriendsLookup(async (_t, uid) => new Set([uid === A ? B : A]));
const http = (method, path, body, token) => ({ url: 'https://rooms.test' + path, method, text: async () => (body ? JSON.stringify(body) : ''),
  headers: { get: (h) => (h === 'Authorization' ? 'Bearer ' + token : null) } });
let r = await mod.default.fetch(http('OPTIONS', '/turns/new'), env); assert.equal(r.status, 204);
r = await mod.default.fetch(http('POST', '/turns/new', { game: 'chess', hours: 24, friends: [{ id: B, name: 'Ravi' }] }, 'tk-a'), env);
assert.equal(r.status, 200, r.body);
const tcode = JSON.parse(r.body).code;
assert.ok(hub.rooms.get(tcode).turns, 'a game by turns was made');
assert.ok(store.has('room:' + tcode), 'and saved straight away');
assert.equal(hub.busy(), false);
assert.ok(dobj.alarmAt > Date.now() + 11 * 3600e3, 'the next alarm is the halfway reminder, hours away');
r = await mod.default.fetch(http('GET', '/turns/mine', null, 'tk-b'), env);
assert.equal(JSON.parse(r.body).games[0].code, tcode);
r = await mod.default.fetch(http('POST', '/turns/device', { token: 'phone-1' }, 'tk-b'), env);
assert.equal(r.status, 200);
assert.deepEqual(await storage.get('dev:' + B), ['phone-1']);
r = await mod.default.fetch(http('POST', '/turns/device', { token: 'phone-1', remove: true }, 'tk-b'), env);
assert.deepEqual(await storage.get('dev:' + B), []);
hub.rooms.get(tcode).game.due = Date.now() - 1;
await dobj.alarm();
assert.equal(hub.rooms.get(tcode).game.phase, 'gameEnd', 'the alarm runs the deadline');
console.log('cloudflare room server: ok (create, join, wrong passcode, ping/pong heartbeat, stray and oversized messages, alarm keep-alive, rooms saved and restored, players keep their seats after the object sleeps, games by turns over HTTP with deadline alarms)');
