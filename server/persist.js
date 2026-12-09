'use strict';
/**
 * Saving rooms so they survive a server restart or a new deploy (cloudflare/worker.mjs keeps them in Durable Object
 * storage). A room becomes plain JSON: sockets and timers are left out, Sets and Maps are tagged, a chess position is
 * kept as its start position plus the moves played (replayed on load). On load every player is offline until their
 * game reconnects ({"t":"hello"}), which re-arms the room's timers exactly as when a player comes back after a drop.
 */
const { Chess } = require('./chess-engine');
const { Game } = require('./engine');

const SKIP = new Set(['ws', 'ctx', 'timer', 'catchTimer', 'botTimers', 'broadcast']);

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

/** One room as a JSON string. */
function save(room) { return JSON.stringify({ v: 1, kind: room.kind, room: encObj(room) }); }

/** A room back from save(). `make(kind, code, passcode, speed)` builds an empty room of that kind (hub.js). */
function load(text, make) {
  const { kind, room: data } = JSON.parse(text);
  const fields = decObj(data);
  const room = make(kind, fields.code, fields.passcode, fields.speed);
  Object.assign(room, fields);
  room.timer = null;
  if ('deadline' in room) room.deadline = null;
  for (const s of room.seats) if (s && !s.bot) { s.ws = null; s.connected = false; }
  if (room.kind === 'ekah' && room.game && typeof room.game.rnd !== 'function') room.game.rnd = Math.random;
  return room;
}

module.exports = { save, load };
