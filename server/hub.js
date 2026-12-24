'use strict';
const { pickHost, retoken } = require('./host');
/**
 * Royal Club rooms: the part every room server shares (Render/Node in server.js, Cloudflare in cloudflare/worker.mjs).
 * It keeps the rooms in memory and runs them; the host only has to pass in sockets with this shape:
 *   ws.open (bool), ws.send(text), ws.ping(), ws.terminate()
 * and call connected(ws), message(ws, text) and closed(ws), plus heartbeat() every 20 s and sweep() every minute.
 *
 * Rules built in: four REAL players per Spades room (no computer players), room code + 4-digit passcode,
 * the server is the only authority (clients send intents; the engines validate everything), and a player
 * who runs out of time or leaves is played by each game's timeout rules.
 */
const crypto = require('crypto');
const { Game, CONFIG, timeoutCard } = require('./engine');
const { SnakesRoom } = require('./snakes');
const { LudoRoom } = require('./ludo');
const { EkahRoom } = require('./ekah');
const { SudokuRoom } = require('./sudoku');
const { ChessRoom } = require('./chess');
const { playerFor, playerForToken, friendsOf, AuthError } = require('./auth');
const { notify } = require('./notify');
const { recordGame, quitters } = require('./results');
const persist = require('./persist');

const SPEED = Number(typeof process !== 'undefined' && process.env && process.env.SPEED) || 1;
const AWAY_DELAY_MS = 3000;       // a player who left / is offline / missed 2 turns in a row is auto-played after this
const NEXT_ROUND_SECS = 5;        // after the 15s scoreboard (or everyone pressing Continue)
const TRICK_PAUSE_MS = 1700;
const AWAY_AFTER_MISSES = 2;
const ROOM_IDLE_MS = 30 * 60 * 1000;
const TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_FAILED_JOINS = 8;

const rooms = new Map();
const ms = (n) => n / SPEED;
const sameSecret = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

class Room {
  constructor(code, passcode) {
    this.kind = 'spades';
    this.code = code;
    this.passcode = passcode;
    this.seats = [null, null, null, null]; // { token, name, connected, ws, missed }
    this.hostToken = null;
    this.game = null;
    this.stage = 'review';                 // between rounds: 'review' (scoreboard) then 'starting' (5s)
    this.timer = null;
    this.deadline = null;
    this.lastActive = Date.now();
  }

  humans() { return this.seats.filter(Boolean); }
  connectedHumans() { return this.humans().filter((s) => s.connected); }
  seatOf(token) { return this.seats.findIndex((s) => s && s.token === token); }
  hostSeat() { return pickHost(this); }   // host.js: the creator, or a connected stand-in while they are away
  isAway(seat) { const s = this.seats[seat]; return !s.connected || s.missed >= AWAY_AFTER_MISSES; }

  view(seat) {
    const base = {
      t: 'state', code: this.code, passcode: this.passcode, now: Date.now(), you: seat,
      host: this.hostSeat() === seat,
      phase: this.game ? this.game.phase : 'lobby',
      seats: this.seats.map((s, i) => (s ? { seat: i, name: s.name, av: s.av || null, connected: s.connected, away: this.game ? this.isAway(i) : false } : null)),
    };
    const g = this.game;
    if (!g) return base;
    const me = g.players[seat];
    return {
      ...base,
      round: g.round, rounds: g.cfg.rounds, cards: g.cards, dealer: g.dealer, turn: g.turn,
      trick: g.trick, trickWinner: g.trickWinner, ledSuit: g.ledSuit, spadesBroken: g.spadesBroken,
      deadline: this.deadline, stage: this.stage,
      players: g.players.map((p, i) => ({ seat: i, bid: p.bid, blind: p.blind, tricks: p.tricks, total: p.total, bags: p.bags, handCount: p.hand.length })),
      hand: me.seen ? me.hand : null,
      legal: g.phase === 'playing' && g.turn === seat ? g.legal(seat) : [],
      bidStage: g.phase === 'bidding' && g.turn === seat && me.bid === null
        ? { max: g.cards, canBlind: g.round === g.blindRound && !me.seen } : null,
      history: g.history, final: g.final,
      continued: [...g.continued],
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
    if (this.seats.some((s) => !s || !s.connected)) throw new Error('All four players must be in the room');
    this.newGame();
  }

  newGame() {
    this.game = new Game();
    for (const s of this.seats) s.missed = 0;
    this.realAtStart = this.seats.map((s) => (s && !s.bot && s.uid ? s.uid : null));   // for stats
    this.game.startRound();
    this.stage = 'review';
    this.schedule();
  }

  clearTimer() { if (this.timer) clearTimeout(this.timer); this.timer = null; this.deadline = null; }

  /** Game over: everyone's stats. Highest score wins (equal top scores share the win); places and scores count too. */
  saveStats() {
    const g = this.game;
    if (!g || g.phase !== 'gameEnd' || g.statsSaved || !g.final) return;
    g.statsSaved = true;
    const uids = this.realAtStart || [], quit = quitters(this.seats, uids);
    recordGame('spades', g.final.ranking.map((r) => ({
      uid: uids[r.seat] || null, outcome: r.winner ? 'win' : 'loss', place: r.rank, score: r.total, quit: quit[r.seat],
    })));
  }

  schedule() {
    this.clearTimer();
    const g = this.game;
    if (!g) return this.broadcast();
    if (g.phase === 'gameEnd') this.saveStats();
    if (this.connectedHumans().length === 0) return;            // nobody here: the game pauses
    const at = (delay, fn) => { this.timer = setTimeout(() => { this.timer = null; fn(); }, delay); };

    if (g.phase === 'bidding' || g.phase === 'playing') {
      const seat = g.turn;
      if (this.isAway(seat)) {
        at(ms(AWAY_DELAY_MS), () => this.autoAct(seat, false));
      } else {
        const limit = ms((g.phase === 'bidding' ? g.cfg.bidTime : g.cfg.playTime) * 1000);
        this.deadline = Date.now() + limit;
        at(limit, () => this.autoAct(seat, true));
      }
    } else if (g.phase === 'trickPause') {
      at(ms(TRICK_PAUSE_MS), () => { g.finishTrick(); this.schedule(); });
    } else if (g.phase === 'roundEnd') {
      if (this.stage === 'review') {
        this.humans().forEach((s, _i) => { const i = this.seats.indexOf(s); if (!s.connected) g.continued.add(i); });
        if (this.allContinued()) return this.beginStarting();
        this.deadline = Date.now() + ms(g.cfg.scoreTime * 1000);
        at(ms(g.cfg.scoreTime * 1000), () => this.beginStarting());
      } else {
        this.deadline = Date.now() + ms(NEXT_ROUND_SECS * 1000);
        at(ms(NEXT_ROUND_SECS * 1000), () => this.nextRound());
      }
    }
    this.broadcast();
  }

  allContinued() {
    const g = this.game;
    return this.connectedHumans().every((s) => g.continued.has(this.seats.indexOf(s)));
  }
  beginStarting() { if (this.game && this.game.phase === 'roundEnd') { this.stage = 'starting'; this.schedule(); } }
  nextRound() { if (this.game && this.game.phase === 'roundEnd') { this.game.startRound(); this.stage = 'review'; this.schedule(); } }

  /** The timeout policy: bid 0 / lowest-card rules. `missed` is true when the player's own timer ran out. */
  autoAct(seat, missed) {
    const g = this.game;
    try {
      if (missed) this.seats[seat].missed++;
      if (g.phase === 'bidding' && g.turn === seat) {
        if (g.round === g.blindRound && !g.players[seat].seen) g.seeCards(seat);
        g.placeBid(seat, 0);
      } else if (g.phase === 'playing' && g.turn === seat) {
        g.play(seat, timeoutCard(g, seat));
      }
    } catch (e) { console.error('autoAct', e); }
    this.schedule();
  }

  act(seat, m) {
    const g = this.game;
    if (!g) throw new Error('The game has not started');
    switch (m.t) {
      case 'see': g.seeCards(seat); break;
      case 'blind': g.placeBlind(seat); break;
      case 'bid': g.placeBid(seat, m.value); break;
      case 'play': if (typeof m.card !== 'string') throw new Error('Bad card'); g.play(seat, m.card); break;
      case 'continue':
        if (g.phase !== 'roundEnd' || this.stage !== 'review') return;
        g.continued.add(seat);
        if (this.allContinued()) return this.beginStarting();
        return this.broadcast();
      default: return;
    }
    this.seats[seat].missed = 0;
    this.schedule();
  }

  destroy() { this.clearTimer(); for (const s of this.seats) if (s && s.ws) s.ws.terminate(); }
}

const { botSeatForJoin } = require('./room-bots');

/* ---------- room chat: short text messages and Ambaro elephant stickers, only between the players in one room ----------
   {t:'say', text} or {t:'say', sticker} (+ av: the sender's avatar id). The server checks and relays it to everyone in the
   room as {t:'say', seat, name, av, text|sticker, at}, and keeps the last 30 so a player who reconnects sees them. */
const STICKERS = ['laugh', 'love', 'thumbsup', 'clap', 'cool', 'shock', 'think', 'angry', 'cry', 'party', 'wink', 'sleep', 'hug', 'namaste', 'hi',
  'lucky6', 'winner', 'king', 'hurry', 'goodluck', 'gg', 'plotting', 'shy', 'oops', 'eyeroll', 'please', 'revenge', 'mindblown', 'kiss', 'dance'];
const CHAT_MAX = 120, CHAT_KEEP = 30, CHAT_GAP_MS = 900, CHAT_BURST = 5, CHAT_BURST_MS = 10000;
const { clean: maskBadWords } = require('./chat-filter');   // same file as web/public/rc-filter.js
function cleanChat(t) {
  t = String(t || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  return maskBadWords(t);
}
function roomSay(room, seat, m) {
  const s = room.seats[seat];
  if (!s) return;
  const now = Date.now();
  s.chatTimes = (s.chatTimes || []).filter((t) => now - t < CHAT_BURST_MS);
  if (s.chatTimes.length && now - s.chatTimes[s.chatTimes.length - 1] < CHAT_GAP_MS) throw new Error('Slow down a little');
  if (s.chatTimes.length >= CHAT_BURST) throw new Error('Slow down a little');
  const msg = { t: 'say', seat, name: s.name, at: now };
  if (typeof m.av === 'string' && AV_RE.test(m.av) && s.av !== m.av) { s.av = m.av; if (room.broadcast) room.broadcast(); }
  if (s.av) msg.av = s.av;
  if (typeof m.sticker === 'string') {
    if (!STICKERS.includes(m.sticker)) throw new Error('Unknown sticker');
    msg.sticker = m.sticker;
  } else {
    const text = cleanChat(m.text);
    if (!text) return;
    msg.text = text;
  }
  s.chatTimes.push(now);
  room.chatLog = (room.chatLog || []).concat(msg).slice(-CHAT_KEEP);
  const out = JSON.stringify(msg);
  for (const x of room.seats) if (x && x.ws && x.ws.open) x.ws.send(out);
}
const send = (ws, o) => ws.open && ws.send(JSON.stringify(o));

/* ---------- saving rooms (persist.js): every room update marks the room as changed; the host saves changed rooms
   (Cloudflare: Durable Object storage) and loads them back after a restart, so room codes and games survive deploys. */
function makeRoom(kind, code, passcode, speed = SPEED, opts = {}) {
  return kind === 'snakes' ? new SnakesRoom(code, passcode, speed)
    : kind === 'ludo' ? new LudoRoom(code, passcode, speed, opts)
    : kind === 'ekah' ? new EkahRoom(code, passcode, speed)
    : kind === 'sudoku' ? new SudokuRoom(code, passcode, speed)
    : kind === 'chess' ? new ChessRoom(code, passcode, speed) : new Room(code, passcode);
}
const dirty = new Set();
const saver = { onChange: null };          // the host sets this to hear about changes (to save soon)
function changed(code) { dirty.add(code); if (saver.onChange) try { saver.onChange(); } catch { /* host's problem */ } }
/** Every time a room tells its players something, it has changed. */
function track(room) {
  const send = room.broadcast;
  room.broadcast = function () { const r = send.apply(this, arguments); changed(this.code); return r; };
  return room;
}
/** The rooms changed since the last call: [{ code, text }] to save, text null for a room that is gone. */
function takeChanged() {
  const out = [];
  for (const code of dirty) {
    const room = rooms.get(code);
    if (!room) { out.push({ code, text: null }); continue; }
    try { out.push({ code, text: persist.save(room) }); } catch (e) { console.error('save room', code, e); }
  }
  dirty.clear();
  return out;
}
/* Rooms that could not be loaded after an update (persist.CannotLoad): their players get a clear message instead of
   "not found". Kept for 6 hours. */
const closedForUpdate = new Map();
const CLOSED_KEEP_MS = 6 * 3600e3;
const closedMsg = (code) => 'Room ' + code + ' was closed for an update. Create a new room to play again.';
/** Rooms saved before a restart; each player is offline until their game says hello again. */
function restore(texts, now = Date.now()) {
  let n = 0;
  for (const text of texts) {
    try {
      const room = persist.load(text, makeRoom, now);
      if (!room.code || rooms.has(room.code) || room.dead) continue;
      rooms.set(room.code, track(room));
      if (!room.turns) holdAfterRestore(room, now);
      if (typeof room.resume === 'function') room.resume();
      if (room.turns && room.game) room.schedule();      // by turns: deadlines keep running with nobody online
      n++;
    } catch (e) {
      const code = (e && e.code) || persist.codeOf(text);
      console.error('restore room', code, e && e.message);
      if (code && !rooms.has(code)) { closedForUpdate.set(code, now); dirty.add(code); }   // dirty: its old save is removed
    }
  }
  return n;
}
/* After a restart every player reconnects within a few seconds, not all at once. So that nobody is played for (an
   offline player's turn is auto-played after 1.5-3 s) or loses clock time while their phone reconnects, a restored
   live room waits up to RESTORE_GRACE_MS for the players who were online when it was saved; the time it waited is
   then given back to clocks and pauses (persist.giveBackTime). */
const RESTORE_GRACE_MS = 20000;
function holdAfterRestore(room, now) {
  if (typeof room.schedule !== 'function' || !room.game) return;
  const own = room.schedule;
  const waiting = () => room.seats.some((s) => s && !s.bot && s.back && !s.connected);
  const until = now + RESTORE_GRACE_MS;
  let heldFrom = 0;
  room.restoring = true;
  /* the players who are back see "Server updated. Waiting for X to reconnect… 12s" (rc-chat.js rcHold), then
     "Everyone's back. Game on!" */
  const told = new Set();                                         // the done message goes only to those who saw the wait
  const tell = (o) => { for (const s of room.seats) if (s && !s.bot && s.connected && s.ws && (!o.done || told.has(s))) { if (!o.done) told.add(s); send(s.ws, o); } };
  room.schedule = function () {
    if (Date.now() < until && waiting()) {
      if (!heldFrom) heldFrom = Date.now();
      if (typeof this.clearTimer === 'function') this.clearTimer(); else if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.timer = null; this.schedule(); }, Math.max(0, until - Date.now()) + 20);
      tell({ t: 'hold', code: this.code, names: this.seats.filter((s) => s && !s.bot && s.back && !s.connected).map((s) => s.name), left: Math.max(0, until - Date.now()) });
      return this.broadcast();
    }
    delete this.schedule; delete this.restoring;                  // back to the room's own schedule for good
    const all = !waiting();
    for (const s of this.seats) if (s) delete s.back;
    if (heldFrom) { persist.giveBackTime(this, Date.now() - heldFrom); tell({ t: 'hold', code: this.code, done: true, all }); }
    return own.call(this);
  };
}
function wasClosed(code, now = Date.now()) {
  const at = closedForUpdate.get(code);
  if (at === undefined) return false;
  if (now - at > CLOSED_KEEP_MS) { closedForUpdate.delete(code); return false; }
  return true;
}
const gameKind = (m) => (m && (m.game === 'snakes' || m.game === 'ludo' || m.game === 'ekah' || m.game === 'sudoku' || m.game === 'chess') ? m.game : 'spades');
const GAME_NAME = { spades: 'Spades', snakes: 'Snakes & Ladders', ludo: 'Ludo', ekah: 'EKAH', sudoku: 'Sudoku', chess: 'Chess' };
const cleanName = (n) => String(n || '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16) || 'Player';

const AV_RE = /^(p(1[0-4]|[0-9])|a[0-9]|n0)$/;   // n0: no avatar (the player's initial)
const DECK_RE = /^(classic|gold|mandala|neon|pastel|folk|mayura|temple)$/;   // EKAH card styles: others see your deck
function attach(ws, room, seat, av, deck) {
  const s = room.seats[seat];
  if (typeof av === 'string' && AV_RE.test(av)) s.av = av;   // the player's avatar, shown to everyone in the room
  if (typeof deck === 'string' && DECK_RE.test(deck)) s.deck = deck;
  if (s.ws && s.ws !== ws && s.ws.open) { s.ws.ctx = null; s.ws.terminate(); }
  s.ws = ws; s.connected = true; s.missed = 0; s.quit = false;   // back in the room: not a quit any more
  ws.ctx = { room, seat };
  room.lastActive = Date.now();
  if (room.chatLog && room.chatLog.length) send(ws, { t: 'sayLog', items: room.chatLog });
  if (room.restoring) room.schedule();                     // just after a restart: maybe everyone is back now
  else if (room.onAttach) room.onAttach(seat);
  else if (room.game && !room.timer && room.game.phase !== 'gameEnd') room.schedule(); else room.broadcast();
}

function detach(ws) {
  const c = ws.ctx; ws.ctx = null;
  if (!c) return;
  const { room, seat } = c;
  const s = room.seats[seat];
  if (!s || s.ws !== ws) return;
  s.ws = null; s.connected = false;
  room.lastActive = Date.now();
  if (room.kind !== 'spades') return room.onDetach(seat);
  const g = room.game;
  if (!g) { room.broadcast(); return; }
  if (g.phase === 'bidding' || g.phase === 'playing') {
    if (g.turn === seat) room.schedule(); else room.broadcast();
  } else if (g.phase === 'roundEnd' && room.stage === 'review' && room.allContinued()) room.beginStarting();
  else room.broadcast();
}

function handle(ws, m) {
  const tokenOk = (t) => typeof t === 'string' && TOKEN_RE.test(t);
  const failJoin = (msg) => { ws.fails = (ws.fails || 0) + 1; if (ws.fails >= MAX_FAILED_JOINS) ws.terminate(); throw new Error(msg); };
  switch (m.t) {
    case 'hello': {
      const room = rooms.get(String(m.code || '').toUpperCase());
      const seat = room && room.kind === gameKind(m) && tokenOk(m.token) ? room.seatOf(m.token) : -1;
      if (seat < 0) return send(ws, wasClosed(String(m.code || '').toUpperCase()) ? { t: 'none', closed: 'update' } : { t: 'none' });
      return attach(ws, room, seat, m.av, m.deck);
    }
    case 'create': {
      if (ws.ctx) throw new Error('You are already in a room');
      if (!tokenOk(m.token)) throw new Error('Bad session');
      if (!/^\d{4}$/.test(String(m.passcode))) throw new Error('The passcode must be 4 digits');
      if (liveRooms() >= 500) throw new Error('The server is busy - try again soon');
      let code;
      do { code = Array.from({ length: 4 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join(''); } while (rooms.has(code));
      const room = makeRoom(gameKind(m), code, String(m.passcode), SPEED, { quick: m.quick === true });
      rooms.set(code, track(room));
      const who = m._player;
      room.seats[0] = { token: m.token, uid: who ? who.id : null, name: who ? who.username : cleanName(m.name), connected: false, ws: null, missed: 0 };
      room.hostToken = m.token;
      return attach(ws, room, 0, m.av, m.deck);
    }
    case 'quick': {                            // Quick match: join an open quick table, or open one and wait
      if (ws.ctx) throw new Error('You are already in a room');
      if (!tokenOk(m.token)) throw new Error('Bad session');
      const kind = gameKind(m);
      if (!QM_KINDS.has(kind)) throw new Error('Quick match is not available for this game');
      const who = m._player;
      const me = { token: m.token, uid: who ? who.id : null, name: who ? who.username : cleanName(m.name), connected: false, ws: null, missed: 0 };
      let room = null;
      for (const r of rooms.values()) {
        if (r.qm && r.kind === kind && !r.game && r.qmUntil > Date.now() + ms(1500) && r.seats.slice(0, QM_SEATS).some((x) => !x)
          && !r.seats.some((x) => x && !x.bot && (x.token === m.token || (who && x.uid === who.id)))) { room = r; break; }
      }
      if (!room) {
        if (liveRooms() >= 500) throw new Error('The server is busy - try again soon');
        let code;
        do { code = Array.from({ length: 4 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join(''); } while (rooms.has(code));
        room = makeRoom(kind, code, String(crypto.randomInt(10000)).padStart(4, '0'), SPEED);
        rooms.set(code, track(room));
        room.qm = true; room.qmUntil = Date.now() + ms(QM_WAIT_MS);
        room.seats[0] = me; room.hostToken = m.token;
        setTimeout(() => qmFill(room), ms(QM_WAIT_MS));
        attach(ws, room, 0, m.av, m.deck);
      } else {
        const seat = room.seats.findIndex((x) => !x);
        room.seats[seat] = me;
        attach(ws, room, seat, m.av, m.deck);
      }
      for (const x of room.seats) if (x && !x.bot && x.ws) send(x.ws, { t: 'qm', code: room.code, left: Math.max(0, room.qmUntil - Date.now()), players: room.seats.filter((y) => y && !y.bot).length });
      if (room.seats.slice(0, QM_SEATS).every(Boolean)) qmFill(room);   // the table is full of people: start now
      return;
    }
    case 'turnOpen': {                         // open a game played by turns: the signed-in player's own seat
      if (!tokenOk(m.token)) throw new Error('Bad session');
      const room = rooms.get(String(m.code || '').toUpperCase().trim());
      const who = m._player;
      const seat = room && room.turns && who ? room.seats.findIndex((s) => s && s.uid === who.id) : -1;
      if (seat < 0) return send(ws, { t: 'err', msg: !room && wasClosed(String(m.code || '').toUpperCase().trim()) ? 'That game was closed for an update. Start a new one any time.' : 'That game was not found. It may have finished a while ago.', gone: true });
      if (ws.ctx && ws.ctx.room !== room) detach(ws);
      retoken(room, seat, m.token);               // this device can now reconnect with hello, like any room
      room.seats[seat].name = who.username || room.seats[seat].name;
      return attach(ws, room, seat, m.av, m.deck);
    }
    case 'join': {
      if (ws.ctx) throw new Error('You are already in a room');
      if (!tokenOk(m.token)) throw new Error('Bad session');
      const jc = String(m.code || '').toUpperCase().trim();
      const room = rooms.get(jc);
      if (!room && wasClosed(jc)) return send(ws, { t: 'err', msg: closedMsg(jc), closed: 'update' });
      if (!room || !sameSecret(room.passcode, m.passcode)) return failJoin('Room not found, or the passcode is wrong');
      if (room.kind !== gameKind(m)) throw new Error(`That room code is for a ${GAME_NAME[room.kind]} game`);
      const who = m._player;
      let seat = room.seatOf(m.token);
      if (seat < 0 && who) {                    // the same account on another device takes back its own seat
        seat = room.seats.findIndex((s) => s && s.uid === who.id);
        if (seat >= 0) retoken(room, seat, m.token);
      }
      if (seat < 0) {
        if (room.game) throw new Error('That game has already started');
        seat = room.seats.findIndex((s) => !s);
        if (seat < 0 && room.kind !== 'spades') seat = botSeatForJoin(room);   // a friend takes a computer player's seat
        if (seat < 0) throw new Error('That room is full');
        room.seats[seat] = { token: m.token, uid: who ? who.id : null, name: who ? who.username : cleanName(m.name), connected: false, ws: null, missed: 0 };
      }
      return attach(ws, room, seat, m.av, m.deck);
    }
  }
  const c = ws.ctx;
  if (!c) throw new Error('Join a room first');
  const { room, seat } = c;
  room.lastActive = Date.now();
  if (m.t === 'say') { roomSay(room, seat, m); return changed(room.code); }
  if (room.kind !== 'spades') {
    const left = room.handle(seat, m);
    if (left) { ws.ctx = null; if (room.dead) { rooms.delete(room.code); changed(room.code); } send(ws, { t: 'left' }); }
    return;
  }
  switch (m.t) {
    case 'start':
      if (room.hostSeat() !== seat) throw new Error('Only the host can start the game');
      room.start(); return;
    case 'again':
      if (room.hostSeat() !== seat) throw new Error('Only the host can start a new game');
      if (room.game && room.game.phase === 'gameEnd') room.newGame();
      return;
    case 'leave': {
      const s = room.seats[seat];
      ws.ctx = null;
      if (!room.game) {                       // lobby: free the seat
        room.seats[seat] = null; s.ws = null;
        if (room.humans().length === 0) { room.destroy(); rooms.delete(room.code); changed(room.code); } else room.broadcast();
      } else {                                // in a game: the timeout rules play for them; they may rejoin with the same device
        s.ws = null; s.connected = false; s.quit = true;   // leaving a game counts as a loss unless they come back
        if (room.connectedHumans().length === 0) room.clearTimer();
        else if (room.game.phase === 'bidding' || room.game.phase === 'playing') { if (room.game.turn === seat) room.schedule(); else room.broadcast(); }
        else if (room.game.phase === 'roundEnd' && room.stage === 'review' && room.allContinued()) room.beginStarting();
        else room.broadcast();
      }
      return send(ws, { t: 'left' });
    }
    default:
      return room.act(seat, m);
  }
}

/* ---------- Quick match ----------
   A player taps Quick match: they join a waiting quick table of the same game, or a new one opens with them as host.
   After QM_WAIT_MS (or as soon as the table is full) players who went offline are dropped, computer players with
   names take the empty seats, and the game starts. If nobody is left, the table closes. */
const QM_KINDS = new Set(['ludo', 'snakes', 'ekah']);
const QM_SEATS = 4, QM_WAIT_MS = 10000;
const QM_BOTS = ['Arjun', 'Meera', 'Kabir', 'Ananya', 'Vikram', 'Priya', 'Rohan', 'Isha', 'Dev'];
function qmFill(room) {
  if (!room.qm || room.game || rooms.get(room.code) !== room) return;
  room.qm = false;
  for (let i = 0; i < room.seats.length; i++) { const s = room.seats[i]; if (s && !s.bot && !s.connected) room.seats[i] = null; }   // left before the start
  if (!room.seats.some((s) => s && !s.bot && s.connected)) { room.destroy && room.destroy(); rooms.delete(room.code); changed(room.code); return; }
  const used = new Set(room.seats.filter(Boolean).map((s) => s.name));
  for (let i = 0; i < QM_SEATS; i++) if (!room.seats[i]) {
    const free = QM_BOTS.filter((n) => !used.has(n));
    const name = free.length ? free[crypto.randomInt(free.length)] : 'Computer ' + (i + 1);
    used.add(name);
    room.seats[i] = { bot: true, name, connected: true, missed: 0 };
  }
  try { room.start(); } catch (e) { console.error('quick match start', room.code, e); room.broadcast(); }
}

/* ---------- what the host calls ---------- */
const sockets = new Set();

function connected(ws) { ws.alive = true; ws.ctx = null; sockets.add(ws); }

function message(ws, raw) {
  ws.alive = true;                                  // any message shows the connection is alive
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m || typeof m.t !== 'string') return;
  if (m.t === 'pong') return;                       // answer to our {t:"ping"} (see heartbeat)
  delete m._player;
  if (m.t === 'create' || m.t === 'quick' || m.t === 'join' || m.t === 'turnOpen') {   // these need the player's sign-in checked first
    if (ws.checking) return;
    ws.checking = true;
    (m.t === 'turnOpen' ? playerForToken(m.auth) : playerFor(m))
      .then((who) => { m._player = who && who.guest ? null : who; handle(ws, m); })   // a guest plays under the name they typed, unrecorded
      .catch((e) => send(ws, { t: 'err', msg: e instanceof AuthError ? e.message : (e && e.message) || 'Error', ...(e instanceof AuthError ? { auth: true } : {}) }))
      .finally(() => { ws.checking = false; });
    return;
  }
  try { handle(ws, m); } catch (e) { send(ws, { t: 'err', msg: e.message || 'Error' }); }
}

function closed(ws) { if (!sockets.delete(ws)) return; ws.open = false; detach(ws); }

/** Every 20 s: a socket that has not answered since the last check is closed (the player shows as offline). */
function heartbeat() {
  for (const ws of [...sockets]) {
    if (!ws.open) { closed(ws); continue; }
    if (!ws.alive) { ws.terminate(); closed(ws); continue; }
    ws.alive = false;
    try { ws.ping(); } catch { /* closing */ }
  }
}

/** Every minute: rooms nobody has been in for 30 minutes are removed. */
function sweep(now = Date.now()) {
  for (const [code, room] of rooms) {
    if (room.connectedHumans().length) continue;
    const old = room.turns
      ? now - (room.turns.at || room.lastActive) > (room.game && room.game.phase !== 'gameEnd' ? TURN_KEEP_MS : TURN_DONE_KEEP_MS)
      : now - room.lastActive > ROOM_IDLE_MS;
    if (old) { room.destroy(); rooms.delete(code); changed(code); }
  }
}

/** True while anything needs the server to stay awake (open sockets or live rooms). Games by turns only need it at
    their next deadline: see nextWake(). */
const liveRooms = () => { let n = 0; for (const r of rooms.values()) if (!r.turns) n++; return n; };
const busy = () => sockets.size > 0 || liveRooms() > 0;
/** The earliest time a game by turns needs the server (a deadline, a reminder, or the computer playing), or null. */
function nextWake() {
  let at = null;
  for (const r of rooms.values()) {
    if (!r.turns || typeof r.wakeAt !== 'function') continue;
    const w = r.wakeAt();
    if (w && (at === null || w < at)) at = w;
  }
  return at;
}
/** Runs the deadlines that have passed (called when the server wakes up for one). */
function runDue(now = Date.now()) {
  for (const r of rooms.values()) if (r.turns && typeof r.checkDue === 'function') { try { r.checkDue(now); } catch (e) { console.error('turns due', r.code, e); } }
}

/* ---------- games by turns (HTTP): start one, list mine, nudge ----------
   The player is identified by their Supabase access token. A game by turns is an ordinary Chess or Ludo room with
   room.turns = { hours, at, by }: every player's seat is reserved for their account, nobody needs to be online, and
   each player has `hours` to move (rooms: chess.js / ludo.js). Players open it with {t:'turnOpen', code, auth}. */
const TURN_HOURS = [12, 24, 72];
const TURN_MAX_ACTIVE = 10;
const TURN_KEEP_MS = 30 * 24 * 3600e3;        // a game nobody has touched for 30 days is removed
const TURN_DONE_KEEP_MS = 3 * 24 * 3600e3;    // finished games stay in My games for 3 days
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mineOf = (uid) => [...rooms.values()].filter((r) => r.turns && r.seats.some((s) => s && s.uid === uid));
const activeOf = (uid) => mineOf(uid).filter((r) => r.game && r.game.phase !== 'gameEnd');
const turnSeatOf = (r) => {
  const g = r.game;
  if (!g || g.phase === 'gameEnd') return -1;
  if (r.kind === 'chess') return g.colors[g.chess.turn()];
  return g.order[g.turnIdx];
};
function lastText(r) {
  const g = r.game;
  if (!g) return '';
  if (r.kind === 'chess') {
    const h = g.chess.history();
    if (!h.length) return 'New game';
    const by = r.seats[g.colors[h.length % 2 === 1 ? 'w' : 'b']];
    return `${by ? by.name : 'Someone'} played ${h[h.length - 1].san}`;
  }
  const l = g.last, by = l && r.seats[l.seat];
  if (!l || !by) return 'New game';
  return l.kind === 'roll' ? `${by.name} rolled a ${l.value}` : l.kind === 'skip' ? `${by.name}'s turn was skipped` : l.cuts && l.cuts.length ? `${by.name} cut a token` : l.home ? `${by.name} brought a token home` : `${by.name} moved`;
}
function summary(r, uid) {
  const g = r.game, me = r.seats.findIndex((s) => s && s.uid === uid), turn = turnSeatOf(r);
  let result = null;
  if (g && g.phase === 'gameEnd') {
    if (r.kind === 'chess') {
      const res = g.result && g.result.result, c = r.colorOf(me);
      result = res === '1/2-1/2' ? 'draw' : (res === '1-0') === (c === 'w') ? 'won' : 'lost';
    } else { const k = g.ranks.indexOf(me); result = k === 0 ? 'won' : 'place' + (k + 1); }
  }
  return {
    code: r.code, game: r.kind, hours: r.turns.hours, by: r.turns.by,
    players: r.seats.map((s, i) => (s ? { seat: i, id: s.uid || null, name: s.name, av: s.av || null, me: i === me, bot: !!s.bot } : null)).filter(Boolean),
    yourTurn: turn === me, turnName: turn >= 0 && r.seats[turn] ? r.seats[turn].name : null, turnBot: turn >= 0 && !!(r.seats[turn] && r.seats[turn].bot),
    due: r.kind === 'chess' ? (g && g.due) || null : r.turnDue || null,
    phase: g && g.phase === 'gameEnd' ? 'gameEnd' : 'playing', result, last: lastText(r), at: r.turns.at || r.lastActive,
    nudged: r.kind === 'chess' ? !!(g && g.nudged) : !!r.nudged,
  };
}
class TurnsError extends Error {}
/** One by-turns request. Returns [status, body]. */
async function turnsApi(method, path, body, token) {
  let who;
  try { who = await playerForToken(token); } catch (e) { return [401, { error: e instanceof AuthError ? e.message : 'Sign in again, please.' }]; }
  try {
    if (method === 'GET' && path === '/turns/mine') {
      const list = mineOf(who.id).map((r) => summary(r, who.id));
      list.sort((a, b) => (b.yourTurn - a.yourTurn) || ((a.phase === 'gameEnd') - (b.phase === 'gameEnd')) || (b.at - a.at));
      return [200, { games: list }];
    }
    if (method === 'POST' && path === '/turns/new') {
      const b = body || {};
      const game = b.game === 'chess' || b.game === 'ludo' ? b.game : null;
      if (!game) throw new TurnsError('Pick Chess or Ludo');
      const hours = TURN_HOURS.includes(Number(b.hours)) ? Number(b.hours) : 24;
      const friends = Array.isArray(b.friends) ? b.friends.filter((f) => f && UUID_RE.test(String(f.id))) : [];
      const ids = [...new Set(friends.map((f) => String(f.id).toLowerCase()))].filter((id) => id !== who.id);
      if (game === 'chess' ? ids.length !== 1 : ids.length < 1 || ids.length > 3) throw new TurnsError(game === 'chess' ? 'Pick one friend for Chess' : 'Pick 1 to 3 friends for Ludo');
      if (activeOf(who.id).length >= TURN_MAX_ACTIVE) throw new TurnsError(`You already have ${TURN_MAX_ACTIVE} games going. Finish one first.`);
      if (rooms.size >= 20000) throw new TurnsError('The server is busy - try again soon');
      const mine = await friendsOf(token, who.id);
      const notFriend = ids.find((id) => !mine.has(id));
      if (notFriend) throw new TurnsError('You can only play by turns with your friends');
      let code;
      do { code = Array.from({ length: 5 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join(''); } while (rooms.has(code));
      const room = makeRoom(game, code, String(crypto.randomInt(10000)).padStart(4, '0'), SPEED, { quick: b.quick === true });
      room.turns = { hours, at: Date.now(), by: who.username };
      const seatTok = () => 'turn' + crypto.randomBytes(12).toString('hex');
      const av = (v) => (typeof v === 'string' && AV_RE.test(v) ? v : null);
      room.seats[0] = { token: seatTok(), uid: who.id, name: who.username, av: av(b.av), connected: false, ws: null, missed: 0 };
      ids.forEach((id, i) => {
        const f = friends.find((x) => String(x.id).toLowerCase() === id);
        room.seats[i + 1] = { token: seatTok(), uid: id, name: cleanName(f.name), av: av(f.av), connected: false, ws: null, missed: 0 };
      });
      room.hostToken = room.seats[0].token;
      rooms.set(code, track(room));
      if (game === 'chess') room.newGame({ w: 0, b: 1 }); else room.newGame();
      const what = game === 'chess' ? 'Chess' : 'Ludo';
      for (let i = 1; i < room.seats.length; i++) {
        const s = room.seats[i];
        if (s) notify(s.uid, { title: `${who.username} challenged you to ${what} ${game === 'chess' ? '♟' : '🎲'}`, body: game === 'chess' ? `${who.username} plays White. Play by turns, whenever you're free.` : 'Play by turns, whenever you\'re free.', code, game });
      }
      changed(code);
      return [200, { code, game: summary(room, who.id) }];
    }
    if (method === 'POST' && path === '/turns/nudge') {
      const r = rooms.get(String((body && body.code) || '').toUpperCase());
      const me = r && r.turns ? r.seats.findIndex((s) => s && s.uid === who.id) : -1;
      if (me < 0) throw new TurnsError('That game was not found');
      const turn = turnSeatOf(r), t = r.seats[turn];
      if (turn < 0 || turn === me || !t || t.bot) throw new TurnsError('Nobody to nudge right now');
      const g = r.game, flag = r.kind === 'chess' ? g : r;
      if (flag.nudged) throw new TurnsError('Already nudged. You can nudge again after their move.');
      flag.nudged = true;
      notify(t.uid, { title: `${who.username} nudged you 👋`, body: `Your ${r.kind === 'chess' ? 'Chess' : 'Ludo'} move is waiting.`, code: r.code, game: r.kind, kind: 'remind' });
      changed(r.code);
      return [200, { ok: true }];
    }
    return [404, { error: 'Not found' }];
  } catch (e) {
    return [e instanceof TurnsError ? 400 : 500, { error: e instanceof TurnsError ? e.message : 'Something went wrong. Please try again.' }];
  }
}

module.exports = { rooms, sockets, connected, message, closed, heartbeat, sweep, busy, nextWake, runDue, turnsApi, whoIs: playerForToken, CONFIG, SPEED, Room, cleanChat, STICKERS, saver, takeChanged, restore };
