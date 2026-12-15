'use strict';
/**
 * Saving rooms so they survive a server restart or a new deploy (cloudflare/worker.mjs keeps them in Durable Object
 * storage). A room becomes plain JSON: sockets and timers are left out, Sets and Maps are tagged, a chess position is
 * kept as its start position plus the moves played (replayed on load). On load every player is offline until their
 * game reconnects ({"t":"hello"}), which re-arms the room's timers exactly as when a player comes back after a drop.
 */
const { Chess } = require('./chess-engine');
const { Game } = require('./engine');

const SKIP = new Set(['ws', 'ctx', 'timer', 'catchTimer', 'botTimers', 'broadcast', 'schedule', 'restoring']);

function enc(v) {
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
  if (Array.isArray(v)) return v.map((x) => { const e = enc(x); return e === undefined ? null : e; });
  if (v instanceof Set) return { $set: [...v].map(enc) };
  if (v instanceof Map) return { $map: [...v].map(([k, x]) => [enc(k), enc(x)]) };
  if (v instanceof Chess) return { $chess: { start: v.startFen, moves: v.played.map((p) => p.move.san) } };
  if (v instanceof Game) return { $game: encObj(v) };
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) throw new Error('persist: cannot save a ' + ((v.constructor && v.constructor.name) || 'object'));
  return encObj(v);
}
function encObj(o) {
  const out = {};
  for (const k of Object.keys(o)) {
    if (SKIP.has(k)) continue;
    const e = enc(o[k]);
    if (e !== undefined) out[k] = e;
  }
  return out;
}

function dec(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(dec);
  if (v.$set) return new Set(v.$set.map(dec));
  if (v.$map) return new Map(v.$map.map(([k, x]) => [dec(k), dec(x)]));
  if (v.$chess) {
    const c = new Chess(v.$chess.start);
    for (const san of v.$chess.moves) if (!c.move(san)) throw new Error('persist: chess move ' + san + ' did not replay');
    return c;
  }
  if (v.$game) return Object.assign(Object.create(Game.prototype), decObj(v.$game));
  return decObj(v);
}
function decObj(o) { const out = {}; for (const k of Object.keys(o)) out[k] = dec(o[k]); return out; }

/* ---------- versions: every save carries SAVE_VERSION. When a game's saved shape changes, raise SAVE_VERSION and add
   an upgrade step MIGRATIONS[old] (old record -> record of old + 1). A save this server can't read (newer, or no
   upgrade step, or the loaded room fails its check) throws CannotLoad, and the host closes that room politely. */
const SAVE_VERSION = 2;
const MIGRATIONS = {
  1: (rec) => rec,   // 1 -> 2: adds savedAt (no time is given back for a v1 save)
};
class CannotLoad extends Error {
  constructor(msg, code) { super(msg); this.name = 'CannotLoad'; this.code = code || null; }
}
/** At most this much server downtime is given back to running clocks and pauses. */
const MAX_GAP_MS = 60 * 60e3;

/** One room as a JSON string. */
function save(room, now = Date.now()) { return JSON.stringify({ v: SAVE_VERSION, kind: room.kind, savedAt: now, room: encObj(room) }); }

/** The room code in a saved text, or null (to close a room that can't be loaded). */
function codeOf(text) { try { const r = JSON.parse(text); return r && r.room && typeof r.room.code === 'string' ? r.room.code : null; } catch { return null; } }

/* Time the server was down is given back: clocks and pauses that run on Date.now() are moved forward by the gap, so
   nobody loses chess clock time or a turn to an update. (Ludo, Snakes, EKAH and Spades turn timers already start
   again in full when the player reconnects.) */
function giveBackTime(room, gap) {
  if (!(gap > 0)) return;
  const bump = (o, k) => { if (o && typeof o[k] === 'number' && o[k] > 0) o[k] += gap; };
  bump(room, 'pauseUntil');
  const g = room.game;
  if (!g || typeof g !== 'object') return;
  if (room.kind === 'chess') { bump(g, 'turnStart'); if (g.abandon) bump(g.abandon, 'at'); }   // (Snakes' turnStart is a square)
  if (room.kind === 'sudoku') { bump(g, 'startAt'); bump(g, 'firstFinishAt'); bump(g, 'endAt'); }
}

/** Throws CannotLoad when a loaded room is not in a shape this server can run. */
function check(room) {
  if (typeof room.code !== 'string' || !Array.isArray(room.seats) || !room.seats.length) throw new CannotLoad('bad room', room.code);
  if (typeof room.view !== 'function') throw new CannotLoad('no view', room.code);
  room.seats.forEach((s, i) => {
    if (!s || s.bot) return;
    try { room.view(i); } catch (e) { throw new CannotLoad('view failed: ' + e.message, room.code); }
  });
}

/** A room back from save(). `make(kind, code, passcode, speed)` builds an empty room of that kind (hub.js). */
function load(text, make, now = Date.now()) {
  let rec;
  try { rec = JSON.parse(text); } catch { throw new CannotLoad('not JSON', null); }
  const code = rec && rec.room && typeof rec.room.code === 'string' ? rec.room.code : null;
  let v = Number(rec && rec.v) || 1;
  if (v > SAVE_VERSION) throw new CannotLoad('saved by a newer server (v' + v + ')', code);
  while (v < SAVE_VERSION) {
    const up = MIGRATIONS[v];
    if (!up) throw new CannotLoad('no upgrade from v' + v, code);
    try { rec = up(rec); } catch (e) { throw new CannotLoad('upgrade from v' + v + ' failed: ' + e.message, code); }
    v++;
  }
  let room;
  try {
    const fields = decObj(rec.room);
    room = make(rec.kind, fields.code, fields.passcode, fields.speed);
    Object.assign(room, fields);
  } catch (e) { throw new CannotLoad('load failed: ' + e.message, code); }
  if (!Array.isArray(room.seats)) throw new CannotLoad('bad seats', code);
  room.timer = null;
  if ('deadline' in room) room.deadline = null;
  for (const s of room.seats || []) if (s && !s.bot) { s.back = !!s.connected && !s.quit; s.ws = null; s.connected = false; }   // back: online at the save, expected to reconnect
  if (room.kind === 'ekah' && room.game && typeof room.game.rnd !== 'function') room.game.rnd = Math.random;
  // live games only: games by turns run on hours-long deadlines measured by the clock on the wall
  if (typeof rec.savedAt === 'number' && !room.turns) giveBackTime(room, Math.min(MAX_GAP_MS, now - rec.savedAt));
  check(room);
  return room;
}

module.exports = { save, load, codeOf, giveBackTime, CannotLoad, SAVE_VERSION, MIGRATIONS };
