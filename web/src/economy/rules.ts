/* Royal Club coins, XP and daily rewards: the rules, as pure functions over one Wallet object.
   Coins are virtual and earn-only: they come from playing, the daily calendar, the free chest and missions, and are
   spent only on looks (background colours now; boards, dice and frames later). They can't be bought, cashed out
   or used as a stake in any game. Store and sync: ./wallet.ts. Dates use the phone's local calendar day. */

export const WALLET_VERSION = 1;

export interface DayLog {
  day: string;                          // YYYY-MM-DD
  played: Record<string, number>;       // games finished today, by game
  wins: Record<string, number>;
  total: number;
  totalWins: number;
  rewarded: number;                     // games that paid coins today (daily cap)
  claimed: string[];                    // mission ids (and "bonus") claimed today
}
export interface Wallet {
  v: number;
  coins: number;
  xp: number;
  owned: string[];                      // unlocked looks, e.g. "bg-purple"
  streak: number;                       // steps climbed on the 7-day gift ladder (a missed day costs one step, see dailyStatus)
  lastDaily: string | null;             // day the daily reward was last collected
  shieldWeek: string | null;            // week the free streak shield was last used
  chestAt: number;                      // the chest timer runs from here (ms)
  today: DayLog;
  life: { played: number; wins: number; games: Record<string, GameStats> };
  ach?: string[];                       // achievements whose coins were collected (see ACHIEVEMENTS)
  ev?: WeekEvent;                       // this week's game in the spotlight (see eventFor)
  evDone?: string[];                    // weeks whose event was completed and collected (badges)
  season?: Season;                      // this month's free season pass (see seasonView)
  updatedAt: number;
}

/* ---------- numbers (tune here) ---------- */
export const WELCOME_COINS = 250;
export const DAILY_REWARDS = [50, 75, 100, 125, 150, 200, 400];      // day 1 … day 7, then the week starts again
export const CHEST_EVERY = 4 * 60 * 60 * 1000;
export const CHEST_MAX = 2;                                           // chests that can wait unopened
export const CHEST_COINS = 40;
export const DAILY_GAME_CAP = 40;                                     // games per day that pay coins (XP has no cap)
export const MISSION_COINS = 50;
export const MISSION_BONUS = 100;                                     // all three missions done
export const GAME_PAY: Record<string, { coins: number; xp: number }> = {
  win: { coins: 25, xp: 50 }, lose: { coins: 10, xp: 20 }, draw: { coins: 15, xp: 30 }, done: { coins: 10, xp: 20 }, daily: { coins: 50, xp: 60 },
};
/* Free looks. bg-cream (Festive Cream) is free in the app only: the database's save_wallet() list doesn't have it, so it
   drops it from the saved copy, and readWallet() adds every free look back on load. */
export const FREE_LOOKS = ["bg-emerald", "bg-ruby", "bg-cream", "bg-indigo"];

export interface ShopItem { id: string; name: string; price: number; level: number }
/** Looks that cost coins, or come free at a level. Ludo token sets ("ludo-…") are bought with coins only (level 999
    is never reached); they also unlock with room wins against real players (src/ludo/pieces.tsx UNLOCK). Keep the
    prices in step with the database's save_wallet() shop list (supabase/migrations). */
export const SHOP: ShopItem[] = [
  { id: "bg-purple", name: "Royal Purple", price: 1500, level: 10 },
  { id: "bg-peacock", name: "Peacock Majesty", price: 1500, level: 15 },
  { id: "ludo-horse", name: "Royal horses", price: 500, level: 999 },
  { id: "ludo-tiger", name: "Toy tigers", price: 1000, level: 999 },
  { id: "ludo-peacock", name: "Peacocks", price: 1500, level: 999 },
  { id: "ludo-chariot", name: "Chariots", price: 2000, level: 999 },
  // looks for the other games, bought with coins in the app (the website keeps every look free):
  // Chess piece sets (public/chess PIECE_SETS), EKAH card styles (public/ekah CARD_STYLES), a Snakes board (src/snakes/board.ts)
  { id: "chess-marble", name: "Marble & Jade chess pieces", price: 750, level: 999 },
  { id: "chess-sandal", name: "Sandalwood chess pieces", price: 1200, level: 999 },
  { id: "chess-board-marble", name: "Marble chess board", price: 2000, level: 999 },
  { id: "chess-marblegold", name: "Marble & Gold chess pieces", price: 2000, level: 999 },
  { id: "chess-royalmarble", name: "Royal Marble chess pieces", price: 3000, level: 999 },
  { id: "ekah-neon", name: "Neon Night EKAH cards", price: 750, level: 999 },
  { id: "ekah-mandala", name: "Mandala EKAH cards", price: 1000, level: 999 },
  { id: "ekah-folk", name: "Madhubani EKAH cards", price: 1500, level: 999 },
  { id: "ekah-mayura", name: "Mayura EKAH cards", price: 2500, level: 999 },
  { id: "ekah-temple", name: "Temple EKAH cards", price: 1200, level: 999 },
  { id: "sudoku-marble", name: "Marble Sudoku grid", price: 400, level: 999 },
  { id: "sudoku-night", name: "Night Sudoku grid", price: 400, level: 999 },
  { id: "snakes-inlay", name: "Palace Inlay Snakes board", price: 1000, level: 999 },
  { id: "snakes-diwali", name: "Diwali festival Snakes board", price: 800, level: 999 },
  { id: "snakes-monsoon", name: "Monsoon festival Snakes board", price: 600, level: 999 },
  { id: "snakes-holi", name: "Holi festival Snakes board", price: 600, level: 999 },
  // avatar frames: a ring around your own avatar on Home and Profile (src/app/avatar.tsx FRAMES)
  { id: "frame-gold", name: "Gold ring avatar frame", price: 400, level: 999 },
  { id: "frame-lotus", name: "Lotus ring avatar frame", price: 900, level: 999 },
  { id: "frame-peacock", name: "Peacock ring avatar frame", price: 1800, level: 999 },
];
/** Which game a shop look belongs to (its id's prefix); "bg" looks are the app's own colours. */
export const lookGame = (id: string) => id.split("-")[0];

/* ---------- days ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const prevDay = (day: string) => { const [y, m, d] = day.split("-").map(Number); return dayKey(new Date(y, m - 1, d - 1).getTime()); };
export const weekKey = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d.getTime()); };
const emptyDay = (day: string): DayLog => ({ day, played: {}, wins: {}, total: 0, totalWins: 0, rewarded: 0, claimed: [] });

export function newWallet(now: number): Wallet {
  return { v: WALLET_VERSION, coins: WELCOME_COINS, xp: 0, owned: [...FREE_LOOKS], streak: 0, lastDaily: null, shieldWeek: null,
    chestAt: now - CHEST_EVERY, today: emptyDay(dayKey(now)), life: { played: 0, wins: 0, games: {} }, updatedAt: now };
}

/** A stored wallet, checked and brought up to date (new day). Anything unreadable starts a new wallet. */
export function readWallet(x: unknown, now: number): Wallet {
  const w = x as Partial<Wallet> | null;
  if (!w || typeof w !== "object" || w.v !== WALLET_VERSION || typeof w.coins !== "number" || typeof w.xp !== "number") return newWallet(now);
  const base = newWallet(now);
  const out: Wallet = { ...base, ...w, owned: Array.from(new Set([...FREE_LOOKS, ...(Array.isArray(w.owned) ? w.owned : [])])),
    today: w.today && typeof w.today.day === "string" ? { ...emptyDay(w.today.day), ...w.today } : base.today,
    life: w.life && typeof w.life.played === "number" ? w.life : base.life,
    ach: Array.isArray(w.ach) ? w.ach.filter(x => typeof x === "string").slice(0, 100) : [] } as Wallet;
  return newDay(out, now);
}
function newDay(w: Wallet, now: number): Wallet {
  const day = dayKey(now);
  return w.today.day === day ? w : { ...w, today: emptyDay(day) };
}
const touch = (w: Wallet, now: number): Wallet => ({ ...w, updatedAt: now });

/* ---------- levels: reaching level L takes 50·L·(L−1) XP (L2 100, L5 1,000, L10 4,500) ---------- */
export const xpFor = (level: number) => 50 * level * (level - 1);
export function levelOf(xp: number) {
  let level = 1;
  while (xpFor(level + 1) <= xp) level++;
  const from = xpFor(level), to = xpFor(level + 1);
  return { level, into: xp - from, need: to - from, pct: Math.min(1, (xp - from) / (to - from)) };
}

/* ---------- daily gift: a 7-day ladder ----------
   Each day's gift is one step up; day 7 is the chest, then the ladder starts again at day 1. Missing a day (or
   several) costs one step, not the whole ladder: you get the step you last collected again (after the chest, day 1). */
export function dailyStatus(w: Wallet, now: number) {
  const today = dayKey(now), yesterday = prevDay(today);
  const done = w.lastDaily === today;
  let next: number, missed = false;
  if (done) next = w.streak;
  else if (!w.lastDaily || w.streak < 1) next = 1;
  else if (w.lastDaily === yesterday) next = w.streak + 1;
  else { missed = true; next = (w.streak - 1) % DAILY_REWARDS.length === DAILY_REWARDS.length - 1 ? w.streak + 1 : w.streak; }
  const index = (next - 1) % DAILY_REWARDS.length;            // which ladder day is today's (0–6)
  return { done, streak: next, index, coins: DAILY_REWARDS[index], missed, chest: index === DAILY_REWARDS.length - 1 };
}
export function claimDaily(w: Wallet, now: number): { w: Wallet; coins: number } {
  w = newDay(w, now);
  const s = dailyStatus(w, now);
  if (s.done) return { w, coins: 0 };
  return { w: touch({ ...w, coins: w.coins + s.coins, streak: s.streak, lastDaily: dayKey(now) }, now), coins: s.coins };
}

/* ---------- free chest ---------- */
export function chestStatus(w: Wallet, now: number) {
  const ready = Math.max(0, Math.min(CHEST_MAX, Math.floor((now - w.chestAt) / CHEST_EVERY)));
  return { ready, nextAt: ready >= CHEST_MAX ? null : w.chestAt + (ready + 1) * CHEST_EVERY };
}
export function claimChest(w: Wallet, now: number): { w: Wallet; coins: number } {
  const { ready } = chestStatus(w, now);
  if (!ready) return { w, coins: 0 };
  const start = ready >= CHEST_MAX ? now - CHEST_MAX * CHEST_EVERY : w.chestAt;   // a full shelf stopped the clock
  return { w: touch({ ...w, coins: w.coins + CHEST_COINS, chestAt: start + CHEST_EVERY }, now), coins: CHEST_COINS };
}

/* Per-game totals for the Profile stats. p played, w won (1st place only; a solved puzzle), and from Nov 2026: d drawn,
   x pass & play games (not counted in Played / Won / Lost), t2 top-2 finishes with 3+ players, s / bs current / best win streak,
   bt best solve time (ms), dl daily puzzles solved. Lost = p - w - d - x. Older totals only have p and w. */
export interface GameStats { p: number; w: number; d?: number; x?: number; t2?: number; s?: number; bs?: number; bt?: number; dl?: number }
export function gameStats(s: GameStats | undefined) {
  const g = s ?? { p: 0, w: 0 };
  const played = g.p, won = g.w, drawn = g.d ?? 0, solo = g.x ?? 0;
  const lost = Math.max(0, played - won - drawn - solo), decided = won + drawn + lost;
  return { played: decided, passPlay: solo, won, drawn, lost, rate: decided ? Math.round((won * 100) / decided) : 0, top2: g.t2 ?? 0,
    bestStreak: g.bs ?? 0, bestTime: g.bt ?? 0, daily: g.dl ?? 0 };
}
export function allStats(life: Wallet["life"]) {
  const t = { p: 0, w: 0, d: 0, x: 0 };
  for (const s of Object.values(life.games)) { t.p += s.p; t.w += s.w; t.d += s.d ?? 0; t.x += s.x ?? 0; }
  return gameStats(t);
}

/* ---------- finished games ---------- */
export interface GameEvent { g: string; r: string; at: number; c?: number; p?: number; n?: number; t?: number }   // c: coins, only on "spend" and "earn"; p/n/t: place, players, time (stats)
const GAMES = ["ekah", "ludo", "snakes", "chess", "sudoku", "words"];
export const MAX_SPEND = 100;                                          // one in-game purchase (Word Puzzle hints cost 20)
export const MAX_EARN = 100;                                           // one in-game prize (Word Puzzle bonus pot 25, world Free gift 100)
export function applyGames(w: Wallet, events: GameEvent[], now: number): { w: Wallet; coins: number; xp: number; games: number; wins: number; spent: number; bonus: number } {
  w = newDay(w, now);
  let coins = 0, xp = 0, games = 0, wins = 0, spent = 0, bonus = 0;
  const today = { ...w.today, played: { ...w.today.played }, wins: { ...w.today.wins } };
  const life = { ...w.life, games: { ...w.life.games } };
  const evNow = eventFor(now), mNow = monthKey(now);
  let ev: WeekEvent = w.ev && w.ev.wk === evNow.wk && w.ev.g === evNow.g ? { ...w.ev } : { wk: evNow.wk, g: evNow.g, wins: 0 };
  const season: Season = w.season && w.season.m === mNow ? { ...w.season, got: [...w.season.got] } : { m: mNow, xp: 0, got: [] };
  for (const e of events) {
    if (e.r === "spend") {                                     // coins a game took for a hint; never more than the wallet holds
      if (GAMES.includes(e.g) && e.at <= now + 60_000 && now - e.at <= 7 * 86_400_000) spent += Math.max(0, Math.min(MAX_SPEND, Math.floor(Number(e.c) || 0)));
      continue;
    }
    if (e.r === "earn") {                                      // a prize inside a game (not a finished game: no XP, no missions)
      if (GAMES.includes(e.g) && e.at <= now + 60_000 && now - e.at <= 7 * 86_400_000) bonus += Math.max(0, Math.min(MAX_EARN, Math.floor(Number(e.c) || 0)));
      continue;
    }
    const pay = GAME_PAY[e.r];
    if (!pay || !GAMES.includes(e.g) || e.at > now + 60_000 || now - e.at > 7 * 86_400_000) continue;
    const win = e.r === "win" || e.r === "daily";
    games++; if (win) wins++;
    xp += pay.xp;
    if (dayKey(e.at) === today.day) {                         // today's games count for missions and the daily cap
      today.played[e.g] = (today.played[e.g] ?? 0) + 1;
      today.total++;
      if (win) { today.wins[e.g] = (today.wins[e.g] ?? 0) + 1; today.totalWins++; }
      if (today.rewarded < DAILY_GAME_CAP) { today.rewarded++; coins += pay.coins; if (win && e.g === ev.g && weekKey(e.at) === ev.wk) coins += pay.coins; }
    } else coins += pay.coins;
    if (win && e.g === ev.g && weekKey(e.at) === ev.wk) ev = { ...ev, wins: ev.wins + 1 };   // the week's event
    if (monthKey(e.at) === season.m) season.xp += pay.xp;                                    // the month's season pass
    const g: GameStats = { ...(life.games[e.g] ?? { p: 0, w: 0 }) };
    g.p++;
    if (win) { g.w++; g.s = (g.s ?? 0) + 1; g.bs = Math.max(g.bs ?? 0, g.s); }
    else g.s = 0;
    if (e.r === "draw") g.d = (g.d ?? 0) + 1;
    if (e.r === "done") g.x = (g.x ?? 0) + 1;
    if (e.r === "daily") g.dl = (g.dl ?? 0) + 1;
    if ((e.n ?? 0) >= 3 && (e.p ?? 9) <= 2) g.t2 = (g.t2 ?? 0) + 1;
    if (win && typeof e.t === "number" && e.t > 0 && e.t < 86_400_000) g.bt = g.bt ? Math.min(g.bt, Math.round(e.t)) : Math.round(e.t);
    life.games[e.g] = g;
    life.played++; if (win) life.wins++;
  }
  if (!games && !spent && !bonus) return { w, coins: 0, xp: 0, games: 0, wins: 0, spent: 0, bonus: 0 };
  coins += bonus;
  const balance = Math.max(0, w.coins + coins - spent);
  return { w: touch(games ? { ...w, coins: balance, xp: w.xp + xp, today, life, ev, season } : { ...w, coins: balance }, now), coins, xp, games, wins, spent, bonus };
}

/* ---------- weekly event: one game in the spotlight each week (Monday to Sunday), the same for everyone ----------
   Double coins on every win in that game (only while the daily cap still pays), and 5 wins earn the week's badge
   plus EVENT_COINS. Gameplay never changes. */
export interface WeekEvent { wk: string; g: string; wins: number }
export const EVENT_GAMES = ["ludo", "snakes", "ekah", "chess", "sudoku", "words"];
export const EVENT_NAMES: Record<string, string> = { ludo: "Ludo", snakes: "Snakes", ekah: "EKAH", chess: "Chess", sudoku: "Sudoku", words: "Word Puzzle" };
export const EVENT_GOAL = 5, EVENT_COINS = 200;
export function eventFor(now: number): { wk: string; g: string; name: string; endsIn: number } {
  const wk = weekKey(now);
  const [y, m, d] = wk.split("-").map(Number);
  const start = new Date(y, m - 1, d).getTime();
  const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 5)) / (7 * 86_400_000));   // 5 Jan 2026 was a Monday
  const g = EVENT_GAMES[((n % EVENT_GAMES.length) + EVENT_GAMES.length) % EVENT_GAMES.length];
  return { wk, g, name: EVENT_NAMES[g], endsIn: start + 7 * 86_400_000 - now };
}
export function eventView(w: Wallet, now: number) {
  const e = eventFor(now);
  const wins = w.ev && w.ev.wk === e.wk && w.ev.g === e.g ? w.ev.wins : 0;
  const claimed = (w.evDone ?? []).includes(e.wk);
  return { ...e, wins: Math.min(wins, EVENT_GOAL), goal: EVENT_GOAL, coins: EVENT_COINS, done: wins >= EVENT_GOAL, claimed, badges: (w.evDone ?? []).length };
}
export function claimEvent(w: Wallet, now: number): { w: Wallet; coins: number } {
  const v = eventView(w, now);
  if (!v.done || v.claimed) return { w, coins: 0 };
  return { w: touch({ ...w, coins: w.coins + EVENT_COINS, evDone: [...(w.evDone ?? []), v.wk].slice(-60) }, now), coins: EVENT_COINS };
}

/* ---------- free season pass: 30 levels a month, filled by the XP of any game ---------- */
export interface Season { m: string; xp: number; got: number[] }
export const SEASON_LEVELS = 30, SEASON_XP = 120;              // XP per level (a win is 50, a loss 20)
const SEASON_NAMES = ["Kite", "Jasmine", "Rangoli", "Mango", "Tiger", "Monsoon", "Peacock", "Banyan", "Elephant", "Marigold", "Diya", "Lotus"];   // January … December
export const monthKey = (t: number) => dayKey(t).slice(0, 7);
export const seasonReward = (level: number) => level % 10 === 0 ? 300 : level % 5 === 0 ? 150 : 40;
export function seasonView(w: Wallet, now: number) {
  const m = monthKey(now);
  const s = w.season && w.season.m === m ? w.season : { m, xp: 0, got: [] };
  const level = Math.min(SEASON_LEVELS, Math.floor(s.xp / SEASON_XP));
  const d = new Date(now), end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const ready = Array.from({ length: level }, (_, i) => i + 1).filter(l => !s.got.includes(l));
  return { m, name: "Season of " + SEASON_NAMES[d.getMonth()], xp: s.xp, level, into: level >= SEASON_LEVELS ? SEASON_XP : s.xp - level * SEASON_XP,
    got: s.got, ready, readyCoins: ready.reduce((a, l) => a + seasonReward(l), 0), daysLeft: Math.max(1, Math.ceil((end - now) / 86_400_000)) };
}
export function claimSeason(w: Wallet, now: number): { w: Wallet; coins: number } {
  const v = seasonView(w, now);
  if (!v.ready.length) return { w, coins: 0 };
  return { w: touch({ ...w, coins: w.coins + v.readyCoins, season: { m: v.m, xp: v.xp, got: [...v.got, ...v.ready] } }, now), coins: v.readyCoins };
}

/* ---------- daily missions: three a day, the same for everyone that day ---------- */
export interface Mission { id: string; text: string; goal: number; track: string; progress: (d: DayLog) => number }   // track: what counts, for the plain-HTML games (public/app-mode.js)
const POOL: Mission[] = [
  { id: "play3", text: "Play 3 games", goal: 3, track: "total", progress: d => d.total },
  { id: "win1", text: "Win a game", goal: 1, track: "wins", progress: d => d.totalWins },
  { id: "win3", text: "Win 3 games", goal: 3, track: "wins", progress: d => d.totalWins },
  { id: "ludo", text: "Finish a game of Ludo", goal: 1, track: "played:ludo", progress: d => d.played.ludo ?? 0 },
  { id: "snakes", text: "Finish a game of Snakes & Ladders", goal: 1, track: "played:snakes", progress: d => d.played.snakes ?? 0 },
  { id: "chess", text: "Finish a game of Chess", goal: 1, track: "played:chess", progress: d => d.played.chess ?? 0 },
  { id: "ekah", text: "Finish a game of EKAH", goal: 1, track: "played:ekah", progress: d => d.played.ekah ?? 0 },
  { id: "sudoku", text: "Solve a Sudoku", goal: 1, track: "won:sudoku", progress: d => d.wins.sudoku ?? 0 },
  { id: "play5", text: "Play 5 games", goal: 5, track: "total", progress: d => d.total },
];
export function missionsFor(day: string): Mission[] {
  let h = 0; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const easy = [POOL[0], POOL[1]][h % 2];                                     // one easy mission every day
  const rest = POOL.filter(m => m !== easy && !(easy.id === "win1" && m.id === "win3"));
  const a = rest[(h >>> 3) % rest.length];
  const rest2 = rest.filter(m => m !== a && !(a.id.startsWith("play") && m.id.startsWith("play")) && !(a.id.startsWith("win") && m.id.startsWith("win")));
  return [easy, a, rest2[(h >>> 7) % rest2.length]];
}
export function missionView(w: Wallet, now: number) {
  const d = newDay(w, now).today;
  const list = missionsFor(d.day).map(m => {
    const p = Math.min(m.goal, m.progress(d));
    return { id: m.id, text: m.text, goal: m.goal, progress: p, done: p >= m.goal, claimed: d.claimed.includes(m.id) };
  });
  return { list, bonusReady: list.every(m => m.claimed) && !d.claimed.includes("bonus"), bonusClaimed: d.claimed.includes("bonus") };
}
export function claimMission(w: Wallet, id: string, now: number): { w: Wallet; coins: number } {
  w = newDay(w, now);
  const v = missionView(w, now);
  let coins = 0;
  if (id === "bonus") { if (v.bonusReady) coins = MISSION_BONUS; }
  else { const m = v.list.find(x => x.id === id); if (m && m.done && !m.claimed) coins = MISSION_COINS; }
  if (!coins) return { w, coins: 0 };
  return { w: touch({ ...w, coins: w.coins + coins, today: { ...w.today, claimed: [...w.today.claimed, id] } }, now), coins };
}

/* ---------- looks ---------- */
export function unlockStatus(w: Wallet, id: string) {
  const item = SHOP.find(s => s.id === id);
  if (w.owned.includes(id) || FREE_LOOKS.includes(id)) return { owned: true, item, free: false, afford: true };
  if (!item) return { owned: false, item, free: false, afford: false };
  const free = levelOf(w.xp).level >= item.level;
  return { owned: false, item, free, afford: free || w.coins >= item.price };
}
export function unlock(w: Wallet, id: string, now: number): { w: Wallet; ok: boolean; spent: number } {
  const s = unlockStatus(w, id);
  if (s.owned || !s.item || !s.afford) return { w, ok: s.owned, spent: 0 };
  const spent = s.free ? 0 : s.item.price;
  return { w: touch({ ...w, coins: w.coins - spent, owned: [...w.owned, id] }, now), ok: true, spent };
}

/** Two copies of one player's wallet (this phone and the cloud backup): keep the one that has played more. */
export function pickWallet(a: Wallet, b: Wallet): Wallet {
  if (a.xp !== b.xp) return a.xp > b.xp ? a : b;
  return a.updatedAt >= b.updatedAt ? a : b;
}

/* ---------- achievements: badges on the Profile, each paying coins once ----------
   Worked out from the wallet's lifetime totals (life.games: p played, w won, bs best win streak, dl daily puzzles),
   the level and the daily-reward streak, so they follow the player's account and the server's checks like the rest
   of the wallet. tier: the badge's medal (1 gold, 2 silver, 3 bronze). */
export interface Achievement { id: string; name: string; text: string; goal: number; coins: number; tier: 1 | 2 | 3; game?: string; progress: (w: Wallet) => number }
const gs = (w: Wallet, id: string): GameStats => w.life.games[id] ?? { p: 0, w: 0 };
const WIN_GAMES = ["ludo", "snakes", "ekah", "chess", "sudoku", "words"];
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-win", name: "First victory", text: "Win your first game", goal: 1, coins: 50, tier: 3, progress: w => w.life.wins },
  { id: "all-rounder", name: "All-rounder", text: "Win at least once in all six games", goal: 6, coins: 300, tier: 1, progress: w => WIN_GAMES.filter(id => gs(w, id).w > 0).length },
  { id: "games-100", name: "Regular", text: "Play 100 games", goal: 100, coins: 200, tier: 2, progress: w => w.life.played },
  { id: "streak-5", name: "On fire", text: "Win 5 games in a row in one game", goal: 5, coins: 150, tier: 2, progress: w => Math.max(0, ...Object.values(w.life.games).map(s => s.bs ?? 0)) },
  { id: "level-10", name: "Royal rank", text: "Reach level 10", goal: 10, coins: 200, tier: 2, progress: w => levelOf(w.xp).level },
  { id: "gift-7", name: "Loyal guest", text: "Climb the daily gift ladder to the day 7 chest", goal: 7, coins: 150, tier: 2, progress: w => w.streak },
  { id: "ludo-10", name: "Ludo raja", text: "Win 10 games of Ludo", goal: 10, coins: 150, tier: 2, game: "ludo", progress: w => gs(w, "ludo").w },
  { id: "ludo-50", name: "Ludo maharaja", text: "Win 50 games of Ludo", goal: 50, coins: 400, tier: 1, game: "ludo", progress: w => gs(w, "ludo").w },
  { id: "snakes-10", name: "Ladder climber", text: "Win 10 games of Snakes & Ladders", goal: 10, coins: 150, tier: 2, game: "snakes", progress: w => gs(w, "snakes").w },
  { id: "ekah-10", name: "EKAH champion", text: "Win 10 EKAH matches", goal: 10, coins: 200, tier: 2, game: "ekah", progress: w => gs(w, "ekah").w },
  { id: "chess-10", name: "Grandmaster in making", text: "Win 10 games of Chess", goal: 10, coins: 200, tier: 2, game: "chess", progress: w => gs(w, "chess").w },
  { id: "sudoku-25", name: "Number sage", text: "Solve 25 Sudoku puzzles", goal: 25, coins: 200, tier: 2, game: "sudoku", progress: w => gs(w, "sudoku").w },
  { id: "daily-7", name: "Daily devotee", text: "Solve 7 daily puzzles (Sudoku or Word Puzzle)", goal: 7, coins: 150, tier: 3, progress: w => (gs(w, "sudoku").dl ?? 0) + (gs(w, "words").dl ?? 0) },
  { id: "event-1", name: "Week champion", text: "Finish a weekly event (5 wins in the game of the week)", goal: 1, coins: 100, tier: 2, progress: w => (w.evDone ?? []).length },
  { id: "words-50", name: "Word wizard", text: "Clear 50 Word Puzzle levels", goal: 50, coins: 250, tier: 2, game: "words", progress: w => gs(w, "words").w },
];
export function achievementView(w: Wallet) {
  const got = w.ach ?? [];
  return ACHIEVEMENTS.map(a => {
    const p = Math.min(a.goal, Math.max(0, Math.floor(a.progress(w))));
    return { ...a, now: p, done: p >= a.goal, claimed: got.includes(a.id) };
  });
}
export function claimAchievement(w: Wallet, id: string, now: number): { w: Wallet; coins: number } {
  const a = achievementView(w).find(x => x.id === id);
  if (!a || !a.done || a.claimed) return { w, coins: 0 };
  return { w: touch({ ...w, coins: w.coins + a.coins, ach: [...(w.ach ?? []), id] }, now), coins: a.coins };
}
