import { reportGame } from "../lib/report";
import { AmbaroIcon } from "../ui/AmbaroIcon";
import { useEffect, useMemo, useRef, useState } from "react";
import { RoomClient, clearLastRoom, deviceToken, lastRoom, randomPasscode, saveLastRoom, saveRoom, savedRoom, serverUrl, type NetStatus } from "../domain/online";
import { BOARD_VERSION, CARD_SQUARES, CHAT_EMOJIS, CHAT_PHRASES, LUCKY_SQUARES, POWER_INFO, RARE_LADDERS, SNAKES, TIMING, canPlay, endRace, landingOf, newGame, playCard, roll, rollDie, rungsOf, snakeSlideMs, swapTarget, turnOf, type LastRoll, type Power, type SLGame } from "./engine";
import { MODELS, MODEL_IDS, NUM_FONT, OFF, PIECE_H, SHARED, SHARED3D, THEMES, THEME_IDS, W, center, layoutIssues, numberAt, paintBase, paintBoard, paintNumberLayer, paintPiece, S, spot, spot3D, type Look, type ModelId, type Pt, type ThemeId } from "./board";
import { fitView, planeStyle, project, squash, type View } from "./view3d";
import { SnakeArt, type SnakeOverlay } from "./snake2d";
import { setSound, sfx, soundOn, unlock } from "./sound";
import { celebrate, fireworks } from "./confetti";
import { victory } from "../lib/fanfare";
import { coach } from "../lib/coach";
import TokenPicker from "./TokenPicker";
import { unlockLook, useWallet } from "../economy/wallet";
import { Coin } from "../ui/Coin";
import { SHOP } from "../economy/rules";
import "../app/app-lobby.css";
import { GameBar, IconButton, MoreMenu, TurnTimer } from "../ui/GameBar";
import { isAppView } from "../lib/native";
import { ClubBar, GuestJoinSheet, PlayStart, RoomChip, WaitingRoom, useRoomChat } from "../room/RoomScreens";
import { Avatar, useMyAvatar } from "../app/avatar";
import { characterAvatar, characterSays, pickCharacters, type CharMoment } from "../lib/characters";
import { ROOM_SIGNIN_MSG, joinAccount, markPlayed, onRoomAuthError, rejoinAccount, roomAccount, useSeatLabel } from "../auth/account";
import { DEFAULT_PIECES, PIECE_IDS, pieceById, pieceImage, pieceUrl, type PieceId } from "./tokens";
import { gaitOf, rungPose, stepPose, voiceOf, type Gait } from "./motion";
import { motionReduced, setMotionReduced } from "../lib/motion";
import { fastGame, paceFor, setFastGame } from "../lib/speed";
import { inviteText } from "../lib/share";
import { SAVE_KEYS, loadGame, saveGame, clearGame } from "../lib/localSave";
import "./snakes.css";
import { SnakesArt } from "../home/GameArt";
import { isReconnecting, useRcHold } from "../domain/rcHold";

const ROOM_KEY = "rc-snakes-room", PIECE_KEY = "rc-snakes-piece";
const MODEL_KEY = "rc-snakes-board", THEME_KEY = "rc-snakes-theme", DICE_KEY = "rc-snakes-dice", VIEW_KEY = "rc-snakes-view", TABLE_KEY = "rc-snakes-table";
/** Table colours behind the board (Settings → Table colour); Malachite Stone is the default. */
const TABLES = [{ id: "malachite", name: "Malachite Stone", swatch: "repeating-radial-gradient(circle at 20% 110%,#0d6247 0 4px,#1a9a6c 5px 6px,#063a26 7px 9px)" }, { id: "champagne", name: "Champagne Gold", swatch: "radial-gradient(circle at 40% 35%,#fbf2d9,#e6cf98 60%,#c9a865)" }] as const;
type TableId = typeof TABLES[number]["id"];
const DICE = [
  { id: "ivory", name: "Classic ivory" }, { id: "brass", name: "Polished brass" }, { id: "glass", name: "Emerald glass" },
  { id: "rosewood", name: "Carved rosewood" }, { id: "onyx", name: "Black onyx" },
] as const;
type DiceId = typeof DICE[number]["id"];
const readKey = <T extends string>(key: string, ok: readonly string[], dflt: T): T => { try { const v = window.localStorage.getItem(key); return v && ok.includes(v) ? (v as T) : dflt; } catch { return dflt; } };
const keep = (key: string, v: string) => { try { window.localStorage.setItem(key, v); } catch { /* storage off: still works for this visit */ } };
const QUICK_KEY = "rc-snakes-quick", MODE_KEY = "rc-snakes-mode";
const REACTIONS = ["clap", "laugh", "shock", "revenge", "thumbsup"];

/** Start rule picker: Classic (need a 6) or Quick (any roll starts). */
function RuleChoice({ quick, onQuick }: { quick: boolean; onQuick: (on: boolean) => void }) {
  return <div className="sl-rule">
    <b>Start rule</b>
    <div className="sl-rule-opts" role="radiogroup" aria-label="Start rule">
      <button type="button" role="radio" aria-checked={!quick} className={!quick ? "on" : ""} onClick={() => onQuick(false)}><strong>Classic</strong><small>Roll a 6 to start</small></button>
      <button type="button" role="radio" aria-checked={quick} className={quick ? "on" : ""} onClick={() => onQuick(true)}><strong>Quick game</strong><small>Any roll starts</small></button>
    </div>
  </div>;
}
/** Shows value `v` on a die face drawn with nine pip slots (used while the 2D die tumbles, without re-rendering). */
const setPips = (face: Element | null, v: number) => { if (face) Array.from(face.children).forEach((p, i) => p.classList.toggle("on", PIPS[v].includes(i))); };
const COLORS = ["#d23b45", "#2f6fd6", "#e3a21a", "#8a4fd0"];
type SLSave = { game: SLGame; names: string[]; pieces: PieceId[] };
const isSLSave = (d: unknown): d is SLSave => {
  const s = d as SLSave;
  return !!s && Array.isArray(s.names) && Array.isArray(s.pieces) && s.pieces.every(p => (PIECE_IDS as readonly string[]).includes(p)) && !!s.game
    && Array.isArray(s.game.order) && s.game.order.length === s.names.length && typeof s.game.pos === "object" && s.game.phase === "playing";
};
const PIPS: Record<number, number[]> = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const PLACE = ["1st", "2nd", "3rd", "4th"], MEDAL = ["medal1", "medal2", "medal3"] as const;   // enamel medals (rc-icons.js); 4th place has none
let reduced = motionReduced();
let pace = paceFor(reduced);
const setReduced = (on: boolean) => { setMotionReduced(on); reduced = on; pace = paceFor(on); };
const setSpeed = (fast: boolean) => { setFastGame(fast); pace = paceFor(reduced); };
const can3d = typeof CSS !== "undefined" && !!CSS.supports?.("transform-style", "preserve-3d");
/** Can this device draw WebGL (for the full 3D board)? Checked once, without loading the 3D code. */
let glOk: boolean | null = null;
const canWebGL = () => { if (glOk === null) { try { const c = document.createElement("canvas"); glOk = !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { glOk = false; } } return glOk; };
/** Lower-power devices get a lighter 3D setup (smaller shadow map and textures, lower pixel ratio). */
const lowPower = () => { const n = navigator as Navigator & { deviceMemory?: number }; return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 3; };
type Scene3D = import("./scene3d").BoardScene;
const DEBUG = typeof location !== "undefined" && /[?&]debug\b/.test(location.search);
const wait = (ms: number) => new Promise<void>(r => window.setTimeout(r, ms * pace));
/** How long a climb's gold sparkle and the landing ring last (ms; they fade while the game goes on). */
const SPARK_MS = 650, BURST_MS = 520;

type SeatInfo = { seat: number; name: string; bot?: boolean; connected: boolean; away: boolean; piece?: PieceId; av?: string | null } | null;
type SLView = {
  t: "state"; game: "snakes"; board?: number; quick?: boolean; code: string; passcode: string; now: number; you: number; host: boolean; hostSeat?: number;
  phase: "lobby" | "playing" | "gameEnd"; seats: SeatInfo[];
  order?: number[]; players?: { seat: number; sq: number }[]; turn?: number; streak?: number;
  last?: LastRoll | null; winner?: number | null; deadline?: number | null; moving?: boolean; finished?: number[];
};
/** One shape for the table, whether the game runs here (practice) or on the room server (online). */
type Table = {
  you: number; order: number[]; names: Record<number, string>; away: Record<number, boolean>;
  pos: Record<number, number>; turn: number; streak: number; last: LastRoll | null;
  phase: "playing" | "gameEnd"; winner: number | null; finished: number[]; pieces: Record<number, PieceId>;
};
/** A token as shown: position, scale (s), lift (h), and while climbing its lean, sway and heading (dir). */
type Disp = Pt & { s?: number; h?: number; lean?: number; sway?: number; dir?: number };

const fromView = (v: SLView): Table | null => v.phase === "lobby" || !v.order ? null : {
  you: v.you, order: v.order,
  names: Object.fromEntries(v.order.map(s => [s, s === v.you ? "You" : v.seats[s]?.name ?? "Player"])),
  away: Object.fromEntries(v.order.map(s => [s, !!v.seats[s]?.away])),
  pos: Object.fromEntries((v.players ?? []).map(p => [p.seat, p.sq])),
  turn: v.turn ?? 0, streak: v.streak ?? 0, last: v.last ?? null, phase: v.phase === "gameEnd" ? "gameEnd" : "playing", winner: v.winner ?? null,
  finished: v.finished ?? [],
  pieces: Object.fromEntries(v.order.map(s => [s, v.seats[s]?.piece ?? DEFAULT_PIECES[s]])),
};
const fromLocal = (g: SLGame, names: string[], pieces: PieceId[]): Table => ({
  you: 0, order: g.order, names: Object.fromEntries(g.order.map(s => [s, names[s]])), away: {},
  pos: g.pos, turn: turnOf(g), streak: g.streak, last: g.last, phase: g.phase, winner: g.winner, finished: g.finished,
  pieces: Object.fromEntries(g.order.map(s => [s, pieces[s] ?? DEFAULT_PIECES[s]])),
});

/* power mode adds a few words: Double, a Shield that saved you, a new card, a lucky square */
function describe(l: LastRoll, t: Table): string {
  const you = l.seat === t.you, who = t.names[l.seat];
  let text = describeRoll(l, t);
  if (l.doubled) text = "Double! " + text;
  if (l.shielded) text += ` ${you ? "Your" : who + "'s"} Shield saved ${you ? "you" : "them"} from the snake!`;
  if (l.card) text += ` ${you ? "You get" : "Gets"} a ${POWER_INFO[l.card].name} card.`;
  if (l.lucky) text += " Lucky square: the next roll is two dice, pick one.";
  return text;
}
function describeRoll(l: LastRoll, t: Table): string {
  const who = t.names[l.seat], you = l.seat === t.you, again = l.extra ? (you ? " Roll again." : " Rolls again.") : "";
  switch (l.outcome) {
    case "need-six": return `${who} rolled ${l.value}. ${you ? "You need" : "Needs"} a 6 to start.`;
    case "enter": return `${who} rolled a 6 and entered the board.${again}`;
    case "overshoot": return `${who} rolled ${l.value}. ${you ? "You need" : "Needs"} exactly ${100 - l.from} to reach 100.${again}`;
    case "three-sixes": return `Three sixes in a row! ${who === "You" ? "Your" : who + "'s"} turn is cancelled — back to ${l.to === 0 ? "the start" : "square " + l.to}.`;
    default: {
      if (l.win) return `${who} ${you ? "finish" : "finishes"} ${PLACE[(l.rank ?? 1) - 1]}!${l.ended ? " Game over." : " The game goes on."}`;
      const base = `${who} rolled ${l.value}: ${l.from} → ${l.landed}.`;
      if (l.via === "ladder") return `${base} ${RARE_LADDERS[l.landed] ? "The golden ladder, a 1-in-100 climb! " : ""}Climbed up to ${l.to}!${again}`;
      if (l.via === "snake") return `${base} Swallowed by a snake — down to ${l.to}.${again}`;
      return base + again;
    }
  }
}

const InfoIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>;
const GearIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8l1.6 2.4 2.8-.7.7 2.8 2.4 1.6-1.2 2.6 1.2 2.6-2.4 1.6-.7 2.8-2.8-.7L12 21.2l-1.6-2.4-2.8.7-.7-2.8-2.4-1.6L5.7 12 4.5 9.4l2.4-1.6.7-2.8 2.8.7z"/></svg>;
const Crown = () => <svg className="sl-crown" viewBox="0 0 64 34" aria-hidden="true"><defs><linearGradient id="slcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff2b8"/><stop offset=".5" stopColor="#e2b44e"/><stop offset="1" stopColor="#8f6216"/></linearGradient></defs><path d="M6 28 3 8l14 10L32 2l15 16L61 8l-3 20z" fill="url(#slcg)" stroke="#5a3a08" strokeWidth="1.4" strokeLinejoin="round"/><rect x="6" y="27" width="52" height="5" rx="2" fill="url(#slcg)" stroke="#5a3a08" strokeWidth="1.2"/><circle cx="32" cy="2.8" r="2.6" fill="#ffe9a8"/><circle cx="3" cy="8" r="2.2" fill="#ffe9a8"/><circle cx="61" cy="8" r="2.2" fill="#ffe9a8"/><circle cx="32" cy="20" r="3" fill="#d23b45"/><circle cx="19" cy="22" r="2.2" fill="#2f9e6a"/><circle cx="45" cy="22" r="2.2" fill="#2f9e6a"/></svg>;
const SoundIcon = ({ on }: { on: boolean }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/>{on ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/> : <path d="M17 9l5 6M22 9l-5 6"/>}</svg>;
const Face = ({ v }: { v: number }) => <>{Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[v].includes(i) ? "on" : ""} />)}</>;

export default function SnakesGame({ onHome, joinCode, joinPass }: { onHome: () => void; joinCode?: string; joinPass?: string }) {
  useRcHold();   // "Reconnecting" on name cards right after a server update
  type Sub = "lobby" | "tokens" | "room" | "table";
  const [sub, setSub] = useState<Sub>(joinCode ? "room" : "lobby");
  const [bots, setBotsState] = useState(() => { const n = Number(window.localStorage.getItem("rc-snakes-bots")); return n >= 1 && n <= 3 ? n : 1; });
  const setBots = (n: number) => { setBotsState(n); try { window.localStorage.setItem("rc-snakes-bots", String(n)); } catch { /* storage off */ } };
  /* Start rule: Classic (a 6 to enter) or Quick (any roll enters). Remembered on this device. */
  const [quick, setQuickState] = useState(() => readKey<"on" | "off">(QUICK_KEY, ["on", "off"], "off") === "on");
  /* optional modes on this phone: Power cards (Shield, Double, Swap + lucky squares) and the 5-minute race */
  const [mode, setModeState] = useState<"classic" | "power" | "race">(() => readKey(MODE_KEY, ["classic", "power", "race"], "classic"));
  const [luckyPick, setLuckyPick] = useState<[number, number] | null>(null);
  const [reactTo, setReactTo] = useState<number | null>(null);
  const setQuick = (on: boolean) => { setQuickState(on); keep(QUICK_KEY, on ? "on" : "off"); };
  const [local, setLocal] = useState<SLGame | null>(null);
  const [localNames, setLocalNames] = useState<string[]>(() => ["You", ...pickCharacters(3)]);
  const [saved, setSaved] = useState<SLSave | null>(() => loadGame(SAVE_KEYS.snakes, isSLSave));
  const [localPieces, setLocalPieces] = useState<PieceId[]>(() => { const mine = readKey<PieceId>(PIECE_KEY, PIECE_IDS, "pawn-gold"); return [mine, ...DEFAULT_PIECES.filter(p => p !== mine)]; });
  const [picking, setPicking] = useState(0);
  const [view, setView] = useState<SLView | null>(null);
  const [net, setNet] = useState<NetStatus>("idle");
  const label = useSeatLabel();
  const [roomCode, setRoomCode] = useState(joinCode ?? ""), [roomPass, setRoomPass] = useState(joinPass ?? "");
  const [guestAsk, setGuestAsk] = useState(false);
  const [roomMsg, setRoomMsg] = useState("");
  const [qmUntil, setQmUntil] = useState(0);            // Quick match: when computers fill the empty seats
  const [animating, setAnimating] = useState(false);
  /** While a roll is being shown, the player who rolled stays highlighted (the game has already moved the turn on). */
  const [rolling, setRolling] = useState<number | null>(null);
  const rollingRef = useRef<number | null>(null); rollingRef.current = rolling;
  const [dieValue, setDieValue] = useState(6);
  const [model, setModel] = useState<ModelId>(() => readKey(MODEL_KEY, MODEL_IDS, "marble"));
  /* In the app the Palace Inlay board is bought with coins (src/economy/rules.ts SHOP "snakes-inlay"); a board already in
     use before it cost coins stays (public/rc-rewards.js rcLooks.keep). */
  const wallet = useWallet();
  const looks = (window as unknown as { rcLooks?: { item: (id: string) => { price: number } | null; owned: (id: string) => boolean; keep: (id: string) => void } }).rcLooks;
  const modelLocked = (m: ModelId) => !!(isAppView() && SHOP.some(x => x.id === `snakes-${m}`) && !wallet.owned.includes(`snakes-${m}`) && looks?.owned(`snakes-${m}`) === false);
  const [askModel, setAskModel] = useState<ModelId | null>(null);
  /* festival colours (Diwali, Monsoon, Holi) are bought with coins too (SHOP "snakes-diwali" and so on) */
  const themeLocked = (t: ThemeId) => !!(isAppView() && SHOP.some(x => x.id === `snakes-${t}`) && !wallet.owned.includes(`snakes-${t}`) && looks?.owned(`snakes-${t}`) === false);
  const [askTheme, setAskTheme] = useState<ThemeId | null>(null);
  useEffect(() => { if (modelLocked(model)) looks?.keep(`snakes-${model}`); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const [theme, setTheme] = useState<ThemeId>(() => readKey(THEME_KEY, THEME_IDS, "ivory"));
  useEffect(() => { if (themeLocked(theme)) setTheme("ivory"); }, [wallet.owned.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const look = useMemo<Look>(() => ({ model, theme }), [model, theme]);
  const [tableColour, setTableColour] = useState<TableId>(() => readKey(TABLE_KEY, TABLES.map(t => t.id), document.documentElement.classList.contains("rc-ivory") ? "champagne" : "malachite"));   // Royal Ivory: the light table unless one was picked
  const [dice, setDice] = useState<DiceId>(() => readKey(DICE_KEY, DICE.map(d => d.id), "ivory"));
  const [panel, setPanel] = useState<"none" | "settings" | "rules">("none");
  const [openSet, setOpenSet] = useState<"board" | "table" | "dice" | null>(null);   // which settings line is open
  const [view3d, setView3d] = useState<"3d" | "flat">(() => readKey(VIEW_KEY, ["3d", "flat"], "flat")   /* the flat 2D board is the default: smoothest on every phone */);
  const [geo, setGeo] = useState<View | null>(null);
  /* full WebGL 3D board: "off" after a failure (falls back to the tilted canvas board) */
  const [glState, setGlState] = useState<"idle" | "loading" | "ready" | "off">("idle");
  const [lessMotion, setLessMotion] = useState(reduced);
  const [fast, setFast] = useState(fastGame);
  const sceneRef = useRef<Scene3D | null>(null), glRef = useRef<HTMLCanvasElement | null>(null);
  const [sound, setSoundState] = useState(soundOn());
  const [bubbles, setBubbles] = useState<Record<number, { text: string; id: number; sticker?: string }>>({});
  const [banner, setBanner] = useState<{ text: string; big: boolean } | null>(null);
  const [msg, setMsg] = useState(""), [, setTick] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  /** Each player's own die, next to their name (as in Ludo): yours is the roll button on your turn. */
  const dieEls = useRef<Record<number, HTMLButtonElement | null>>({});
  const [lastDie, setLastDie] = useState<Record<number, number>>({});
  /** The champion moment: the winner's token under a falling crown, rays and fireworks. */
  const [champ, setChamp] = useState<{ seat: number; id: number } | null>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null), boardRef = useRef<HTMLCanvasElement | null>(null), piecesRef = useRef<HTMLCanvasElement | null>(null), fxRef = useRef<HTMLCanvasElement | null>(null);
  const geoRef = useRef<View | null>(null); geoRef.current = geo;
  /* the 3D board whenever the player chose it and the device can draw it; it is never swapped out for being slow
     (only if WebGL fails, for that visit) */
  const useGL = view3d === "3d" && glState !== "off" && canWebGL();
  /** The 3D board is still getting ready: practice games wait for it, so nothing moves before it is shown. */
  const glBusy = useGL && glState !== "ready";
  const glMode = useRef(false); glMode.current = useGL;
  /** Where a token stands on square n: the 3D board and the flat/tilted board lay squares out differently. */
  const spotOf = (n: number) => (glMode.current ? spot3D(n) : spot(n));
  const bubbleId = useRef(0);
  const rejoining = useRef<string | null>(null);   // room code we are trying to get back into
  const myAv = useMyAvatar();
  const clientRef = useRef<RoomClient | null>(null), skew = useRef(0), lastPhase = useRef<string | null>(null);
  const disp = useRef<Record<number, Disp | null>>({}), dirty = useRef(true);
  const overlay = useRef<SnakeOverlay>({});
  /** The painted snakes on the lighter board (the WebGL board has its own). */
  const snakeArt = useRef<SnakeArt | null>(null), snakesStale = useRef(true), numRef = useRef<HTMLCanvasElement>(null);
  const animatedN = useRef<number | null>(null), chain = useRef<Promise<void>>(Promise.resolve());
  /** Short-lived effects that outlive a move: gold sparkles from a climb and the ring when a token lands. */
  const effects = useRef<{ sparks: { x: number; y: number; h: number; born: number }[]; burst: { x: number; y: number; born: number } | null }>({ sparks: [], burst: null });

  const online = !!view && view.phase !== "lobby";
  /* In a room, use this device's last chosen token if it is free. */
  const prefSent = useRef<string | null>(null);
  useEffect(() => {
    if (!view || view.phase !== "lobby") return;
    const me = view.seats[view.you], key = view.code + ":" + view.you;
    if (!me || prefSent.current === key) return;
    prefSent.current = key;
    const pref = readKey<PieceId | "">(PIECE_KEY, PIECE_IDS, "");
    if (pref && me.piece !== pref && !view.seats.some(o => o && o.seat !== view.you && o.piece === pref)) clientRef.current?.send({ t: "piece", id: pref });
  }, [view]);
  const table = useMemo<Table | null>(() => (online && view ? fromView(view) : local ? fromLocal(local, localNames, localPieces) : null), [online, view, local, localNames, localPieces]);
  const tableRef = useRef<Table | null>(table); tableRef.current = table;
  /* Chat (one box: phrases against the computer, emojis with 🐍 and 🪜 first, typing) and Stickers, either side of
     your card. In a room they go to the room; against the computer they show on your card and a computer may answer.
     Text and stickers appear at the sender's player card (text 4 s, stickers 3 s). */
  const inRoom = !!view && view.phase !== "lobby";
  const chatRef = useRef<{ receive: (m: { t?: unknown; [k: string]: unknown }) => void } | null>(null);
  const chat = useRoomChat(o => {
    if (inRoom) { clientRef.current?.send(o); return; }
    const t = tableRef.current; if (!t) return;
    chatRef.current?.receive({ ...(o as object), t: "say", seat: t.you, name: "You" });
    if (Math.random() < .55) botSay(1100 + Math.random() * 900, [["e", 5], ["p", 7], ["p", 1], ["e", 0], ["p", 6], ["e", 6], ["e", 10], ["e", 11]]);
  }, inRoom ? view?.you : tableRef.current?.you ?? 0,
    m => { if (typeof m.seat !== "number") return false; showBubble(m.seat, m.text ?? "", m.sticker, m.sticker ? 3000 : 4000); return true; },
    { local: !inRoom, emojis: ["🐍", "🪜"], phrases: inRoom ? undefined : CHAT_PHRASES });
  chatRef.current = chat;
  /** The tokens as the 3D board draws them (where each one is shown right now). */
  const pieces3D = (t: Table) => {
    const turn = rollingRef.current ?? (t.phase === "playing" ? t.turn : -1);
    return t.order.flatMap(s => { const p = disp.current[s]; return p ? [{ seat: s, piece: t.pieces[s], color: COLORS[s], x: p.x, y: p.y, h: p.h ?? 0, s: p.s ?? 1, active: s === turn, lean: p.lean, sway: p.sway, dir: p.dir }] : []; });
  };
  /** When the 3D board was first shown (its slow-device check waits a moment after that). */
  const glShownAt = useRef(0);

  /* sound can only start after a tap */
  useEffect(() => { const u = () => unlock(); window.addEventListener("pointerdown", u); return () => window.removeEventListener("pointerdown", u); }, []);
  const toggleSound = () => { const v = !sound; setSoundState(v); setSound(v); };

  /* ---------- chat bubbles ---------- */
  const showBubble = (seat: number, text: string, sticker?: string, ms = 3200) => {
    const id = ++bubbleId.current;
    setBubbles(b => ({ ...b, [seat]: { text, id, sticker } }));
    window.setTimeout(() => setBubbles(b => (b[seat]?.id === id ? Object.fromEntries(Object.entries(b).filter(([k]) => +k !== seat)) : b)), ms);
  };
  const chatText = (k: string, i: number) => (k === "e" ? CHAT_EMOJIS[i] : CHAT_PHRASES[i]) ?? "";
  /* a computer character reacts in their own way (public/rc-characters.js) */
  const charSay = (seat: number, ev: CharMoment, delay = 300, force = false) => {
    const t = tableRef.current; if (!t || online || seat === t.you) return false;
    const name = t.names[seat]; if (!characterAvatar(name)) return false;
    const line = characterSays(name, ev, force); if (!line) return true;
    window.setTimeout(() => { showBubble(seat, line.text ?? "", line.sticker, line.sticker ? 3000 : 3600); sfx.pop(); }, delay * pace);
    return true;
  };
  const anyBot = () => { const t = tableRef.current; if (!t) return null; const b = t.order.filter(s => s !== t.you && !t.finished.includes(s)); return b.length ? b[Math.floor(Math.random() * b.length)] : null; };
  const botSay = (delay: number, options: [string, number][]) => {
    const t = tableRef.current; if (!t || online) return;
    const bots = t.order.filter(s => s !== t.you); if (!bots.length) return;
    const who = bots[Math.floor(Math.random() * bots.length)], [k, i] = options[Math.floor(Math.random() * options.length)];
    window.setTimeout(() => { showBubble(who, chatText(k, i)); sfx.pop(); }, delay * pace);
  };

  /* ---------- room connection (same server as Spades; its own saved room on this device) ---------- */
  const send = (o: object) => clientRef.current?.send(o);
  /* A new room starts with the host's own start-rule choice. */
  const ruleSynced = useRef<string | null>(null);
  useEffect(() => {
    if (!view || !view.host || view.phase !== "lobby" || ruleSynced.current === view.code) return;
    ruleSynced.current = view.code;
    if (!!view.quick !== quick) send({ t: "rule", quick });
  }, [view?.code, view?.host, view?.phase]);
  const openRoom = (first: object) => {
    const url = serverUrl();
    if (!url) { setRoomMsg("The room server address is not set up yet, so rooms are not available."); return; }
    clientRef.current?.close();
    clientRef.current = new RoomClient(url, first, m => {
      chat.receive(m);
      if (m.t === "state") {
        const v = m as unknown as SLView;
        if (v.game !== "snakes") return;
        skew.current = v.now - Date.now(); saveRoom(v.code, ROOM_KEY); saveLastRoom("snakes", v.code, v.passcode); rejoining.current = null; setRoomMsg(""); setView(v); setRoomCode(""); setRoomPass("");
        const was = lastPhase.current; lastPhase.current = v.phase;
        if (v.phase !== "lobby") setQmUntil(0);
        if (v.phase !== "lobby" && (was === null || was === "lobby")) { setLocal(null); setSub("table"); }
        else if (v.phase === "lobby" && was === null) setSub("room");
        else if (v.phase === "lobby" && was !== "lobby") setSub("room");
      } else if (m.t === "qm") { setQmUntil(Date.now() + Number(m.left ?? 0));
      } else if (m.t === "chat") {
        const seat = Number(m.seat), text = chatText(String(m.k), Number(m.i));
        if (text) { showBubble(seat, text); if (seat !== tableRef.current?.you) sfx.pop(); }
      } else if (m.t === "err") {
        const r = rejoining.current;
        if (r) {                                   // trying to get back into a room after a dropped connection
          rejoining.current = null; clearLastRoom("snakes");
          setRoomMsg(m.closed ? String(m.msg) : `Room ${r} has ended (everyone left, or the server restarted). Create a new room to play again.`);
        } else setRoomMsg(String(m.msg ?? "Something went wrong."));
        onRoomAuthError(m);
      }
      else if (m.t === "none" || m.t === "left") {
        saveRoom(null, ROOM_KEY); lastPhase.current = null; setView(null); clientRef.current?.close(); clientRef.current = null;
        if (m.t === "left") { clearLastRoom("snakes"); setRoomCode(""); setRoomPass(""); setSub("room"); }
        else {
          // our seat was lost (for example the server restarted): join the same room again with its code and passcode
          const last = lastRoom("snakes");
          if (last && rejoining.current === null) {
            rejoining.current = last.code;
            setRoomMsg(`Reconnecting to room ${last.code}…`);
            void rejoinAccount().then(me => {
              if (!me) { rejoining.current = null; setRoomMsg(ROOM_SIGNIN_MSG); return; }
              openRoom({ t: "join", game: "snakes", token: deviceToken(), name: me.username, code: last.code, passcode: last.pass, auth: me.token });
            });
          }
        }
      }
    }, setNet, { roomKey: ROOM_KEY, game: "snakes" });
  };
  useEffect(() => {
    const code = savedRoom(ROOM_KEY);
    if (code && serverUrl()) openRoom({ t: "hello", game: "snakes", code, token: deviceToken() });
    return () => clientRef.current?.close();
  }, []);
  useEffect(() => { if (!view) return; const id = window.setInterval(() => setTick(t => t + 1), 500); return () => window.clearInterval(id); }, [!!view]);
  useEffect(() => { if (sub === "table") markPlayed(); }, [sub]);
  const leaveRoom = () => {
    send({ t: "leave" });
    clearLastRoom("snakes"); setRoomCode(""); setRoomPass("");
    window.setTimeout(() => { saveRoom(null, ROOM_KEY); lastPhase.current = null; setView(null); clientRef.current?.close(); clientRef.current = null; setSub("room"); }, 300);
  };
  const createRoom = async () => {
    setRoomMsg("");
    const me = await roomAccount();
    if (!me) { setRoomMsg(ROOM_SIGNIN_MSG); return; }
    openRoom({ t: "create", game: "snakes", token: deviceToken(), name: me.username, passcode: randomPasscode(), auth: me.token });
  };
  const quickMatch = async () => {
    setRoomMsg("");
    const me = await roomAccount();
    if (!me) { setRoomMsg(ROOM_SIGNIN_MSG); return; }
    openRoom({ t: "quick", game: "snakes", token: deviceToken(), name: me.username, auth: me.token });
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
    openRoom({ t: "join", game: "snakes", token: deviceToken(), name: me.username, code: roomCode, passcode: roomPass, auth: me.token });
  };
  /* Opened from a friend's invite link with the code and passcode: join straight away (or ask for a guest name). */
  useEffect(() => {
    if (joinCode && joinPass && joinCode.length === 4 && joinPass.length === 4 && !savedRoom(ROOM_KEY) && serverUrl()) void joinRoom();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const guestSheet = guestAsk ? <GuestJoinSheet game="Snakes & Ladders" code={roomCode} onJoin={joinAs} onClose={() => setGuestAsk(false)} /> : null;

  /* ---------- practice ---------- */
  /** Practice: choose tokens first (every player, any collection, all different), then start. */
  const choosePracticeTokens = () => {
    const names = ["You", ...pickCharacters(bots)];
    setLocalNames(names); setPicking(0); setLocal(null); setSub("tokens");
  };
  const pickLocal = (seat: number, id: PieceId) => {
    setLocalPieces(ps => {
      const next = [...ps], other = next.indexOf(id);
      if (other >= 0 && other !== seat) next[other] = next[seat];          // swap, so tokens stay unique
      next[seat] = id; return next;
    });
    if (seat === 0) keep(PIECE_KEY, id);
  };
  const startMsg = () => mode === "power" ? "You go first. Power game: tap a card before you roll; any roll enters the board."
    : mode === "race" ? "You go first. 5-minute race: when time is up, the player furthest along wins."
    : quick ? "You go first. Quick game: any roll enters the board." : "You go first. Roll a 6 to enter the board.";
  const startPractice = () => {
    const names = localNames;
    setLocalNames(names); animatedN.current = null; disp.current = {}; overlay.current = {}; setBanner(null); setPanel("none");
    setLocal(newGame(names.map((_, i) => i), quick || mode !== "classic", mode === "classic" ? undefined : mode, Date.now())); setLuckyPick(null); setMsg(startMsg());
    setSub("table");
  };
  /* Home's "Play again" (sessionStorage rc-autostart): start a game against the computer straight away with the saved
     settings and tokens, unless a game is waiting to be continued. */
  useEffect(() => {
    try { if (window.sessionStorage.getItem("rc-autostart") !== "snakes") return; window.sessionStorage.removeItem("rc-autostart"); } catch { return; }
    if (saved || joinCode) return;
    const names = ["You", ...pickCharacters(bots)];
    setLocalNames(names); animatedN.current = null; disp.current = {}; overlay.current = {}; setBanner(null); setPanel("none");
    setLocal(newGame(names.map((_, i) => i), quick || mode !== "classic", mode === "classic" ? undefined : mode, Date.now())); setLuckyPick(null); setMsg(startMsg());
    setSub("table");
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  /* A practice game is saved after every roll, so closing the app mid-game loses nothing. */
  const resumePractice = (s: SLSave) => {
    setLocalNames(s.names); setLocalPieces(s.pieces); animatedN.current = null; disp.current = {}; overlay.current = {}; setBanner(null); setPanel("none");
    setLocal(s.game); setMsg("Welcome back! Your game carries on."); setSub("table");
  };
  useEffect(() => {
    if (!local) return;
    if (local.phase === "gameEnd") { clearGame(SAVE_KEYS.snakes); setSaved(null); return; }
    saveGame(SAVE_KEYS.snakes, { game: local, names: localNames, pieces: localPieces });
  }, [local, localNames, localPieces]);
  useEffect(() => {
    if (online || !local || local.phase !== "playing" || animating || glBusy || turnOf(local) === 0) return;
    if (local.last && local.last.n !== animatedN.current) return;            // wait for the last move to be shown
    const id = window.setTimeout(() => {
      const g = local, s = turnOf(g);
      /* power game: the computer plays Swap when someone is well ahead, and Double now and then */
      if (g.mode === "power" && g.streak === 0) {
        const tg = swapTarget(g, s);
        const card: Power | null = canPlay(g, s, "swap") && g.pos[tg] - g.pos[s] >= 12 ? "swap" : canPlay(g, s, "double") && g.pos[s] < 70 && Math.random() < .5 ? "double" : null;
        if (card) { setLocal(playCard(g, s, card)); setMsg(cardMsg(s, card, tg)); sfx.pop(); return; }
      }
      let v = rollDie(g.pos[s]);
      if (g.mode === "power" && g.lucky?.[s]) { const b = rollDie(g.pos[s]); if (landingOf(g, s, b) > landingOf(g, s, v)) v = b; }
      setLocal(roll(g, s, v));
    }, 700 * pace);
    return () => window.clearTimeout(id);
  }, [online, local, animating, glBusy]);

  /* ---------- board drawing ---------- */
  const restPoint = (t: Table, seat: number): Disp | null => {
    const sq = t.pos[seat];
    if (!sq) return null;
    const same = t.order.filter(s => t.pos[s] === sq);
    if (same.length === 1) return spotOf(sq);
    const c = center(sq), lay = (glMode.current ? SHARED3D : SHARED)[same.length], [dx, dy] = lay.pts[same.indexOf(seat)];
    return { x: c.x + dx, y: c.y + dy, s: lay.s };
  };
  const settle = () => { const t = tableRef.current; if (!t) return; for (const s of t.order) disp.current[s] = restPoint(t, s); overlay.current = {}; dirty.current = true; };

  /* The stage: measure the space, fit the tilted board into it (debounced while the window is resized or turned). */
  useEffect(() => {
    if (sub !== "table") return;
    const stage = stageRef.current; if (!stage || useGL) { setGeo(null); return; }
    let timer = 0;
    const measure = () => {
      const w = stage.clientWidth, h = stage.clientHeight; if (w < 40 || h < 40) return;
      const A = view3d === "flat" ? 0 : w > h * 1.15 ? 30 : h > w * 1.2 ? 19 : 24;     // tall space: tilt a little less so the board fills more of it
      const g = geoRef.current;
      // ignore tiny height changes (a status line wrapping): refitting clears and redraws the board, a visible blink
      if (g && Math.abs(g.sw - w) < 1 && Math.abs(g.sh - h) < 14 && g.A === A) return;
      setGeo(fitView(w, h, A));
    };
    measure();
    const ro = new ResizeObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(measure, 90); });
    ro.observe(stage);
    return () => { ro.disconnect(); window.clearTimeout(timer); };
  }, [sub, !!table, view3d, useGL]);

  /* While the player is in the lobby or choosing tokens, fetch the 3D code and paint the board's textures in the
     background, so the 3D board is ready almost as soon as the game starts. */
  useEffect(() => {
    if ((sub !== "lobby" && sub !== "tokens") || view3d !== "3d" || !canWebGL()) return;
    let live = true;
    import("./scene3d").then(m => { if (live) m.warmBoard(look, lowPower()); }).catch(() => undefined);
    return () => { live = false; };
  }, [sub, view3d, look]);
  /* The WebGL 3D board: load the 3D code only when the board opens, then size it to the stage. */
  useEffect(() => {
    if (sub !== "table" || !table || !useGL) return;
    const stage = stageRef.current, canvas = glRef.current; if (!stage || !canvas) return;
    let live = true, ro: ResizeObserver | null = null, timer = 0;
    setGlState("loading");
    const lost = (e: Event) => { e.preventDefault(); setGlState("off"); };
    canvas.addEventListener("webglcontextlost", lost);
    let built: Scene3D | null = null;
    import("./scene3d").then(async m => {
      if (!live) return;
      const sc = new m.BoardScene(canvas, look, lowPower(), { testLite: DEBUG && /[?&]gllite\b/.test(location.search) });
      built = sc;
      let lastW = 0, lastH = 0;   // ignore tiny height changes (a status line wrapping): a resize clears the 3D canvas
      const fit = () => { const w = stage.clientWidth, h = stage.clientHeight; if (w > 40 && h > 40 && (Math.abs(w - lastW) >= 1 || Math.abs(h - lastH) >= 14)) { lastW = w; lastH = h; sc.resize(w, h, window.devicePixelRatio || 1); dirty.current = true; } };
      fit();
      // get every texture and shader ready while the board is still hidden, then fade it in (no stalls once it shows)
      const t = tableRef.current;
      // every seat's figure is built and compiled now (tokens not yet on the board stand in for this one hidden draw)
      const warmPieces = t ? t.order.map(s => pieces3D(t).find(p => p.seat === s) ?? { seat: s, piece: t.pieces[s], color: COLORS[s], x: 30 + s * 60, y: 570, h: 0, s: 1, active: false }) : [];
      await sc.warm(warmPieces, { ...overlay.current, tokens: t ? t.order.map(s => t.pos[s] ?? 0) : [], motion: false }).catch(() => undefined);
      if (!live) return;
      sceneRef.current = sc; dirty.current = true; glShownAt.current = performance.now(); setGlState("ready");
      ro = new ResizeObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(fit, 80); }); ro.observe(stage);
    }).catch(() => { if (live) setGlState("off"); });
    return () => { live = false; ro?.disconnect(); window.clearTimeout(timer); canvas.removeEventListener("webglcontextlost", lost); built?.dispose(); sceneRef.current = null; };
  }, [sub, !!table, useGL]);
  useEffect(() => { sceneRef.current?.setLook(look); dirty.current = true; }, [look]);
  useEffect(() => { if (!animating) settle(); }, [useGL]);

  /* Paint the board picture, the base (shadow, edges, leaves) and size the token and effect layers whenever the fit or the wood changes. */
  useEffect(() => {
    if (!geo || sub !== "table") return;
    const board = boardRef.current, base = baseRef.current, pieces = piecesRef.current, fx = fxRef.current;
    if (!board || !base || !pieces || !fx) return;
    const paint = () => {
      const dpr = Math.min(2.5, window.devicePixelRatio || 1), pd = Math.min(2, dpr);
      const t0 = performance.now();
      const bdpr = Math.min(2400, Math.round(geo.B * dpr * (geo.A ? 1.3 : 1))) / W;
      paintBoard(board, bdpr, look, { numbers: false });
      if (numRef.current) paintNumberLayer(numRef.current, bdpr, look);
      if (DEBUG) (window as unknown as { __slPaints?: number[] }).__slPaints = [...((window as unknown as { __slPaints?: number[] }).__slPaints ?? []), Math.round(performance.now() - t0)];
      for (const c of [base, pieces]) { c.width = Math.round(geo.sw * pd); c.height = Math.round(geo.sh * pd); }
      const bg = base.getContext("2d")!; bg.setTransform(pd, 0, 0, pd, 0, 0);
      paintBase(bg, (x, y, z) => project(geo, x, y, z), look);
      fx.width = fx.height = Math.round(Math.min(lowPower() ? 900 : 1600, geo.B * pd));
      dirty.current = true; snakesStale.current = true;   // resizing wiped the snake layer: draw them again even if they are resting
    };
    paint();
    let live = true;
    // repaint once the number font has arrived (only if it was still loading)
    if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(() => { if (live) paint(); }).catch(() => undefined);
    return () => { live = false; };
  }, [geo, look, sub]);

  /* Each frame (only when something moved): tokens upright at their projected spots, back to front; snake effects on their own layer. */
  /** The sparkles and landing ring still showing (ages 0..1); keeps the board redrawing while any are alive. */
  const frozenFx = useRef<ReturnType<typeof liveEffects> | null>(null);
  const liveEffects = (): { sparks: { x: number; y: number; h: number; age: number }[]; burst?: { x: number; y: number; k: number } } => {
    if (frozenFx.current) return frozenFx.current;
    const now = performance.now(), e = effects.current;
    e.sparks = e.sparks.filter(k => now - k.born < SPARK_MS);
    if (e.burst && now - e.burst.born > BURST_MS) e.burst = null;
    if (e.sparks.length || e.burst) dirty.current = true;
    return {
      sparks: e.sparks.slice(-48).map(k => ({ x: k.x, y: k.y, h: k.h, age: (now - k.born) / SPARK_MS })),
      burst: e.burst ? { x: e.burst.x, y: e.burst.y, k: (now - e.burst.born) / BURST_MS } : undefined,
    };
  };
  const boxes = useRef<{ seat: number; x0: number; y0: number; x1: number; y1: number }[]>([]);
  const glGaps = useRef<number[]>([]);
  useEffect(() => {
    if (sub !== "table") return;
    let raf = 0, lastSnakes = 0, snakesBusy = true, paintMs = 6, lastRaf = 0, frameEma = 16, backoff = 0, drewLast = false, slowChecks = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    // the snakes slither at about 30 fps (20 on slower phones); if painting them is slow on this device, less often, so
    // they never take more than about a quarter of the time and the rest of the page stays smooth
    // and if the page's own frame rate sags while they slither (the cost of turning the layer into pixels, which the
    // paint timer cannot see), back off further until it recovers
    const baseGap = lowPower() ? 66 : 33, snakeGap = () => Math.max(baseGap, paintMs * 4, backoff);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const sc = sceneRef.current, now = performance.now();
      const tick = lastRaf ? now - lastRaf : 16;
      if (lastRaf) frameEma = frameEma * .9 + Math.min(250, tick) * .1;
      lastRaf = now;
      // the 3D board's slow-device watchdog: it measures how long the frame after a draw took to come (the real cost of
      // drawing), not the time between draws, which the snakes' own redraw throttle sets on purpose
      const sc0 = sceneRef.current;
      // (it waits 3 s after the board first shows, so start-up work never counts, and needs two slow checks in a row)
      if (sc0 && drewLast && tick < 1500 && !document.hidden && now - glShownAt.current > 3000 && !(DEBUG && /[?&]keep3d\b/.test(location.search))) {
        glGaps.current.push(tick);
        if (glGaps.current.length >= 24) {
          const med = [...glGaps.current].sort((a, b) => a - b)[12]; glGaps.current = [];
          if (DEBUG) { const w = window as unknown as { __slGlMeds?: number[] }; w.__slGlMeds = [...(w.__slGlMeds ?? []), Math.round(med)]; }
          // a slow device loses its shadows, then a little resolution; the 3D board (and its 3D tokens) is never swapped for the flat one
          slowChecks = med > 42 ? slowChecks + 1 : 0;
          if (slowChecks >= 2) { if (sc0.degrade()) dirty.current = true; slowChecks = 0; }
        }
      }
      drewLast = false;
      if (frameEma > 26) backoff = Math.min(300, Math.max(baseGap, backoff) * 1.04 + 1); else if (frameEma < 19) backoff = Math.max(0, backoff * .97 - .5);
      // the snakes keep slithering while the page is visible (not with reduced motion); heads keep turning until done
      // low-power phones: the snakes hold still between swallows (their idle slither costs a full repaint every frame)
      const motion = !reduce.matches && !document.hidden && !lowPower(), swallowing = !!overlay.current.mouth || !!overlay.current.bulge;
      // during a swallow the snake redraws every frame (it is brief, and its head must turn and strike smoothly)
      const snakesDue = swallowing || snakesStale.current || ((motion || snakesBusy) && now - lastSnakes >= snakeGap());
      const tokens = () => { const t = tableRef.current; return t ? t.order.map(s => t.pos[s] ?? 0) : []; };
      if (sc) {
        const t = tableRef.current;
        const sceneChanged = dirty.current;                              // tokens or effects moved (not just the snakes' own redraw)
        if (snakesDue) dirty.current = true;
        if (!dirty.current) return;                                     // draw only when something changed (saves battery)
        dirty.current = false;
        if (!t) return;
        // the watchdog judges the 3D board by frames where the board itself changed; if the snakes' redraw is what costs
        // time, they simply redraw less often (the back-off above) rather than the 3D board being switched off
        drewLast = sceneChanged;
        const fx3 = liveEffects();
        const fT0 = performance.now();
        snakesBusy = sc.frame(pieces3D(t), { ...overlay.current, ...fx3, tokens: tokens(), motion }, snakesDue);
        if (DEBUG) { const w = window as unknown as { __slFrameMs?: number[] }; (w.__slFrameMs ??= []).push(Math.round((performance.now() - fT0) * 10) / 10); if (w.__slFrameMs.length > 400) w.__slFrameMs.shift(); }
        if (snakesDue) { lastSnakes = now; snakesStale.current = false; if (DEBUG) (window as unknown as { __slSnakeFrames?: number }).__slSnakeFrames = ((window as unknown as { __slSnakeFrames?: number }).__slSnakeFrames ?? 0) + 1; }
        return;
      }
      const v = geoRef.current, pc = piecesRef.current, fx = fxRef.current;
      if (!v || !pc || !fx || !pc.width) return;
      // the lighter board: the snake layer repaints on its own clock, the tokens only when something moved
      if (snakesDue && fx.width) {
        const art = snakeArt.current ?? (snakeArt.current = new SnakeArt(lowPower() ? 2 : 2.6));
        const f = fx.getContext("2d")!; f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, fx.width, fx.height);
        const fs = fx.width / W; f.setTransform(fs, 0, 0, fs, 0, 0);
        snakesBusy = art.paint(f, now, overlay.current, tokens(), motion); lastSnakes = now; snakesStale.current = false;
        paintMs = paintMs * .8 + (performance.now() - now) * .2;
        if (DEBUG) (window as unknown as { __slSnakePaintMs?: number }).__slSnakePaintMs = paintMs;
        if (DEBUG) (window as unknown as { __slSnakeFrames?: number }).__slSnakeFrames = ((window as unknown as { __slSnakeFrames?: number }).__slSnakeFrames ?? 0) + 1;
      }
      if (!dirty.current) return;
      dirty.current = false;
      const t = tableRef.current, pd = pc.width / v.sw;
      const g = pc.getContext("2d")!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, pc.width, pc.height); g.setTransform(pd, 0, 0, pd, 0, 0);
      if (!t) return;
      const turn = rollingRef.current ?? (t.phase === "playing" ? t.turn : -1), out: typeof boxes.current = [];
      const items = t.order.map(s => ({ s, p: disp.current[s] })).filter((i): i is { s: number; p: Disp } => !!i.p).sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x);
      for (const { s, p } of items) {
        const q = project(v, p.x, p.y), sc = p.s ?? 1;
        paintPiece(g, q.x, q.y, q.u, squash(v, p.x, p.y), COLORS[s], pieceImage(t.pieces[s], () => { dirty.current = true; }), s === turn, sc, p.h ?? 0, p.sway ?? 0);
        const h = PIECE_H * q.u * sc, w = h * (100 / 120), top = q.y - (p.h ?? 0) * q.u;
        if (sc > .05) out.push({ seat: s, x0: q.x - w * .34, x1: q.x + w * .34, y0: top - h * .84, y1: q.y });
      }
      boxes.current = out;
      // gold sparkles and the landing ring
      const fx2 = liveEffects();
      if (fx2.burst) { const q = project(v, fx2.burst.x, fx2.burst.y), k = fx2.burst.k, r = (12 + k * 30) * q.u; g.strokeStyle = `rgba(255,217,122,${((1 - k) * .9).toFixed(3)})`; g.lineWidth = 3 * q.u * (1 - k * .6); g.beginPath(); g.ellipse(q.x, q.y, r, r * squash(v, fx2.burst.x, fx2.burst.y), 0, 0, Math.PI * 2); g.stroke(); }
      for (const k of fx2.sparks) {
        const q = project(v, k.x, k.y), life = 1 - k.age, r = (3 + 4 * Math.sin(Math.min(1, k.age * 3) * Math.PI / 2)) * life * q.u, y = q.y - (k.h + 18 + k.age * 34) * q.u;
        const gr = g.createRadialGradient(q.x, y, 0, q.x, y, r * 2.2); gr.addColorStop(0, `rgba(255,255,235,${life})`); gr.addColorStop(.3, `rgba(255,222,130,${life * .9})`); gr.addColorStop(1, "rgba(255,190,60,0)");
        g.fillStyle = gr; g.fillRect(q.x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sub, !!table, glState]);
  useEffect(() => {
    if (!DEBUG) return;
    (window as unknown as { __slPerf?: () => unknown }).__slPerf = () => sceneRef.current?.perf();
    (window as unknown as { __slForce?: () => void }).__slForce = () => { dirty.current = true; };
    (window as unknown as { __slOverlay?: (o: typeof overlay.current) => void }).__slOverlay = (o) => { overlay.current = o; dirty.current = true; };
    (window as unknown as { __slPieces?: (ids: PieceId[]) => void }).__slPieces = (ids) => setLocalPieces(ids);
    /* a still of the ladder climb (token part-way up ladder a -> b, leaning and swaying, sparkles behind), for photos */
    (window as unknown as { __slClimbStill?: (a: number, b: number, k: number) => void }).__slClimbStill = (a, b, k) => {
      const t = tableRef.current; if (!t) return;
      const p1 = center(a), p2 = center(b), dir = Math.atan2(p2.y - p1.y, p2.x - p1.x), at = (f: number) => ({ x: p1.x + (p2.x - p1.x) * f, y: p1.y + (p2.y - p1.y) * f });
      disp.current[t.order[0]] = { ...at(k), h: 5, lean: .32, sway: .18, dir };
      frozenFx.current = { sparks: [.08, .16, .24, .32].flatMap((d, i) => [0, 1, 2].map(j => ({ ...at(Math.max(0, k - d)), x: at(Math.max(0, k - d)).x + (j - 1) * 9, h: 4 + j * 5, age: .15 + i * .2 }))), burst: { ...center(b), k: .35 } };
      dirty.current = true;
    };
    /* a still of the swallow (the snake on `head` facing `facingDeg` degrees, jaws `open` 0..1, a token at its mouth),
       for photos; any other overlay call (or __slOverlay({})) ends it */
    (window as unknown as { __slSwallowStill?: (head: number, facingDeg: number, open?: number) => void }).__slSwallowStill = (head, facingDeg, open = 1) => {
      const t = tableRef.current; if (!t) return;
      const facing = (facingDeg * Math.PI) / 180, hc = center(head);
      overlay.current = { mouth: { head, open, facing, lunge: .55, tongue: .75, still: true } };
      disp.current[t.order[0]] = { x: hc.x + Math.cos(facing) * S * .78, y: hc.y + Math.sin(facing) * S * .78, s: .8 };   // the token just in front of the open jaws
      dirty.current = true;
    };
    /* tests: the snake heads' angles, and moving the tokens in the practice game itself (one square per seat) */
    (window as unknown as { __slSnakes?: () => unknown }).__slSnakes = () => sceneRef.current?.snakeState() ?? snakeArt.current?.state() ?? null;
    (window as unknown as { __slSetPos?: (sq: number[]) => void }).__slSetPos = (sq) => {
      setLocal(g => (g ? { ...g, pos: Object.fromEntries(g.order.map((s, i) => [s, sq[i] ?? g.pos[s]])), last: null } : g));
      animatedN.current = null; window.setTimeout(settle, 30);
    };
    /* place the tokens on given squares (one per seat, 0 = waiting), as a test of where they stand */
    (window as unknown as { __slPlace?: (sq: number[]) => void }).__slPlace = (sq) => {
      const t = tableRef.current; if (!t) return;
      const fake = { ...t, pos: Object.fromEntries(t.order.map((s, i) => [s, sq[i] ?? 0])) };
      for (const s of t.order) disp.current[s] = restPoint(fake, s) ?? { ...OFF };
      dirty.current = true;
    };
  });
  /* Test hook (only with ?debug in the address): where tokens and square numbers are on screen, to check none is hidden. */
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __slDebug?: () => unknown };
    w.__slDebug = () => {
      const sc = sceneRef.current, st0 = stageRef.current;
      if (sc && st0 && (window as unknown as { __slPerfOnly?: boolean }).__slPerfOnly) return null;
      if (sc && st0) {
        const r = st0.getBoundingClientRect(), d = sc.debug(), off = <T extends { x0: number; x1: number; y0: number; y1: number }>(b: T) => ({ ...b, x0: b.x0 + r.left, x1: b.x1 + r.left, y0: b.y0 + r.top, y1: b.y1 + r.top });
        const pr = off(d.projRect);
        return { mode: "webgl", layout: layoutIssues(), A: d.elevation, numbers: d.numbers.map(off), tokens: d.tokens.map(off), topSquare: d.topSquare, bottomSquare: d.bottomSquare, fontTop: d.fontTop, fontBottom: d.fontBottom, projRect: pr, planeRect: pr, stage: { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom } };
      }
      const v = geoRef.current, st = stageRef.current; if (!v || !st) return null;
      const r = st.getBoundingClientRect(), m = document.createElement("canvas").getContext("2d")!; m.font = NUM_FONT;
      const numbers = Array.from({ length: 100 }, (_, i) => {
        const n = i + 1, a = numberAt(n), tw = m.measureText(String(n)).width;
        const c = [[a.x, a.y - 15], [a.x + tw, a.y - 15], [a.x, a.y + 1], [a.x + tw, a.y + 1]].map(([x, y]) => project(v, x, y));
        return { n, x0: r.left + Math.min(...c.map(p => p.x)), x1: r.left + Math.max(...c.map(p => p.x)), y0: r.top + Math.min(...c.map(p => p.y)), y1: r.top + Math.max(...c.map(p => p.y)) };
      });
      const sq = (n: number) => { const c = center(n), a = project(v, c.x - 30, c.y - 30), b = project(v, c.x + 30, c.y + 30); return { w: b.x - a.x, h: b.y - a.y }; };
      const plane = st.querySelector(".sl-plane")!.getBoundingClientRect(), corners = [[0, 0], [W, 0], [0, W], [W, W]].map(([x, y]) => project(v, x, y));
      return {
        A: v.A, B: v.B, numbers, tokens: boxes.current.map(b => ({ ...b, x0: b.x0 + r.left, x1: b.x1 + r.left, y0: b.y0 + r.top, y1: b.y1 + r.top })),
        topSquare: sq(95), bottomSquare: sq(5), fontTop: project(v, W / 2, 30).u * 21, fontBottom: project(v, W / 2, W - 30).u * 21,
        planeRect: { x0: plane.left, x1: plane.right, y0: plane.top, y1: plane.bottom },
        projRect: { x0: r.left + Math.min(...corners.map(p => p.x)), x1: r.left + Math.max(...corners.map(p => p.x)), y0: r.top + Math.min(...corners.map(p => p.y)), y1: r.top + Math.max(...corners.map(p => p.y)) },
        stage: { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom },
      };
    };
  });

  /** Moves a token along a path over `ms`, with an optional hop and a size change. */
  const follow = (seat: number, pts: Pt[], ms: number, hop = 0, s0 = 1, s1 = 1) => new Promise<void>(res => {
    const seg = [0];
    for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = seg[seg.length - 1] || 1, dur = Math.max(1, ms * pace), t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, d = e * total;
      let i = 1; while (i < seg.length - 1 && seg[i] < d) i++;
      const k = (d - seg[i - 1]) / ((seg[i] - seg[i - 1]) || 1);
      disp.current[seat] = { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k, h: Math.sin(t * Math.PI) * hop, s: s0 + (s1 - s0) * t };
      dirty.current = true;
      if (t < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  /** Runs `f(t)` for every frame over `ms` (t from 0 to 1). */
  const tween = (ms: number, f: (t: number) => void) => new Promise<void>(res => {
    const dur = Math.max(1, ms * pace), t0 = performance.now();
    const step = (now: number) => { const t = Math.min(1, (now - t0) / dur); f(t); dirty.current = true; if (t < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  });

  /** One step from square to square in the token's own gait (same time for every token). */
  const walk = (seat: number, from: Pt, to: Pt, ms: number, gait: Gait, n: number, extra?: (t: number, d: Disp) => void) => {
    const dir = Math.atan2(to.y - from.y, to.x - from.x);
    return tween(ms, t => {
      const p = stepPose(gait, t, n);
      const d: Disp = { x: from.x + (to.x - from.x) * p.k, y: from.y + (to.y - from.y) * p.k, h: p.h, s: p.s, sway: p.sway, lean: p.lean, dir };
      extra?.(t, d);
      disp.current[seat] = d;
    });
  };
  /** A snake whose head is on or right next to square n (not counting a snake the token is about to land on). */
  const snakeBeside = (n: number, landing: number) => {
    const c = center(n);
    for (const h of Object.keys(SNAKES).map(Number)) {
      if (h === landing) continue;
      const hc = center(h), d = Math.hypot(hc.x - c.x, hc.y - c.y);
      if (h === n || d <= S * 1.05) return h;
    }
    return null;
  };

  /* Rolls the player's own die, next to their name (the same throw as Ludo): it hops up spinning, the face flicking
     through numbers as it tumbles, then lands with a little squash on `value`. The value always comes from the game
     (engine or server); this only shows it. Same length as before, so online rooms stay in step. */
  const throwDie = (seat: number, value: number) => new Promise<void>((resolve) => {
    const el = dieEls.current[seat], face = el?.querySelector(".sl-face") as HTMLElement | null;
    const dur = reduced ? 250 : TIMING.die;
    sfx.dice(dur);
    if (!el || !face) { window.setTimeout(resolve, dur); return; }
    const size = el.clientWidth || 44, dir = Math.random() < .5 ? -1 : 1;
    const spins = (2 + Math.floor(Math.random() * 2)) * 360 * dir, endTilt = (Math.random() - .5) * 14, t0 = performance.now();
    let nextFlip = 0, shown = value;
    el.classList.add("rolling");
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur), rot = 1 - Math.pow(1 - t, 2.2);
      const bounce = Math.abs(Math.cos(t * Math.PI * 2.5)), h = reduced ? 0 : size * .7 * Math.pow(1 - t, 1.6) * bounce;
      const squash = h < size * .05 && t > .2 && t < .97 ? .9 : 1, grow = 1 + h / size * .3;
      face.style.transform = t < 1 ? `translateY(${-h}px) rotate(${spins * (1 - rot) + endTilt * rot}deg) scale(${grow}, ${grow * squash})` : `rotate(${endTilt}deg)`;
      if (t < .82 && now >= nextFlip) { let v = shown; while (v === shown) v = 1 + Math.floor(Math.random() * 6); shown = v; setPips(face, v); nextFlip = now + 45 + t * 140; }
      else if (t >= .82 && shown !== value) { shown = value; setPips(face, value); }
      if (t < 1) requestAnimationFrame(step);
      else { setPips(face, value); el.classList.remove("rolling"); try { navigator.vibrate?.(18); } catch { /* not supported */ } resolve(); }
    };
    requestAnimationFrame(step);
  });

  /* Plays one roll on the board. Its length matches the server's pause (TIMING in engine.ts). */
  const play = async (l: LastRoll) => {
    await throwDie(l.seat, l.value);
    if (l.value === 6 && l.outcome !== "three-sixes") sfx.six();
    setDieValue(l.value); setLastDie(d => ({ ...d, [l.seat]: l.value }));
    await wait(TIMING.settle);
    const seat = l.seat, here = () => disp.current[seat] ?? OFF;
    if (l.outcome === "enter") { sfx.hop(); await follow(seat, [OFF, spotOf(1)], TIMING.enter, 16); }
    // landing on a snake's head: the token stops at the edge of the square, on the side it came from, facing the snake
    const approach = (n: number) => { const c = center(n), p = center(Math.max(1, n - 1)), d = Math.hypot(p.x - c.x, p.y - c.y) || 1; return { x: c.x + ((p.x - c.x) / d) * S * .42, y: c.y + ((p.y - c.y) / d) * S * .42 }; };
    const piece = tableRef.current?.pieces[seat], gait = gaitOf(piece), voice = voiceOf(piece);
    if (l.outcome === "move") {
      let lunged = false;
      for (let n = l.from + 1; n <= l.landed; n++) {
        sfx.hop();
        const dest = n === l.landed && l.via === "snake" && n > 1 ? approach(n) : spotOf(n);
        /* passing a snake: it rears up, flicks its tongue and snaps at the token, which jumps away with a yelp
           (all inside the normal step time, so online rooms stay in step) */
        const h = !lunged && !reduced && n < l.landed ? snakeBeside(n, l.landed) : null;
        if (h !== null && (h === n || Math.random() < .7)) {
          lunged = true;
          const facing = SnakeArt.facingFrom(h, h === n ? Math.max(1, n - 1) : n), away = facing;
          sfx.hiss(0, .3, .12); sfx.snap(TIMING.step * pace * .55 / 1000); sfx.startle(voice, TIMING.step * pace * .5 / 1000);
          await walk(seat, here(), dest, TIMING.step, gait, n, (t, d) => {
            const open = t < .2 ? t / .2 * .7 : t < .55 ? .7 + (t - .2) / .35 * .3 : Math.max(0, 1 - (t - .55) / .45);
            const lunge = t < .3 ? 0 : t < .55 ? (t - .3) / .25 : Math.max(0, 1 - (t - .55) / .45);
            overlay.current.mouth = t < .98 ? { head: h, open, facing, lunge, tongue: t < .3 ? Math.abs(Math.sin(t / .3 * Math.PI * 2)) : 0 } : undefined;
            const jump = t > .45 && t < .9 ? Math.sin((t - .45) / .45 * Math.PI) : 0;          // the startled jump
            d.h = (d.h ?? 0) + jump * 14; d.sway = (d.sway ?? 0) + jump * .3 * (Math.cos(away) > 0 ? -1 : 1);
          });
          overlay.current = {};
        } else await walk(seat, here(), dest, TIMING.step, gait, n);
      }
    }
    if (l.via === "ladder") {
      /* The climb (same length as the server's pause): the token steps onto the foot of the ladder and leans in, then
         goes up rung by rung, hand over hand, swaying side to side with a little bounce on each rung and a trail of gold
         sparkles, and steps off onto the top square with a gold ring. */
      const rungs = rungsOf(l.landed, l.to), foot = center(l.landed), top = spotOf(l.to), topC = center(l.to);
      const dir = Math.atan2(topC.y - foot.y, topC.x - foot.x), from = here(), LEAN = .32;
      await tween(TIMING.ladderBase, t => { const e = t * t * (3 - 2 * t); disp.current[seat] = { x: from.x + (foot.x - from.x) * e, y: from.y + (foot.y - from.y) * e, h: Math.sin(t * Math.PI) * 4, s: 1 - .07 * Math.sin(t * Math.PI), lean: LEAN * e, dir }; });
      sfx.ladder(rungs, TIMING.rung * pace, 0);
      for (let i = 1; i <= rungs; i++) {
        const k0 = (i - 1) / rungs, k1 = i / rungs, last = i === rungs;
        const a = { x: foot.x + (topC.x - foot.x) * k0, y: foot.y + (topC.y - foot.y) * k0 }, b = last ? top : { x: foot.x + (topC.x - foot.x) * k1, y: foot.y + (topC.y - foot.y) * k1 };
        let sparked = false;
        await tween(TIMING.rung, t => {
          const p = rungPose(gait, t, i, last), e = p.k;
          disp.current[seat] = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, h: p.h, s: p.s, lean: last ? LEAN * (1 - e) : p.lean, sway: p.sway, dir };
          if (!sparked && t > .45) {
            sparked = true;
            const now = performance.now(), p = disp.current[seat]!;
            for (let j = 0; j < 3; j++) effects.current.sparks.push({ x: p.x + (Math.random() - .5) * 22, y: p.y + (Math.random() - .5) * 14, h: Math.random() * 14, born: now - j * 40 });
          }
        });
      }
      effects.current.burst = { x: top.x, y: top.y, born: performance.now() };
      sfx.cry(voice, "joy");
    }
    if (l.via === "snake") {
      // the snake opens its mouth and swallows the pawn, a bulge slides down its body, and the pawn pops out at the tail
      /* The strike, in the same time as before (TIMING.mouth, so online rooms stay in step): the head turns toward the
         side the token came from (within about 150 ms), the tongue flicks out twice, the jaws gape, the snake lunges and
         the token is drawn into its mouth, shrinking as the jaws close over it. Then a bulge in the player's colour
         travels down the body to the tail and the head eases back to its resting angle. */
      const head = l.landed, slide = snakeSlideMs(l.landed, l.to), color = COLORS[seat], at = center(head);
      const facing = SnakeArt.facingFrom(head, Math.max(1, head - 1)), mouthAt = { x: at.x + Math.cos(facing) * 14, y: at.y + Math.sin(facing) * 14 };
      sfx.snake(TIMING.mouth * pace, slide * pace, voice);
      const start = here();
      await tween(TIMING.mouth, t => {
        const u = Math.min(1, Math.max(0, (t - .08) / .34));
        const tongue = t < .42 ? Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u * .3) : 0;
        const open = t < .15 ? 0 : t < .5 ? (t - .15) / .35 : t < .78 ? 1 : 1 - ((t - .78) / .22) * .7;
        const lunge = t < .5 ? 0 : t < .68 ? (t - .5) / .18 : 1 - ((t - .68) / .32) * .8;
        overlay.current.mouth = { head, open, facing, lunge, tongue };
        const k = Math.max(0, (t - .62) / .38);
        disp.current[seat] = { x: start.x + (mouthAt.x - start.x) * k, y: start.y + (mouthAt.y - start.y) * k, s: 1 - k };
      });
      disp.current[seat] = { ...at, s: 0 };
      await tween(slide, t => {
        overlay.current.mouth = t < .2 ? { head, open: .3 * (1 - t / .2), facing, lunge: .2 * (1 - t / .2) } : undefined;
        overlay.current.bulge = { head, k: .03 + .97 * (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), color };
      });
      overlay.current = {};
      const end = spotOf(l.to);
      effects.current.burst = { x: end.x, y: end.y, born: performance.now() };
      await tween(TIMING.pop, t => { const s = t < .6 ? (t / .6) * 1.25 : 1.25 - ((t - .6) / .4) * .25; disp.current[seat] = { x: end.x, y: end.y, h: Math.sin(t * Math.PI) * 14, s }; });
    }
    if (l.outcome === "three-sixes") { sfx.oops(); await wait(150); await follow(seat, [here(), l.to === 0 ? OFF : spotOf(l.to)], TIMING.ret - 150); }
    if (l.win && l.rank) {
      const t = tableRef.current, who = t ? t.names[seat] : "";
      const big = l.rank === 1;
      settle();
      if (big) {
        /* the champion moment (same length as the server's pause): rays, the winner's token, a crown dropping onto it,
           fireworks in the players' colours and a joyful, soft tune */
        const id = Date.now();
        setChamp({ seat, id }); victory(soundOn());
        fireworks(TIMING.finish1 - 400, t ? t.order.map(s => COLORS[s]).concat("#ffe08a") : undefined);
        await wait(TIMING.finish1);
        setChamp(c => (c && c.id === id ? null : c));
      } else {
        celebrate(false); sfx.finish(l.rank);
        setBanner({ text: `${who === "You" ? "You finished" : who + " finished"} ${PLACE[l.rank - 1]}!`, big });
        await wait(TIMING.finishN);
        setBanner(null);
      }
    }
  };

  /* Each new roll (from this device's practice game or from the server) is animated once, in order. */
  useEffect(() => {
    if (!table || sub !== "table") return;
    const l = table.last;
    if (animatedN.current === null || !l || l.n < animatedN.current) {          // fresh table, resumed game, or new game
      animatedN.current = l?.n ?? 0; settle(); setBanner(null); setChamp(null);
      setLastDie(l ? { [l.seat]: l.value } : {});
      const enterHint = (online ? view?.quick : local?.quick) ? "Quick game: any roll enters the board." : "Roll a 6 to enter the board.";
      if (!l) setMsg(online ? `${table.names[table.turn]}${table.turn === table.you ? " go" : " goes"} first. ${enterHint}` : `You go first. ${enterHint}`);
      else setMsg(describe(l, table));
      return;
    }
    if (l.n === animatedN.current) { if (!animating) settle(); return; }
    animatedN.current = l.n;
    setAnimating(true); setRolling(l.seat); setMsg(l.seat === table.you ? "You are rolling the die…" : `${table.names[l.seat]} is rolling the die…`);
    chain.current = chain.current.then(() => play(l)).catch(() => undefined).then(() => {
      settle(); setAnimating(false); setRolling(null);
      const t = tableRef.current; if (t) setMsg(describe(l, t));
      if (!online && t) {
        const b = anyBot();
        if (l.seat === t.you && l.via === "snake") { if (b == null || !charSay(b, "youSnake")) { if (Math.random() < .5) botSay(300, [["p", 3], ["p", 6], ["e", 1], ["e", 10]]); } }
        else if (l.seat !== t.you && l.via) charSay(l.seat, l.via === "ladder" ? "ladder" : "snake");
        else if (l.seat === t.you && l.value === 6 && b != null) charSay(b, "youSix");
        else if (l.seat !== t.you && l.to >= 94 && !l.win) charSay(l.seat, "nearHome");
        if (l.win) { if (l.seat === t.you) { if (b != null) charSay(b, "youWin", 900, true); } else charSay(l.seat, "theyWin", 900, true); }
      }
    });
  }, [table, sub]);

  /* ---------- actions ---------- */
  const myTurn = !!table && table.phase === "playing" && table.turn === table.you && !animating && !glBusy && !(online && view?.moving) && (!table.last || table.last.n === animatedN.current);
  /* "Your turn": the three-note call when the turn comes back to you from another player (not after a six). */
  const turnIsMine = !!table && table.phase === "playing" && table.turn === table.you;
  const hadTurn = useRef(true), owedTurn = useRef(false);
  useEffect(() => { owedTurn.current = turnIsMine && (owedTurn.current || !hadTurn.current); hadTurn.current = turnIsMine; }, [turnIsMine]);
  /* …but only once the other player's roll and move have finished on screen */
  useEffect(() => { if (owedTurn.current && myTurn) { owedTurn.current = false; sfx.turn(); } });
  const doRoll = () => {
    if (!myTurn) return;
    unlock();
    if (online) { send({ t: "roll" }); return; }
    if (local?.mode === "power" && local.lucky?.[0]) { if (!luckyPick) setLuckyPick([rollDie(local.pos[0]), rollDie(local.pos[0])]); return; }
    setLocal(g => (g ? roll(g, 0, rollDie(g.pos[0])) : g));
  };
  const pickLucky = (v: number) => { setLuckyPick(null); setLocal(g => (g ? roll(g, 0, v) : g)); };
  const cardMsg = (s: number, card: Power, tg: number) => {
    const t = tableRef.current, who = t ? t.names[s] : "", you = s === 0;
    if (card === "swap") return `${you ? "You swap" : who + " swaps"} places with ${t?.names[tg] ?? "the player ahead"}!`;
    return you ? "Double is ready: your next roll moves twice as far." : `${who} played Double: the next roll moves twice as far.`;
  };
  const playMyCard = (card: Power) => {
    if (!local || !myTurn || !canPlay(local, 0, card)) return;
    const tg = swapTarget(local, 0);
    setLocal(playCard(local, 0, card)); setMsg(cardMsg(0, card, tg)); sfx.pop();
  };
  /* tap another player's token picture to react with a sticker: in a room everyone sees it; the computer answers */
  const sendReaction = (seat: number, sticker: string) => {
    setReactTo(null);
    if (online) { send({ t: "say", sticker }); return; }
    showBubble(0, "", sticker, 3000);
    charSay(seat, sticker === "clap" || sticker === "thumbsup" ? "youSix" : "youSnake", 1200, true);
  };
  /* 5-minute race: the clock ticks on screen; when time is up (after the move on screen ends) the furthest along wins */
  const raceLeft = local?.mode === "race" && local.raceEnds ? Math.max(0, local.raceEnds - Date.now()) : null;
  useEffect(() => {
    if (online || !local || local.mode !== "race" || local.phase !== "playing" || sub !== "table") return;
    const id = window.setInterval(() => {
      setTick(n => n + 1);
      if (Date.now() >= (local.raceEnds ?? 0) && !animating) { setLocal(g => (g ? endRace(g) : g)); setMsg("Time is up! The player furthest along wins."); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [online, local, animating, sub]);
  useEffect(() => {
    if (sub !== "table") return;
    const k = (e: KeyboardEvent) => { if ((e.code === "Space" || e.key === "Enter") && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); doRoll(); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });
  /* First game on this device: tips pointing at your dice and the board. */
  useEffect(() => {
    if (sub !== "table" || !myTurn || online) return;
    const id = window.setTimeout(() => void coach("snakes", [
      { title: "Your dice", text: `Your dice sits next to your name at the bottom, right under your thumb. Tap it to roll${local?.quick ? "." : ". In a Classic game you need a <b>6</b> to enter the board."}`, target: ".sl-pdie.ready" },
      { title: "Ladders and snakes", text: "Land at the foot of a ladder to climb it. Land on a snake's head and it swallows you down to its tail.", target: ".sl-stage", pad: 0 },
      { title: "Winning", text: "Land <b>exactly</b> on 100 to win. A 6 rolls again, but three 6s in a row cancel the turn.", target: ".sl-stage", pad: 0 },
    ]), 600);
    return () => window.clearTimeout(id);
  }, [sub, myTurn]);
  const secsLeft = online && view?.deadline != null && table?.turn === table?.you ? Math.max(0, Math.ceil((view.deadline - (Date.now() + skew.current)) / 1000)) : null;
  const showEnd = !!table && table.phase === "gameEnd" && !animating;
  /* Coins and XP: report each finished game once (src/lib/report.ts). */
  const reported = useRef(false);
  useEffect(() => {
    if (!table || table.phase !== "gameEnd") { reported.current = false; return; }
    if (!showEnd || reported.current) return;
    reported.current = true;
    reportGame("snakes", table.finished[0] === table.you ? "win" : "lose", { online, place: table.finished.indexOf(table.you) + 1, players: table.finished.length });
  }, [showEnd, table?.phase]);
  const chooseModel = (m: ModelId) => { if (modelLocked(m)) { setAskModel(m); return; } setAskModel(null); setModel(m); keep(MODEL_KEY, m); };
  const chooseTheme = (t: ThemeId) => { if (themeLocked(t)) { setAskTheme(t); return; } setAskTheme(null); setTheme(t); keep(THEME_KEY, t); };
  const chooseTable = (t: TableId) => { setTableColour(t); keep(TABLE_KEY, t); };
  const chooseDice = (d: DiceId) => { setDice(d); keep(DICE_KEY, d); };
  const chooseView = (v: "3d" | "flat") => { setView3d(v); keep(VIEW_KEY, v); if (v === "3d") setGlState(s => (s === "off" ? "idle" : s)); };
  useEffect(() => {
    if (panel === "none") return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel("none"); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [panel]);

  /* ---------- screens ---------- */
  const pending: SLSave | null = local && local.phase !== "gameEnd" ? { game: local, names: localNames, pieces: localPieces } : saved;
  /* the board and dice choices: shown in the in-game Settings sheet and in the lobby's Look sheet */
  const boardOpts = <>
          <div className="sl-opts models">{MODEL_IDS.map(m => <button key={m} className={`${m === model ? "on" : ""}${modelLocked(m) ? " locked" : ""}`} aria-pressed={m === model} onClick={() => chooseModel(m)}><i className={`sl-model m-${m}`} aria-hidden="true" /><span><b>{MODELS[m].name}</b><small>{modelLocked(m) ? `🔒 ${(SHOP.find(x => x.id === `snakes-${m}`)?.price ?? 0).toLocaleString("en-IN")} coins` : MODELS[m].blurb}</small></span></button>)}</div>
          {askModel && (() => {
            const price = SHOP.find(x => x.id === `snakes-${askModel}`)?.price ?? 0, need = price - wallet.coins;
            return <div className="sl-buy" role="group" aria-label="Unlock board">
              <p>Unlock <b>{MODELS[askModel].name}</b> for <b className="sl-coinamt"><Coin size={18} />{price.toLocaleString("en-IN")}</b>?<br /><small>You have <span className="sl-coinamt"><Coin size={15} />{wallet.coins.toLocaleString("en-IN")}</span>{need > 0 ? `: ${need.toLocaleString("en-IN")} more to go. Coins come from games, missions and the daily gift.` : "."}</small></p>
              <span>{need <= 0 && <button className="sl-buy-yes" onClick={() => { if (unlockLook(`snakes-${askModel}`)) { const m = askModel; setAskModel(null); setModel(m); keep(MODEL_KEY, m); } }}>Unlock</button>}
                <button className="sl-buy-no" onClick={() => setAskModel(null)}>{need > 0 ? "OK" : "Not now"}</button></span>
            </div>;
          })()}
          <small className="sl-sub">Colour</small>
          <div className="sl-opts themes">{THEME_IDS.map(t => { const [a, b, c] = THEMES[t].swatch, fest = SHOP.some(x => x.id === `snakes-${t}`); return <button key={t} className={`${t === theme ? "on" : ""}${themeLocked(t) ? " locked" : ""}`} aria-pressed={t === theme} onClick={() => chooseTheme(t)}><i className="sl-swatch" style={{ background: fest ? `conic-gradient(${a} 0 25%,${c} 0 50%,${b} 0 75%,${c} 0)` : `conic-gradient(${a} 0 25%,${b} 0 50%,${a} 0 75%,${b} 0)` }} />{THEMES[t].name}{themeLocked(t) && <small className="sl-price"><Coin size={12} />{(SHOP.find(x => x.id === `snakes-${t}`)?.price ?? 0).toLocaleString("en-IN")}</small>}</button>; })}</div>
          {askTheme && (() => {
            const price = SHOP.find(x => x.id === `snakes-${askTheme}`)?.price ?? 0, need = price - wallet.coins;
            return <div className="sl-buy" role="group" aria-label="Unlock board colour">
              <p>Unlock the <b>{THEMES[askTheme].name}</b> festival board for <b className="sl-coinamt"><Coin size={18} />{price.toLocaleString("en-IN")}</b>?<br /><small>You have <span className="sl-coinamt"><Coin size={15} />{wallet.coins.toLocaleString("en-IN")}</span>{need > 0 ? `: ${need.toLocaleString("en-IN")} more to go. Coins come from games, missions and the daily gift.` : "."}</small></p>
              <span>{need <= 0 && <button className="sl-buy-yes" onClick={() => { if (unlockLook(`snakes-${askTheme}`)) { const t = askTheme; setAskTheme(null); setTheme(t); keep(THEME_KEY, t); } }}>Unlock</button>}
                <button className="sl-buy-no" onClick={() => setAskTheme(null)}>{need > 0 ? "OK" : "Not now"}</button></span>
            </div>;
          })()}
  </>;
  const diceOpts = <div className="sl-opts dice">{DICE.map(d => <button key={d.id} className={d.id === dice ? "on" : ""} aria-pressed={d.id === dice} onClick={() => chooseDice(d.id)}><span className={`sl-mini d-${d.id}`}><span className="sl-face"><Face v={5} /></span></span>{d.name}</button>)}</div>;
  const lookItems = {
    items: [
      { key: "board", label: "Board", value: `${MODELS[model].name} · ${THEMES[theme].name}`, thumb: <i className={`sl-model sl-look-model m-${model}`} /> },
      { key: "dice", label: "Dice", value: DICE.find(d => d.id === dice)?.name ?? "", thumb: <span className={`sl-mini sl-look-die d-${dice}`}><span className="sl-face"><Face v={5} /></span></span> },
      { key: "view", label: "View", value: view3d === "3d" ? "3D" : "Flat 2D", thumb: <span className="sl-look-view">{view3d === "3d" ? "3D" : "2D"}</span> },
    ],
    dark: true,
    content: (key: string) => <div className="sl-look-in">{key === "board" ? boardOpts : key === "dice" ? diceOpts
      : <><div className="sl-row"><span>Board view</span><div className="sl-seg">{(["flat", "3d"] as const).map(v => <button key={v} className={v === view3d ? "on" : ""} aria-pressed={v === view3d} disabled={v === "3d" && !can3d} onClick={() => chooseView(v)}>{v === "3d" ? "3D" : "2D"}</button>)}</div></div>
        <p className="sl-hint">{can3d ? "2D is the smoothest on every phone. 3D looks best on newer phones." : "This phone can't show the 3D board, so it uses 2D."}</p></>}</div>,
  };
  const startScreen = <PlayStart className="sl-mode" game="Snakes & Ladders" tagline="Climb the ladders, dodge the snakes, first to 100 wins."
    art={<SnakesArt />} meta="2–4 players"
    variant={{ label: "Game", value: mode !== "classic" ? mode : quick ? "quick" : "classic", options: [{ id: "classic", name: "Classic", sub: "6 to start" }, { id: "quick", name: "Quick", sub: "any roll" }, { id: "power", name: "Power", sub: "cards" }, { id: "race", name: "Race", sub: "5 minutes" }],
      onChange: v => { const m = v === "power" || v === "race" ? v : "classic"; setModeState(m); keep(MODE_KEY, m); if (m === "classic") setQuick(v === "quick"); } }}
    look={isAppView() ? lookItems : undefined}
    onBack={onHome}
    vsComputer={{ count: bots, options: [1, 2, 3], onCount: setBots, onPlay: choosePracticeTokens, playLabel: "Choose tokens →" }}
    friends={{ onCreate: createRoom, onQuick: quickMatch, code: roomCode, onCode: setRoomCode, pass: roomPass, onPass: setRoomPass, onJoin: joinRoom, busy: net === "connecting" }}
    msg={roomMsg}
    extra={view ? <div className="rs-panel"><h2>Your room</h2><p className="rs-note">You are in room {view.code}.</p><button className="gold-button rs-wide" onClick={() => setSub("room")}>Return to the room →</button></div>
      : pending ? <div className="rs-panel sl-continue"><h2>Continue your game</h2>
        <p className="rs-note">You vs {pending.names.length - 1} computer player{pending.names.length > 2 ? "s" : ""}. Saved on this phone.</p>
        <button className="gold-button rs-wide" onClick={() => resumePractice(pending)}>Continue →</button></div> : undefined}
    after={isAppView() ? undefined : <div className="rs-panel"><RuleChoice quick={quick} onQuick={setQuick} /></div>}
    rules={<ul><li>Classic: roll a 6 to enter the board. Quick game: any roll enters.</li><li>A 6 rolls again.</li><li>Three 6s in a row cancel the turn.</li><li>Land exactly on 100. Play goes on for 1st, 2nd and 3rd.</li></ul>} />;
  if (sub === "lobby" || (sub === "room" && !view)) return <>{guestSheet}{startScreen}</>;

  if (sub === "tokens" && isAppView()) return <section className="al-page sl-mode sl-tokens-app">
    <div className="al-scroll">
      <GameBar game="Snakes & Ladders" where="Choose your tokens" onBack={() => setSub("lobby")} backLabel="Back to the lobby" dark className="sl-head sl-tok-bar" />
      <div className="sl-tok-body">
        <TokenPicker players={localNames.map((n, i) => ({ key: i, name: label(n), piece: localPieces[i], color: COLORS[i], editable: true }))}
          active={picking} onActive={setPicking} onPick={pickLocal} note="Tap a player, then a token. Each player's token is different." />
      </div>
    </div>
    <div className="al-foot"><button type="button" className="al-play" onClick={startPractice}><span aria-hidden="true">▶</span>START · VS {localNames.length - 1}</button></div>
  </section>;
  if (sub === "tokens") return <section className="mode-page sl-mode sl-tokens-page">
    <ClubBar game="Snakes & Ladders" onBack={() => setSub("lobby")} />
    <div className="eyebrow">AMBARO · SNAKES &amp; LADDERS</div>
    <h1>Choose your tokens</h1>
    <TokenPicker players={localNames.map((n, i) => ({ key: i, name: label(n), piece: localPieces[i], color: COLORS[i], editable: true }))}
      active={picking} onActive={setPicking} onPick={pickLocal} note="Tap a player, then a token. Mix any collections; each player's token is different." />
    <div className="sl-tokens-go"><button className="gold-button" onClick={startPractice}>Start Game</button></div>
  </section>;

  if (sub === "room" && view) {
    const inLobby = view.phase === "lobby", seatsWith = view.seats.filter(Boolean) as NonNullable<SeatInfo>[];
    return <WaitingRoom className="sl-mode" game="Snakes & Ladders" onBack={() => setSub("lobby")}
      code={view.code} passcode={view.passcode}
      invite={inviteText("Snakes & Ladders", "snakes", view.code, view.passcode)}
      seats={view.seats} you={view.you} hostSeat={view.hostSeat} isHost={view.host} colors={COLORS}
      avatar={s => <img src={pieceUrl(seatsWith.find(p => p.seat === s.seat)?.piece ?? DEFAULT_PIECES[s.seat])} alt="" />}
      onAddBot={() => send({ t: "addBot" })} onRemoveBot={() => send({ t: "removeBot" })} onStart={() => send({ t: "start" })}
      blocked={!inLobby ? <button className="gold-button rs-wide" onClick={() => setSub("table")}>Return to the board →</button>
        : view.board !== BOARD_VERSION ? <p className="room-note sl-warn" role="alert">This room server still runs the previous board layout, so online games are paused until it is updated. You vs Comp games use the new board now.</p> : undefined}
      msg={roomMsg} onMsg={setRoomMsg} onLeave={() => { setQmUntil(0); leaveRoom(); }} quickUntil={inLobby && qmUntil ? qmUntil : undefined}
      note={inLobby ? "Up to four players. The host can fill empty seats with computer players." : "If you leave, the server rolls for you. You can rejoin from this device with the same code and passcode."}>
      {inLobby && <div className="rs-panel sl-rule-room">
        {view.host ? <RuleChoice quick={!!view.quick} onQuick={on => { setQuick(on); send({ t: "rule", quick: on }); }} />
          : <p className="rs-note"><b>{view.quick ? "Quick game" : "Classic game"}</b> — {view.quick ? "any roll enters the board." : "a 6 is needed to enter the board."} The host chooses.</p>}
      </div>}
      {inLobby ? <TokenPicker
        players={seatsWith.map(p => ({ key: p.seat, name: p.seat === view.you ? label("You") : p.name + (!p.connected ? " · offline" : ""), piece: p.piece ?? DEFAULT_PIECES[p.seat], color: COLORS[p.seat], editable: p.seat === view.you }))}
        active={view.you} onActive={() => undefined} onPick={(_, id) => { keep(PIECE_KEY, id); send({ t: "piece", id }); }}
        note="Pick your token — each player's is different." /> : undefined}
    </WaitingRoom>;
  }

  /* table */
  if (!table) return <section className="mode-page sl-mode"><button className="back-link" onClick={() => setSub("lobby")}>← Back</button><p className="room-note">Loading the board…</p></section>;
  const rankOf = (s: number) => { const i = table.finished.indexOf(s); return i < 0 ? 0 : i + 1; };
  const playing = table.phase === "playing";
  const playerCard = (s: number) => {
    const r = rankOf(s), b = bubbles[s], now = rolling !== null ? rolling === s : playing && table.turn === s;
    return <li key={s} className={(now ? "turn " : "") + (r ? "done" : "")} aria-current={now ? "true" : undefined}>
      <span className={`sl-avatar${s !== table.you && mine ? " sl-av-tap" : ""}`} style={{ borderColor: COLORS[s] }} {...(online && s === table.you ? { "data-rcc-quick": "", title: "Hold for quick stickers" } : {})}
        {...(s !== table.you && mine ? { role: "button", tabIndex: 0, "aria-label": `React to ${table.names[s]}`, onClick: () => setReactTo(r => (r === s ? null : s)), onKeyDown: (e: import("react").KeyboardEvent) => { if (e.key === "Enter") setReactTo(r => (r === s ? null : s)); } } : {})}><img src={pieceUrl(table.pieces[s])} alt={pieceById(table.pieces[s]).name} />
        {/* the player's own avatar, small on the token portrait (rooms: their choice; computers: an animal) */}
        <span className="sl-avbadge"><Avatar id={(online && view ? view.seats[s]?.av : null) || (s === table.you ? myAv : characterAvatar(table.names[s]) ?? `a${(s % 5) + 1}`)} size={20} name={table.names[s]} /></span></span>
      <span className="sl-info">
        <span className="sl-name">{label(table.names[s])}{s !== table.you && isReconnecting(table.names[s]) ? <em> · reconnecting</em> : table.away[s] && <em> · away</em>}</span>
        <span className="sl-sq">{local?.mode === "power" && !online && <span className="sl-hand" title="Power cards">{(local.cards?.[s] ?? []).length}<i aria-hidden="true" />{local.armed?.[s] && <em>×2</em>}</span>}<i className="sl-dot" style={{ background: COLORS[s] }} />{r ? <>{MEDAL[r - 1] && <AmbaroIcon name={MEDAL[r - 1]} size={16} />} {PLACE[r - 1]}</> : table.pos[s] ? table.pos[s] : "Start"}</span>
      </span>
      {now && <span className="sl-turn-tag">{s === table.you ? "Your turn" : "Turn"}</span>}
      {/* each player's die: yours glows on your turn and is the roll button (or press Space / Enter) */}
      <button type="button" ref={el => { dieEls.current[s] = el; }} className={`sl-pdie d-${dice}${myTurn && s === table.you ? " ready" : ""}${now ? " live" : ""}${lastDie[s] ? "" : " unrolled"}`}
        disabled={!(myTurn && s === table.you)} onClick={doRoll}
        aria-label={myTurn && s === table.you ? (table.streak > 0 ? "Roll the dice again" : "Roll the dice") : `${table.names[s]}'s dice${lastDie[s] ? `, showing ${lastDie[s]}` : ""}`}>
        <span className="sl-face flat"><Face v={lastDie[s] ?? 1} /></span>
      </button>
      {reactTo === s && <span className="sl-react" role="menu" aria-label={`React to ${table.names[s]}`}>{REACTIONS.map(r => <button key={r} type="button" role="menuitem" onClick={() => sendReaction(s, r)}><img src={`/stickers/${r}.webp`} alt={r} width={40} height={40} /></button>)}</span>}
      {b && <span key={b.id} className={`sl-bubble ${b.sticker ? "stk" : [...b.text].length <= 2 ? "emoji" : ""}`} role="status">{b.sticker ? <img src={`/stickers/${b.sticker}.webp`} alt={`${label(table.names[s])} sent a sticker`} width={72} height={72} /> : b.text}</span>}
    </li>;
  };
  const mine = table.order.includes(table.you), others = mine ? table.order.filter(s => s !== table.you) : table.order;
  const where = online && view ? `Room ${view.code}` : "You vs Comp";
  return <section className={`sl-screen table-${tableColour} ${view3d === "flat" ? "flat" : ""}`}>
    <GameBar game="Snakes & Ladders" chip={online && view ? <RoomChip code={view.code} pass={view.passcode} game="Snakes & Ladders" invite={inviteText("Snakes & Ladders", "snakes", view.code, view.passcode)} /> : undefined} where="vs Computer"
      onBack={() => setSub(online ? "room" : "lobby")} backLabel={online ? "Back to the room" : "Back to the lobby"} dark className="sl-head">
      <IconButton label={sound ? "Turn sound off" : "Turn sound on"} pressed={sound} onClick={toggleSound}><SoundIcon on={sound} /></IconButton>
      <MoreMenu items={[
        { label: "Board, dice & speed", icon: <GearIcon />, onClick: () => setPanel("settings") },
        { label: "How to play", icon: <InfoIcon />, onClick: () => setPanel("rules") },
        online ? { label: "Leave room", onClick: leaveRoom, danger: true } : { label: "Back to the lobby", onClick: () => setSub("lobby") },
      ]} />
    </GameBar>

    <aside className="sl-left" aria-label="Players">
      <div className="sl-side-title"><b>Players ({table.order.length})</b><small>{where}</small></div>
      {/* everyone else across the top (or down the side); your own card and dice sit at the bottom, under your thumb */}
      <ul className={`sl-players opp-${others.length}`}>
        {others.map(playerCard)}
      </ul>
    </aside>

    <div className="sl-stage" ref={stageRef} role="img" aria-label={`Snakes and ladders board. ${table.order.map(s => `${table.names[s]} on ${table.pos[s] || "start"}`).join(", ")}.`}>
      {useGL ? <>
        <canvas key="gl" className={`sl-gl ${glState === "ready" ? "on" : ""}`} ref={glRef} />
        {glState !== "ready" && <p className="sl-gl-wait">Setting up the 3D board…</p>}
      </> : <>
        <canvas key="base" className="sl-base" ref={baseRef} style={geo ? { width: geo.sw + "px", height: geo.sh + "px" } : undefined} />
        <div className="sl-plane" style={geo ? planeStyle(geo) : { visibility: "hidden" }}><canvas className="sl-board" ref={boardRef} /></div>
        <div className="sl-plane snakes" style={geo ? planeStyle(geo) : { visibility: "hidden" }}><canvas ref={fxRef} /></div>
        <div className="sl-plane nums" style={geo ? planeStyle(geo) : { visibility: "hidden" }}><canvas ref={numRef} /></div>
        {local?.mode === "power" && !online && <div className="sl-plane marks" style={geo ? planeStyle(geo) : { visibility: "hidden" }} aria-hidden="true">
          {[...CARD_SQUARES].map(n => <i key={"c" + n} className="sl-mark card" style={{ left: `${(center(n).x + S * .24) / W * 100}%`, top: `${(center(n).y + S * .22) / W * 100}%` }} />)}
          {[...LUCKY_SQUARES].map(n => <i key={"l" + n} className="sl-mark lucky" style={{ left: `${(center(n).x + S * .24) / W * 100}%`, top: `${(center(n).y + S * .22) / W * 100}%` }} />)}
        </div>}
        <canvas className="sl-pieces" ref={piecesRef} style={geo ? { width: geo.sw + "px", height: geo.sh + "px" } : undefined} />
      </>}
      {banner && <div className={`sl-banner ${banner.big ? "big" : ""}`} role="status">{banner.text}</div>}
      {showEnd && <div className="sl-win">
        {table.finished[0] != null && <div className="sl-win-hero" aria-hidden="true"><span className="sl-win-rays" /><img src={pieceUrl(table.pieces[table.finished[0]])} alt="" /><Crown /></div>}
        <span className="eyebrow">FINAL STANDINGS</span>
        <ol className="sl-standings">{table.finished.map((s, i) => <li key={s} className={i === 0 ? "first" : ""}><span className="medal">{MEDAL[i] ? <AmbaroIcon name={MEDAL[i]} size={26} /> : i + 1}</span><span className="sl-avatar" style={{ borderColor: COLORS[s] }}><img src={pieceUrl(table.pieces[s])} alt="" /></span><b>{label(table.names[s])}</b><span>{PLACE[i]}</span></li>)}</ol>
        <div className="sl-win-actions">
          {online ? (view?.host ? <button className="gold-button" onClick={() => send({ t: "again" })}>Rematch</button> : <p className="sl-small">Waiting for the host to start a new game.</p>)
            : <button className="gold-button" onClick={startPractice}>Rematch</button>}
          <button className="ghost-button" onClick={() => (online ? leaveRoom() : setSub("lobby"))}>{online ? "Leave room" : "Back to lobby"}</button>
        </div>
      </div>}
    </div>

    <aside className="sl-right" aria-label="Your dice and actions" key={inRoom ? "room" : "cpu"} ref={chat.dock}>
      {mine && <ul className="sl-players sl-me">{playerCard(table.you)}</ul>}
      {myTurn && secsLeft !== null && <span className="timer-chip"><TurnTimer secs={secsLeft} onDark mine /></span>}
      {((raceLeft !== null && playing) || (local?.mode === "power" && !online && playing) || luckyPick) && <div className="sl-extras">
{raceLeft !== null && playing && <span className={`sl-race${raceLeft < 30000 ? " low" : ""}`} role="timer" aria-label="Time left in the race"><b>{Math.floor(raceLeft / 60000)}:{String(Math.floor(raceLeft / 1000) % 60).padStart(2, "0")}</b> left · furthest along wins</span>}
      {local?.mode === "power" && !online && playing && <div className="sl-power" role="group" aria-label="Your power cards">
        {(local.cards?.[0] ?? []).map((c, i) => <button key={c + i} type="button" className={`sl-pcard c-${c}`} disabled={c === "shield" || !(myTurn && canPlay(local, 0, c))} onClick={() => playMyCard(c)}>
          <i aria-hidden="true" /><b>{POWER_INFO[c].name}</b><small>{c === "shield" ? "Works by itself" : c === "double" ? "Next roll ×2" : "Trade with the one ahead"}</small></button>)}
        {local.armed?.[0] && <span className="sl-armed">Double ready</span>}
        {!(local.cards?.[0] ?? []).length && !local.armed?.[0] && <small className="sl-nocards">No cards. Land on a gold card square to get one.</small>}
      </div>}
      {luckyPick && <div className="sl-lucky" role="dialog" aria-label="Lucky square: pick a die">
        <b>Lucky square! Pick one</b>
        <span>{luckyPick.map((v, i) => <button key={i} type="button" className={`sl-mini d-${dice}`} onClick={() => pickLucky(v)} aria-label={`Use ${v}${local ? `, to square ${landingOf(local, 0, v)}` : ""}`}><span className="sl-face"><Face v={v} /></span><small>→ {local ? landingOf(local, 0, v) || "Start" : ""}</small></button>)}</span>
      </div>}
      </div>}
      <div className={`sl-last${!animating && table.last?.via ? " via-" + table.last.via : ""}${animating ? " rolling" : ""}`}>
        <b className="sl-last-title">{table.last ? "Last turn" : "Ready"}</b>
        {(table.last || animating) && <div className="sl-last-roll"><span className={`sl-mini d-${dice}`}><span className="sl-face"><Face v={dieValue} /></span></span><strong>{animating ? "…" : dieValue}</strong></div>}
        {!animating && (table.last?.via === "ladder" || table.last?.via === "snake") && <span className="sl-last-tag">{table.last.via === "ladder" ? "Ladder" : "Snake"}</span>}
        <p className="sl-msg" aria-live="polite">{(rolling ?? table.last?.seat) != null && <i className="sl-dot" style={{ background: COLORS[(rolling ?? table.last?.seat) as number] }} />}{msg}{table.streak > 0 && playing && !animating ? ` · Sixes this turn: ${table.streak} of 3` : ""}</p>
      </div>
      <span className="sl-sr" aria-live="polite">{animating ? "" : `Die shows ${dieValue}`}</span>
    </aside>

    {champ && <div key={champ.id} className="sl-champ" role="status" aria-live="assertive">
      <div className="sl-champ-rays" aria-hidden="true" />
      <div className="sl-champ-hero">
        <div className="sl-champ-token" style={{ "--c": COLORS[champ.seat] } as import("react").CSSProperties}><img src={pieceUrl(table.pieces[champ.seat])} alt="" /></div>
        <Crown />
      </div>
      <p className="sl-champ-kicker">{champ.seat === table.you ? "VICTORY" : "WINNER"}</p>
      <h2 className="sl-champ-title">{champ.seat === table.you ? "You reached 100!" : `${label(table.names[champ.seat])} reached 100!`}</h2>
      <p className="sl-champ-sub">First to finish{table.order.length > 2 ? " · the game goes on for 2nd and 3rd" : ""}</p>
    </div>}
    {panel !== "none" && <div className="sl-backdrop" onClick={() => setPanel("none")} />}
    {panel === "settings" && <div className="sl-sheet sl-set" role="dialog" aria-label="Settings">
      <b>Settings</b>
      <div className="sl-row"><span>Board view</span><div className="sl-seg">{(["flat", "3d"] as const).map(v => <button key={v} className={v === view3d ? "on" : ""} aria-pressed={v === view3d} disabled={v === "3d" && !can3d} onClick={() => chooseView(v)}>{v === "3d" ? "3D" : "2D"}</button>)}</div></div>
      {view3d === "3d" && <p className="sl-hint">3D looks best on newer phones. 2D is the smoothest.</p>}
      {/* one line per setting, showing the current choice; tap to open it (one open at a time) */}
      <div className={`sl-acc${openSet === "board" ? " open" : ""}`}>
        <button className="sl-acc-h" aria-expanded={openSet === "board"} onClick={() => setOpenSet(openSet === "board" ? null : "board")}><i className={`sl-model m-${model}`} aria-hidden="true" /><span><b>Board</b><small>{MODELS[model].name} · {THEMES[theme].name}</small></span><em aria-hidden="true">›</em></button>
        {openSet === "board" && <div className="sl-acc-in">
          {boardOpts}
        </div>}
      </div>
      <div className={`sl-acc${openSet === "table" ? " open" : ""}`}>
        <button className="sl-acc-h" aria-expanded={openSet === "table"} onClick={() => setOpenSet(openSet === "table" ? null : "table")}><i className="sl-swatch" style={{ background: TABLES.find(t => t.id === tableColour)?.swatch }} aria-hidden="true" /><span><b>Table</b><small>{TABLES.find(t => t.id === tableColour)?.name}</small></span><em aria-hidden="true">›</em></button>
        {openSet === "table" && <div className="sl-acc-in"><div className="sl-opts">{TABLES.map(t => <button key={t.id} className={t.id === tableColour ? "on" : ""} aria-pressed={t.id === tableColour} onClick={() => chooseTable(t.id)}><i className="sl-swatch" style={{ background: t.swatch, boxShadow: "inset 0 0 0 2px #c99a3e" }} />{t.name}</button>)}</div></div>}
      </div>
      <div className={`sl-acc${openSet === "dice" ? " open" : ""}`}>
        <button className="sl-acc-h" aria-expanded={openSet === "dice"} onClick={() => setOpenSet(openSet === "dice" ? null : "dice")}><span className={`sl-mini d-${dice}`} aria-hidden="true"><span className="sl-face"><Face v={5} /></span></span><span><b>Dice</b><small>{DICE.find(d => d.id === dice)?.name}</small></span><em aria-hidden="true">›</em></button>
        {openSet === "dice" && <div className="sl-acc-in">{diceOpts}</div>}
      </div>
      <div className="sl-row"><span>Speed</span><div className="sl-seg">{([false, true] as const).map(f => <button key={String(f)} className={f === fast ? "on" : ""} aria-pressed={f === fast} onClick={() => { setSpeed(f); setFast(f); }}>{f ? "Fast" : "Normal"}</button>)}</div></div>
      <div className="sl-row"><span>Animations</span><div className="sl-seg">{([false, true] as const).map(v => <button key={String(v)} className={v === lessMotion ? "on" : ""} aria-pressed={v === lessMotion} onClick={() => { setReduced(v); setLessMotion(v); }}>{v ? "Less" : "Full"}</button>)}</div></div>
      <div className="sl-sheet-row"><button className="ghost-button" onClick={() => setPanel("rules")}>Rules</button><button className="gold-button" onClick={() => setPanel("none")}>Done</button></div>
    </div>}
    {panel === "rules" && <div className="sl-sheet sl-rules" role="dialog" aria-label="Rules">
      <b>House rules</b>
      <ul><li>Roll a <b>6</b> to enter the board on square 1.</li><li>A <b>6</b> gives you another roll.</li><li><b>Three 6s in a row</b> cancel that whole turn — your token goes back to where the turn began.</li><li>Ladders lift you up; snakes swallow you and bring you down to their tail.</li><li>Land <b>exactly</b> on 100. A roll that goes past 100 doesn't move.</li><li>The game goes on after someone finishes: <b>1st, 2nd, 3rd</b>, until one player is left.</li>{online && <li>You have 15 seconds to roll, then the game rolls for you.</li>}
        {local?.mode === "power" && !online && <><li><b>Power game:</b> any roll enters the board. Everyone starts with one card; land on a <b>gold card square</b> to get another (you can hold 2).</li><li><b>Double</b>: your next roll moves twice as far. <b>Swap</b>: trade places with the player just ahead. <b>Shield</b>: saves you from the next snake by itself.</li><li>Land on a <b>lucky square</b> (green clover) and your next roll is two dice: you pick one.</li></>}
        {local?.mode === "race" && !online && <li><b>5-minute race:</b> any roll enters the board. When time is up, the player furthest along wins (anyone who reached 100 keeps their place).</li>}</ul>
      <button className="gold-button" onClick={() => setPanel("none")}>Close</button>
    </div>}
  </section>;
}
