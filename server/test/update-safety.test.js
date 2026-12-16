'use strict';
/* Server updates are safe for players:
   1. every save carries a version; an older save is upgraded, and a save this server can't read (newer, broken) is
      closed politely: the player is told "closed for an update" instead of a blank or a crash;
   2. the time the server was down is given back (chess clock), and a restored room waits for the players who were
      online, so nobody's turn is auto-played or skipped while their phone reconnects. */
process.env.SPEED = '100';
process.env.ROOM_AUTH = 'off';
const assert = require('assert');
const hub = require('../hub');
const persist = require('../persist');

const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const tok = () => 'upd' + (++n) + 'x'.repeat(9);
function sock() {
  const s = { open: true, inbox: [], send(t) { if (this.open) this.inbox.push(JSON.parse(t)); }, ping() {}, terminate() { this.open = false; } };
  hub.connected(s);
  return s;
}
const say = (s, o) => hub.message(s, JSON.stringify(o));
const last = (s, t = 'state') => [...s.inbox].reverse().find((m) => m.t === t);
async function until(pred, ms = 4000) { const end = Date.now() + ms; while (!pred()) { if (Date.now() > end) throw new Error('timeout'); await tick(10); } }

const storage = new Map();
const flush = () => { for (const { code, text } of hub.takeChanged()) { if (text) storage.set(code, text); else storage.delete(code); } };
function wipe() {
  for (const r of hub.rooms.values()) r.destroy();
  hub.rooms.clear();
  for (const s of [...hub.sockets]) hub.closed(s);
}
async function restart(edit) {
  flush(); wipe(); hub.takeChanged();
  if (edit) for (const [k, v] of storage) storage.set(k, edit(v));
  const out = hub.restore([...storage.values()]);
  flush();
  return out;
}
const reset = () => { wipe(); hub.takeChanged(); storage.clear(); };

(async () => {
  // ---- 1. versions
  {
    const h = { s: sock(), token: tok() };
    say(h.s, { t: 'create', game: 'ludo', token: h.token, name: 'Host', passcode: '1234' }); await tick();
    const code = last(h.s).code;
    flush();
    const rec = JSON.parse(storage.get(code));
    assert.strictEqual(rec.v, persist.SAVE_VERSION, 'a save carries the save version');
    assert.strictEqual(typeof rec.savedAt, 'number', 'a save carries the time it was saved');

    // an old (v1) save, without savedAt, is upgraded and loads
    await restart((t) => { const r = JSON.parse(t); r.v = 1; delete r.savedAt; return JSON.stringify(r); });
    assert.ok(hub.rooms.has(code), 'a v1 save is upgraded and loaded');
    assert.ok(storage.has(code), 'the upgraded room stays saved');
    reset();
    console.log('  versions: saves carry v and savedAt; a v1 save loads');
  }
  for (const [what, edit] of [
    ['a save from a newer server', (t) => { const r = JSON.parse(t); r.v = persist.SAVE_VERSION + 1; return JSON.stringify(r); }],
    ['a broken save', (t) => { const r = JSON.parse(t); r.room.seats = 'oops'; return JSON.stringify(r); }],
  ]) {
    const h = { s: sock(), token: tok() };
    say(h.s, { t: 'create', game: 'snakes', token: h.token, name: 'Host', passcode: '1234' }); await tick();
    const code = last(h.s).code;
    await restart(edit);
    assert.ok(!hub.rooms.has(code), what + ': not loaded');
    assert.ok(!storage.has(code), what + ': its old save is removed');

    // the player's phone reconnects: told the room was closed for an update, not a crash
    const back = sock();
    say(back, { t: 'hello', game: 'snakes', code, token: h.token }); await tick();
    const none = last(back, 'none');
    assert.ok(none && none.closed === 'update', what + ': hello says closed for an update');
    say(back, { t: 'join', game: 'snakes', code, token: h.token, name: 'Host', passcode: '1234' }); await tick();
    const err = last(back, 'err');
    assert.ok(err && err.closed === 'update' && /closed for an update/.test(err.msg), what + ': join explains politely');
    // other rooms are not affected
    const other = sock();
    say(other, { t: 'create', game: 'snakes', token: tok(), name: 'New', passcode: '1234' }); await tick();
    assert.ok(last(other) && last(other).code, what + ': a new room can be made');
    reset();
    console.log('  ' + what + ': closed politely, old save removed');
  }
  // garbage text does not stop the other rooms loading
  {
    const h = { s: sock(), token: tok() };
    say(h.s, { t: 'create', game: 'ludo', token: h.token, name: 'Host', passcode: '1234' }); await tick();
    const code = last(h.s).code;
    flush(); wipe(); hub.takeChanged();
    hub.restore(['{not json', storage.get(code)]);
    assert.ok(hub.rooms.has(code), 'a good room loads next to an unreadable one');
    reset();
    console.log('  an unreadable save does not stop the others');
  }

  // ---- 2. time given back
  {
    const g = { kind: 'chess', pauseUntil: 0, game: { turnStart: 1000, abandon: { at: 5000 } } };
    persist.giveBackTime(g, 300);
    assert.deepStrictEqual([g.game.turnStart, g.game.abandon.at], [1300, 5300], 'chess clock and abandon time given back');
    const sn = { kind: 'snakes', pauseUntil: 0, game: { turnStart: 17 } };
    persist.giveBackTime(sn, 300);
    assert.strictEqual(sn.game.turnStart, 17, "Snakes' turnStart is a square, not a time: unchanged");
    const su = { kind: 'sudoku', pauseUntil: 0, game: { startAt: 100, firstFinishAt: 200, endAt: 400 } };
    persist.giveBackTime(su, 50);
    assert.deepStrictEqual([su.game.startAt, su.game.firstFinishAt, su.game.endAt], [150, 250, 450], 'Sudoku race times given back');
  }
  {
    // chess: White moved, Black is thinking; the server is down for 30 s. Black's clock is not charged for it.
    const a = { s: sock(), token: tok() }, b = { s: sock(), token: tok() };
    say(a.s, { t: 'create', game: 'chess', token: a.token, name: 'A', passcode: '1234' }); await tick();
    const code = last(a.s).code;
    say(b.s, { t: 'join', game: 'chess', code, token: b.token, name: 'B', passcode: '1234' }); await tick();
    say(a.s, { t: 'start' }); await until(() => last(a.s).phase !== 'lobby');
    const st = last(a.s), w = st.you === st.colors.w ? a : b;
    say(w.s, { t: 'move', from: 'e2', to: 'e4' }); await tick();
    flush();
    const savedStart = JSON.parse(storage.get(code)).room.game.turnStart;
    await restart((t) => { const r = JSON.parse(t); r.savedAt -= 30000; return JSON.stringify(r); });
    const room = hub.rooms.get(code);
    assert.ok(room.game.turnStart >= savedStart + 30000 - 50, 'chess: the 30 s the server was down is given back');
    reset();
    console.log('  chess: downtime given back to the clock');
  }
  {
    // Ludo, two players, both online at the save. After the restart A's phone reconnects first; it is B's turn and B's
    // phone is still reconnecting. B's turn is NOT auto-played meanwhile; once B is back, the game goes on.
    const a = { s: sock(), token: tok() }, b = { s: sock(), token: tok() };
    say(a.s, { t: 'create', game: 'ludo', token: a.token, name: 'A', passcode: '1234' }); await tick();
    const code = last(a.s).code;
    say(b.s, { t: 'join', game: 'ludo', code, token: b.token, name: 'B', passcode: '1234' }); await tick();
    say(a.s, { t: 'start' });
    await until(() => { const st = last(a.s); return st && st.phase === 'playing'; });
    const st0 = last(a.s);
    const [first, second] = last(a.s).you === st0.turn ? [b, a] : [a, b];   // `second` holds the turn
    const before = last(second.s);
    await restart();
    const room = hub.rooms.get(code);
    assert.ok(room && room.restoring, 'a restored live room waits for its players');
    const f = sock();
    say(f, { t: 'hello', game: 'ludo', code, token: first.token }); await tick();
    assert.ok(last(f) && last(f).code === code, 'the first player is back');
    await tick(400);                                     // many times the auto-play delay at this speed
    assert.deepStrictEqual([room.game.tokens, room.game.dice, room.game.phase], [before.tokens, before.dice, before.stage],
      'the player still reconnecting is not auto-played');
    assert.strictEqual(room.view(before.you).turn, before.you, 'still their turn');
    const hold = last(f, 'hold');
    assert.ok(hold && !hold.done && hold.code === code && hold.left > 0 && hold.left <= 20000, 'the player who is back is told the room is waiting');
    assert.deepStrictEqual(hold.names, [room.seats[before.you].name], 'and for whom');
    const sc = sock();
    say(sc, { t: 'hello', game: 'ludo', code, token: second.token }); await tick();
    assert.ok(!room.restoring, 'the wait ends when everyone is back');
    const done = last(f, 'hold');
    assert.ok(done && done.done && done.all, "the first player is told everyone's back");
    assert.ok(!last(sc, 'hold'), 'the player who was reconnecting gets no waiting message');
    assert.ok(last(sc) && last(sc).you === before.you, 'the player is back in their seat');
    say(sc, { t: 'roll' }); await tick(50);
    assert.ok(!last(sc, 'err'), 'and can play their turn');
    reset();
    console.log('  ludo: a player still reconnecting after a restart is not auto-played; the game goes on when they are back');
  }
  console.log('update safety: ok (versions, polite close, time given back, wait for returning players)');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
