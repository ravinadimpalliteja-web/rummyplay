'use strict';
/* Rooms survive a restart (persist.js + hub.restore): every game is played for a moment, the server "restarts"
   (rooms and sockets thrown away, then loaded back from what was saved), the players reconnect with their room code,
   see the same game, and it carries on. */
process.env.SPEED = '100';
process.env.ROOM_AUTH = 'off';
const assert = require('assert');
const hub = require('../hub');

const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const tok = () => 'tok' + (++n) + 'x'.repeat(9);
function sock() {
  const s = { open: true, inbox: [], send(t) { if (this.open) this.inbox.push(JSON.parse(t)); }, ping() {}, terminate() { this.open = false; } };
  hub.connected(s);
  return s;
}
const say = (s, o) => hub.message(s, JSON.stringify(o));
const last = (s, t = 'state') => [...s.inbox].reverse().find((m) => m.t === t);
async function until(pred, ms = 4000) { const end = Date.now() + ms; while (!pred()) { if (Date.now() > end) throw new Error('timeout'); await tick(10); } }

/* the "storage" the Cloudflare worker keeps: updated from takeChanged() as the worker does */
const storage = new Map();
const flush = () => { for (const { code, text } of hub.takeChanged()) { if (text) storage.set(code, text); else storage.delete(code); } };
async function restart() {
  flush();
  for (const r of hub.rooms.values()) r.destroy();
  hub.rooms.clear();
  for (const s of [...hub.sockets]) hub.closed(s);
  hub.takeChanged();
  return hub.restore([...storage.values()]);
}
/* what must be the same before and after: the game itself (not clocks, timers or who is online) */
const VOLATILE = new Set(['now', 'deadline', 'seats', 'host', 'away', 'connected', 'pauseUntil', 'abandon', 'left', 'clock', 'elapsed', 'remaining']);
const strip = (v) => (Array.isArray(v) ? v.map(strip) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).filter(([k]) => !VOLATILE.has(k)).map(([k, x]) => [k, strip(x)])) : v);

(async () => {
  const games = [
    { game: 'ludo', bots: 1 }, { game: 'snakes', bots: 1 }, { game: 'ekah', bots: 2 }, { game: 'sudoku', bots: 1 },
    { game: 'chess', humans: 2 }, { game: 'spades', humans: 4 },
  ];
  for (const t of games) {
    const humans = Array.from({ length: t.humans || 1 }, () => ({ s: sock(), token: tok() }));
    const [host] = humans;
    say(host.s, { t: 'create', game: t.game, token: host.token, name: 'Host', passcode: '1234' }); await tick();
    const code = last(host.s).code;
    for (const h of humans.slice(1)) { say(h.s, { t: 'join', game: t.game, code, token: h.token, name: 'P' + h.token.slice(3, 5), passcode: '1234' }); await tick(); }
    for (let i = 0; i < (t.bots || 0); i++) say(host.s, { t: 'addBot' });
    say(host.s, { t: 'start' });
    await until(() => { const st = last(host.s); return st && st.phase !== 'lobby'; });
    if (t.game === 'chess') {
      const st = last(host.s), white = humans.find((h) => last(h.s).you === st.colors.w);
      say(white.s, { t: 'move', from: 'e2', to: 'e4' }); await tick();
      assert.ok(!last(white.s, 'err'), 'chess: first move played');
    } else await tick(120);                                     // a few turns are played (timers and computer players)
    hub.sweep();
    const before = strip(last(host.s));

    const persist = require('../persist');
    // the chess clock's turnStart and Sudoku's race times move forward by the (tiny) time between save and load: that
    // time is given back (persist.giveBackTime, tested in update-safety.test.js)
    const TIMES = { chess: ['turnStart'], sudoku: ['startAt', 'firstFinishAt', 'endAt'] }[t.game] || [];
    const gameOf = (r) => { const g = JSON.parse(persist.save(r)).room.game; if (g) for (const k of TIMES) delete g[k]; return JSON.stringify(g); };
    const startBefore = t.game === 'chess' ? hub.rooms.get(code).game.turnStart : 0;
    const gameBefore = gameOf(hub.rooms.get(code));
    const tSave = Date.now();
    const restored = await restart();
    assert.strictEqual(gameOf(hub.rooms.get(code)), gameBefore, t.game + ': the whole game state is the same after the restart');
    if (t.game === 'chess') {
      const moved = hub.rooms.get(code).game.turnStart - startBefore;
      assert.ok(moved >= 0 && moved <= Date.now() - tSave + 5, 'chess: the clock only gets back the time the restart took');
    }
    assert.ok(restored >= 1, t.game + ': the room was loaded back');
    assert.ok(hub.rooms.has(code), t.game + ': same room code after the restart');
    const back = humans.map((h) => { const s = sock(); say(s, { t: 'hello', game: t.game, code, token: h.token }); return { ...h, s }; });
    await tick();
    const after = last(back[0].s);
    assert.ok(after, t.game + ': the player is back in the room');
    assert.deepStrictEqual(after.you, before.you, t.game + ': same seat');
    if (t.game !== 'sudoku' && t.game !== 'snakes' && t.game !== 'ludo' && t.game !== 'ekah' && t.game !== 'spades') {
      assert.deepStrictEqual(strip(after), before, t.game + ': the same game after the restart');
    } else assert.strictEqual(after.phase, before.phase, t.game + ': same phase after the restart');

    // and it carries on
    if (t.game === 'chess') {
      const st = last(back[0].s), black = back.find((h) => last(h.s).you === st.colors.b);
      say(black.s, { t: 'move', from: 'e7', to: 'e5' }); await tick();
      assert.ok(!last(black.s, 'err'), 'chess: the next move is accepted after the restart');
    } else {
      const was = JSON.stringify(strip(last(back[0].s)));
      await until(() => JSON.stringify(strip(last(back[0].s))) !== was, 6000);
    }
    for (const h of back) h.s.terminate();
    for (const r of hub.rooms.values()) r.destroy();
    hub.rooms.clear(); for (const s of [...hub.sockets]) hub.closed(s); hub.takeChanged(); storage.clear();
    console.log('  ' + t.game + ': survives a restart');
  }
  // a room that is gone is removed from storage too
  const h = { s: sock(), token: tok() };
  say(h.s, { t: 'create', game: 'ludo', token: h.token, name: 'Host', passcode: '1234' }); await tick();
  flush(); assert.strictEqual(storage.size, 1);
  say(h.s, { t: 'leave' }); await tick(); flush();
  assert.strictEqual(storage.size, 0, 'a room the last player left is removed from storage');
  console.log('rooms survive restarts: ok (Ludo, Snakes, EKAH, Sudoku, Chess, Spades; removed rooms leave storage)');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
