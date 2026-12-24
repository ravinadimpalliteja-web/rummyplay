/* Royal Club Snakes & Ladders rules. Mirrors server/snakes.js (the online game runs on the server; practice runs here).
   A server test checks that LADDERS, SNAKES and TIMING below match the server exactly.
   - A six is needed to enter the board (you enter on square 1).
   - A six gives another roll; three sixes in a row cancel the whole turn (back to where the turn began).
   - Exact roll to land on 100; a roll that would pass 100 does not move.
   - Rankings: play goes on after someone reaches 100; each finisher takes the next place, and the game ends
     when one player is left (last place). */

/* The board layout: nine ladders and seven snakes spread over the whole board (catch-up ladders low and mid-board,
   long snakes in the upper half for a tense finish), designed with game simulations so races stay close: about 35
   rolls a player, frequent lead changes. No ladder overlaps another, and each snake's body is routed clear of every
   ladder and every other snake (board.ts, SNAKE_WAYPOINTS; checked by a server test). */
export const LADDERS: Record<number, number> = { 3: 24, 8: 30, 20: 41, 33: 52, 37: 64, 45: 66, 59: 80, 68: 89, 71: 91 };
export const SNAKES: Record<number, number> = { 23: 2, 27: 7, 36: 5, 70: 49, 87: 47, 95: 65, 97: 39 };
/** The golden ladder, the rarest event in the game: landing on its foot always climbs it, but a player within a die
    roll of the foot lands on it only RARE_PER_1000 times in 1000 (see rareDie). */
export const RARE_LADDERS: Record<number, number> = { 82: 99 };
export const RARE_PER_1000 = 10;
/** Bumped when the board layout changes, so a client can tell if a room server still runs an older board. */
export const BOARD_VERSION = 7;
export const TARGET = 100;

export type Outcome = "need-six" | "enter" | "move" | "overshoot" | "three-sixes";
export type LastRoll = {
  n: number; seat: number; value: number; from: number; landed: number; to: number;
  via: "ladder" | "snake" | null; outcome: Outcome; extra: boolean; win: boolean; rank: number | null; ended: boolean; streak: number;
  /* power mode only */
  doubled?: boolean; shielded?: boolean; card?: Power; lucky?: boolean;
};
export type SLGame = {
  order: number[]; pos: Record<number, number>; turnIdx: number; streak: number; turnStart: number;
  phase: "playing" | "gameEnd"; winner: number | null; last: LastRoll | null; rolls: number; finished: number[];
  quick?: boolean;                 // Quick game: any roll enters the board (classic needs a 6)
  /* Optional modes, on this phone only (vs computer / pass & play), never in rooms:
     "power": each player holds power cards (Shield, Double, Swap), card squares give more, lucky squares let you
     roll two dice and pick one. "race": 5 minutes; when time is up the player furthest along wins. */
  mode?: "power" | "race";
  cards?: Record<number, Power[]>;  // power mode: cards in hand (at most 2)
  armed?: Record<number, boolean>;  // power mode: Double played, waiting for the next roll
  lucky?: Record<number, boolean>;  // power mode: landed on a lucky square, so the next roll is two dice, pick one
  raceEnds?: number;                // race mode: when the 5 minutes are up (ms since 1970)
};
export type Power = "shield" | "double" | "swap";
export const POWER_INFO: Record<Power, { name: string; text: string }> = {
  shield: { name: "Shield", text: "Saves you from the next snake. Used by itself." },
  double: { name: "Double", text: "Your next roll moves twice as far." },
  swap: { name: "Swap", text: "Swap places with the player just ahead of you." },
};
/** Power mode: landing here gives a new card (if you hold fewer than 2). */
export const CARD_SQUARES = new Set([11, 29, 54, 83]);
/** Power mode: landing here makes your next roll two dice; you pick one. */
export const LUCKY_SQUARES = new Set([15, 42, 62, 77]);
export const RACE_MS = 5 * 60 * 1000;

export const newGame = (order: number[], quick = false, mode?: "power" | "race", now = 0): SLGame => ({
  order: [...order], pos: Object.fromEntries(order.map(s => [s, 0])), turnIdx: 0, streak: 0, turnStart: 0,
  phase: "playing", winner: null, last: null, rolls: 0, finished: [], quick,
  ...(mode === "power" ? { mode, cards: Object.fromEntries(order.map((s, i) => [s, [(["double", "shield", "swap"] as Power[])[i % 3]]])), armed: {}, lucky: {} } : {}),
  ...(mode === "race" ? { mode, raceEnds: now + RACE_MS } : {}),
});
export const turnOf = (g: SLGame) => g.order[g.turnIdx];

export function roll(prev: SLGame, seat: number, value: number): SLGame {
  if (prev.phase !== "playing" || seat !== turnOf(prev)) return prev;
  const g: SLGame = { ...prev, pos: { ...prev.pos }, finished: [...prev.finished] };
  const power = g.mode === "power";
  if (power) { g.cards = { ...g.cards }; g.armed = { ...g.armed }; g.lucky = { ...g.lucky }; }
  const doubled = power && !!g.armed![seat];
  if (power) { g.armed![seat] = false; g.lucky![seat] = false; }
  const steps = doubled ? value * 2 : value;
  const from = g.pos[seat];
  if (g.streak === 0) g.turnStart = from;
  if (value === 6) g.streak++;
  let outcome: Outcome, landed = from, to = from, via: LastRoll["via"] = null;
  if (value === 6 && g.streak >= 3) { outcome = "three-sixes"; to = landed = g.turnStart; }
  else if (from === 0 && value !== 6 && !g.quick) outcome = "need-six";
  else if (from === 0) { outcome = "enter"; to = landed = 1; }
  else if (from + steps > TARGET) outcome = "overshoot";
  else { outcome = "move"; to = landed = from + steps; }
  if (outcome === "move" || outcome === "enter") {
    if (LADDERS[landed]) { via = "ladder"; to = LADDERS[landed]; }
    else if (RARE_LADDERS[landed]) { via = "ladder"; to = RARE_LADDERS[landed]; }
    else if (SNAKES[landed]) { via = "snake"; to = SNAKES[landed]; }
  }
  let shielded = false, card: Power | undefined, luckyNow = false;
  if (power && via === "snake" && (g.cards![seat] ?? []).includes("shield")) {
    shielded = true; via = null; to = landed;
    const h = [...g.cards![seat]]; h.splice(h.indexOf("shield"), 1); g.cards![seat] = h;
  }
  if (power && to === landed && (outcome === "move" || outcome === "enter")) {
    if (CARD_SQUARES.has(landed) && (g.cards![seat] ?? []).length < 2) { card = (["shield", "double", "swap"] as Power[])[g.rolls % 3]; g.cards![seat] = [...(g.cards![seat] ?? []), card]; }
    if (LUCKY_SQUARES.has(landed)) { luckyNow = true; g.lucky![seat] = true; }
  }
  g.pos[seat] = to;
  const win = to === TARGET, extra = value === 6 && outcome !== "three-sixes" && !win;
  let rank: number | null = null, ended = false;
  if (win) {
    g.finished.push(seat); rank = g.finished.length;
    const left = g.order.filter(s => !g.finished.includes(s));
    if (left.length <= 1) { g.finished.push(...left); g.phase = "gameEnd"; g.winner = g.finished[0]; ended = true; }
  }
  g.last = { n: ++g.rolls, seat, value, from, landed, to, via, outcome, extra, win, rank, ended, streak: g.streak,
    ...(power ? { doubled, shielded, card, lucky: luckyNow } : {}) };
  if (!ended && !extra) {
    g.streak = 0;
    for (let i = 0; i < g.order.length; i++) { g.turnIdx = (g.turnIdx + 1) % g.order.length; if (!g.finished.includes(g.order[g.turnIdx])) break; }
  }
  return g;
}

/** Power mode: the player just ahead of `seat` on the board (the one Swap would trade places with), or -1. */
export function swapTarget(g: SLGame, seat: number): number {
  const me = g.pos[seat]; let best = -1;
  for (const s of g.order) if (s !== seat && !g.finished.includes(s) && g.pos[s] > me && g.pos[s] < TARGET && (best < 0 || g.pos[s] < g.pos[best])) best = s;
  return best;
}
/** Power mode: can `seat` play `card` now? (only on your own turn, before rolling; Shield works by itself) */
export function canPlay(g: SLGame, seat: number, card: Power): boolean {
  if (g.mode !== "power" || g.phase !== "playing" || turnOf(g) !== seat || g.streak !== 0 || !(g.cards?.[seat] ?? []).includes(card)) return false;
  if (card === "double") return !g.armed?.[seat] && g.pos[seat] > 0;
  if (card === "swap") return g.pos[seat] > 0 && swapTarget(g, seat) >= 0;
  return false;
}
/** Power mode: play a card. Double waits for your next roll; Swap trades places with the player just ahead at once. */
export function playCard(prev: SLGame, seat: number, card: Power): SLGame {
  if (!canPlay(prev, seat, card)) return prev;
  const g: SLGame = { ...prev, pos: { ...prev.pos }, cards: { ...prev.cards }, armed: { ...prev.armed } };
  const h = [...g.cards![seat]]; h.splice(h.indexOf(card), 1); g.cards![seat] = h;
  if (card === "double") g.armed![seat] = true;
  else { const o = swapTarget(g, seat); [g.pos[seat], g.pos[o]] = [g.pos[o], g.pos[seat]]; }
  return g;
}
/** Race mode: time is up. Players who already reached 100 keep their places; the rest are ranked by how far along they are. */
export function endRace(prev: SLGame): SLGame {
  if (prev.phase !== "playing") return prev;
  const rest = prev.order.filter(s => !prev.finished.includes(s)).sort((a, b) => prev.pos[b] - prev.pos[a]);
  const finished = [...prev.finished, ...rest];
  return { ...prev, finished, phase: "gameEnd", winner: finished[0] };
}
/** Where a roll of `v` would take `seat` (counting Double, ladders and snakes, and a Shield), for the computer's choice
    on a lucky square. */
export function landingOf(g: SLGame, seat: number, v: number): number {
  const from = g.pos[seat], steps = g.mode === "power" && g.armed?.[seat] ? v * 2 : v;
  if (from === 0) return v === 6 || g.quick ? 1 : 0;
  if (from + steps > TARGET) return from;
  const l = from + steps;
  if (LADDERS[l]) return LADDERS[l];
  if (RARE_LADDERS[l]) return RARE_LADDERS[l];
  if (SNAKES[l]) return (g.cards?.[seat] ?? []).includes("shield") ? l : SNAKES[l];
  return l;
}

/** The die face that would land a player on `from` exactly on a golden ladder's foot (0 if none is within reach). */
export function goldenFace(from: number): number {
  if (from <= 0) return 0;
  for (const foot of Object.keys(RARE_LADDERS).map(Number)) { const d = foot - from; if (d >= 1 && d <= 6) return d; }
  return 0;
}
/** One die roll for a player on `from`. A fair die, except that the face which would land exactly on a golden ladder's
    foot comes up only RARE_PER_1000 times in 1000; the other five faces share the rest equally. `rand(n)` gives a random
    whole number from 0 to n - 1. Shared with the room server (server/snakes.js). */
export function rareDie(from: number, rand: (n: number) => number): number {
  const hit = goldenFace(from);
  if (!hit) return 1 + rand(6);
  if (rand(1000) < RARE_PER_1000) return hit;
  return [1, 2, 3, 4, 5, 6].filter(v => v !== hit)[rand(5)];
}
const cryptoRand = (n: number) => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; };
/** A roll for the player on `from` (see rareDie). */
export const rollDie = (from = 0) => rareDie(from, cryptoRand);

/* Animation timing, shared with the server, which waits this long before the next roll. */
export const TIMING = { die: 1100, settle: 120, step: 230, enter: 300, ret: 800, rung: 120, ladderBase: 150, mouth: 380, slideBase: 500, slidePerSquare: 230, pop: 320, finish1: 3200, finishN: 1700, gap: 250 };
const sqXY = (n: number) => { const row = Math.floor((n - 1) / 10); let col = (n - 1) % 10; if (row % 2) col = 9 - col; return [col, row]; };
const dist = (a: number, b: number) => { const [x1, y1] = sqXY(a), [x2, y2] = sqXY(b); return Math.hypot(x2 - x1, y2 - y1); };
export const rungsOf = (a: number, b: number) => Math.max(3, Math.floor((dist(a, b) * 60) / 19));
export const ladderMs = (a: number, b: number) => TIMING.ladderBase + rungsOf(a, b) * TIMING.rung;
export const snakeSlideMs = (h: number, t: number) => Math.round(TIMING.slideBase + dist(h, t) * TIMING.slidePerSquare);

/* Quick chat (no free text yet). The server only relays the index. */
export const CHAT_PHRASES = ["Nice move!", "Good luck", "Well played", "Oops!", "Hurry up", "So close!", "Haha", "Thank you"];
export const CHAT_EMOJIS = ["😀", "😂", "😮", "😢", "😤", "👍", "👏", "🎉", "🙏", "🔥", "🐍", "🪜"];
