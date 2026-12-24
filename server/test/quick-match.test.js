'use strict';
process.env.SPEED = '20';        // shorten every timer: the 10 s wait becomes 0.5 s
const assert = require('assert');
const { server, rooms } = require('../server');

/* Quick match (Ludo, Snakes & Ladders, EKAH): two players who tap Quick match land at the same table, a player who
   leaves before the start is dropped, computer players with names fill the empty seats, and the game starts. */
const open = (port) => new Promise((res, rej) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const c = { ws, state: null, qm: null, errs: [], waiters: [] };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'state') c.state = m; else if (m.t === 'qm') c.qm = m; else if (m.t === 'err') c.errs.push(m.msg);
    c.waiters = c.waiters.filter((w) => !w());
  };
  ws.onopen = () => res(c); ws.onerror = rej;
  c.send = (o) => ws.send(JSON.stringify(o));
  c.until = (pred, ms = 8000) => new Promise((ok, no) => {
    if (pred()) return ok();
    const to = setTimeout(() => no(new Error('timeout; state=' + JSON.stringify(c.state && { phase: c.state.phase, seats: c.state.seats }) + ' errs=' + c.errs)), ms);
    c.waiters.push(() => { if (pred()) { clearTimeout(to); ok(); return true; } return false; });
  });
  return c;
});
const tok = () => 'tok' + Math.random().toString(36).slice(2, 12).padEnd(10, 'x');
const started = (st) => st && st.phase && st.phase !== 'lobby';

server.listen(0, async () => {
  try {
    const port = server.address().port;
    for (const game of ['ludo', 'snakes', 'ekah']) {
      const [a, b, c] = await Promise.all([open(port), open(port), open(port)]);
      a.send({ t: 'quick', game, token: tok(), name: 'Asha' }); await a.until(() => a.state && a.qm);
      assert(a.qm.left > 0, 'a wait time is sent');
      b.send({ t: 'quick', game, token: tok(), name: 'Bala' }); await b.until(() => b.state);
      assert.strictEqual(b.state.code, a.state.code, 'the second player joins the same table');
      c.send({ t: 'quick', game, token: tok(), name: 'Chitra' }); await c.until(() => c.state);
      c.send({ t: 'leave' }); await new Promise((r) => setTimeout(r, 20));   // leaves before the start
      await a.until(() => started(a.state));
      const seats = a.state.seats.filter(Boolean);
      assert.strictEqual(seats.length, 4, game + ': four at the table');
      assert.deepStrictEqual(seats.filter((s) => !s.bot).map((s) => s.name).sort(), ['Asha', 'Bala']);
      const botNames = seats.filter((s) => s.bot).map((s) => s.name);
      assert.strictEqual(botNames.length, 2); assert(botNames.every((n) => !/Computer/.test(n)), 'computer players have names');
      assert.strictEqual(new Set(seats.map((s) => s.name)).size, 4, 'no two players share a name');
      // a new quick match does not join a table that has started
      const d = await open(port);
      d.send({ t: 'quick', game, token: tok(), name: 'Dev' }); await d.until(() => d.state);
      assert.notStrictEqual(d.state.code, a.state.code);
      // a lone player who goes offline: the table closes instead of starting
      const dc = d.state.code; d.ws.close();
      await new Promise((r) => setTimeout(r, 900));
      assert(!rooms.has(dc), 'an empty quick table closes');
      for (const k of [a, b, c]) k.ws.close();
      rooms.delete(a.state.code);
      console.log(`${game} quick match: ok (players meet, a leaver is dropped, named computers fill seats, game starts)`);
    }
    server.close(); process.exit(0);
  } catch (e) { console.error(e); process.exit(1); }
});
