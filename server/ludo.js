'use strict';
/**
 * Royal Club Ludo - rules engine and live room.
 *
 * Rules:
 *  - 2 to 4 real players; the host can start once two or more have joined. Colours: 2 players play red and
 *    yellow (opposite corners), 3 play red, green, yellow, 4 play all four.
 *  - A six is needed to bring a token out onto your start square.
 *  - Tokens move clockwise round the 52-square track, then up their own home lane (5 squares) to the centre.
 *    An exact roll is needed to reach the centre.
 *  - Landing on an opponent cuts it back to its yard, except on the start squares and the starred squares.
 *  - A six, a cut, or bringing a token home gives another roll. Three sixes in a row end the turn.
 *  - Play continues after the first finish, for 2nd and 3rd, until one player is left.
 * The server rolls the die. Clients only send intents: 'start', 'roll', 'move', 'react', 'again', 'leave'.
 */
const crypto = require('crypto');
const { recordWin, recordGame, byPlace, quitters } = require('./results');
const { BOT_DELAY_MS, addBot, removeBot } = require('./room-bots');
const { notify } = require('./notify');
const SKIPS_TO_BOT = 3;            // by turns: after this many missed turns in a row a computer player takes the seat

const COLORS = ['red', 'green', 'yellow', 'blue'];
const START = { red: 0, green: 13, yellow: 26, blue: 39 };
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const REACTIONS = 10;                      // index into the client's quick phrases

/* ---------- pure rules ---------- */
const colorsFor = (n) => (n === 2 ? ['red', 'yellow'] : n === 3 ? ['red', 'green', 'yellow'] : COLORS.slice());

/** `each`: tokens per player, 4 for classic Ludo or 2 for Quick Ludo. */
function newGame(order, each = 4) {
  if (!Array.isArray(order) || order.length < 2 || order.length > 4) throw new Error('Ludo needs 2 to 4 players');
  const cols = colorsFor(order.length), colors = {}, tokens = {}, caps = {};
  order.forEach((s, i) => {
    colors[s] = cols[i];
    tokens[s] = Array.from({ length: each === 2 ? 2 : 4 }, () => ({ s: 'base', r: 0, l: 0 }));
    caps[s] = 0;
  });
  return { order: order.slice(), colors, tokens, caps, turnIdx: 0, sixes: 0, dice: 0, phase: 'roll', moves: [], ranks: [], last: null, n: 0 };
}
const turnOf = (g) => g.order[g.turnIdx];
const absOf = (color, r) => (START[color] + r) % 52;

/** The squares a token passes through for a roll of v, or null if it cannot move. */
function pathOf(g, seat, t, v) {
  if (t.s === 'home') return null;
  if (t.s === 'base') return v === 6 ? [{ s: 'track', r: 0, l: 0 }] : null;
  let s = t.s, r = t.r, l = t.l; const out = [];
  for (let k = 0; k < v; k++) {
    if (s === 'track') { if (r === 50) { s = 'lane'; l = 0; } else r++; }
    else if (s === 'lane') { if (l === 4) s = 'home'; else l++; }
    else return null;
    out.push({ s, r, l });
  }
  return out;
}
const movable = (g, seat, v) => g.tokens[seat].map((t, i) => (pathOf(g, seat, t, v) ? i : -1)).filter((i) => i >= 0);
/** The move to play automatically: only when every legal choice is the same (e.g. all tokens still in the yard). */
function forcedMove(g, seat) {
  const keys = new Set(g.moves.map((i) => { const t = g.tokens[seat][i]; return `${t.s}.${t.r}.${t.l}`; }));
  return keys.size === 1 ? g.moves[0] : null;
}

function advance(g) {
  g.sixes = 0; g.moves = []; g.phase = 'roll';
  do { g.turnIdx = (g.turnIdx + 1) % g.order.length; } while (g.ranks.includes(turnOf(g)));
}

function roll(g, seat, value) {
  if (g.phase === 'gameEnd') throw new Error('The game is over');
  if (seat !== turnOf(g)) throw new Error('It is not your turn');
  if (g.phase !== 'roll') throw new Error('Move a token first');
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Bad roll');
  g.dice = value;
  g.sixes = value === 6 ? g.sixes + 1 : 0;
  const base = { n: ++g.n, kind: 'roll', seat, value };
  if (value === 6 && g.sixes >= 3) { g.last = { ...base, outcome: 'three-sixes' }; advance(g); return g; }
  const moves = movable(g, seat, value);
  if (!moves.length) { g.last = { ...base, outcome: 'none' }; advance(g); return g; }
  g.phase = 'move'; g.moves = moves;
  g.last = { ...base, outcome: 'choose', forced: forcedMove(g, seat) };
  return g;
}

function victimsAt(g, seat, a) {
  const out = [];
  for (const o of g.order) {
    if (o === seat) continue;
    g.tokens[o].forEach((t, i) => { if (t.s === 'track' && absOf(g.colors[o], t.r) === a) out.push({ seat: o, token: i }); });
  }
  return out;
}

function move(g, seat, i) {
  if (g.phase === 'gameEnd') throw new Error('The game is over');
  if (seat !== turnOf(g)) throw new Error('It is not your turn');
  if (g.phase !== 'move') throw new Error('Roll first');
  if (!g.moves.includes(i)) throw new Error('That token cannot move');
  const tok = g.tokens[seat][i], from = { ...tok }, steps = pathOf(g, seat, tok, g.dice);
  Object.assign(tok, steps[steps.length - 1]);
  const cuts = [];
  if (tok.s === 'track') {
    const a = absOf(g.colors[seat], tok.r);
    if (!SAFE.has(a)) for (const v of victimsAt(g, seat, a)) {
      const vt = g.tokens[v.seat][v.token];
      cuts.push({ ...v, from: { ...vt } });
      Object.assign(vt, { s: 'base', r: 0, l: 0 });
    }
  }
  g.caps[seat] += cuts.length;
  const home = tok.s === 'home';
  let finished = false;
  if (g.tokens[seat].every((t) => t.s === 'home')) { g.ranks.push(seat); finished = true; }
  const bonus = !finished && (g.dice === 6 || cuts.length > 0 || home);
  g.last = { n: ++g.n, kind: 'move', seat, token: i, from, steps, cuts, home, finished, bonus, value: g.dice };
  g.moves = [];
  const left = g.order.filter((s) => !g.ranks.includes(s));
  if (left.length <= 1) { g.ranks.push(...left); g.phase = 'gameEnd'; return g; }
  if (bonus) { g.phase = 'roll'; if (g.dice !== 6) g.sixes = 0; }
  else advance(g);
  return g;
}

/* The computer player, and the move the game plays for a player who is away or out of time. The same player as the
   website's (web/src/ludo/engine.ts bestMove): cuts whenever it can (the leader's tokens first), brings tokens out on
   a six, runs from danger, heads for safe squares and the home lane, and reads the board one roll ahead. */
const walked = (t) => (t.s === 'base' ? 0 : t.s === 'track' ? t.r + 1 : t.s === 'lane' ? 52 + t.l : 57);
/** Chance that a token on track square `a` is cut before its owner moves again (7-12 away needs a six first). */
function hitChance(g, tokens, seat, a) {
  if (SAFE.has(a)) return 0;
  let miss = 1;
  for (const o of g.order) {
    if (o === seat || g.ranks.includes(o)) continue;
    let p = 0;
    for (const t of tokens[o]) {
      if (t.s !== 'track') continue;
      const d = (a - absOf(g.colors[o], t.r) + 52) % 52;
      if (d < 1 || d > 12 || t.r + d > 50) continue;      // out of reach, or that token turns into its home lane first
      p += d <= 6 ? 1 / 6 : 1 / 36;
    }
    miss *= 1 - Math.min(p, 0.6);
  }
  return 1 - miss;
}
/** [expected loss if my exposed tokens get cut, value of the opponent tokens I am lined up to catch next turn] */
function exposure(g, tokens, seat) {
  const color = g.colors[seat];
  let risk = 0, chase = 0;
  for (const t of tokens[seat]) {
    if (t.s !== 'track') continue;
    const a = absOf(color, t.r);
    risk += hitChance(g, tokens, seat, a) * (walked(t) + 10);
    for (const o of g.order) {
      if (o === seat || g.ranks.includes(o)) continue;
      for (const u of tokens[o]) {
        if (u.s !== 'track') continue;
        const b = absOf(g.colors[o], u.r), d = (b - a + 52) % 52;
        if (d >= 1 && d <= 6 && !SAFE.has(b) && t.r + d <= 50) chase += (walked(u) + 10) / 6;
      }
    }
  }
  return [risk, chase];
}
function bestMove(g, seat) {
  if (g.moves.length === 1) return g.moves[0];
  const color = g.colors[seat], v = g.dice;
  const attackers = (a) => {                     // opponent tokens 1-6 squares behind square a
    let n = 0;
    for (const o of g.order) {
      if (o === seat || g.ranks.includes(o)) continue;
      for (const t of g.tokens[o]) { if (t.s !== 'track') continue; const d = (a - absOf(g.colors[o], t.r) + 52) % 52; if (d >= 1 && d <= 6) n++; }
    }
    return n;
  };
  const total = (o) => g.tokens[o].reduce((m, t) => m + walked(t), 0);
  const leader = Math.max(...g.order.filter(o => o !== seat && !g.ranks.includes(o)).map(total));
  const [risk0, chase0] = exposure(g, g.tokens, seat);
  const scored = g.moves.map(i => {
    const tokens = {};
    for (const o of g.order) tokens[o] = g.tokens[o].map(t => ({ ...t }));
    const t = tokens[seat][i], from = { ...t }, steps = pathOf(g, seat, t, v), f = steps[steps.length - 1];
    Object.assign(t, f);
    let s = 0;
    if (from.s === 'base') s += 55;                      // a six: bring a token out
    if (f.s === 'home') s += 95;
    if (f.s === 'lane' && from.s === 'track') s += 45;   // into the safety of the home lane
    if (f.s === 'track') {
      const a = absOf(color, f.r);
      if (SAFE.has(a)) s += 22;
      else {
        for (const o of g.order) {
          if (o === seat) continue;
          for (const u of tokens[o]) if (u.s === 'track' && absOf(g.colors[o], u.r) === a) {
            s += (130 + u.r) * (total(o) === leader ? 1.15 : 1);      // a cut, the leader's tokens first
            Object.assign(u, { s: 'base', r: 0, l: 0 });
          }
        }
        s -= 19 * attackers(a);
      }
    }
    if (from.s === 'track') { const a0 = absOf(color, from.r); if (!SAFE.has(a0)) s += 14 * attackers(a0); }   // run from danger
    s += (f.s === 'track' ? f.r : f.s === 'lane' ? 51 + f.l : 57) * 0.35;
    const [risk1, chase1] = exposure(g, tokens, seat);
    s += -(risk1 - risk0) + 0.5 * (chase1 - chase0);     // one roll ahead: how exposed I am, who I can catch next
    return { i, s };
  });
  const top = Math.max(...scored.map(x => x.s));
  const near = scored.filter(x => x.s >= top - 2);        // a real player doesn't split hairs between near-equal moves
  return near[Math.floor(Math.random() * near.length)].i;
}

/** How long clients spend animating an event. The server waits this long before the next one. */
const ANIM = { die: 1000, step: 160, cut: 550, home: 350, pass: 450 };
function animMs(last) {
  if (!last) return 0;
  if (last.kind === 'roll') return ANIM.die + (last.outcome === 'choose' ? 100 : ANIM.pass);
  return last.steps.length * ANIM.step + (last.cuts.length ? ANIM.cut : 0) + (last.home ? ANIM.home : 0) + 200;
}

/* ---------- live room ---------- */
const TURN_SECS = 30;              // time to roll, and again to choose a token, before the game plays for you
const AWAY_DELAY_MS = 1500;        // a player who left / is offline / missed 2 turns is played for after this
const AWAY_AFTER_MISSES = 2;

class LudoRoom {
  /** opts.quick: Quick Ludo (2 tokens each), chosen by the host when creating the room. */
  constructor(code, passcode, speed = 1, opts = {}) {
    this.kind = 'ludo';
    this.quick = !!(opts && opts.quick);
    this.code = code;
    this.passcode = passcode;
    this.speed = speed;
    this.seats = [null, null, null, null];
    this.hostToken = null;
    this.game = null;
    this.timer = null;
    this.deadline = null;
    this.pauseUntil = 0;
    this.lastReact = [0, 0, 0, 0];
    this.lastActive = Date.now();
  }

  ms(n) { return n / this.speed; }
  humans() { return this.seats.filter((s) => s && !s.bot); }
  connectedHumans() { return this.humans().filter((s) => s.connected); }
  seatOf(token) { return this.seats.findIndex((s) => s && !s.bot && s.token === token); }
  hostSeat() {
    // The host is whoever created the room. If the host drops out (closed the app, lost signal), a player who is still
    // connected takes over, so someone can always start, change settings and see the room code and passcode.
    const live = (k) => k >= 0 && !!this.seats[k] && !this.seats[k].bot && this.seats[k].connected;
    let i = this.seatOf(this.hostToken);
    if (!live(i)) {
      const j = this.seats.findIndex((_s, k) => live(k));
      if (j >= 0) i = j;
      else if (i < 0) i = this.seats.findIndex((s) => s && !s.bot);
      this.hostToken = i >= 0 ? this.seats[i].token : null;
    }
    return i;
  }
  isAway(seat) { const s = this.seats[seat]; return !s || (!s.bot && !this.turns && (!s.connected || s.missed >= AWAY_AFTER_MISSES)); }
  isBot(seat) { const s = this.seats[seat]; return !!(s && s.bot); }

  view(seat) {
    const g = this.game;
    const base = {
      t: 'state', game: 'ludo', code: this.code, passcode: this.passcode, now: Date.now(), you: seat, quick: this.quick,
      host: this.hostSeat() === seat, hostSeat: this.hostSeat(),
      phase: g ? (g.phase === 'gameEnd' ? 'gameEnd' : 'playing') : 'lobby',
      seats: this.seats.map((s, i) => (s ? { seat: i, name: s.name, av: s.av || null, bot: !!s.bot, connected: !!s.bot || s.connected, away: g ? this.isAway(i) : false } : null)),
    };
    if (!g) return base;
    return {
      ...base,
      order: g.order, colors: g.colors, tokens: g.tokens, turn: turnOf(g), stage: g.phase, dice: g.dice, sixes: g.sixes,
      moves: g.moves, ranks: g.ranks, last: g.last, deadline: this.turns ? null : this.deadline, moving: Date.now() < this.pauseUntil,
      turns: this.turns ? { hours: this.turns.hours, due: this.turnDue || null } : undefined,
      winCounts: this.resultSaved ? !!this.winCounts : undefined,   // the 1st place counts toward token unlocks
    };
  }

  broadcast() {
    for (let i = 0; i < 4; i++) {
      const s = this.seats[i];
      if (s && s.ws && s.ws.open) s.ws.send(JSON.stringify(this.view(i)));
    }
  }

  start() {
    if (this.game) return;
    const seated = this.humans();
    if (this.seats.filter(Boolean).length < 2) throw new Error('At least two players are needed to start - invite a friend or add a computer player');
    if (seated.some((s) => !s.connected)) throw new Error('Wait until every player in the room is online');
    this.newGame();
  }

  newGame() {
    const order = this.seats.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
    this.game = newGame(order, this.quick ? 2 : 4);
    this.game.turnIdx = this.turns ? 0 : crypto.randomInt(order.length);   // by turns: whoever started the game rolls first
    this.turnSeat = null; this.turnDue = null;
    for (const s of this.humans()) s.missed = 0;
    // who was a real, signed-in player when the game started (a seat a bot later takes over still counts as real)
    this.realAtStart = this.seats.map((s) => (s && !s.bot && s.uid ? s.uid : null));
    this.winCounts = false;
    this.resultSaved = false;
    this.statsSaved = false;
    this.pauseUntil = 0;
    this.schedule();
  }

  clearTimer() { if (this.timer) clearTimeout(this.timer); this.timer = null; this.deadline = null; }

  schedule() {
    this.clearTimer();
    const g = this.game;
    if (!g || g.phase === 'gameEnd') return this.broadcast();
    if (this.turns) return this.scheduleTurns();
    if (this.connectedHumans().length === 0) return;                 // nobody here: the game pauses
    const at = (delay, fn) => { this.timer = setTimeout(() => { this.timer = null; fn(); }, Math.max(0, delay)); };
    const wait = this.pauseUntil - Date.now();
    if (wait > 0) { at(wait, () => this.schedule()); return this.broadcast(); }
    const seat = turnOf(g);
    if (g.phase === 'move') {
      const forced = forcedMove(g, seat);
      if (forced !== null) at(this.ms(250), () => this.autoMove(seat, false, forced));
      else if (this.isBot(seat)) at(this.ms(BOT_DELAY_MS * .7), () => this.autoMove(seat, false));
      else if (this.isAway(seat)) at(this.ms(AWAY_DELAY_MS), () => this.autoMove(seat, false));
      else { const limit = this.ms(TURN_SECS * 1000); this.deadline = Date.now() + limit; at(limit, () => this.autoMove(seat, true)); }
    } else if (this.isBot(seat)) at(this.ms(BOT_DELAY_MS), () => this.autoRoll(seat, false));
    else if (this.isAway(seat)) at(this.ms(AWAY_DELAY_MS), () => this.autoRoll(seat, false));
    else { const limit = this.ms(TURN_SECS * 1000); this.deadline = Date.now() + limit; at(limit, () => this.autoRoll(seat, true)); }
    this.broadcast();
  }

  /* ---------- by turns: hours (not seconds) to roll and move; nobody needs to be online ---------- */
  scheduleTurns() {
    const g = this.game;
    const at = (delay, fn) => { this.timer = setTimeout(() => { this.timer = null; fn(); }, Math.min(Math.max(0, delay), 2 ** 31 - 1)); };
    const wait = this.pauseUntil - Date.now();
    if (wait > 0) { at(wait, () => this.schedule()); return this.broadcast(); }
    const seat = turnOf(g);
    if (this.turnSeat !== seat) {                    // a new player's turn: their clock starts and they hear about it
      this.turnSeat = seat; this.turnDue = Date.now() + this.turns.hours * 3600e3; this.reminded = false; this.nudged = false;
      this.turns.at = Date.now();
      const s = this.seats[seat];
      if (s && !s.bot && g.last) {
        const last = g.last && this.seats[g.last.seat];
        const what = !g.last ? 'The game has started' : last ? (g.last.kind === 'roll' ? `${last.name} rolled a ${g.last.value}` : g.last.kind === 'skip' ? `${last.name}'s turn was skipped` : g.last.cuts && g.last.cuts.length ? `${last.name} cut a token` : `${last.name} moved`) : 'Your turn';
        notify(s.uid, { title: 'Your turn in Ludo 🎲', body: `${what}. Roll when you're free.`, code: this.code, game: 'ludo' });
      }
    }
    if (g.phase === 'move') {
      const forced = forcedMove(g, seat);
      if (forced !== null) { at(this.ms(250), () => this.autoMove(seat, false, forced)); return this.broadcast(); }
    }
    if (this.isBot(seat)) at(this.ms(BOT_DELAY_MS), () => (g.phase === 'move' ? this.autoMove(seat, false) : this.autoRoll(seat, false)));
    else at(this.wakeAt() - Date.now() + 20, () => this.checkDue());
    this.broadcast();
  }
  /** When this room next needs the server: soon while the computer or an animation is playing, else the deadline. */
  wakeAt() {
    const g = this.game;
    if (!this.turns || !g || g.phase === 'gameEnd') return null;
    const seat = turnOf(g);
    if (Date.now() < this.pauseUntil || this.isBot(seat) || this.turnSeat !== seat || (g.phase === 'move' && forcedMove(g, seat) !== null)) return Date.now() + 1500;
    return this.reminded ? this.turnDue : this.turnDue - this.turns.hours * 1800e3;
  }
  checkDue(now = Date.now()) {
    const g = this.game;
    if (!this.turns || !g || g.phase === 'gameEnd') return;
    const seat = turnOf(g), s = this.seats[seat];
    if (now < this.pauseUntil || this.isBot(seat) || this.turnSeat !== seat) return this.schedule();
    if (this.turnDue && now >= this.turnDue) return this.skipTurn(seat);
    if (this.turnDue && !this.reminded && now >= this.turnDue - this.turns.hours * 1800e3) {
      this.reminded = true;
      const left = Math.max(1, Math.round((this.turnDue - now) / 3600e3));
      if (s) notify(s.uid, { title: `${left} hour${left === 1 ? '' : 's'} left ⏳`, body: 'Your Ludo turn is waiting. Roll before your turn is skipped.', code: this.code, game: 'ludo' });
    }
    this.schedule();
  }
  /** Time ran out: the turn passes on. After SKIPS_TO_BOT missed turns in a row the computer plays that seat. */
  skipTurn(seat) {
    const g = this.game, s = this.seats[seat];
    s.skips = (s.skips || 0) + 1;
    g.last = { n: ++g.n, kind: 'skip', seat };
    if (s.skips >= SKIPS_TO_BOT) {
      s.bot = true; s.tookOver = true;
      notify(s.uid, { title: 'A computer player took your seat', body: 'You missed 3 Ludo turns in a row, so the computer is playing for you.', code: this.code, game: 'ludo' });
    }
    advance(g);
    this.turnSeat = null;
    this.schedule();
  }

  after() { this.pauseUntil = Date.now() + this.ms(animMs(this.game.last)); this.schedule(); }
  doRoll(seat) { roll(this.game, seat, crypto.randomInt(1, 7)); this.after(); }
  doMove(seat, i) { move(this.game, seat, i); this.saveResult(); this.after(); }

  /** As soon as someone finishes 1st: a 1st place against at least one other real player counts as a win on the
      winner's account (play goes on for 2nd and 3rd). */
  saveResult() {
    const g = this.game;
    if (g && g.phase === 'gameEnd' && !this.statsSaved) {        // game over: everyone's stats (places 1st-4th)
      this.statsSaved = true;
      recordGame('ludo', byPlace(g.ranks, this.realAtStart || [], quitters(this.seats, this.realAtStart || [])));
      if (this.turns) {
        this.turns.at = Date.now();
        const PLACE = ['1st', '2nd', '3rd', '4th'], winner = this.seats[g.ranks[0]];
        g.ranks.forEach((seat, k) => {
          const s = this.seats[seat];
          if (s && s.uid) notify(s.uid, { title: k === 0 ? 'You won Ludo! 👑' : 'Ludo game over',
            body: k === 0 ? 'You finished 1st. Tap for a rematch.' : `${winner ? winner.name : 'A player'} won. You finished ${PLACE[k]}.`, code: this.code, game: 'ludo' });
        });
      }
    }
    if (!g || !g.ranks.length || this.resultSaved) return;
    this.resultSaved = true;
    const winner = g.ranks[0], uid = (this.realAtStart || [])[winner];
    const others = (this.realAtStart || []).filter((u, i) => u && i !== winner && u !== uid);
    this.winCounts = !!uid && others.length > 0;
    if (this.winCounts) recordWin(uid, 'ludo');
  }

  autoRoll(seat, missed) {
    try {
      const g = this.game;
      if (!g || g.phase !== 'roll' || turnOf(g) !== seat) return this.schedule();
      if (missed && this.seats[seat] && !this.seats[seat].bot) this.seats[seat].missed++;
      this.doRoll(seat);
    } catch (e) { console.error('ludo autoRoll', e); this.schedule(); }
  }
  autoMove(seat, missed, forced = null) {
    try {
      const g = this.game;
      if (!g || g.phase !== 'move' || turnOf(g) !== seat) return this.schedule();
      if (missed && this.seats[seat] && !this.seats[seat].bot) this.seats[seat].missed++;
      this.doMove(seat, forced !== null ? forced : bestMove(g, seat));
    } catch (e) { console.error('ludo autoMove', e); this.schedule(); }
  }

  /** Messages from a seated player. Returns true when the player left the room. */
  handle(seat, m) {
    const g = this.game;
    if (this.turns && ['addBot', 'removeBot', 'start', 'again'].includes(m.t)) throw new Error('Start a new game by turns from My games');
    switch (m.t) {
      case 'addBot': return addBot(this, seat);
      case 'removeBot': return removeBot(this, seat);
      case 'start':
        if (this.hostSeat() !== seat) throw new Error('Only the host can start the game');
        return this.start();
      case 'again':
        if (this.hostSeat() !== seat) throw new Error('Only the host can start a new game');
        if (g && g.phase === 'gameEnd') this.newGame();
        return;
      case 'roll':
      case 'move': {
        if (!g) throw new Error('The game has not started');
        if (g.phase === 'gameEnd') throw new Error('The game is over');
        if (turnOf(g) !== seat) throw new Error('It is not your turn');
        if (Date.now() < this.pauseUntil) throw new Error('Wait for the last move to finish');
        this.seats[seat].missed = 0; this.seats[seat].skips = 0;
        return m.t === 'roll' ? this.doRoll(seat) : this.doMove(seat, Number(m.token));
      }
      case 'react': {
        const i = Number(m.i), now = Date.now();
        if (!Number.isInteger(i) || i < 0 || i >= REACTIONS || now - this.lastReact[seat] < 1200) return;
        this.lastReact[seat] = now;
        const out = JSON.stringify({ t: 'react', game: 'ludo', seat, i });
        for (const s of this.seats) if (s && s.ws && s.ws.open) s.ws.send(out);
        return;
      }
      case 'leave': {
        const s = this.seats[seat];
        if (this.turns) { s.ws = null; s.connected = false; this.broadcast(); return true; }   // by turns: the game waits for them
        if (!g) {                                   // lobby: free the seat
          this.seats[seat] = null;
          if (this.humans().length === 0) this.destroy(); else this.broadcast();
        } else {                                    // in a game: the game plays for them; they may rejoin from the same device
          s.ws = null; s.connected = false; s.quit = true;   // leaving a game counts as a loss unless they come back
          if (this.connectedHumans().length === 0) this.clearTimer(); else this.onTurnHolderChange(seat);
        }
        return true;
      }
      default:
        return;
    }
  }

  onDetach(seat) {
    if (this.turns) return this.broadcast();
    if (!this.game) return this.broadcast();
    if (this.connectedHumans().length === 0) return this.clearTimer();
    this.onTurnHolderChange(seat);
  }

  onTurnHolderChange(seat) {
    const g = this.game;
    if (g && g.phase !== 'gameEnd' && turnOf(g) === seat) this.schedule(); else this.broadcast();
  }

  destroy() { this.clearTimer(); this.dead = true; for (const s of this.seats) if (s && s.ws) s.ws.terminate(); }
}

module.exports = { COLORS, START, SAFE, TURN_SECS, ANIM, newGame, roll, move, movable, pathOf, bestMove, forcedMove, animMs, turnOf, absOf, LudoRoom };
