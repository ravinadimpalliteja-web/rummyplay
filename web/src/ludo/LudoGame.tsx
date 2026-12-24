import { createPortal } from "react-dom";
import { Coin } from "../ui/Coin";
import { reportGame } from "../lib/report";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GameBar, IconButton, MoreMenu, PaletteIcon, RulesIcon, SoundIcon, TurnTimer } from "../ui/GameBar";
import { RoomClient, clearLastRoom, deviceToken, lastRoom, randomPasscode, saveLastRoom, saveRoom, savedRoom, serverUrl, type NetStatus } from "../domain/online";
import {
  ANIM, COLORS, LANE, SAFE, SPOTS, START, TRACK, YARD, absOf, bestMove, cellKey, cutsWith, move, newGame, pointOf, previewMove, roll, rollDie, turnOf,
  type Color, type LudoEvent, type LudoGame as Game, type Tok, partnerOf } from "./engine";
import { isAppView } from "../lib/native";
import { sfx } from "../lib/sfx";
import { DICE, Face, Piece, PieceDefs, TOKEN_SETS, isUnlocked, setPips, shopId, tokenPrice, unlockText, type DiceId, type TokenSet } from "./pieces";
import { unlockLook, useWallet, useWalletReady } from "../economy/wallet";
import { useRealWins } from "./realWins";
import { celebrate } from "../snakes/confetti";
import { Celebration } from "./Celebration";
import ambaroMedallion from "../brand/ambaro-medallion.webp";
import { motionReduced, setMotionReduced } from "../lib/motion";
import { fastGame, paceFor, setFastGame } from "../lib/speed";
import { inviteText } from "../lib/share";
import { SAVE_KEYS, loadGame, saveGame, clearGame } from "../lib/localSave";
import "./ludo.css";
import { LudoArt } from "../home/GameArt";
import { GuestJoinSheet, PlayStart, RoomChip, WaitingRoom, useRoomChat } from "../room/RoomScreens";
import { characterAvatar, characterSays, pickCharacters, type CharMoment } from "../lib/characters";
import { Avatar, useMyAvatar } from "../app/avatar";
import { arrival, victory } from "../lib/fanfare";
import { coach } from "../lib/coach";
import { ROOM_SIGNIN_MSG, joinAccount, markPlayed, onRoomAuthError, rejoinAccount, roomAccount, useSeatLabel } from "../auth/account";
import { AmbaroIcon } from "../ui/AmbaroIcon";
import { timeLeft } from "../lib/turns";
import { isReconnecting, useRcHold } from "../domain/rcHold";


const ROOM_KEY = "rc-ludo-room", TURN_KEY = "rc-ludo-turnroom";
const COLOR_NAME: Record<Color, string> = { red: "Ruby", green: "Jade", yellow: "Saffron", blue: "Sapphire" };
const PHRASES = ["🎲 Need a six!", "😈 Got you!", "😂 Back to home!", "🍀 Feeling lucky!", "🏃 Run for your life!", "👀 Watch your back!", "😡 Revenge is coming!", "🏆 Victory is mine!", "😎 Catch me if you can!", "👏 Well played."];
const VICTIM = [6], HUNTER = [1, 2];   // what a computer player says when it is cut, or when it cuts
const TOKEN_KEY = "rc-ludo-tokens", DICE_KEY = "rc-ludo-dice";
const readKey = <T extends string>(key: string, ok: readonly string[], dflt: T): T => { try { const v = window.localStorage.getItem(key); return v && ok.includes(v) ? (v as T) : dflt; } catch { return dflt; } };
const keep = (key: string, v: string) => { try { window.localStorage.setItem(key, v); } catch { /* storage off: still works for this visit */ } };
const ORD = ["1st", "2nd", "3rd", "4th"];
const REACTIONS = ["clap", "laugh", "shock", "revenge", "thumbsup"];
const NATIVE_APP = isAppView();   // the app lobby shows Classic / Quick as a switch; the website keeps its panel
/* A game on this device (vs computer or pass & play), saved after every move so it survives closing the app. */
type LudoSave = { game: Game; mode: "practice" | "pass"; names: string[] };
const isLudoSave = (d: unknown): d is LudoSave => {
  const s = d as LudoSave;
  return !!s && (s.mode === "practice" || s.mode === "pass") && Array.isArray(s.names) && !!s.game && Array.isArray(s.game.order)
    && s.game.order.length === s.names.length && typeof s.game.tokens === "object" && (s.game.phase === "roll" || s.game.phase === "move");
};
/* Rotate the board so the viewer's yard sits bottom-left (red is top-left in board coordinates). */
const ROT: Record<Color, number> = { blue: 0, red: -90, green: 180, yellow: 90 };
const CORNERS: [number, number][] = [[18, 15], [82, 15], [82, 85], [18, 85]];
type Face = { x: number; y: number; f: number; lean: number };
let reduced = motionReduced();
let pace = paceFor(reduced);
const setReduced = (on: boolean) => { setMotionReduced(on); reduced = on; pace = paceFor(on); };
const setSpeed = (fast: boolean) => { setFastGame(fast); pace = paceFor(reduced); };
const wait = (ms: number) => new Promise<void>(r => window.setTimeout(r, ms * pace));
const copyTokens = (t: Record<number, Tok[]>) => JSON.parse(JSON.stringify(t)) as Record<number, Tok[]>;

type SeatInfo = { seat: number; name: string; bot?: boolean; connected: boolean; away: boolean; av?: string | null } | null;
type LView = {
  t: "state"; game: "ludo"; code: string; passcode: string; now: number; you: number; host: boolean; hostSeat?: number;
  phase: "lobby" | "playing" | "gameEnd"; seats: SeatInfo[];
  order?: number[]; colors?: Record<number, Color>; tokens?: Record<number, Tok[]>; turn?: number; stage?: "roll" | "move" | "gameEnd";
  dice?: number; sixes?: number; moves?: number[]; ranks?: number[]; last?: LudoEvent | null; deadline?: number | null; moving?: boolean;
  turns?: { hours: number; due: number | null };   // a game by turns (hours per move)
  quick?: boolean;       // Quick Ludo room (2 tokens each), chosen by the host
  winCounts?: boolean;   // set once someone finishes 1st: whether that 1st place counts toward token unlocks
};
type Mode = "practice" | "pass" | "online";
/** One shape for the table, whether the game runs here (Practice, Pass & play) or on the room server (Room). */
type Table = {
  mode: Mode; you: number | null; order: number[]; colors: Record<number, Color>; names: Record<number, string>; away: Record<number, boolean>;
  bots: Record<number, boolean>; tokens: Record<number, Tok[]>; turn: number; stage: "roll" | "move" | "gameEnd"; dice: number; sixes: number;
  moves: number[]; ranks: number[]; last: LudoEvent | null;
  teams?: boolean; winTeam?: number[];
};

const fromView = (v: LView): Table | null => v.phase === "lobby" || !v.order || !v.tokens || !v.colors ? null : {
  mode: "online", you: v.you, order: v.order, colors: v.colors,
  names: Object.fromEntries(v.order.map(s => [s, s === v.you ? "You" : v.seats[s]?.name ?? "Player"])),
  away: Object.fromEntries(v.order.map(s => [s, !!v.seats[s]?.away && !v.seats[s]?.bot])), bots: Object.fromEntries(v.order.map(s => [s, !!v.seats[s]?.bot])),
  tokens: v.tokens, turn: v.turn ?? 0, stage: v.stage ?? "roll", dice: v.dice ?? 0, sixes: v.sixes ?? 0,
  moves: v.moves ?? [], ranks: v.ranks ?? [], last: v.last ?? null,
};
const fromLocal = (g: Game, names: string[], mode: "practice" | "pass"): Table => ({
  mode, you: mode === "practice" ? 0 : null, order: g.order, colors: g.colors,
  names: Object.fromEntries(g.order.map(s => [s, names[s]])), away: {},
  bots: Object.fromEntries(g.order.map(s => [s, mode === "practice" && s !== 0])),
  tokens: g.tokens, turn: turnOf(g), stage: g.phase, dice: g.dice, sixes: g.sixes, moves: g.moves, ranks: g.ranks, last: g.last,
  teams: !!g.teams, winTeam: g.winTeam,
});

function describe(l: LudoEvent, t: Table): string {
  const who = t.names[l.seat], you = who === "You";
  if (isSkip(l)) return `${you ? "Your" : who + "'s"} turn was skipped (no move in time).`;
  if (l.kind === "roll") {
    if (l.outcome === "three-sixes") return `Three sixes in a row! ${you ? "Your" : who + "'s"} turn ends.`;
    if (l.outcome === "none") {
      const allIn = t.tokens[l.seat].every(x => x.s === "base" || x.s === "home");
      return `${who} rolled ${l.value}. ${allIn ? (you ? "You need" : "Needs") + " a 6 to bring a token out." : "No token can move."}`;
    }
    if (l.forced != null) return `${who} rolled ${l.value}.`;
    return you || t.mode === "pass" ? `${who} rolled ${l.value}. Tap a glowing token.` : `${who} rolled ${l.value} and is choosing…`;
  }
  const cut = l.cuts.map(c => t.names[c.seat]).filter((n, i, a) => a.indexOf(n) === i);
  const again = l.bonus ? (you ? " Roll again." : " Rolls again.") : "";
  if (l.finished) { const p = t.ranks.indexOf(l.seat); return t.teams ? `${who} ${you ? "have" : "has"} all tokens home!` : `${who} ${you ? "finish" : "finishes"} ${ORD[p] ?? ""}! All tokens home.`; }
  if (cut.length) return `${who} cut ${cut.map(n => (n === "You" ? "you" : n)).join(" & ")}!${again}`;
  if (l.home) return `${who} brought a token home!${again}`;
  if (l.from.s === "base") return `${who} brought a token out.${again}`;
  return again ? `${who} moved ${l.value}.${again}` : "";
}

/* In a game by turns the server can skip a turn nobody played in time: {kind:"skip", seat}. */
const isSkip = (l: LudoEvent | null) => (l as unknown as { kind: string } | null)?.kind === "skip";

/* ---------- small sounds (Web Audio, starts after the first tap) ---------- */
let ac: AudioContext | null = null;
const audioOn = () => { try { return window.localStorage.getItem("rc-ludo-sound") !== "off"; } catch { return true; } };
function tone(f: number, dur: number, type: OscillatorType = "triangle", vol = .07, when = 0, f2?: number) {
  if (!audioOn()) return;
  try {
    ac = ac ?? new AudioContext(); if (ac.state === "suspended") void ac.resume();
    loadTrumpet();
    const t0 = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + .02);
  } catch { /* no audio */ }
}
/* Recorded sounds (lib/sfx.ts) with the older generated ones as a fall-back while they load: dice shaken and thrown,
   a game piece set down on every square, a sparkle for a six, a three-note call when it becomes your turn, a piece
   and chime as a token reaches home, and a soft "no" when a token can't move. */
const sDice = () => { if (!audioOn()) return; if (sfx("dice")) return; for (let i = 0; i < 6; i++) tone(180 + Math.random() * 260, .04, "square", .03, i * .075); };
let stepN = 0;
const sStep = () => { if (!audioOn()) return; stepN = (stepN + 1) % 3; if (sfx(`step${stepN + 1}`)) return; tone(620, .05, "triangle", .045); };
const sSix = () => { if (!audioOn()) return; if (sfx("six")) return; tone(988, .12, "triangle", .05); };
const sTurn = () => { if (audioOn()) sfx("turn"); };
const sNope = () => { if (audioOn()) sfx("nope"); };
const sCut = () => tone(520, .35, "sawtooth", .055, 0, 90);
/* Recorded animal calls for the capture duels (public/sounds/animals/): the elephant's trumpet and the tiger's roar are
   real recordings (also used by Snakes & Ladders); the horse's whinny and the peacock's call are made for Ambaro. They are
   fetched once the first sound has played; until they arrive the generated sounds play instead. */
const CALLS = { trumpet: "elephant-joy", roar: "tiger-joy", neigh: "horse-neigh", peacock: "peacock-call", horse: "horse-capture" } as const;
type Call = keyof typeof CALLS;
const callBuf: Partial<Record<Call, AudioBuffer>> = {};
let callsAsked = false;
function loadTrumpet() {
  const c = ac; if (!c || callsAsked) return;
  callsAsked = true;
  (Object.keys(CALLS) as Call[]).forEach(k => fetch(`/sounds/animals/${CALLS[k]}.mp3`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(b => c.decodeAudioData(b)).then(b => { callBuf[k] = b; }).catch(() => undefined));
}
function call(k: Call, when = 0, vol = .5, rate = 1): boolean {
  const b = callBuf[k];
  if (!audioOn() || !ac || !b) return false;
  try {
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = vol;
    src.connect(g).connect(ac.destination); src.start(ac.currentTime + when); return true;
  } catch { return false; }
}
const trumpet = (when = 0, vol = .5) => call("trumpet", when, vol);
/** A short burst of filtered noise (whoosh, clash, thud). */
function hiss(dur: number, freq: number, vol = .08, when = 0, endFreq?: number, q = 1.2) {
  if (!audioOn()) return;
  try {
    ac = ac ?? new AudioContext(); if (ac.state === "suspended") void ac.resume();
    const t0 = ac.currentTime + when, n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(freq, t0); if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(.03, dur / 3)); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    src.connect(f).connect(g).connect(ac.destination); src.start(t0); src.stop(t0 + dur + .02);
  } catch { /* no audio */ }
}
/** The capture duel, a sound for each token set: the attacker's move (spear clash, hooves and a neigh, a trumpet and
    stomp, a growl and claw swipe, a peacock call, a rumbling ram), then the thud of the hit and the captured token's
    falling "whoaa". The hit lands about 0.38s in, when the attacker strikes. */
const sDuel = (set: TokenSet) => {
  hiss(.22, 900, .05, .12, 2600);                                                        // wind-up swish
  switch (set) {
    case "sentry": hiss(.16, 3200, .09, .34, 6000, 2); tone(2350, .28, "triangle", .05, .38); tone(3130, .22, "sine", .03, .4); break;   // clash of steel
    case "horse":
      /* canter hoofbeats on hard ground, a whinny that rises, trills and falls away, and a snort (one recording) */
      if (call("horse", 0, .6)) break;
      [0, .08, .2, .28, .4, .48].forEach(w => { tone(110, .06, "sine", .14, .02 + w, 70); hiss(.05, 600, .05, .02 + w, 300, 1); });   // galloping hooves
      if (!call("neigh", .02, .55)) { tone(980, .1, "triangle", .05, .16, 1500); tone(1500, .22, "triangle", .045, .26, 760); }   // the whinny as it rears
      hiss(.18, 3000, .06, .36, 900, 1.5);                                                   // the kick
      break;
    case "ambaro":
      if (!trumpet(.04, .5)) { tone(320, .34, "sawtooth", .045, .1, 760); tone(330, .34, "sawtooth", .035, .11, 780); }   // trumpet
      [0, .12, .24].forEach(w => tone(58, .12, "sine", .14, .3 + w * .5, 44));                  // the charge
      hiss(.22, 260, .08, .4, 140, .8);                                                         // dust
      hiss(.3, 1400, .05, .5, 4200); tone(520, .4, "triangle", .04, .52, 1400);                 // flung high in the air
      break;
    case "tiger":
      if (!call("roar", 0, .6)) { hiss(.42, 160, .12, .02, 120, 6); tone(82, .4, "sawtooth", .05, .02, 70); }   // the roar
      hiss(.2, 300, .07, .24, 900, 1);                                                          // the leap
      hiss(.1, 4200, .08, .36, 7000, 2); hiss(.1, 3800, .06, .42, 6400, 2);                   // claw swipes
      break;
    case "peacock":
      if (!call("peacock", .02, .5)) { tone(1250, .14, "triangle", .05, .12, 1750); tone(1750, .22, "triangle", .05, .26, 1100); }   // "may-AWW" call
      [0, .05, .1, .15].forEach(w => hiss(.08, 2400 + w * 4000, .035, .3 + w, 1200, 2));     // the fan rattling open
      hiss(.3, 1800, .06, .36, 900);                                                          // gust of the fan
      break;
    case "chariot":
      hiss(.36, 140, .1, .02, 260, 1.5); tone(70, .36, "square", .025, .02, 90);              // wheels rumbling
      hiss(.14, 900, .1, .38, 300, 1); tone(200, .14, "square", .04, .38, 120);               // wooden crash
      break;
  }
  tone(140, .18, "sine", .14, .38, 60); hiss(.08, 400, .1, .38);                         // thud of the hit
  tone(660, .5, "triangle", .05, .46, 180);                                              // the captured token's falling "whoaa"
};
/** Landing on a safe square (a starred square or a start square): a small, low "shield" buzz with a soft chime on top. */
/** Safe square: a soft temple bell (ghanta). Higher on the star squares, a little lower on another colour's start square. */
const sSafe = (star: boolean) => {
  const f = 880 * (star ? 1 : .8);
  ([[1, .11, 1.6], [2, .047, 1.1], [2.76, .033, .8], [5.4, .013, .4]] as const).forEach(([m, v, d]) => tone(f * m, d, "sine", v));
  hiss(.03, f * 3.4, .027);
};
const sHome = () => { if (!audioOn()) return; if (!sfx("home")) arrival(true); };   // a piece set down and a chime (the war-trumpet call while loading)
const sWin = () => victory(audioOn());             // joyful winner tune, kept soft
/** A small temple bell, as on the safe squares. */
const bell = (f: number, when = 0, vol = 1) => ([[1, .11, 1.6], [2, .047, 1.1], [2.76, .033, .8], [5.4, .013, .4]] as const).forEach(([m, v, d]) => tone(f * m, d, "sine", v * vol, when));
/** Finishing sounds. 1st: nagara drums, the elephant's trumpet and the winner tune; 2nd: temple bells rising one by
    one as the lamps light; 3rd: two soft bells. */
const sPlace = (place: number) => {
  if (place === 0) {
    sWin();
    [0, .26, .52, .65, .78, 1.04, 1.3, 1.43, 1.56, 1.82].forEach((w, i) => tone(i % 3 === 2 ? 130 : 92, .2, "sine", .2, w, 60));   // nagara
    if (!trumpet(.5, .55)) tone(330, .6, "sawtooth", .04, .5, 760);
  } else if (place === 1) [523, 659, 784, 1047].forEach((f, i) => bell(f, .25 + i * .3, .8));
  else [659, 880].forEach((f, i) => bell(f, i * .35, .7));
};

function star(cx: number, cy: number, R: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r : R; return `${(cx + Math.cos(a) * d).toFixed(3)},${(cy + Math.sin(a) * d).toFixed(3)}`; }).join(" ");
}
/** The static board, drawn once: yards, the track with start and starred squares, home lanes and the centre. */
function BoardArt() {
  const startOf = (i: number) => COLORS.find(c => ({ red: 0, green: 13, yellow: 26, blue: 39 })[c] === i);
  return <svg className="ld-svg" viewBox="0 0 15 15" aria-hidden="true">
    <rect x="0" y="0" width="15" height="15" className="ld-cell" />
    {COLORS.map(c => {
      const [bx, by] = YARD[c];
      return <g key={c}>
        <rect x={bx} y={by} width="6" height="6" className={`ld-f-${c}`} />
        <rect x={bx + .7} y={by + .7} width="4.6" height="4.6" rx=".45" className="ld-yard" />
        {SPOTS.map(([sx, sy], i) => <circle key={i} cx={bx + sx} cy={by + sy} r=".6" className={`ld-spot ld-s-${c}`} />)}
      </g>;
    })}
    {TRACK.map(([x, y], i) => {
      const owner = startOf(i);
      return <g key={i}>
        <rect x={x} y={y} width="1" height="1" className={`${owner ? "ld-f-" + owner : "ld-cell"} ld-grid`} />
        {SAFE.has(i) && !owner && <polygon points={star(x + .5, y + .5, .34, .15)} className="ld-star" />}
      </g>;
    })}
    {COLORS.map(c => {
      const [ex, ey] = TRACK[(({ red: 0, green: 13, yellow: 26, blue: 39 })[c] + 50) % 52], [lx, ly] = LANE[c][0];
      const dx = lx - ex, dy = ly - ey, cx = ex + .5, cy = ey + .5, px = -dy, py = dx;
      return <g key={c}>
        {LANE[c].map(([x, y], i) => <rect key={i} x={x} y={y} width="1" height="1" className={`ld-f-${c} ld-grid`} />)}
        <polygon className={`ld-f-${c}`} points={`${cx + dx * .3},${cy + dy * .3} ${cx - dx * .18 + px * .22},${cy - dy * .18 + py * .22} ${cx - dx * .18 - px * .22},${cy - dy * .18 - py * .22}`} />
      </g>;
    })}
    <polygon points="6,6 7.5,7.5 6,9" className="ld-f-red ld-grid" />
    <polygon points="6,6 9,6 7.5,7.5" className="ld-f-green ld-grid" />
    <polygon points="9,6 9,9 7.5,7.5" className="ld-f-yellow ld-grid" />
    <polygon points="6,9 9,9 7.5,7.5" className="ld-f-blue ld-grid" />
    {/* the centre is the ambari: four colour bays edged in gold around the Ambaro elephant medallion */}
    <path d="M6 6 L9 9 M9 6 L6 9" className="ld-bay-edge" />
    <rect x="6" y="6" width="3" height="3" className="ld-bay-frame" />
  </svg>;
}

/* Board themes: the look of the squares and frame. The four player colours never change. */
const THEMES = [
  { id: "royal", name: "Ambaro Royal", note: "Ivory squares in an emerald and gold frame" },
  { id: "dasara", name: "Dasara Night", note: "Indigo night, lamp-lit gold" },
  { id: "marble", name: "Palace Marble", note: "White marble with gold inlay" },
] as const;
type ThemeId = typeof THEMES[number]["id"];
const THEME_KEY = "rc-ludo-theme";
const QUICK_KEY = "rc-ludo-length";
/** A small picture of a board in a theme, for the picker. */
const MiniBoard = ({ theme }: { theme: ThemeId }) => <span className={`ld-minib ld-theme-${theme}`}>
  <svg viewBox="0 0 15 15" aria-hidden="true">
    <rect width="15" height="15" className="ld-cell" />
    {COLORS.map(c => { const [x, y] = YARD[c]; return <g key={c}><rect x={x} y={y} width="6" height="6" className={`ld-f-${c}`} /><rect x={x + 1} y={y + 1} width="4" height="4" className="ld-yard" /></g>; })}
    <polygon points="6,6 7.5,7.5 6,9" className="ld-f-red" /><polygon points="6,6 9,6 7.5,7.5" className="ld-f-green" />
    <polygon points="9,6 9,9 7.5,7.5" className="ld-f-yellow" /><polygon points="6,9 9,9 7.5,7.5" className="ld-f-blue" />
    <polygon points={star(2.5, 8.5, .4, .17)} className="ld-star" /><polygon points={star(12.5, 6.5, .4, .17)} className="ld-star" />
  </svg>
</span>;

/** Board, Tokens and Dice for the lobby's Look sheet and the in-game Settings sheet, laid out like Snakes & Ladders:
    one line each showing the current choice; tap a line to open its choices in place (one open at a time). */
type LookKey = "board" | "tokens" | "dice";
function StylePicker({ tokens, dice, theme, wins, signedIn, onTokens, onDice, onTheme, start, only }: { tokens: TokenSet; dice: DiceId; theme: ThemeId; wins: number; signedIn: boolean; onTokens: (t: TokenSet) => void; onDice: (d: DiceId) => void; onTheme: (t: ThemeId) => void; start?: LookKey | null; only?: LookKey | null }) {
  const w = useWallet(), walletReady = useWalletReady();
  const [open, setOpen] = useState<LookKey | null>(only ?? start ?? null);
  const [ask, setAsk] = useState<TokenSet | null>(null);          // the locked set the player tapped
  const [bought, setBought] = useState("");
  const asking = ask ? TOKEN_SETS.find(x => x.id === ask) : null, price = ask ? tokenPrice(ask) : 0;
  const buy = () => {
    if (!ask) return;
    if (unlockLook(shopId(ask))) { onTokens(ask); setBought(`${asking?.name} are yours. Picked for your next game.`); }
    setAsk(null);
  };
  const toggle = (k: LookKey) => setOpen(o => (o === k ? null : k));
  const head = (k: LookKey, thumb: ReactNode, label: string, value: string) =>
    <button type="button" className="ld-acc-h" aria-expanded={open === k} onClick={() => toggle(k)}>
      <span className="ld-acc-th" aria-hidden="true">{thumb}</span><span className="ld-acc-t"><b>{label}</b><small>{value}</small></span><em aria-hidden="true">›</em>
    </button>;
  /* the lobby's Look: the item the player tapped, on its own (its choices only, no other rows) */
  const show = (k: LookKey) => !only || only === k;
  return <div className={`ld-set${only ? " ld-set-only" : ""}`}>
    {show("board") && <div className={`ld-acc${open === "board" ? " open" : ""}`}>
      {head("board", <MiniBoard theme={theme} />, "Board", THEMES.find(t => t.id === theme)?.name ?? "")}
      {open === "board" && <div className="ld-acc-in"><div className="ld-opts one">{THEMES.map(th => <button key={th.id} type="button" className={theme === th.id ? "on" : ""} aria-pressed={theme === th.id} onClick={() => onTheme(th.id)}>
        <MiniBoard theme={th.id} /><span><b>{th.name}</b><small>{th.note}</small></span>
      </button>)}</div></div>}
    </div>}
    {show("tokens") && <div className={`ld-acc${open === "tokens" ? " open" : ""}`}>
      {head("tokens", <span className="ld-acc-tok">{COLORS.map(c => <Piece key={c} set={tokens} color={c} />)}</span>, "Tokens", TOKEN_SETS.find(t => t.id === tokens)?.name ?? "")}
      {open === "tokens" && <div className="ld-acc-in">
        <p className="ld-acc-note">Finish 1st in a room with a real player to unlock new tokens, or buy them with coins.</p>
        {bought && <p className="ld-bought" role="status"><AmbaroIcon name="unlock" size={16} /> {bought}</p>}
        {asking && <div className="ld-buy" role="group" aria-label={`Buy ${asking.name}`}>
          <p>Buy <b>{asking.name}</b> for <b className="ld-coinamt"><Coin size={18} />{price.toLocaleString("en-IN")}</b> coins?<br /><small>You have <span className="ld-coinamt"><Coin size={15} />{w.coins.toLocaleString("en-IN")}</span>.{w.coins < price ? ` You need ${(price - w.coins).toLocaleString("en-IN")} more: coins come from playing, the daily reward, chests and missions.` : ""}</small></p>
          <div className="ld-buy-btns">
            <button type="button" className="gold-button" disabled={w.coins < price || !walletReady} onClick={buy}>Buy</button>
            <button type="button" className="ld-buy-cancel" onClick={() => setAsk(null)}>{w.coins < price ? "OK" : "Not now"}</button>
          </div>
        </div>}
        <div className="ld-opts">{TOKEN_SETS.map(s => {
          const free = isUnlocked(s.id, wins, w.owned);
          return <button key={s.id} type="button" className={`${tokens === s.id ? "on" : ""}${free ? "" : " locked"}`} aria-pressed={tokens === s.id} aria-label={free ? s.name : `${s.name}: locked, ${unlockText(s.id, wins, signedIn)}`} onClick={() => (free ? onTokens(s.id) : setAsk(s.id))}>
            <span className="ld-acc-tok">{COLORS.map(c => <Piece key={c} set={s.id} color={c} />)}</span>
            <span><b>{s.name}</b>{!free && <small>🔒 {tokenPrice(s.id).toLocaleString("en-IN")} coins</small>}</span>
          </button>;
        })}</div>
      </div>}
    </div>}
    {show("dice") && <div className={`ld-acc${open === "dice" ? " open" : ""}`}>
      {head("dice", <span className={`ld-mini d-${dice}`}><span className="ld-face"><Face v={5} /></span></span>, "Dice", DICE.find(d => d.id === dice)?.name ?? "")}
      {open === "dice" && <div className="ld-acc-in"><div className="ld-opts">{DICE.map(d => <button key={d.id} type="button" className={dice === d.id ? "on" : ""} aria-pressed={dice === d.id} onClick={() => onDice(d.id)}>
        <span className={`ld-mini d-${d.id}`}><span className="ld-face"><Face v={5} /></span></span><span><b>{d.name}</b></span>
      </button>)}</div></div>}
    </div>}
  </div>;
}

export default function LudoGame({ onHome, joinCode, joinPass, turnCode, onMyGames }: { onHome: () => void; joinCode?: string; joinPass?: string; turnCode?: string; onMyGames?: () => void }) {
  useRcHold();   // "Reconnecting" on name cards right after a server update
  /* A game by turns (turnCode) keeps its own saved room on this device, so it never replaces a live room. */
  const RK = turnCode ? TURN_KEY : ROOM_KEY;
  type Sub = "lobby" | "room" | "table";
  const [sub, setSub] = useState<Sub>(joinCode ? "room" : "lobby");
  const [bots, setBotsState] = useState(() => { const n = Number(window.localStorage.getItem("rc-ludo-bots")); return n >= 1 && n <= 3 ? n : 3; });
  const setBots = (n: number) => { setBotsState(n); try { window.localStorage.setItem("rc-ludo-bots", String(n)); } catch { /* storage off */ } };
  /* Game length: Classic (4 tokens each) or Quick (2 tokens each, about half the time). Kept on this phone. */
  const [quick, setQuickState] = useState<boolean>(() => readKey<"quick" | "classic">(QUICK_KEY, ["quick", "classic"], "classic") === "quick");
  const setQuick = (q: boolean) => { setQuickState(q); keep(QUICK_KEY, q ? "quick" : "classic"); };
  /* 2 v 2 teams: an optional mode for four players on this phone or against the computer (partners sit opposite) */
  const [teams, setTeamsState] = useState<boolean>(() => { try { return window.localStorage.getItem("rc-ludo-teams") === "on"; } catch { return false; } });
  const setTeams = (v: boolean) => { setTeamsState(v); try { window.localStorage.setItem("rc-ludo-teams", v ? "on" : "off"); } catch { /* ignore */ } };
  const pickVariant = (v: string) => { setTeams(v === "teams"); setQuick(v === "quick"); };
  /* this game's numbers for the dice history and the end card: every roll, sixes, cuts made and tokens lost */
  const stats = useRef<{ rolls: Record<number, number[]>; cuts: Record<number, number>; lost: Record<number, number> }>({ rolls: {}, cuts: {}, lost: {} });
  const [reactTo, setReactTo] = useState<number | null>(null);
  const [passCount, setPassCount] = useState(2);
  const [passNames, setPassNames] = useState(["Player 1", "Player 2", "Player 3", "Player 4"]);
  const [local, setLocal] = useState<Game | null>(null);
  const [localMode, setLocalMode] = useState<"practice" | "pass">("practice");
  const [localNames, setLocalNames] = useState<string[]>(() => ["You", ...pickCharacters(3)]);
  const [saved, setSaved] = useState<LudoSave | null>(() => loadGame(SAVE_KEYS.ludo, isLudoSave));
  const [view, setView] = useState<LView | null>(null);
  const [net, setNet] = useState<NetStatus>("idle");
  const label = useSeatLabel();
  const [roomCode, setRoomCode] = useState(joinCode ?? ""), [roomPass, setRoomPass] = useState(joinPass ?? "");
  const [guestAsk, setGuestAsk] = useState(false);
  const [roomMsg, setRoomMsg] = useState("");
  const [qmUntil, setQmUntil] = useState(0);            // Quick match: when computers fill the empty seats
  const [disp, setDisp] = useState<Record<number, Tok[]> | null>(null);
  const [animating, setAnimating] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);
  /* where each token was drawn last, which way it faced and its lean (see the token layer) */
  const faceRef = useRef<Record<string, Face>>({}), faceNextRef = useRef<Record<string, Face>>({});
  useEffect(() => { faceRef.current = { ...faceRef.current, ...faceNextRef.current }; });
  /* each step of a move: the token hops (hop0/hop1 restart the hop) and a puff of dust where it lands */
  const [hop, setHop] = useState<{ n: number; x: number; y: number } | null>(null);
  const [hits, setHits] = useState<string[]>([]);
  const [duel, setDuel] = useState<{ atk: string; vic: string[] } | null>(null);
  const [lessMotion, setLessMotion] = useState(reduced);
  const [fast, setFast] = useState(fastGame);
  const [lastDie, setLastDie] = useState<Record<number, number>>({});   // the value showing on each player's die
  const [rollingSeat, setRollingSeat] = useState<number | null>(null);
  const [tokenSet, setTokenSet] = useState<TokenSet>(() => readKey(TOKEN_KEY, TOKEN_SETS.map(x => x.id), "ambaro"));
  /* colour-blind help: a shape on every token (red circle, green triangle, yellow square, blue diamond) */
  const [shapes, setShapes] = useState(() => { try { return window.localStorage.getItem("rc-ludo-shapes") === "on"; } catch { return false; } });
  const chooseShapes = (v: boolean) => { setShapes(v); try { if (v) window.localStorage.setItem("rc-ludo-shapes", "on"); else window.localStorage.removeItem("rc-ludo-shapes"); } catch { /* storage off */ } };
  const [dice, setDice] = useState<DiceId>(() => readKey(DICE_KEY, DICE.map(x => x.id), "ivory"));
  const chooseTokens = (v: TokenSet) => { setTokenSet(v); keep(TOKEN_KEY, v); };
  const realWins = useRealWins("ludo");
  const wallet = useWallet();
  const shownSet: TokenSet = isUnlocked(tokenSet, realWins.wins, wallet.owned) ? tokenSet : "ambaro";
  const shownSetRef = useRef(shownSet); shownSetRef.current = shownSet;
  const [cele, setCele] = useState<{ id: number; place: number; color: Color; name: string } | null>(null);
  /* the celebration plays first, full screen; the result card waits ~3 s for it (a tap skips ahead) */
  const [endHeld, setEndHeld] = useState(0);
  useEffect(() => {
    if (!endHeld) return;
    const done = () => setEndHeld(v => (v === endHeld ? 0 : v)), id = window.setTimeout(done, 3200);
    const tap = window.setTimeout(() => window.addEventListener("pointerdown", done, { once: true }), 400);
    return () => { window.clearTimeout(id); window.clearTimeout(tap); window.removeEventListener("pointerdown", done); };
  }, [endHeld]);
  const [homeFx, setHomeFx] = useState(0);
  const [unlockedNow, setUnlockedNow] = useState<string[]>([]);
  const [winCounted, setWinCounted] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(() => readKey(THEME_KEY, THEMES.map(x => x.id), "royal"));
  const chooseTheme = (v: ThemeId) => { setTheme(v); keep(THEME_KEY, v); };
  const chooseDice = (v: DiceId) => { setDice(v); keep(DICE_KEY, v); };
  const dieEls = useRef<Record<number, HTMLElement | null>>({});
  const [msg, setMsg] = useState(""), [sheet, setSheet] = useState<"none" | "rules" | "style" | "dice">("none"), [sound, setSound] = useState(audioOn());
  const [bubbles, setBubbles] = useState<{ id: number; seat: number; text: string; sticker?: string }[]>([]);
  const [, setTick] = useState(0);

  const rejoining = useRef<string | null>(null);   // room code we are trying to get back into
  const myAv = useMyAvatar();
  /* Chat and Stickers at the bottom of the table. In a room they go to the room; against the computer they show at
     your corner (with ready-made phrases in the chat box). Text and stickers appear at the sender's corner (4 s / 3 s). */
  const inRoom = !!view && view.phase !== "lobby";
  const chatRef = useRef<{ receive: (m: { t?: unknown; [k: string]: unknown }) => void } | null>(null);
  const chat = useRoomChat(o => { if (inRoom) clientRef.current?.send(o); else chatRef.current?.receive({ ...(o as object), t: "say", seat: 0, name: "You" }); }, inRoom ? view?.you : 0,
    m => { if (typeof m.seat !== "number") return false; showBubble(m.seat, m.text ?? "", m.sticker, m.sticker ? 3000 : 4000); return true; },
    inRoom ? undefined : { local: true, phrases: PHRASES });
  chatRef.current = chat;

  const clientRef = useRef<RoomClient | null>(null), skew = useRef(0), lastPhase = useRef<string | null>(null);
  const animatedN = useRef<number | null>(null), chain = useRef<Promise<void>>(Promise.resolve()), dispRef = useRef(disp);
  dispRef.current = disp;

  const online = !!view && view.phase !== "lobby";
  const table = useMemo<Table | null>(() => (online && view ? fromView(view) : local ? fromLocal(local, localNames, localMode) : null), [online, view, local, localNames, localMode]);
  const tableRef = useRef<Table | null>(table); tableRef.current = table;

  /* ---------- reactions ---------- */
  const bubbleId = useRef(0);
  const showBubble = (seat: number, text: string, sticker?: string, ms = 2300) => {
    const id = ++bubbleId.current;
    setBubbles(b => [...b.filter(x => x.seat !== seat).slice(-3), { id, seat, text, sticker }]);
    window.setTimeout(() => setBubbles(b => b.filter(x => x.id !== id)), ms);
  };

  /* computer characters react at the table (public/rc-characters.js): each in their own way, now and then, never
     while it's your move; old saved games with the earlier names fall back to the short phrases */
  const lastChat = useRef(0);
  const react = (t: Table, seat: number, ev: CharMoment, force = false) => {
    const name = t.names[seat];
    if (characterAvatar(name)) {
      const line = characterSays(name, ev, force);
      if (line) showBubble(seat, line.text ?? "", line.sticker, line.sticker ? 3000 : 3600);
      return;
    }
    const OLD: Partial<Record<CharMoment, number[]>> = { cutBy: VICTIM, cutYou: HUNTER, youSix: [5], youHome: [9], theirHome: [8] };
    const pool = OLD[ev]; if (!pool || (!force && Date.now() - lastChat.current < 6000)) return;
    lastChat.current = Date.now();
    showBubble(seat, PHRASES[pool[Math.floor(Math.random() * pool.length)]]);
  };
  const someBot = (t: Table) => { const cpus = t.order.filter(s => t.bots[s] && !t.ranks.includes(s)); return cpus.length ? cpus[Math.floor(Math.random() * cpus.length)] : null; };
  const chatter = (l: LudoEvent, t: Table) => {
    const human = (s: number) => !t.bots[s];
    if (l.kind === "move" && l.cuts.length) {
      const victimBot = l.cuts.find(c => t.bots[c.seat]);
      if (human(l.seat) && victimBot) react(t, victimBot.seat, "cutBy");
      else if (t.bots[l.seat] && l.cuts.some(c => human(c.seat))) react(t, l.seat, "cutYou");
      return;
    }
    if (l.kind === "roll" && l.value === 6 && l.outcome !== "three-sixes") {
      if (human(l.seat)) { const b = someBot(t); if (b != null) react(t, b, "youSix"); }
      else react(t, l.seat, "theirSix");
      return;
    }
    if (l.kind === "move" && l.home) {
      if (human(l.seat)) { const b = someBot(t); if (b != null) react(t, b, "youHome"); }
      else react(t, l.seat, t.tokens[l.seat].filter(x => x.s !== "home").length === 1 ? "nearHome" : "theirHome");
    }
  };

  /* ---------- room connection (same server as Spades and Snakes & Ladders; its own saved room on this device) ---------- */
  const send = (o: object) => clientRef.current?.send(o);
  const openRoom = (first: object) => {
    const url = serverUrl();
    if (!url) { setRoomMsg("The room server address is not set up yet, so rooms are not available."); return; }
    clientRef.current?.close();
    clientRef.current = new RoomClient(url, first, m => {
      chat.receive(m);
      if (m.t === "state") {
        const v = m as unknown as LView;
        if (v.game !== "ludo") return;
        skew.current = v.now - Date.now(); saveRoom(v.code, RK); if (!turnCode) saveLastRoom("ludo", v.code, v.passcode); rejoining.current = null; setRoomMsg(""); setView(v); setRoomCode(""); setRoomPass("");
        const was = lastPhase.current; lastPhase.current = v.phase;
        if (v.phase !== "lobby") setQmUntil(0);
        if (v.phase !== "lobby" && (was === null || was === "lobby")) { setLocal(null); animatedN.current = null; setSub("table"); }
        else if (v.phase === "lobby" && was !== "lobby") setSub("room");
      } else if (m.t === "qm") { setQmUntil(Date.now() + Number(m.left ?? 0));
      } else if (m.t === "react" && m.game === "ludo") {
        const p = PHRASES[Number(m.i)]; if (p) showBubble(Number(m.seat), p);
      } else if (m.t === "err") {
        const r = rejoining.current;
        if (r) {                                   // trying to get back into a room after a dropped connection
          rejoining.current = null; clearLastRoom("ludo");
          setRoomMsg(m.closed ? String(m.msg) : `Room ${r} has ended (everyone left, or the server restarted). Create a new room to play again.`);
        } else setRoomMsg(String(m.msg ?? "Something went wrong."));
        onRoomAuthError(m);
      }
      else if (turnCode && (m.t === "none" || m.t === "left")) {
        // the seat on this device was lost: open the game again with the account (once)
        saveRoom(null, RK); clientRef.current?.close(); clientRef.current = null;
        if (m.t === "none" && !turnRetried.current) { turnRetried.current = true; openTurn(); }
      }
      else if (m.t === "none" || m.t === "left") {
        saveRoom(null, ROOM_KEY); lastPhase.current = null; setView(null); clientRef.current?.close(); clientRef.current = null;
        if (m.t === "left") { clearLastRoom("ludo"); setRoomCode(""); setRoomPass(""); setSub("room"); }
        else {
          // our seat was lost (for example the server restarted): join the same room again with its code and passcode
          const last = lastRoom("ludo");
          if (last && rejoining.current === null) {
            rejoining.current = last.code;
            setRoomMsg(`Reconnecting to room ${last.code}…`);
            void rejoinAccount().then(me => {
              if (!me) { rejoining.current = null; setRoomMsg(ROOM_SIGNIN_MSG); return; }
              openRoom({ t: "join", game: "ludo", token: deviceToken(), name: me.username, code: last.code, passcode: last.pass, auth: me.token });
            });
          }
        }
      }
    }, setNet, { roomKey: RK, game: "ludo" });
  };
  const turnRetried = useRef(false);
  const openTurn = () => {
    if (!turnCode) return;
    setRoomMsg("");
    void roomAccount().then(me => {
      if (!me) { setRoomMsg(ROOM_SIGNIN_MSG); return; }
      saveRoom(null, TURN_KEY);
      openRoom({ t: "turnOpen", game: "ludo", code: turnCode, token: deviceToken(), auth: me.token });
    });
  };
  const leaveTurn = () => { clientRef.current?.close(); clientRef.current = null; saveRoom(null, TURN_KEY); (onMyGames ?? onHome)(); };
  useEffect(() => {
    if (turnCode) { openTurn(); return () => clientRef.current?.close(); }
    const code = savedRoom(ROOM_KEY);
    if (code && serverUrl()) openRoom({ t: "hello", game: "ludo", code, token: deviceToken() });
    return () => clientRef.current?.close();
  }, []);
  useEffect(() => { if (!view) return; const id = window.setInterval(() => setTick(t => t + 1), 500); return () => window.clearInterval(id); }, [!!view]);
  useEffect(() => { if (sub === "table") markPlayed(); }, [sub]);
  const leaveRoom = () => {
    send({ t: "leave" });
    clearLastRoom("ludo"); setRoomCode(""); setRoomPass("");
    window.setTimeout(() => { saveRoom(null, ROOM_KEY); lastPhase.current = null; setView(null); clientRef.current?.close(); clientRef.current = null; setSub("room"); }, 300);
  };
  const createRoom = async () => {
    setRoomMsg("");
    const me = await roomAccount();
    if (!me) { setRoomMsg(ROOM_SIGNIN_MSG); return; }
    openRoom({ t: "create", game: "ludo", token: deviceToken(), name: me.username, passcode: randomPasscode(), auth: me.token, quick });
  };
  const quickMatch = async () => {
    setRoomMsg("");
    const me = await roomAccount();
    if (!me) { setRoomMsg(ROOM_SIGNIN_MSG); return; }
    openRoom({ t: "quick", game: "ludo", token: deviceToken(), name: me.username, auth: me.token });
  };
  const joinRoom = async () => {
    if (roomCode.length !== 4 || roomPass.length !== 4) { setRoomMsg("Enter the 4-letter room code and the 4-digit passcode."); return; }
    setRoomMsg("");
    const me = await joinAccount();
    if (me === "guest") { setGuestAsk(true); return; }       // no account: offer "Join as guest"
    if (!me) { setRoomMsg(ROOM_SIGNIN_MSG); return; }
    joinAs(me);
  };
  const joinAs = (me: { token: string; username: string }) => {
    setGuestAsk(false);
    openRoom({ t: "join", game: "ludo", token: deviceToken(), name: me.username, code: roomCode, passcode: roomPass, auth: me.token });
  };
  /* Opened from a friend's invite link with the code and passcode: join straight away (or ask for a guest name). */
  useEffect(() => {
    if (joinCode && joinPass && joinCode.length === 4 && joinPass.length === 4 && !savedRoom(ROOM_KEY) && serverUrl()) void joinRoom();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const guestSheet = guestAsk ? <GuestJoinSheet game="Ludo" code={roomCode} onJoin={joinAs} onClose={() => setGuestAsk(false)} /> : null;

  /* ---------- games on this device ---------- */
  const startLocal = (mode: "practice" | "pass") => {
    const names = mode === "practice" ? ["You", ...pickCharacters(teams ? 3 : bots)] : passNames.slice(0, teams ? 4 : passCount).map((n, i) => n.trim() || `Player ${i + 1}`);
    setLocalMode(mode); setLocalNames(names); animatedN.current = null; setDisp(null);
    stats.current = { rolls: {}, cuts: {}, lost: {} };
    setLocal(newGame(names.map((_, i) => i), mode === "practice" ? 0 : Math.floor(Math.random() * names.length), quick && !teams ? 2 : 4, teams && names.length === 4));
    setSub("table");
  };
  /* Home's "Play again" (sessionStorage rc-autostart): start a game against the computer straight away, with the
     saved settings, unless a game is waiting to be continued. */
  useEffect(() => {
    try { if (window.sessionStorage.getItem("rc-autostart") !== "ludo") return; window.sessionStorage.removeItem("rc-autostart"); } catch { return; }
    if (!saved && !joinCode) startLocal("practice");
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const resumeLocal = (s: LudoSave) => {
    setLocalMode(s.mode); setLocalNames(s.names); animatedN.current = null; setDisp(null); setLocal(s.game); setSub("table");
  };
  useEffect(() => {                                     // auto-save; a finished game is forgotten
    if (!local) return;
    if (local.phase === "gameEnd") { clearGame(SAVE_KEYS.ludo); setSaved(null); return; }
    saveGame(SAVE_KEYS.ludo, { game: local, mode: localMode, names: localNames });
  }, [local, localMode, localNames]);
  useEffect(() => {
    if (online || !local || local.phase === "gameEnd" || animating) return;
    if (local.last && local.last.n !== animatedN.current) return;            // wait until the last event has been shown
    const seat = turnOf(local), bot = localMode === "practice" && seat !== 0;
    let id = 0;
    /* computer players take their time like people do: a varied moment before rolling, and a real think when
       there is a choice to make (longer still when a cut is on, so you see it coming) */
    if (local.phase === "roll" && bot) id = window.setTimeout(() => setLocal(g => (g ? roll(g, turnOf(g), rollDie()) : g)), (500 + Math.random() * 600) * pace);
    else if (local.phase === "move") {
      const forced = local.last?.kind === "roll" ? local.last.forced : null;
      if (bot) {
        /* the friendly computer (public/app-mode.js rcAssist): after a run of losses, now and then a plain move instead of the best */
        const assist = (window as unknown as { rcAssist?: (g: string, n: number) => number }).rcAssist?.("ludo", local.order.length - 1) ?? 0;
        const pick = Math.random() < assist ? local.moves[Math.floor(Math.random() * local.moves.length)] : bestMove(local, seat), think = forced != null ? 350 : cutsWith(local, seat, pick) ? 1100 : 600 + Math.random() * 700;
        id = window.setTimeout(() => setLocal(g => (g && g.n === local.n ? move(g, turnOf(g), pick) : g)), (think + Math.random() * 200) * pace);
      }
      else if (forced != null) id = window.setTimeout(() => setLocal(g => (g ? move(g, turnOf(g), forced) : g)), 300 * pace);
    }
    return () => window.clearTimeout(id);
  }, [online, local, animating, localMode]);

  /* ---------- animation: each new event (from this device or the server) is shown once, in order ---------- */
  const settle = () => { const t = tableRef.current; if (t) setDisp(copyTokens(t.tokens)); };
  /* The Snakes & Ladders die, thrown in the rolling player's seat card: it hops up spinning, the face flicking
     through numbers as it tumbles, then lands with a little squash on the value the game rolled. */
  const throwDie = (seat: number, value: number) => new Promise<void>(resolve => {
    const el = dieEls.current[seat], face = el?.querySelector(".ld-face") as HTMLElement | null;
    if (!el || !face) { resolve(); return; }
    const size = el.clientWidth || 56, dir = Math.random() < .5 ? -1 : 1;
    const spins = (2 + Math.floor(Math.random() * 2)) * 360 * dir, endTilt = (Math.random() - .5) * 14;
    const dur = reduced ? 250 : ANIM.die - 60, t0 = performance.now();
    let nextFlip = 0, shown = value;
    sDice();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur), rot = 1 - Math.pow(1 - t, 2.2);
      const bounce = Math.abs(Math.cos(t * Math.PI * 2.5)), h = reduced ? 0 : size * .55 * Math.pow(1 - t, 1.6) * bounce;
      const squash = h < size * .05 && t > .2 && t < .97 ? .9 : 1, grow = 1 + h / size * .25;
      face.style.transform = t < 1 ? `translateY(${-h}px) rotate(${spins * (1 - rot) + endTilt * rot}deg) scale(${grow}, ${grow * squash})` : `rotate(${endTilt}deg)`;
      if (t < .82 && now >= nextFlip) { let n = shown; while (n === shown) n = 1 + Math.floor(Math.random() * 6); shown = n; setPips(face, n); nextFlip = now + 45 + t * 140; }
      else if (t >= .82 && shown !== value) { shown = value; setPips(face, value); }
      if (t < 1) requestAnimationFrame(step);
      else { setPips(face, value); try { navigator.vibrate?.(18); } catch { /* not supported */ } resolve(); }
    };
    requestAnimationFrame(step);
  });
  const play = async (l: LudoEvent) => {
    const t = tableRef.current!;
    if (isSkip(l)) return;
    const st = stats.current;
    if (l.kind === "roll") (st.rolls[l.seat] ??= []).push(l.value);
    else if (l.cuts.length) { st.cuts[l.seat] = (st.cuts[l.seat] ?? 0) + l.cuts.length; for (const c of l.cuts) st.lost[c.seat] = (st.lost[c.seat] ?? 0) + 1; }
    if (l.kind === "roll") {
      setRollingSeat(l.seat);
      await throwDie(l.seat, l.value);
      setLastDie(d => ({ ...d, [l.seat]: l.value })); setRollingSeat(null);
      if (l.value === 6) sSix();
      setMsg(describe(l, t));
      if (l.outcome !== "choose") await wait(ANIM.pass - 60);
      return;
    }
    const base = copyTokens(dispRef.current ?? t.tokens);
    if (base[l.seat]) base[l.seat][l.token] = { ...l.from };
    setMoving(`${l.seat}-${l.token}`);
    for (const st of l.steps) {
      base[l.seat][l.token] = st; setDisp(copyTokens(base)); sStep();
      if (!reduced) { const [x, y] = pointOf(t.colors[l.seat], st, l.token, base[l.seat].length); setHop(h => ({ n: (h?.n ?? 0) + 1, x, y })); }
      await wait(ANIM.step);
    }
    setHop(null);
    const end = l.steps[l.steps.length - 1];
    if (end && end.s === "track" && end.r !== 0 && SAFE.has(absOf(t.colors[l.seat], end.r))) {   // not its own start square
      const sq = absOf(t.colors[l.seat], end.r);
      sSafe(!Object.values(START).includes(sq)); try { navigator.vibrate?.(22); } catch { /* not supported */ }
    }
    setMoving(null);
    if (l.cuts.length) {
      const vic = l.cuts.map(c => `${c.seat}-${c.token}`);
      if (reduced) {
        setHits(vic); sCut();
        await wait(ANIM.cut * .6);
        for (const c of l.cuts) base[c.seat][c.token] = { s: "base", r: 0, l: 0 };
        setDisp(copyTokens(base)); setHits([]);
        await wait(ANIM.cut * .4);
      } else {
        /* the duel: the two tokens step apart, the attacker winds up and strikes (sentries thrust their spear),
           the captured token is knocked flying off the square, then drops back into its yard */
        setDuel({ atk: `${l.seat}-${l.token}`, vic }); sDuel(shownSetRef.current);
        try { navigator.vibrate?.([0, 380, 40]); } catch { /* not supported */ }
        await wait(1050);
        for (const c of l.cuts) base[c.seat][c.token] = { s: "base", r: 0, l: 0 };
        setDuel(null); setDisp(copyTokens(base)); setHits(vic.map(v => v + "!back"));
        await wait(420); setHits([]);
      }
    }
    if (l.home) { sHome(); const id = Date.now(); setHomeFx(id); window.setTimeout(() => setHomeFx(v => (v === id ? 0 : v)), 900); await wait(ANIM.home); }
    if (l.finished) {
      const place = t.ranks.indexOf(l.seat), who = t.names[l.seat];
      sPlace(place);
      if (place <= 2) { const id = Date.now(); setCele({ id, place, color: t.colors[l.seat], name: who }); setEndHeld(id); }     // 1st: the Ambari procession
      else celebrate(false);
    }
  };
  useEffect(() => {
    if (!table || sub !== "table") return;
    const l = table.last;
    if (animatedN.current === null || !l || l.n < animatedN.current || l.n > animatedN.current + 1) {   // fresh table, resumed game, new game
      animatedN.current = l?.n ?? 0; settle();
      if (l?.kind === "roll" && !isSkip(l)) setLastDie({ [l.seat]: l.value });
      setMsg(l ? describe(l, table) : `${table.names[table.turn]}${table.names[table.turn] === "You" ? " go" : " goes"} first. Roll a 6 to bring a token out.`);
      return;
    }
    if (l.n === animatedN.current) { if (!animating) settle(); return; }
    animatedN.current = l.n;
    setAnimating(true);
    chain.current = chain.current.then(() => play(l)).catch(() => undefined).then(() => {
      settle(); setAnimating(false);
      const t = tableRef.current; if (!t) return;
      const text = describe(l, t); if (text) setMsg(text);
      if (t.mode === "practice") chatter(l, t);
    });
  }, [table, sub]);

  /* ---------- actions ---------- */
  const t = table;
  const holdsTurn = !!t && t.stage !== "gameEnd" && (t.mode === "online" ? t.turn === t.you : t.mode === "pass" ? true : t.turn === 0);
  const ready = holdsTurn && !animating && !(online && view?.moving);
  const canRoll = ready && t!.stage === "roll";
  const forced = t?.last?.kind === "roll" ? t.last.forced : null;
  /* "Your turn": a three-note call when the turn comes back to you from another player (not in Pass & Play, where
     every turn is someone's on this phone, and not again after rolling a six). */
  const mineNow = holdsTurn && t?.mode !== "pass";
  const hadTurn = useRef(true), owedTurn = useRef(false);
  useEffect(() => { owedTurn.current = mineNow && (owedTurn.current || !hadTurn.current); hadTurn.current = mineNow; }, [mineNow]);
  /* …but only once the other player's move has finished on screen */
  useEffect(() => { if (owedTurn.current && ready && t?.stage === "roll") { owedTurn.current = false; sTurn(); } });
  const canMove = (seat: number, i: number) => ready && t!.stage === "move" && seat === t!.turn && forced == null && t!.moves.includes(i);
  const doRoll = () => { if (!canRoll) return; if (online) send({ t: "roll" }); else setLocal(g => (g ? roll(g, turnOf(g), rollDie()) : g)); };
  const doMove = (seat: number, i: number) => { if (!canMove(seat, i)) { if (t && ready && t.stage === "move" && seat === t.turn && forced == null) sNope(); return; } if (online) send({ t: "move", token: i }); else setLocal(g => (g ? move(g, turnOf(g), i) : g)); };
  useEffect(() => {
    if (sub !== "table") return;
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if ((e.code === "Space" || e.key === "Enter") && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); doRoll(); }
      else if (/^[1-4]$/.test(e.key) && t) doMove(t.turn, Number(e.key) - 1);
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  const secsLeft = online && view?.deadline != null && holdsTurn ? Math.max(0, Math.ceil((view.deadline - (Date.now() + skew.current)) / 1000)) : null;
  const showEnd = !!t && t.stage === "gameEnd" && !animating && !endHeld;
  const byTurns = !!turnCode && !!view?.turns;
  const hoursText = view?.turns ? (view.turns.hours === 24 ? "1 day" : view.turns.hours === 72 ? "3 days" : `${view.turns.hours} hours`) : "";

  /* Each finished game is reported once. When you finished 1st in a room against a real player, the room server
     adds the win to your account: read the new count and announce any token sets it unlocks on the finish screen. */
  const counted = useRef(false);
  useEffect(() => {
    if (!t) return;
    if (t.stage !== "gameEnd") { counted.current = false; return; }
    if (!showEnd || counted.current) return;
    counted.current = true;
    if (t.mode === "online" && t.you == null) return;
    const won = t.mode !== "pass" && (t.teams && t.winTeam ? t.winTeam.includes(0) : t.ranks[0] === (t.mode === "online" ? t.you : 0));
    const me = t.mode === "online" ? t.you ?? 0 : 0;
    reportGame("ludo", t.mode === "pass" ? "done" : won ? "win" : "lose", { online: t.mode === "online", place: t.ranks.indexOf(me) + 1, players: t.order.length });
    if (t.mode === "online" && won && view?.winCounts) {
      const before = realWins.wins;
      setWinCounted(true);
      window.setTimeout(() => {          // give the room server a moment to save the win
        void realWins.refresh().then(after => {
          if (after == null) return;
          setUnlockedNow(TOKEN_SETS.filter(x => !isUnlocked(x.id, before, wallet.owned) && isUnlocked(x.id, after, wallet.owned)).map(x => x.name));
        });
      }, 1500);
    }
  }, [showEnd, t?.stage]);
  useEffect(() => { if (t && t.stage !== "gameEnd") { setUnlockedNow([]); setWinCounted(false); } }, [t?.stage]);
  /* the end of a game against the computer: the winner cheers, or a computer player congratulates you */
  useEffect(() => {
    if (!t || t.stage !== "gameEnd" || t.mode !== "practice") return;
    const w = t.ranks[0]; if (w == null) return;
    const id = window.setTimeout(() => {
      if (t.bots[w]) react(t, w, "theyWin", true);
      else { const b = t.order.find(s => t.bots[s]); if (b != null) react(t, b, "youWin", true); }
    }, 500);
    return () => window.clearTimeout(id);
  }, [t?.stage]);

  /* "Your turn" alert: a chime when the die becomes yours; in a room also a short buzz, and the tab title
     changes while the phone is on another app until you come back. */
  const wasMyRoll = useRef(false), baseTitle = useRef(typeof document !== "undefined" ? document.title : "");
  useEffect(() => {
    const mine = canRoll && !!t && t.mode !== "pass";
    if (mine && !wasMyRoll.current) {
      tone(784, .12, "sine", .06); tone(1175, .18, "sine", .05, .11);
      if (t!.mode === "online") {
        try { navigator.vibrate?.([30, 60, 30]); } catch { /* not supported */ }
        if (document.hidden) document.title = "● Your turn · Royal Club Ludo";
      }
    }
    wasMyRoll.current = mine;
  }, [canRoll]);
  /* First game on this device: a few tips pointing at the dice and the board. */
  useEffect(() => {
    if (sub !== "table" || !canRoll || !t || t.mode === "online") return;
    const id = window.setTimeout(() => void coach("ludo", [
      { title: "Your dice", text: "Tap your dice to roll. You need a <b>6</b> to bring a token out of your yard.", target: ".ld-sdie.ready" },
      { title: "Moving", text: "Tokens that can move <b>glow</b>, and a marker shows where each would land: ★ safe, ✓ cut, ! risky, ♛ home. Tap a token or its marker.", target: ".ld-board", pad: 2 },
      { title: "Cut and stay safe", text: "Land on an opponent to send them back to their yard. Starred squares and start squares are safe. A 6, a cut or reaching home gives another roll.", target: ".ld-board", pad: 2 },
    ]), 700);
    return () => window.clearTimeout(id);
  }, [sub, canRoll]);
  useEffect(() => {
    const back = () => { if (!document.hidden) document.title = baseTitle.current; };
    document.addEventListener("visibilitychange", back);
    return () => { document.removeEventListener("visibilitychange", back); document.title = baseTitle.current; };
  }, []);

  /* ---------- screens ---------- */
  const pending: LudoSave | null = local && local.phase !== "gameEnd" ? { game: local, mode: localMode, names: localNames } : saved;
  const lengthPanel = <div className="rs-panel ld-length">
    <h2>Game length</h2>
    <div className="ld-length-opts" role="radiogroup" aria-label="Game length">
      <button type="button" role="radio" aria-checked={!quick} className={!quick ? "on" : ""} onClick={() => setQuick(false)}><strong>Classic</strong><small>4 tokens each</small></button>
      <button type="button" role="radio" aria-checked={quick} className={quick ? "on" : ""} onClick={() => setQuick(true)}><strong>Quick</strong><small>2 tokens each</small></button>
    </div>
    <p className="rs-note">Same rules either way. For a room, the host's choice counts.</p>
  </div>;
  if (turnCode && !view) return <section className="ld-screen ld-turnopen">
    <GameBar game="Ludo" where="By turns" onBack={leaveTurn} backLabel="Back to My games" className="ld-bar" />
    <div className="ld-turnopen-box">
      {roomMsg ? <><p>{roomMsg}</p><button className="gold-button" onClick={leaveTurn}>Back to My games</button></> : <p>Opening your game…</p>}
    </div>
  </section>;
  if (sub === "lobby" || (sub === "room" && !view)) return <>{guestSheet}<PlayStart className="ld-mode" game="Ludo" tagline="Race your tokens home. Cut, block and roll sixes."
    art={<LudoArt />} meta="2–4 players" passStart={() => startLocal("pass")}
    variant={{ label: "Game", value: teams ? "teams" : quick ? "quick" : "classic", options: [{ id: "classic", name: "Classic", sub: "4 tokens" }, { id: "quick", name: "Quick", sub: "2 tokens" }, { id: "teams", name: "2 v 2", sub: "teams" }], onChange: pickVariant }}
    look={{
      items: [
        { key: "board", label: "Board", value: THEMES.find(t => t.id === theme)?.name ?? "", thumb: <MiniBoard theme={theme} /> },
        { key: "tokens", label: "Tokens", value: TOKEN_SETS.find(t => t.id === shownSet)?.name ?? "", thumb: <span className="ld-look-tok"><PieceDefs /><Piece set={shownSet} color="red" /></span> },
        { key: "dice", label: "Dice", value: DICE.find(d => d.id === dice)?.name ?? "", thumb: <span className={`ld-mini d-${dice}`}><span className="ld-face"><Face v={5} /></span></span> },
      ],
      dark: true,
      content: (key: string) => <><PieceDefs /><StylePicker only={key as LookKey} tokens={shownSet} dice={dice} theme={theme} wins={realWins.wins} signedIn={realWins.signedIn} onTokens={chooseTokens} onDice={chooseDice} onTheme={chooseTheme} /></>,
    }}
    onBack={onHome}
    vsComputer={{ count: teams ? 3 : bots, options: teams ? [3] : [1, 2, 3], onCount: setBots, onPlay: () => startLocal("practice"), }}
    friends={{ onCreate: createRoom, onQuick: quickMatch, code: roomCode, onCode: setRoomCode, pass: roomPass, onPass: setRoomPass, onJoin: joinRoom, busy: net === "connecting" }}
    msg={roomMsg}
    extra={<>{!view && !NATIVE_APP && lengthPanel}{view ? <div className="rs-panel"><h2>Your room</h2><p className="rs-note">You are in room {view.code}.</p><button className="gold-button rs-wide" onClick={() => setSub("room")}>Return to the room →</button></div>
      : pending ? <div className="rs-panel ld-continue"><h2>Continue your game</h2>
        <p className="rs-note">{pending.mode === "pass" ? `Pass & play: ${pending.names.join(", ")}` : `You vs ${pending.names.length - 1} computer player${pending.names.length > 2 ? "s" : ""}`}. Saved on this phone.</p>
        <button className="gold-button rs-wide" onClick={() => resumeLocal(pending)}>Continue →</button></div> : null}</>}
    passPlay={<>
      <div className="rs-panel ld-pass">
        <h2>Pass &amp; play</h2>
        <p className="rs-note">Or play 2 to 4 friends on this one phone.</p>
        <div className="rs-chips" role="group" aria-label="Players">{(teams ? [4] : [2, 3, 4]).map(n => <button key={n} type="button" className={(teams ? 4 : passCount) === n ? "on" : ""} aria-pressed={(teams ? 4 : passCount) === n} onClick={() => setPassCount(n)}>{n}</button>)}</div>
        <div className="ld-names">{passNames.slice(0, teams ? 4 : passCount).map((n, i) => {
          const c = ((teams ? 4 : passCount) === 2 ? ["red", "yellow"] : (teams ? 4 : passCount) === 3 ? ["red", "green", "yellow"] : COLORS)[i] as Color;
          return <label key={i}><span className={`ld-dot ld-bg-${c}`} />{COLOR_NAME[c]}<input id={`ld-name-${i}`} value={n} maxLength={14} onChange={e => setPassNames(v => v.map((x, j) => (j === i ? e.target.value : x)))} /></label>;
        })}</div>
        <button className="ghost-button rs-wide" onClick={() => startLocal("pass")}>Start Game</button>
      </div>
    </>}
    after={<details className="ld-style-box rs-panel"><summary>Board, token and dice style</summary><PieceDefs /><StylePicker tokens={shownSet} dice={dice} theme={theme} wins={realWins.wins} signedIn={realWins.signedIn} onTokens={chooseTokens} onDice={chooseDice} onTheme={chooseTheme} /></details>}
    rules={<ul>{teams && <li><b>2 v 2:</b> four players, partners sit opposite and can't cut each other. Your team wins when both partners are home. Not in rooms.</li>}<li>A 6 brings a token out.</li><li>A 6, a cut or reaching home rolls again; three 6s in a row end the turn.</li><li>Starred and start squares are safe. You need the exact roll to finish.</li></ul>} /></>;

  if (sub === "room" && view) {
    const inLobby = view.phase === "lobby";
    return <WaitingRoom className="ld-mode" game="Ludo" onBack={() => setSub("lobby")}
      code={view.code} passcode={view.passcode}
      invite={inviteText("Ludo", "ludo", view.code, view.passcode)}
      seats={view.seats} you={view.you} hostSeat={view.hostSeat} isHost={view.host}
      onAddBot={() => send({ t: "addBot" })} onRemoveBot={() => send({ t: "removeBot" })} onStart={() => send({ t: "start" })}
      blocked={!inLobby ? <button className="gold-button rs-wide" onClick={() => setSub("table")}>Return to the board →</button> : undefined}
      msg={roomMsg} onMsg={setRoomMsg} onLeave={() => { setQmUntil(0); leaveRoom(); }} quickUntil={inLobby && qmUntil ? qmUntil : undefined}
      note={inLobby ? (view.quick ? "Quick Ludo: 2 tokens each. " : "Classic Ludo: 4 tokens each. ") + "Colours are given when the game starts; two players sit on opposite corners. The host can fill empty seats with computer players." : "If you leave, the game plays for you. You can rejoin from this device with the same code and passcode."} />;
  }

  /* ---------- table ---------- */
  if (!t) return <section className="mode-page ld-mode"><button className="back-link" onClick={() => setSub("lobby")}>← Back</button><p className="room-note">Loading the board…</p></section>;
  const viewSeat = t.you ?? t.order[0], rot = ROT[t.colors[viewSeat]], k = ((rot / 90) % 4 + 4) % 4;
  const faceNext: Record<string, Face> = faceNextRef.current = {};
  const corner = (seat: number) => CORNERS[(COLORS.indexOf(t.colors[seat]) + k) % 4];
  const shown = disp ?? t.tokens;
  const groups: Record<string, [number, number][]> = {};
  for (const s of t.order) shown[s]?.forEach((tok, i) => { const key = cellKey(t.colors[s], tok, i); (groups[key] = groups[key] || []).push([s, i]); });
  const place: Record<string, { x: number; y: number; sc: number }> = {};
  for (const key in groups) {
    const list = groups[key], n = list.length;
    const offs = n === 1 ? [[0, 0]] : n === 2 ? [[-.2, 0], [.2, 0]] : n === 3 ? [[-.2, .13], [.2, .13], [0, -.2]] : n === 4 ? [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]
      : list.map((_, j) => [Math.cos(j / n * 6.283) * .27, Math.sin(j / n * 6.283) * .27]);
    list.forEach(([s, i], j) => { const [x, y] = pointOf(t.colors[s], shown[s][i], i, shown[s].length); place[`${s}-${i}`] = { x: x + offs[j][0], y: y + offs[j][1], sc: n === 1 ? 1 : n === 2 ? .74 : .6 }; });
  }
  const homeCount = (s: number) => t.tokens[s].filter(x => x.s === "home").length;
  const seatAt = (ci: number) => { const c = COLORS[(ci - k + 8) % 4]; return { color: c, seat: t.order.find(s => t.colors[s] === c) ?? null }; };
  /** Each seat's avatar: a room player's own choice; you; computer players get an animal, pass & play friends a face. */
  const avOf = (seat: number): string => {
    const online = view && t.mode === "online" ? view.seats[seat]?.av : null;
    if (online) return online;
    if (t.mode !== "online" && t.names[seat] === "You") return myAv;
    if (t.mode === "pass") return seat === 0 ? myAv : `p${(seat + 2) % 6}`;
    return t.bots[seat] ? (characterAvatar(t.names[seat]) ?? ["a1", "a2", "a3", "a4", "a5"][seat % 5]) : `p${seat % 6}`;
  };
  const dockDie = t.mode !== "pass" && t.you != null && t.order.includes(t.you);
  /* tap another player's picture to react with a sticker: in a room everyone sees it; against the computer they answer */
  const sendReaction = (seat: number, sticker: string) => {
    setReactTo(null);
    if (online) { send({ t: "say", sticker }); return; }
    showBubble(0, "", sticker, 3000);
    if (t.bots[seat]) window.setTimeout(() => react(t, seat, sticker === "clap" || sticker === "thumbsup" ? "youSix" : "cutBy", true), 1200);
  };
  const seatCard = (ci: number) => {
    const { color, seat } = seatAt(ci);
    if (seat == null) return <div key={ci} className="ld-seat off" style={{ "--c": `var(--ld-${color})` } as CSSProperties}>
      <span className="ld-seat-chip" /><div className="ld-seat-txt"><strong>Empty seat</strong><small>{COLOR_NAME[color]}</small></div>
    </div>;
    const turn = t.stage !== "gameEnd" && (rollingSeat ?? t.turn) === seat, mine = canRoll && seat === t.turn;
    const rank = t.ranks.indexOf(seat), homeN = homeCount(seat), each = t.tokens[seat]?.length ?? 4;
    const who = t.names[seat] === "You" ? "You" : t.bots[seat] ? "CPU" : isReconnecting(t.names[seat]) ? "Reconnecting" : t.away[seat] ? "Away" : "Player";
    return <div key={ci} className={`ld-seat${turn ? " turn" : ""}${t.away[seat] ? " away" : ""}`} style={{ "--c": `var(--ld-${color})` } as CSSProperties}>
      {t.mode !== "pass" && seat !== t.you
        ? <button type="button" className="ld-seat-av ld-av-tap" aria-label={`React to ${t.names[seat]}`} onClick={() => setReactTo(r => (r === seat ? null : seat))}><Avatar id={avOf(seat)} size={34} name={t.names[seat]} /></button>
        : <span className="ld-seat-av" {...(online && seat === t.you ? { "data-rcc-quick": "", title: "Hold for quick stickers" } : {})}><Avatar id={avOf(seat)} size={34} name={t.names[seat]} /></span>}
      {t.teams && <span className={`ld-team ld-team-${t.order.indexOf(seat) % 2 ? "b" : "a"}`}>{t.you != null && partnerOf(t, t.you) === seat ? "Partner" : `Team ${t.order.indexOf(seat) % 2 ? "B" : "A"}`}</span>}
      {reactTo === seat && <span className="ld-react" role="menu" aria-label={`React to ${t.names[seat]}`}>{REACTIONS.map(r => <button key={r} type="button" role="menuitem" onClick={() => sendReaction(seat, r)}><img src={`/stickers/${r}.webp`} alt={r} width={40} height={40} /></button>)}</span>}
      <div className="ld-seat-txt">
        <strong>{label(t.names[seat])}</strong>
        <small>{who === "You" ? COLOR_NAME[color] : <><span className="ld-cn">{COLOR_NAME[color]} · </span>{who}</>}</small>
        <span className="ld-seat-home" aria-label={`${homeN} of ${each} tokens home`}>
          {Array.from({ length: each }, (_, i) => <b key={i} className={i < homeN ? "on" : ""} />)}
          <em>{t.teams && t.winTeam ? (t.winTeam.includes(seat) ? "Won" : `${homeN}/${each}`) : rank >= 0 ? (t.teams ? "Home" : ORD[rank]) : `${homeN}/${each}`}</em>
        </span>
      </div>
      {/* each player's die: yours glows on your turn and is the roll button (or press Space / Enter). In games with a
          bottom dock your own die sits in the dock's middle card instead (Chat · your turn · Stickers). */}
      {!(dockDie && seat === t.you) && <button type="button" ref={el => { dieEls.current[seat] = el; }} className={`ld-sdie d-${dice}${mine ? " ready" : ""}${turn ? " live" : ""}`}
        disabled={!mine} onClick={doRoll} aria-label={mine ? "Roll the dice" : `${t.names[seat]}'s dice${lastDie[seat] ? `, showing ${lastDie[seat]}` : ""}`}>
        <span className="ld-face"><Face v={lastDie[seat] ?? 6} /></span>
      </button>}
      {turn && ready && seat === t.turn && <span className="ld-seat-timer"><TurnTimer secs={secsLeft} small mine={seat === t.you} /></span>}
    </div>;
  };
  const turnName = t.names[t.turn];
  /* Games by turns: after your turn ends and it passes to a person, a "Move sent" card */
  const sentTo = byTurns && !holdsTurn && !animating && t.stage !== "gameEnd" && t.last && t.last.seat === t.you && !isSkip(t.last) && !t.bots[t.turn] ? turnName : null;
  const yourMove = canRoll || (holdsTurn && t.stage === "move" && !animating);
  const hint = t.stage === "gameEnd" ? "Game over"
    : canRoll ? (t.mode === "pass" ? `${turnName}: tap the dice` : t.sixes > 0 ? "Tap the dice to roll again" : "Tap the dice to roll")
    : holdsTurn && t.stage === "move" && !animating ? "Tap a glowing token" : animating ? "Moving…" : `${turnName}'s turn`;
  /* The bottom dock's middle card: whose turn it is, and (in games with a dock die) your die, which is the roll button. */
  const turnSeat = rollingSeat ?? t.turn;
  const dockMid = t.stage === "gameEnd" || turnSeat == null || !t.names[turnSeat] ? <div className="ld-dmid rc-dmid idle" /> : (() => {
    const mineTurn = turnSeat === t.you && t.mode !== "pass", mine = canRoll && turnSeat === t.turn;
    const line = t.mode === "pass" ? hint
      : mineTurn ? (canRoll ? "Tap to roll" : holdsTurn && t.stage === "move" && !animating ? "Tap a glowing token" : animating ? "Moving…" : "Your turn")
      : t.stage === "roll" || rollingSeat != null ? "is rolling…" : "is moving…";
    const color = t.colors[turnSeat];
    return <div className={`ld-dmid rc-dmid${mineTurn ? " mine" : ""}${mine ? " ready" : ""}`} style={{ "--c": `var(--ld-${color})` } as CSSProperties}>
      {mineTurn && <span className="rc-dmid-tag">YOUR TURN</span>}
      <span className="ld-dmid-av"><Avatar id={avOf(turnSeat)} size={38} name={t.names[turnSeat]} /></span>
      <span className="rc-dmid-txt"><b>{mineTurn ? "You" : label(t.names[turnSeat])}</b><small>{line}</small></span>
      {dockDie && (mineTurn
        ? <button type="button" ref={el => { dieEls.current[turnSeat] = el; }} className={`ld-sdie d-${dice}${mine ? " ready" : ""} live`}
            disabled={!mine} onClick={doRoll} aria-label={mine ? "Roll the dice" : `Your dice${lastDie[turnSeat] ? `, showing ${lastDie[turnSeat]}` : ""}`}>
            <span className="ld-face"><Face v={lastDie[turnSeat] ?? 6} /></span>
          </button>
        : <span className={`ld-sdie d-${dice} wait`} aria-hidden="true"><span className="ld-face"><Face v={lastDie[turnSeat] ?? 6} /></span></span>)}
    </div>;
  })();
  return <section className={`ld-screen${reduced ? " ld-calm" : ""}`}>
    <PieceDefs />
    <GameBar game="Ludo" chip={!byTurns && online && view ? <RoomChip code={view.code} pass={view.passcode} game="Ludo" invite={inviteText("Ludo", "ludo", view.code, view.passcode)} /> : undefined}
      where={byTurns ? "By turns" : t.mode === "pass" ? "Pass & play" : "vs Computer"}
      onBack={byTurns ? leaveTurn : () => setSub(online ? "room" : "lobby")} backLabel={byTurns ? "Back to My games" : online ? "Back to the room" : "Back to the lobby"} className="ld-bar">
      <IconButton label={sound ? "Sound on" : "Sound off"} pressed={sound} onClick={() => { const v = !sound; setSound(v); try { window.localStorage.setItem("rc-ludo-sound", v ? "on" : "off"); } catch { /* ignore */ } }}><SoundIcon on={sound} /></IconButton>
      <MoreMenu items={[
        { label: "Board, tokens & speed", icon: <PaletteIcon />, onClick: () => setSheet("style") },
        { label: "Dice history", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.5" /><circle cx="9" cy="9" r="1.3" fill="currentColor" /><circle cx="15" cy="9" r="1.3" fill="currentColor" /><circle cx="9" cy="15" r="1.3" fill="currentColor" /><circle cx="15" cy="15" r="1.3" fill="currentColor" /></svg>, onClick: () => setSheet("dice") },
        { label: "How to play", icon: <RulesIcon />, onClick: () => setSheet("rules") },
        byTurns ? { label: "Back to My games", onClick: leaveTurn } : online ? { label: "Leave room", onClick: leaveRoom, danger: true } : { label: "Back to the lobby", onClick: () => setSub("lobby") },
      ]} />
    </GameBar>
    <div className="ld-main">
      <div className="ld-seats top">{seatCard(0)}{seatCard(1)}</div>
      <div className="ld-stage">
        <div className={`ld-board-wrap ld-theme-${theme}`}>
          <div className={`ld-board ld-set-${shownSet}`} style={{ "--rot": `${rot}deg` } as CSSProperties}>
            <BoardArt />
            {t.stage !== "gameEnd" && t.colors[t.turn] && (() => {
              /* whose turn: their home base glows in their colour */
              const c = t.colors[t.turn], [x, y] = YARD[c];
              return <svg key={c} className={`ld-turnglow ld-g-${c}`} viewBox="0 0 15 15" aria-hidden="true">
                <rect x={x + .12} y={y + .12} width="5.76" height="5.76" rx=".35" className="ld-glow-outer" />
                <rect x={x + .7} y={y + .7} width="4.6" height="4.6" rx=".45" className="ld-glow-inner" />
              </svg>;
            })()}
            <div className="ld-centre" aria-hidden="true"><img src={ambaroMedallion} alt="" draggable={false} /></div>
            <div className="ld-tokens">
              {t.order.flatMap(s => [0, 1, 2, 3].map(i => {
                const p = place[`${s}-${i}`]; if (!p) return null;
                const id = `${s}-${i}`, mv = canMove(s, i);
                /* the token faces the way it walks on screen (east or west; going north or south it keeps its last
                   facing) and leans a little while it walks up or down */
                const pr = faceRef.current[id];
                let f = pr?.f ?? 1, lean = moving === id ? pr?.lean ?? 0 : 0;
                if (pr) {
                  const a = rot * Math.PI / 180, dx = p.x - pr.x, dy = p.y - pr.y;
                  const sx = dx * Math.cos(a) - dy * Math.sin(a), sy = dx * Math.sin(a) + dy * Math.cos(a);
                  if (Math.abs(sx) > .01) { f = sx > 0 ? 1 : -1; if (moving === id) lean = 0; }
                  else if (Math.abs(sy) > .01 && moving === id) lean = (sy < 0 ? -8 : 8) * f;
                }
                faceNext[id] = { x: p.x, y: p.y, f, lean };
                return <button key={id} type="button" className={`ld-token${mv ? " movable" : ""}${moving === id ? " moving" + (hop ? " hop" + (hop.n % 2) : "") : ""}${hits.includes(id) ? " hit" : ""}${hits.includes(id + "!back") ? " back" : ""}${duel?.atk === id ? " duel-atk" : ""}${duel?.vic.includes(id) ? " duel-vic" : ""}`}
                  style={{ left: `${p.x / 15 * 100}%`, top: `${p.y / 15 * 100}%`, "--s": p.sc, "--face": f, "--lean": `${reduced ? 0 : lean}deg` } as CSSProperties}
                  tabIndex={mv ? 0 : -1} aria-label={`${t.names[s]} token ${i + 1}${mv ? ", can move" : ""}`} onClick={() => doMove(s, i)}>
                  <Piece set={shownSet} color={t.colors[s]} />
                  {shapes && <span className={`ld-shape ld-shape-${t.colors[s]}`} aria-hidden="true" />}
                  {mv && <span className="ld-badge">{i + 1}</span>}
                </button>;
              }))}
              {hop && <span key={"dust" + hop.n} className="ld-dust" style={{ left: `${hop.x / 15 * 100}%`, top: `${hop.y / 15 * 100}%` }} aria-hidden="true"><i /><i /><i /></span>}
              {/* move preview: where each token you can move would land, and what happens there */}
              {t.stage === "move" && ready && forced == null && t.moves.map(i => {
                const pv = previewMove(t.order, t.colors, t.tokens, t.ranks, t.turn, i, t.dice, t.teams ? partnerOf(t, t.turn) : -1); if (!pv) return null;
                const [x, y] = pointOf(t.colors[t.turn], pv.dest, i, t.tokens[t.turn].length);
                const kind = pv.home ? "home" : pv.cut ? "cut" : pv.danger ? "danger" : pv.safe ? "safe" : "plain";
                const label = pv.home ? "Reaches home" : pv.cut ? "Cuts a token" : pv.danger ? "Can be cut here" : pv.safe ? "Safe square" : "Lands here";
                return <button key={"pv" + i} type="button" className={`ld-target ${kind}`} style={{ left: `${x / 15 * 100}%`, top: `${y / 15 * 100}%` }}
                  aria-label={`Token ${i + 1}: ${label}`} onClick={() => doMove(t.turn, i)}>
                  <span>{pv.home ? "♛" : pv.cut ? "✓" : pv.danger ? "!" : pv.safe ? "★" : i + 1}</span>
                </button>;
              })}
            </div>
            {homeFx > 0 && <div key={homeFx} className="ld-homeburst" aria-hidden="true" />}
          </div>
          <div className="ld-fx">{bubbles.map(b => { const [x, y] = corner(b.seat); return <div key={b.id} className={`ld-bubble ld-bd-${t.colors[b.seat]}${b.sticker ? " stk" : ""}`} style={{ left: `${x}%`, top: `${y}%` }}><small>{label(t.names[b.seat])}</small>{b.sticker ? <img src={`/stickers/${b.sticker}.webp`} alt={`${label(t.names[b.seat])} sent a sticker`} width={86} height={86} /> : b.text}</div>; })}</div>
          {showEnd && createPortal(<div className="ld-win ld-win-end" role="dialog" aria-label="Game result">
            <span className="eyebrow">ROYAL CLUB · LUDO</span>
            {t.teams && t.winTeam ? <>
              <h2>{t.you != null && t.winTeam.includes(t.you) ? "Your team wins!" : `${label(t.names[t.winTeam[0]])} & ${label(t.names[t.winTeam[1]])} win`}</h2>
              <ol className="ld-podium">{[t.winTeam, t.order.filter(s => !t.winTeam!.includes(s))].map((team, i) => <li key={i}><b>{i ? "2nd" : "1st"}</b>{team.map(s => <span key={s} className={`ld-dot ld-bg-${t.colors[s]}`} />)}{team.map(s => label(t.names[s])).join(" & ")}</li>)}</ol>
            </> : <>
            <h2>{t.ranks[0] === t.you ? "You take the crown!" : `${t.names[t.ranks[0]]} wins`}</h2>
            <ol className="ld-podium">{t.ranks.map((s, i) => <li key={s}><b>{ORD[i]}</b><span className={`ld-dot ld-bg-${t.colors[s]}`} />{label(t.names[s])}</li>)}</ol>
            </>}
            <table className="ld-stats" aria-label="Game stats"><thead><tr><th /><th>Sixes</th><th>Cuts</th><th>Lost</th></tr></thead>
              <tbody>{t.order.map(s => { const r = stats.current.rolls[s] ?? []; return <tr key={s}><td><span className={`ld-dot ld-bg-${t.colors[s]}`} />{label(t.names[s])}</td><td>{r.filter(v => v === 6).length}</td><td>{stats.current.cuts[s] ?? 0}</td><td>{stats.current.lost[s] ?? 0}</td></tr>; })}</tbody></table>
            {unlockedNow.length > 0 ? <p className="ld-unlocked"><AmbaroIcon name="unlock" size={16} /> New tokens unlocked: <b>{unlockedNow.join(", ")}</b>. Try them from Style.</p>
              : winCounted && <p className="ld-unlocked"><AmbaroIcon name="trophy" size={16} /> This win counts toward new tokens · {realWins.wins} room win{realWins.wins === 1 ? "" : "s"} so far.</p>}
            <div className="ld-win-actions">
              {byTurns ? <><button className="gold-button" onClick={leaveTurn}>My games</button><button className="ghost-button" onClick={() => { leaveTurn(); if (onMyGames) onHome(); }}>Back to Home</button></>
              : <>{online ? (view?.host ? <button className="gold-button" onClick={() => send({ t: "again" })}>Rematch</button> : <p className="ld-small">Waiting for the host to start a new game.</p>)
                : <button className="gold-button" onClick={() => startLocal(t.mode === "pass" ? "pass" : "practice")}>Rematch</button>}
              <button className="ghost-button" onClick={() => (online ? leaveRoom() : setSub("lobby"))}>{online ? "Leave room" : "Back to lobby"}</button></>}
            </div>
          </div>, document.body)}
        </div>
      </div>
      <div className="ld-seats bottom">{seatCard(3)}{seatCard(2)}</div>
      {/* one status line: what you should do on your turn, otherwise what just happened */}
      {byTurns && sentTo ? <div className="ld-status ld-sent" role="status">
          <b>Move sent to {label(sentTo)} <span aria-hidden="true">✓</span></b>
          <small>⏳ {label(sentTo)}'s turn · {timeLeft(view?.turns?.due ?? null) || hoursText} to move. We'll tell you when it's your turn.</small>
          <div><button className="gold-button" onClick={leaveTurn}>My games</button><button className="ghost-button" onClick={() => { leaveTurn(); if (onMyGames) onHome(); }}>Back to Home</button></div>
        </div>
        : <p className={`ld-status${yourMove ? " ready" : ""}`} aria-live="polite">{yourMove || !msg ? hint : msg}
          {byTurns && !holdsTurn && t.stage !== "gameEnd" && !animating && <small className="ld-turnline">⏳ {label(turnName)}'s turn · {timeLeft(view?.turns?.due ?? null) || hoursText} to move</small>}</p>}
      <span className="ld-grow" />
      {t.mode === "pass"
        ? <div className="rc-dock rc-dock3 ld-bottom">
            <button type="button" className="rc-pill rcc-chat" onClick={() => setSheet("rules")}><RulesIcon />Rules</button>
            {dockMid}
            <button type="button" className="rc-pill rcc-stk" onClick={() => setSheet("style")}><PaletteIcon />Style</button>
          </div>
        : <div className="rc-dock rc-dock3 ld-bottom" key={online ? "room" : "cpu"} ref={chat.dock}>{dockMid}</div>}
    </div>
    {sheet !== "none" && <div className="ld-backdrop" onClick={() => setSheet("none")} />}
    {sheet === "rules" && <div className="ld-sheet" role="dialog" aria-label="Rules">
      <b className="ld-style-title">How to play</b>
      <ul className="ld-rules-list">
        <li>Roll a <b>6</b> to bring a token out onto your start square.</li>
        <li>Tokens go clockwise round the board, then up your coloured lane to the centre. You need the <b>exact</b> number to finish.</li>
        <li>Land on an opponent to <b>cut</b> them back to their yard. Start squares and <b>starred</b> squares are safe.</li>
        <li>A 6, a cut, or bringing a token home gives <b>another roll</b>. Three 6s in a row end your turn.</li>
        {t.teams ? <li><b>2 v 2:</b> partners sit opposite and can't cut each other. Your team wins when both partners have all their tokens home.</li>
          : <li>Play goes on after the first finish, for 2nd and 3rd place.</li>}
        {byTurns ? <li>Playing by turns: you have {hoursText} for each turn. A missed turn is skipped; after 3 missed turns a computer player takes the seat.</li>
          : online && <li>You have 15 seconds to roll and 15 to pick a token, then the game plays for you.</li>}
      </ul>
      <button className="gold-button" onClick={() => setSheet("none")}>Close</button>
    </div>}
    {sheet === "dice" && <div className="ld-sheet" role="dialog" aria-label="Dice history">
      <b className="ld-style-title">Dice history</b>
      <p className="ld-acc-note">Every roll this game, newest on the right. The dice are fair: each number comes up about 1 time in 6.</p>
      <div className="ld-dicehist">{t.order.map(s => { const r = stats.current.rolls[s] ?? []; const six = r.filter(v => v === 6).length;
        return <div key={s} className="ld-dh-row"><span className="ld-dh-name"><span className={`ld-dot ld-bg-${t.colors[s]}`} />{label(t.names[s])}</span>
          <span className="ld-dh-sum">{r.length ? `${six}× six · avg ${(r.reduce((a, b) => a + b, 0) / r.length).toFixed(1)}` : ""}</span>
          <span className="ld-dh-rolls">{r.slice(-14).map((v, i) => <i key={i} className={v === 6 ? "six" : ""}>{v}</i>)}{!r.length && <small>No rolls yet</small>}</span></div>; })}</div>
      <button className="gold-button" onClick={() => setSheet("none")}>Close</button>
    </div>}
    {sheet === "style" && <div className="ld-sheet ld-setsheet" role="dialog" aria-label="Settings">
      <b className="ld-set-title">Settings</b>
      <StylePicker tokens={shownSet} dice={dice} theme={theme} wins={realWins.wins} signedIn={realWins.signedIn} onTokens={chooseTokens} onDice={chooseDice} onTheme={chooseTheme} />
      <div className="ld-set-row"><span>Speed</span><div className="ld-seg" role="radiogroup" aria-label="Game speed">{([false, true] as const).map(f => <button key={String(f)} type="button" role="radio" aria-checked={f === fast} className={f === fast ? "on" : ""} onClick={() => { setSpeed(f); setFast(f); }}>{f ? "Fast" : "Normal"}</button>)}</div></div>
      <div className="ld-set-row"><span>Animations</span><div className="ld-seg" role="radiogroup" aria-label="Animations">{([false, true] as const).map(v => <button key={String(v)} type="button" role="radio" aria-checked={v === lessMotion} className={v === lessMotion ? "on" : ""} onClick={() => { setReduced(v); setLessMotion(v); }}>{v ? "Less" : "Full"}</button>)}</div></div>
      <div className="ld-set-row"><span>Colour shapes</span><div className="ld-seg" role="radiogroup" aria-label="Shapes on tokens for colour-blind players">{([false, true] as const).map(v => <button key={String(v)} type="button" role="radio" aria-checked={v === shapes} className={v === shapes ? "on" : ""} onClick={() => chooseShapes(v)}>{v ? "On" : "Off"}</button>)}</div></div>
      {shapes && <p className="ld-acc-note ld-shape-key">{(["red", "green", "yellow", "blue"] as const).map(c => <span key={c}><i className={`ld-shape ld-shape-${c}`} aria-hidden="true" />{c[0].toUpperCase() + c.slice(1)}</span>)}</p>}
      <p className="ld-acc-note">Saved on this phone. In a room, everyone sees their own tokens and dice.</p>
      <div className="ld-set-foot"><button type="button" className="ld-set-ghost" onClick={() => setSheet("rules")}>Rules</button><button type="button" className="gold-button" onClick={() => setSheet("none")}>Done</button></div>
    </div>}
    {cele && createPortal(<Celebration key={cele.id} place={cele.place} color={cele.color} name={label(cele.name)} onDone={() => setCele(c => (c && c.id === cele.id ? null : c))} />, document.body)}
  </section>;
}
