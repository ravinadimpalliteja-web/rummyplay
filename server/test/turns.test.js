'use strict';
/* Games by turns: start with a friend, move whenever, nudge, halfway reminder, time running out, Ludo skips and the
   computer taking a seat, the server sleeping between deadlines, and saving/restoring. */
const assert = require('assert');
const { server, rooms } = require('../server');
const hub = require('../hub');
const auth = require('../auth');
const persist = require('../persist');
const { sent, policy } = require('../notify');
policy.on = false;   // reminder limits are checked in notify.test.js

const U = { a: '11111111-1111-4111-8111-111111111111', b: '22222222-2222-4222-8222-222222222222', c: '33333333-3333-4333-8333-333333333333', x: '44444444-4444-4444-8444-444444444444' };
const NAME = { [U.a]: 'Priya', [U.b]: 'Ravi', [U.c]: 'Anu', [U.x]: 'Stranger' };
auth.setVerifier(async (t) => { const id = t.replace(/^tk-/, ''); if (!NAME[id]) throw new auth.AuthError('Sign in again'); return { id, username: NAME[id] }; });
auth.setFriendsLookup(async (_t, uid) => new Set(uid === U.x ? [] : [U.a, U.b, U.c].filter((u) => u !== uid)));
const api = (uid, method, path, body) => hub.turnsApi(method, path, body, 'tk-' + uid);
const alerts = (uid) => sent.filter((m) => m.uid === uid);

const open = (port) => new Promise((res, rej) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const c = { ws, state: null, errs: [], waiters: [] };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'state') c.state = m; else if (m.t === 'err') c.errs.push(m.msg); c.waiters = c.waiters.filter((w) => !w()); };
  ws.onopen = () => res(c); ws.onerror = rej;
  c.send = (o) => ws.send(JSON.stringify(o));
  c.until = (pred, ms = 6000) => new Promise((ok, no) => {
    if (pred()) return ok();
    const to = setTimeout(() => no(new Error('timeout; errs=' + c.errs)), ms);
    c.waiters.push(() => { if (pred()) { clearTimeout(to); ok(); return true; } return false; });
  });
  return c;
});
const tok = () => 'tok' + Math.random().toString(36).slice(2, 12).padEnd(10, 'x');

server.listen(0, async () => {
  try {
    const port = server.address().port;

    /* 1. Starting: only signed-in players, only friends, Chess needs exactly one friend. */
    let [st, out] = await hub.turnsApi('GET', '/turns/mine', null, 'nope'); assert.strictEqual(st, 401);
    [st, out] = await api(U.x, 'POST', '/turns/new', { game: 'chess', friends: [{ id: U.a, name: 'Priya' }] });
    assert.strictEqual(st, 400); assert(/friends/.test(out.error));
    [st, out] = await api(U.a, 'POST', '/turns/new', { game: 'chess', friends: [{ id: U.b }, { id: U.c }] }); assert.strictEqual(st, 400);
    [st, out] = await api(U.a, 'POST', '/turns/new', { game: 'snakes', friends: [{ id: U.b }] }); assert.strictEqual(st, 400);
    [st, out] = await api(U.a, 'POST', '/turns/new', { game: 'chess', hours: 24, friends: [{ id: U.b, name: 'Ravi', av: 'p0' }], av: 'p3' });
    assert.strictEqual(st, 200, JSON.stringify(out));
    const code = out.code, room = rooms.get(code);
    assert(room.turns && room.game.phase === 'playing');
    assert(alerts(U.b).some((m) => /challenged you to Chess/.test(m.title)), 'the friend hears about the challenge');
    assert.strictEqual(hub.busy(), false, 'a game by turns alone does not keep the server awake');
    assert(hub.nextWake() > Date.now() + 11 * 3600e3, 'the next wake-up is the halfway reminder');

    let [, mine] = await api(U.a, 'GET', '/turns/mine');
    assert.strictEqual(mine.games.length, 1); assert.strictEqual(mine.games[0].yourTurn, true); assert.strictEqual(mine.games[0].players.length, 2);
    [, mine] = await api(U.b, 'GET', '/turns/mine'); assert.strictEqual(mine.games[0].yourTurn, false); assert.strictEqual(mine.games[0].turnName, 'Priya');
    [, mine] = await api(U.c, 'GET', '/turns/mine'); assert.strictEqual(mine.games.length, 0, 'other players do not see it');

    /* 2. Playing: open the game with the account (not the device), move; the friend is told; nobody else may open it. */
    const a = await open(port), ta = tok();
    a.send({ t: 'turnOpen', code, token: ta, auth: 'tk-' + U.x }); await a.until(() => a.errs.length); assert(/not found/.test(a.errs.pop()));
    a.send({ t: 'turnOpen', code, token: ta, auth: 'tk-' + U.a, av: 'p3' }); await a.until(() => a.state);
    assert.strictEqual(a.state.color, 'w'); assert.strictEqual(a.state.turns.hours, 24); assert(a.state.turns.due > Date.now());
    assert.strictEqual(a.state.clock, null, 'no chess clock in games by turns');
    a.send({ t: 'start' }); await a.until(() => a.errs.length); assert(/My games/.test(a.errs.pop()));
    a.send({ t: 'move', from: 'e2', to: 'e4' }); await a.until(() => a.state.sans.length === 1);
    assert(alerts(U.b).some((m) => /Priya moved in Chess/.test(m.title) && /e4/.test(m.body)));
    [, mine] = await api(U.b, 'GET', '/turns/mine'); assert.strictEqual(mine.games[0].yourTurn, true); assert.strictEqual(mine.games[0].last, 'Priya played e4');
    a.send({ t: 'leave' }); await new Promise((r) => setTimeout(r, 100));
    assert(rooms.has(code) && room.seats[0], 'leaving keeps the seat in a game by turns');

    /* 3. Nudge: once per turn, only the player waiting. */
    [st, out] = await api(U.b, 'POST', '/turns/nudge', { code }); assert.strictEqual(st, 400, 'nothing to nudge on your own turn');
    [st, out] = await api(U.a, 'POST', '/turns/nudge', { code }); assert.strictEqual(st, 200);
    assert(alerts(U.b).some((m) => /nudged you/.test(m.title)));
    [st, out] = await api(U.a, 'POST', '/turns/nudge', { code }); assert.strictEqual(st, 400); assert(/Already nudged/.test(out.error));

    /* 4. Reconnect from the same device with hello (like any room), and the friend moves from another device. */
    const b = await open(port), tb = tok();
    b.send({ t: 'turnOpen', code, token: tb, auth: 'tk-' + U.b }); await b.until(() => b.state);
    b.send({ t: 'move', from: 'e7', to: 'e5' }); await b.until(() => b.state.sans.length === 2);
    const a2 = await open(port); a2.send({ t: 'hello', game: 'chess', code, token: ta }); await a2.until(() => a2.state && a2.state.sans.length === 2);
    assert.strictEqual(room.game.nudged, false, 'a move clears the nudge');

    /* 5. Saved and loaded back (a deploy): the game, its deadline and the reserved seats survive. */
    const copy = persist.load(persist.save(room), (kind, c, p, sp) => new (require('../chess').ChessRoom)(c, p, sp));
    assert.strictEqual(copy.turns.hours, 24); assert.strictEqual(copy.game.chess.history().length, 2); assert.strictEqual(copy.game.due, room.game.due);
    assert.strictEqual(copy.seats[1].uid, U.b);

    /* 6. Halfway reminder, then time runs out: the player to move (Priya, White) loses. */
    room.game.due = Date.now() + 3 * 3600e3; hub.runDue();
    assert(alerts(U.a).some((m) => /hours left/.test(m.title)), 'reminder halfway');
    room.game.due = Date.now() - 1; hub.runDue();
    assert.strictEqual(room.game.phase, 'gameEnd'); assert.strictEqual(room.game.result.reason, 'no move in time');
    [, mine] = await api(U.a, 'GET', '/turns/mine'); assert.strictEqual(mine.games[0].result, 'lost');
    [, mine] = await api(U.b, 'GET', '/turns/mine'); assert.strictEqual(mine.games[0].result, 'won');
    assert(alerts(U.b).some((m) => /You won/.test(m.title)));

    /* 7. Ludo with two friends: the starter rolls first; time runs out -> skipped; 3 misses -> the computer plays. */
    [st, out] = await api(U.a, 'POST', '/turns/new', { game: 'ludo', hours: 12, friends: [{ id: U.b, name: 'Ravi' }, { id: U.c, name: 'Anu' }] });
    assert.strictEqual(st, 200, JSON.stringify(out));
    const lr = rooms.get(out.code);
    assert.strictEqual(lr.game.order[lr.game.turnIdx], 0, 'the starter rolls first');
    assert(alerts(U.c).some((m) => /challenged you to Ludo/.test(m.title)));
    const la = await open(port); la.send({ t: 'turnOpen', code: lr.code, token: tok(), auth: 'tk-' + U.a }); await la.until(() => la.state && la.state.turns);
    assert.strictEqual(la.state.deadline, null, 'no 30-second timer in games by turns');
    let guard = 0;
    while (lr.game.order[lr.game.turnIdx] === 0 && guard++ < 20) {
      await new Promise((r) => setTimeout(r, Math.max(0, lr.pauseUntil - Date.now()) + 30));
      if (lr.game.order[lr.game.turnIdx] !== 0) break;
      la.send({ t: lr.game.phase === 'move' ? 'move' : 'roll', token: lr.game.moves[0] });
      await new Promise((r) => setTimeout(r, 120));
    }
    await new Promise((r) => setTimeout(r, Math.max(0, lr.pauseUntil - Date.now()) + 400));
    const next = lr.game.order[lr.game.turnIdx];
    assert.notStrictEqual(next, 0, 'the turn passed on');
    assert(alerts(lr.seats[next].uid).some((m) => /Your turn in Ludo/.test(m.title)));
    const victim = lr.seats[1];
    for (let k = 0; k < 40 && !victim.bot; k++) {      // keep timing out everyone except Priya, who keeps playing
      const t = lr.game.order[lr.game.turnIdx];
      if (lr.pauseUntil > Date.now() || lr.isBot(t)) { await new Promise((r) => setTimeout(r, Math.max(0, lr.pauseUntil - Date.now()) + 60)); continue; }
      if (t === 0) { la.send({ t: lr.game.phase === 'move' ? 'move' : 'roll', token: lr.game.moves[0] }); await new Promise((r) => setTimeout(r, 120)); continue; }
      if (lr.turnSeat !== t) { lr.schedule(); continue; }
      lr.turnDue = Date.now() - 1; hub.runDue();
    }
    assert(victim.bot && victim.tookOver, 'after 3 missed turns the computer plays that seat');
    assert(alerts(victim.uid).some((m) => /computer player took your seat/.test(m.title)));
    assert.strictEqual(lr.game.last.kind === 'skip' || lr.game.last.kind === 'roll' || lr.game.last.kind === 'move', true);

    /* 8. Limits and housekeeping. */
    for (let i = 0; i < 9; i++) await api(U.a, 'POST', '/turns/new', { game: 'chess', friends: [{ id: U.c, name: 'Anu' }] });
    [st, out] = await api(U.a, 'POST', '/turns/new', { game: 'chess', friends: [{ id: U.c, name: 'Anu' }] });
    assert.strictEqual(st, 400); assert(/10 games/.test(out.error));
    room.turns.at = Date.now() - 4 * 24 * 3600e3; for (const s of room.seats) { s.connected = false; }
    hub.sweep(); assert(!rooms.has(code), 'finished games leave My games after 3 days');
    assert(rooms.has(lr.code), 'running games stay');

    console.log('turns: all checks passed');
    process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
