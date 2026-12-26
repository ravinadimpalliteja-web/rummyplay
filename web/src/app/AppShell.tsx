import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { EyeIcon } from "../ui/EyeIcon";
import { App as NativeApp } from "@capacitor/app";
import { isListed, type GameId } from "../domain/game";
import { isIOSWeb, openPage, pageHref } from "../lib/native";
import { chatterMode, setChatterMode } from "../lib/characters";
import AccountSection, { AxSheet, SaveProgressCard } from "./AccountSection";
import { motionReduced, setMotionReduced } from "../lib/motion";
import { SAVE_KEYS, chessInProgress, hasSavedGame, sudokuInProgress } from "../lib/localSave";
import { createAccount, openAuth, useAccount } from "../auth/account";
import { offerToSave, rememberUser } from "../lib/credentials";
import { isSupabaseConfigured, loadSupabase } from "../lib/supabase";
import { GameArtDefs, EkahArt, LudoArt, SnakesArt, ChessArt, SudokuArt, WordArt } from "../home/GameArt";
import { TILES, RESUME, findResume, type RoomGame } from "../home/Home";
import * as R from "../economy/rules";
import { claimAchievement, claimChest, claimDaily, claimEvent, claimMission, claimSeason, collectGames, refreshDay, unlockLook, useWallet, useWalletReady, type Earned } from "../economy/wallet";
import { BGS, isCream, setBg, shellVars, useBg } from "./theme";
import Glider, { GliderDots } from "./Glider";
import { Avatar, AvatarPicker, FRAMES, Framed, GENDERS, setMyFrame, useMyFrame, GenderChips, NO_AVATAR, avatarList, myGender, setMyAvatar, setMyGender, sortPeople, useMyAvatar, useMyGender, type Gender } from "./avatar";
import Leaderboard, { useMyRankLine, useWordLine } from "./Leaderboard";
import "./app-shell.css";
import { Coin } from "../ui/Coin";
import { uiSfx } from "../lib/sfx";
import { REMINDER_HOURS, askPermission, cancelAll, hourLabel, markAsked, permission, readPrefs, remindersAvailable, reschedule, setupReminders, wasAsked, writePrefs, type ReminderPrefs } from "../lib/reminders";
import { AmbaroIcon } from "../ui/AmbaroIcon";
import { FriendsChoice, MyGames, NewTurnSheet, YourTurnCard } from "./TurnsUI";
import { useTurns, type TurnGame, type TurnGameKind } from "../lib/turns";
import { alertsOn, pushAvailable, setAlertsOn, setupPush } from "../lib/push";
import { FeedbackRow, startFeedbackQueue } from "./Feedback";
import { hideUpdateBanner, openStore, useAppUpdate } from "../lib/appUpdate";

/* The app layout (Android app, and iPhones / iPads in a browser), "Royal Durbar" (design: Royal Club app — screen designs, page "Final choice"):
   a player bar (level, XP, coins, settings), the Game Stage home (swipe the big game card or tap a medallion),
   a bottom bar with a raised PLAY button, Rewards (daily calendar, free chest, missions, looks), Profile and
   Settings. Phones: bottom bar. Tablets (840px+): side rail. Only used inside the app; the website keeps its own
   home page, and the games open full screen outside this shell. Name and logo are placeholders until final. */

export type AppTab = "home" | "friends" | "rewards" | "profile" | "settings" | "leaderboard";

const ART: Record<GameId, () => ReactNode> = {
  ekah: () => <EkahArt />, ludo: () => <LudoArt />, snakes: () => <SnakesArt />, chess: () => <ChessArt />, sudoku: () => <SudokuArt />, words: () => <WordArt />,
  spades: () => <EkahArt />, rummy: () => <EkahArt />,
};
const PLAYERS: Partial<Record<GameId, string>> = { ekah: "2–7 players", ludo: "2–4 players", snakes: "2–4 players", chess: "2 players", sudoku: "Solo or race", words: "300 levels" };
const SOLO: Partial<Record<GameId, string>> = { sudoku: "Play solo", chess: "vs Computer", words: "Play" };
const SAVED: Partial<Record<GameId, () => boolean>> = {
  ludo: () => hasSavedGame(SAVE_KEYS.ludo), ekah: () => hasSavedGame(SAVE_KEYS.ekah), snakes: () => hasSavedGame(SAVE_KEYS.snakes),
  chess: chessInProgress, sudoku: sudokuInProgress,
};
const GAME_KEY = "rc-app-game";
const fmtCoins = (n: number) => n.toLocaleString("en-IN");

/* ---------- small pieces ---------- */
type IconName = "home" | "friends" | "gift" | "user" | "gear" | "plus" | "play" | "bot" | "fire" | "check" | "lock" | "chevron" | "trophy" | "star" | "target";
export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "target": return <svg {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /></svg>;
    case "home": return <svg {...p}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>;
    case "friends": return <svg {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M17 14c2.3.2 4 1.8 4.5 4.5" /></svg>;
    case "gift": return <svg {...p}><rect x="3" y="8" width="18" height="13" rx="2" /><path d="M12 8v13M3 12h18" /><path d="M12 8c-2-4-6-4-6-1.5S9 8 12 8c3 0 6-1 6-1.5S14 4 12 8z" /></svg>;
    case "user": return <svg {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.2-6.5 8-6.5s7 2.5 8 6.5" /></svg>;
    case "gear": return <svg {...p} strokeWidth={1.9}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
    case "plus": return <svg {...p} strokeWidth={3}><path d="M12 5v14M5 12h14" /></svg>;
    case "play": return <svg {...p}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" /></svg>;
    case "bot": return <svg {...p}><rect x="4" y="7" width="16" height="12" rx="3" /><path d="M12 7V4" /><circle cx="9" cy="13" r="1.3" fill="currentColor" /><circle cx="15" cy="13" r="1.3" fill="currentColor" /></svg>;
    case "fire": return <svg {...p}><path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 0 2 1 3 2 3 0-3-1-5.5.5-8z" fill="currentColor" stroke="none" /></svg>;
    case "check": return <svg {...p} strokeWidth={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
    case "lock": return <svg {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
    case "trophy": return <svg {...p}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></svg>;
    case "star": return <svg {...p}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor" stroke="none" /></svg>;
    default: return <svg {...p}><path d="M9 6l6 6-6 6" /></svg>;
  }
}
export { Coin };
function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(id); }, [ms]);
  return now;
}
const left = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s % 60).padStart(2, "0")}s`; };
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no vibrator */ } };

/** Game-style dialog. tone "leave" (leave a game, close the app): an ivory card that stands out on any screen, with a
    big gold STAY (the safe choice, focused first) and a smaller red button to leave. Default: the green dialog. */
export function RxDialog({ title, text, yes, no, onYes, onNo, tone }: { title: string; text: string; yes: string; no: string; onYes: () => void; onNo: () => void; tone?: "leave" }) {
  if (tone === "leave") return <div className="rx-scrim rx-scrim-dark" role="presentation" onClick={onNo}>
    <div className="rx-leave" role="alertdialog" aria-modal="true" aria-labelledby="rx-dlg-t" aria-describedby="rx-dlg-p" onClick={e => e.stopPropagation()}>
      <span className="rx-leave-badge" aria-hidden="true">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 4h4v16h-4" /><path d="M10 8l-4 4 4 4" /><path d="M6 12h10" /></svg>
      </span>
      <h2 id="rx-dlg-t">{title}</h2>
      <p id="rx-dlg-p">{text}</p>
      <div className="rx-leave-btns">
        <button type="button" className="rx-btn rx-stay" onClick={onNo} autoFocus>{no}</button>
        <button type="button" className="rx-btn rx-red" onClick={onYes}>{yes}</button>
      </div>
    </div>
  </div>;
  return <div className="rx-scrim" role="presentation" onClick={onNo}>
    <div className="rx-dialog" role="alertdialog" aria-modal="true" aria-labelledby="rx-dlg-t" onClick={e => e.stopPropagation()}>
      <h2 id="rx-dlg-t">{title}</h2>
      <p>{text}</p>
      <div className="rx-dialog-btns">
        <button type="button" className="rx-btn rx-green" onClick={onNo} autoFocus>{no}</button>
        <button type="button" className="rx-btn rx-saffron" onClick={onYes}>{yes}</button>
      </div>
    </div>
  </div>;
}

/* "+40 coins" pop-up after collecting something. */
let toastFn: ((t: string) => void) | null = null;
const toast = (t: string) => toastFn?.(t);
function Toast() {
  const [msg, setMsg] = useState<{ t: string; id: number } | null>(null);
  useEffect(() => { toastFn = t => { setMsg({ t, id: Date.now() }); buzz(30); }; return () => { toastFn = null; }; }, []);
  useEffect(() => { if (!msg) return; const id = window.setTimeout(() => setMsg(null), 2200); return () => window.clearTimeout(id); }, [msg]);
  return msg ? <div key={msg.id} className="rx-toast" role="status"><Coin size={22} />{msg.t}</div> : null;
}
const earn = (coins: number, what: string) => { if (coins) toast(`+${fmtCoins(coins)} · ${what}`); };

/* ---------- the shell ---------- */
export interface AppShellProps {
  tab: AppTab;
  onTab: (t: AppTab) => void;
  onOpen: (id: GameId) => void;
  onJoin: (id: "ludo" | "snakes", code: string) => void;
  /** open a game by turns (Ludo in the app, Chess in the game layer) */
  onTurn: (g: TurnGame) => void;
  profile: ReactNode;
}

const NAV: { id: AppTab | "play"; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" }, { id: "friends", label: "Friends", icon: "friends" }, { id: "play", label: "PLAY", icon: "play" },
  { id: "rewards", label: "Rewards", icon: "gift" }, { id: "profile", label: "Profile", icon: "user" },
];

export default function AppShell({ tab, onTab, onOpen, onJoin, onTurn }: AppShellProps) {
  const w = useWallet();
  const bg = useBg();
  const fdNav = useFirstDays(), quiet = !!fdNav && !fdNav.played;
  const shown = w.owned.includes(bg) ? bg : BGS[0].id;            // a colour this account hasn't unlocked falls back to Emerald
  const games = TILES.filter(t => isListed(t.id));
  const [game, setGame] = useState<GameId>(() => { try { const v = window.localStorage.getItem(GAME_KEY) as GameId | null; return v && games.some(g => g.id === v) ? v : (games.find(g => g.id === "ludo") ?? games[0]).id; } catch { return games[0].id; } });
  const pickGame = (id: GameId) => { setGame(id); try { window.localStorage.setItem(GAME_KEY, id); } catch { /* storage off */ } };
  const [earned, setEarned] = useState<Earned | null>(null);
  const [friendGame, setFriendGame] = useState<RoomGame | null>(null);
  const [turnSheet, setTurnSheet] = useState<{ kind: "choice" | "new"; game: TurnGameKind } | null>(null);
  const [picking, setPicking] = useState(false);
  const [acct, setAcct] = useState(false);
  const [genderOpen, setGenderOpen] = useState(false);
  const [saveAsk, setSaveAsk] = useState(false);
  const [welcome, setWelcome] = useState(() => {
    try {
      if (window.localStorage.getItem(ONBOARD_KEY)) return false;
      // someone who played before this screen existed isn't new: don't greet them
      if (window.localStorage.getItem(GAME_KEY) || Object.keys(window.localStorage).some(k => k.startsWith("rc-stats:"))) { window.localStorage.setItem(ONBOARD_KEY, "1"); return false; }
      return true;
    } catch { return false; }
  });

  const ready = useWalletReady();
  const gender = useMyGender();
  const { session: acctSession, guest: acctGuest, username: acctName } = useAccount();
  useEffect(() => { startFeedbackQueue(); }, []);
  /* phone alerts for games by turns (off until Firebase is set up): asked once the player has a game by turns */
  const hasTurnGames = useTurns().games.length > 0;
  useEffect(() => { if (acctSession && !acctGuest && hasTurnGames) void setupPush(acctSession.user.id); }, [acctSession?.user.id, acctGuest, hasTurnGames]);
  /* gender is kept on the account too: a new phone picks it up from there, and a choice made here goes up to it */
  useEffect(() => {
    if (!acctSession || acctGuest) return;
    const saved = acctSession.user.user_metadata?.gender as Gender | undefined;
    if (!myGender() && (saved === "male" || saved === "female" || saved === "other")) setMyGender(saved);
    else if (myGender() && saved !== myGender()) void loadSupabase().then(c => c?.auth.updateUser({ data: { gender: myGender() } }));
  }, [acctSession?.user.id, gender]);
  /* the games just played: a level-up gets its moment first (rc-moments.js), then the rewards card */
  const showEarned = (e: Earned) => {
    if (e.coins > 0) window.dispatchEvent(new CustomEvent("rc:coins-hold", { detail: e.coins }));
    const m = (window as unknown as { rcMoment?: (k: string, o: object) => number }).rcMoment;
    const ms = e.levelUp && m ? m("level", { level: e.levelUp, banner: `LEVEL ${e.levelUp}` }) : 0;
    if (ms) window.setTimeout(() => setEarned(e), ms); else setEarned(e);
  };
  useEffect(() => { if (!ready) return; refreshDay(); const e = collectGames(); if (e.games) showEarned(e); }, [ready]);
  /* milestones: a 7-day streak (and every 7 days after), and each new badge, once */
  const lastStreak = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const m = (window as unknown as { rcMoment?: (k: string, o: object) => number }).rcMoment;
    const prev = lastStreak.current; lastStreak.current = w.streak;
    if (m && prev != null && w.streak > prev && w.streak % 7 === 0) m("streak", { days: 7, banner: "DAY 7 CHEST" });
    let seen: string[] | null = null;
    try { const raw = window.localStorage.getItem("rc-badges-seen"); seen = raw ? JSON.parse(raw) : null; } catch { /* storage off */ }
    const done = R.achievementView(w).filter(a => a.done);
    if (!Array.isArray(seen)) { seen = done.map(a => a.id); }            // first time: the badges already earned stay quiet
    else { const fresh = done.find(a => !seen!.includes(a.id)); if (fresh && m) { m("badge", { icon: "trophy", banner: `NEW BADGE · ${fresh.name.toUpperCase()}` }); seen.push(fresh.id); } }
    try { window.localStorage.setItem("rc-badges-seen", JSON.stringify(seen)); } catch { /* storage off */ }
  }, [ready, w.streak, w.life?.wins, w.life?.played, w.xp]);
  /* a game in the game layer just closed: count the games played there, as when Home opens */
  useEffect(() => {
    if (!ready) return;
    const back = () => { refreshDay(); const e = collectGames(); if (e.games) showEarned(e); };
    window.addEventListener("rc:layer-closed", back);
    return () => window.removeEventListener("rc:layer-closed", back);
  }, [ready]);
  /* reminders (app only): set up once, reschedule whenever the day's gift or streak changes or the app comes back,
     and ask once, a moment after a daily gift has been collected */
  const [remindAsk, setRemindAsk] = useState(false);
  useEffect(() => {
    if (!remindersAvailable()) return;
    void setupReminders(to => { if (to === "gift") onTab("rewards"); else onTab("home"); });
    const sub = NativeApp.addListener("appStateChange", s => { if (s.isActive) { refreshDay(); void reschedule(walletNow.current); } });
    return () => { void sub.then(h => h.remove()); };
  }, []);
  const walletNow = useRef(w); walletNow.current = w;
  useEffect(() => { if (ready && remindersAvailable()) void reschedule(w); }, [ready, w.lastDaily, w.streak]);
  useEffect(() => {
    if (!ready || welcome || !remindersAvailable() || wasAsked() || !R.dailyStatus(w, Date.now()).done) return;
    const id = window.setTimeout(() => { void permission().then(p => { if (p === "granted") { markAsked(); void reschedule(walletNow.current); } else if (p === "prompt") setRemindAsk(true); else markAsked(); }); }, 1400);
    return () => window.clearTimeout(id);
  }, [ready, welcome, w.lastDaily]);

  return <div className={`rx${isCream(shown) ? " rx-light" : ""}`} style={shellVars(shown) as CSSProperties}>
    <GameArtDefs />
    <Toast />
    <BuyFromGame />
    <div className="rx-top">
      <Hud onTab={onTab} onAvatar={() => setAcct(true)} />
    </div>
    <main className="rx-main">
      {tab === "home" && <HomeStage games={games.map(g => g.id)} game={game} onPick={pickGame} onOpen={onOpen} onTab={onTab} onTurn={onTurn}
        onFriends={g => { if (g === "chess" || g === "ludo") setTurnSheet({ kind: "choice", game: g }); else { setFriendGame(g); onTab("friends"); } }} />}
      {tab === "friends" && <FriendsTab onOpen={onOpen} onJoin={onJoin} initial={friendGame} onTurn={onTurn} onNewTurn={() => setTurnSheet({ kind: "new", game: "chess" })} />}
      {tab === "rewards" && <RewardsTab />}
      {tab === "profile" && <ProfileTab onTab={onTab} onAvatar={() => setPicking(true)} onGender={() => setGenderOpen(true)} />}
      {tab === "leaderboard" && <Leaderboard onBack={() => onTab("home")} />}
      {tab === "settings" && <SettingsTab />}
    </main>
    {turnSheet?.kind === "choice" && <FriendsChoice game={turnSheet.game} onClose={() => setTurnSheet(null)} onTurns={() => setTurnSheet({ kind: "new", game: turnSheet.game })}
      onNow={() => { const g = turnSheet.game; setTurnSheet(null); if (g === "chess") onOpen("chess"); else { setFriendGame(g); onTab("friends"); } }} />}
    {turnSheet?.kind === "new" && <NewTurnSheet game={turnSheet.game} onClose={() => setTurnSheet(null)} onStarted={g => { setTurnSheet(null); onTurn(g); }} />}
    <nav className="rx-nav" aria-label="Main">{/* before the first game Friends and Rewards wait quietly (still open) */}
      <span className="rx-rail-mark" aria-hidden="true"><img src="/brand/ambaro-elephant.webp" alt="" width={480} height={403} /></span>
      {NAV.map(n => n.id === "play"
        ? <button key="play" type="button" className="rx-navplay" aria-label={`Play ${games.find(g => g.id === game)?.name ?? ""}`} onClick={() => onOpen(game)}><Icon name="play" size={28} />PLAY</button>
        : <button key={n.id} type="button" className={`rx-navbtn${tab === n.id ? " on" : ""}${quiet && (n.id === "friends" || n.id === "rewards") ? " quiet" : ""}`} aria-current={tab === n.id ? "page" : undefined} onClick={() => onTab(n.id as AppTab)}>
            <Icon name={n.icon} size={25} />{n.label}{n.id === "rewards" && !quiet && <RewardsDot />}{n.id === "profile" && <BadgesDot />}
          </button>)}
    </nav>
    {earned && <EarnedDialog e={earned} onClose={() => {
      const ms = flyCoins(document.querySelector(".rx-earned .rx-pill")?.getBoundingClientRect() ?? null);
      setEarned(null);
      window.setTimeout(() => window.dispatchEvent(new CustomEvent("rc:coins-release")), Math.max(0, ms - 350));
      /* the first finished game: offer to save it, once, to guests */
      if (isSupabaseConfigured && (!acctSession || acctGuest)) {
        let asked = true;
        try { asked = !!window.localStorage.getItem(SAVE_ASKED); if (!asked) window.localStorage.setItem(SAVE_ASKED, "1"); } catch { /* storage off */ }
        if (!asked) window.setTimeout(() => setSaveAsk(true), Math.max(600, ms + 200));
      }
    }} />}
    {picking && <AvatarPicker onClose={() => setPicking(false)} name={acctName ?? undefined} />}
    {genderOpen && <AxSheet title="Your gender" onClose={() => setGenderOpen(false)}>
      <p>We use it to show you avatars for your gender first.</p>
      <GenderChips value={gender} onPick={g => { setMyGender(g); setGenderOpen(false); }} />
    </AxSheet>}
    {acct && <AccountMenu onClose={() => setAcct(false)} onAvatar={() => { setAcct(false); setPicking(true); }} onProfile={() => { setAcct(false); onTab("profile"); }} />}
    {welcome && ready && <Welcome onDone={signIn => {
      setWelcome(false);
      try { window.localStorage.setItem(ONBOARD_KEY, "1"); } catch { /* storage off */ }
      if (signIn) openAuth("signin"); else startFirstDays();
    }} />}
    {saveAsk && <SaveAsk onClose={() => setSaveAsk(false)} />}
    {remindAsk && !saveAsk && !earned && <ReminderAsk onClose={() => setRemindAsk(false)} />}
  </div>;
}

/* ---------- first launch: one screen (welcome and today's gift) ----------
   Nothing to choose here: a guest plays as the elephant. Gender and avatar are chosen when making an account
   (auth/AuthPanel.tsx), and anyone can change the avatar later in Profile. */
const ONBOARD_KEY = "rc-onboarded";
function Welcome({ onDone }: { onDone: (signIn: boolean) => void }) {
  const w = useWallet();
  const daily = R.dailyStatus(w, Date.now());
  const start = () => {
    setMyAvatar("a0");
    if (!daily.done) { const c = claimDaily(); if (c) { uiSfx("gift"); toast(`+${fmtCoins(c)} · Today's gift`); } }
    buzz(20);
    onDone(false);
  };
  return <div className="rx-scrim rx-welcome" role="presentation">
    <div className="rx-wl-card rx-wl-one rx-wl-plain" role="dialog" aria-modal="true" aria-labelledby="rx-wl-t">
      <img className="rx-wl-logo" src="/brand/ambaro-elephant.webp" alt="" width={480} height={403} />
      <h2 id="rx-wl-t">Welcome to Ambaro</h2>
      <p className="rx-wl-sub">EKAH, Ludo, Snakes &amp; Ladders, Chess, Sudoku and Word Puzzle. Play with friends or the computer.</p>
      <button type="button" className="rx-btn rx-saffron rx-wide rx-wl-go" onClick={start}>
        START{!daily.done && <> · +{fmtCoins(daily.coins)} <Coin size={22} /></>}
      </button>
      <button type="button" className="ax-link" onClick={() => onDone(true)}>I have an account · Sign in</button>
    </div>
  </div>;
}

/* Asked once, after the first finished game: keep the coins and wins with a free account. */
const SAVE_ASKED = "rc-save-asked";
function SaveAsk({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const m = await createAccount(name, pw);
    setBusy(false);
    if (m) { setErr(m); return; }
    void rememberUser(name.trim()); void offerToSave(name.trim(), pw);
    toast(`Saved · Welcome, ${name.trim()}!`);
    onClose();
  };
  return <AxSheet title="Save your coins and wins" onClose={onClose}>
    <p>You finished your first game! Make a free account so nothing is lost if you change phones.</p>
    <form className="ax-form" onSubmit={e => void save(e)}>
      <label>Username<input name="username" id="rc-username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={16} value={name} onChange={e => setName(e.target.value.replace(/\s/g, ""))} placeholder="e.g. RaviKing" /></label>
      <label>Password<span className="ax-pw"><input name="password" id="rc-password" type={show ? "text" : "password"} autoComplete="new-password" minLength={6} value={pw} onChange={e => setPw(e.target.value)} placeholder="At least 6 characters" />
        <button type="button" onClick={() => setShow(v => !v)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}><EyeIcon open={!show} /></button></span></label>
      {err && <p className="ax-err" role="alert">{err}</p>}
      <button className="rx-btn rx-saffron rx-wide" type="submit" disabled={busy || !name || pw.length < 6}>{busy ? "PLEASE WAIT…" : "CREATE ACCOUNT"}</button>
      <button type="button" className="ax-link" onClick={onClose}>Later</button>
    </form>
  </AxSheet>;
}

/* Players who had the app before gender was asked: one sheet, once, that closes only after they choose. */
/* The avatar at the top left of Home: guests get Create account and Sign in, signed-in players their account at a
   glance with My profile and Sign out. */
function AccountMenu({ onClose, onAvatar, onProfile }: { onClose: () => void; onAvatar: () => void; onProfile: () => void }) {
  const { username, session, guest } = useAccount();
  const av = useMyAvatar();
  const w = useWallet();
  const lv = R.levelOf(w.xp);
  const signedIn = !!session && !guest;
  const [out, setOut] = useState(false);
  return <AxSheet title={signedIn ? "Your account" : "Guest"} onClose={onClose}>
    <div className="ax-who"><Avatar id={av} size={52} name={username ?? "Guest"} />
      <span><strong>{signedIn ? username ?? "Player" : "Playing as a guest"}</strong><small>{signedIn ? `Level ${lv.level} · ${joined(session.user.created_at)}Saved ✓` : "Your progress is only on this phone"}</small></span></div>
    {signedIn ? <>
      <section className="rx-card-box rx-list ax-list">
        <button type="button" className="rx-row rx-link" onClick={onProfile}><Icon name="user" size={20} /><span className="rx-row-text"><strong>My profile</strong></span><Icon name="chevron" size={18} /></button>
        <button type="button" className="rx-row rx-link" onClick={onAvatar}><Icon name="star" size={20} /><span className="rx-row-text"><strong>Change avatar</strong></span><Icon name="chevron" size={18} /></button>
        <button type="button" className="rx-row rx-link" onClick={() => setOut(true)}><Icon name="lock" size={20} /><span className="rx-row-text"><strong>Sign out</strong></span><Icon name="chevron" size={18} /></button>
      </section>
      {out && <div className="ax-confirm"><p>Sign out? Your progress stays safe in your account.</p>
        <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { void loadSupabase().then(c => c?.auth.signOut()); onClose(); }}>SIGN OUT</button>
        <button type="button" className="ax-ghost" onClick={() => setOut(false)}>Cancel</button></div>}
    </> : <>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { onClose(); openAuth("signup"); }}>CREATE ACCOUNT</button>
      <button type="button" className="ax-ghost" onClick={() => { onClose(); openAuth("signin"); }}>Sign in</button>
      <button type="button" className="ax-link" onClick={onAvatar}>Change avatar</button>
    </>}
  </AxSheet>;
}

function BadgesDot() {
  const w = useWallet();
  const n = R.achievementView(w).filter(a => a.done && !a.claimed).length;
  return n ? <span className="rx-dot" aria-label={`${n} badge rewards to collect`}>{n}</span> : null;
}
function RewardsDot() {
  const w = useWallet(), now = useNow(30_000);
  const m = R.missionView(w, now);
  const n = (R.dailyStatus(w, now).done ? 0 : 1) + (R.chestStatus(w, now).ready ? 1 : 0) + m.list.filter(x => x.done && !x.claimed).length + (m.bonusReady ? 1 : 0);
  return n ? <span className="rx-dot" aria-label={`${n} rewards to collect`}>{n}</span> : null;
}

/* One header row (design pick "B"): avatar on the left, the Ambaro logo in the middle, coins on the right.
   Settings live in the Profile tab on phones; tablets and desktop also show the gear here. */
function Hud({ onTab, onAvatar }: { onTab: (t: AppTab) => void; onAvatar: () => void }) {
  const w = useWallet();
  const { username, guest, session } = useAccount();
  const av = useMyAvatar(), frame = useMyFrame();
  const lv = R.levelOf(w.xp);
  const name = username ?? (session && !guest ? "Player" : "Guest");
  return <header className="rx-hud">
    <button type="button" className="rx-me" onClick={onAvatar} aria-label={`${name}, level ${lv.level}. ${session && !guest ? "Your account" : "Sign in or create an account"}`}>
      <span className="rx-avatar"><Framed frame={frame} owned={w.owned}><Avatar id={av} size={44} name={name} /></Framed><b>{lv.level}</b>{!(session && !guest) && <i className="ax-tag">Sign in</i>}</span>
    </button>
    <h1 className="rx-logo"><img src="/brand/ambaro-logo.webp" alt="Ambaro" width={960} height={326} /></h1>
    <div className="rx-hud-end">
      <button type="button" className="rx-coins" onClick={() => onTab("rewards")} aria-label={`${w.coins} coins. Earn more in Rewards`}>
        <Coin size={24} /><CoinCount coins={w.coins} />
      </button>
      <button type="button" className="rx-gear" onClick={() => onTab("settings")} aria-label="Settings"><Icon name="gear" size={22} /></button>
    </div>
  </header>;
}

/* "A new version is ready" (lib/appUpdate.ts): only when a release needs a new app from the Play Store. A build too old
   for online rooms gets the same banner without the close button (and the full-screen notice from rc-chat.js). */
function UpdateBanner() {
  const u = useAppUpdate();
  if (u.level === "none" || (u.level === "soft" && u.hidden)) return null;
  const must = u.level === "must";
  return <div className={`rx-upd${must ? " must" : ""}`} role="status">
    <span className="rx-upd-text"><strong>{must ? "Update needed for online rooms" : "A new version is ready"}</strong><small>{u.note || (must ? "Games against the computer still work" : "New features and fixes")}</small></span>
    <button type="button" className="rx-upd-go" onClick={openStore}>Update</button>
    {!must && <button type="button" className="rx-upd-x" aria-label="Hide for now" onClick={hideUpdateBanner}>×</button>}
  </div>;
}

/* ---------- a simpler first day ----------
   A brand-new player (one who taps START on the welcome screen) gets a quieter Home: one "Start here" card until the
   first finished game, then the extras arrive a day at a time (day 1 missions, day 2 shop and daily gift). From the
   third day Home is the normal one. Players who already had the app never get the key, so they see no change. Only Home
   is quieter: every tab and game still opens as before. */
const FIRST_KEY = "rc-first-days";
const dayNo = (t: number) => { const d = new Date(t); return Math.floor((t - d.getTimezoneOffset() * 60000) / 86400000); };
function startFirstDays() {
  try { if (!window.localStorage.getItem(FIRST_KEY)) window.localStorage.setItem(FIRST_KEY, JSON.stringify({ at: Date.now() })); } catch { /* storage off */ }
}
type FirstDays = { played: boolean; day: number; last: GameId | null };
function firstDays(now: number): FirstDays | null {
  try {
    const at = (JSON.parse(window.localStorage.getItem(FIRST_KEY) ?? "null") as { at?: number } | null)?.at;
    if (!at) return null;
    // a finished game in any of the six (rcTally keeps rc-stats:<game>, online games included)
    const played = Object.keys(window.localStorage).some(k => k.startsWith("rc-stats:") && (JSON.parse(window.localStorage.getItem(k) ?? "null")?.played ?? 0) > 0);
    const day = Math.max(0, dayNo(now) - dayNo(at));
    if ((played && day >= 2) || day >= 7) return null;          // day 3 on: the normal Home (or a week on without a game)
    const last = (JSON.parse(window.localStorage.getItem("rc-last-game") ?? "null") as { g?: GameId } | null)?.g ?? null;
    return { played, day, last };
  } catch { return null; }
}
function useFirstDays() { const now = useNow(30_000); return firstDays(now); }

function StartHere({ game, onPlay, onFriends }: { game: GameId; onPlay: () => void; onFriends: (() => void) | null }) {
  const name = TILES.find(t => t.id === game)?.name ?? game;
  return <section className="rx-fd-start" aria-label="Start here">
    <small className="rx-fd-kicker">START HERE</small>
    <h2>Your first game: {name} {game === "sudoku" || game === "words" ? "" : "vs computer"}</h2>
    <p>{game === "sudoku" || game === "words" ? "Start with an easy one." : "An easy computer to start."} Win or lose, you earn coins.</p>
    <div className="rx-fd-chips">{FIRST_MIN[game] && <span>{FIRST_MIN[game]}</span>}<span>Coins for playing</span><span>Works offline</span></div>
    <button type="button" className="rx-btn rx-saffron rx-wide" onClick={onPlay}><Icon name="play" size={22} />PLAY</button>
    {onFriends && <button type="button" className="ax-link rx-fd-friends" onClick={onFriends}>Playing with friends? Open a room</button>}
  </section>;
}
const FIRST_MIN: Partial<Record<GameId, string>> = { ludo: "About 5 min", snakes: "About 3 min", ekah: "About 5 min", chess: "About 10 min", sudoku: "About 5 min", words: "About 2 min" };

function FirstDaysStrip({ fd }: { fd: FirstDays }) {
  const days = [["Day 1", "First game + missions"], ["Day 2", "Shop + daily gift"], ["Day 3", "Events, season pass, leaderboard"]];
  return <section className="rx-fd-strip" aria-label="Your first 3 days">
    <small className="rx-fd-title">YOUR FIRST 3 DAYS</small>
    <ol>{days.map(([d, t], i) => <li key={d} className={i < fd.day || (i === 0 && fd.played) ? "done" : i === fd.day ? "now" : ""}>
      <b>{d}{(i < fd.day || (i === 0 && fd.played)) && <Icon name="check" size={13} />}</b><span>{t}</span></li>)}</ol>
  </section>;
}

function FirstLock({ text }: { text: string }) {
  return <div className="rx-fd-lock"><span className="rx-fd-lock-ico"><Icon name="lock" size={18} /></span><span>{text}</span></div>;
}

/* ---------- home: the Game Stage ---------- */
function HomeStage({ games, game, onPick, onOpen, onTab, onFriends, onTurn }: {
  games: GameId[]; game: GameId; onPick: (id: GameId) => void; onOpen: (id: GameId) => void; onTab: (t: AppTab) => void; onFriends: (g: RoomGame | "chess") => void; onTurn: (g: TurnGame) => void;
}) {
  const tile = TILES.find(t => t.id === game)!;
  const resume = findResume();
  const room = resume && resume.code && resume.id === game ? resume : null;
  const saved = !room && (SAVED[game]?.() ?? false);
  const rankLine = useMyRankLine();
  const wordLine = useWordLine();
  const roomGame = RESUME.some(r => r.id === game && isListed(r.id)) ? (game as RoomGame) : null;

  const label = (id: GameId) => TILES.find(t => t.id === id)?.name ?? id;
  const fd = useFirstDays();
  const friends = () => { if (game === "chess") onFriends("chess"); else if (roomGame) onFriends(roomGame); };
  const other: GameId = fd?.last === "snakes" ? "ludo" : "snakes";
  return <div className="rx-page rx-home">
    <UpdateBanner />
    <YourTurnCard onPlay={onTurn} onAll={() => onTab("friends")} />
    <Glider items={games} selected={game} label={label}
      onSelect={id => { onPick(id); buzz(8); }} onOpen={onOpen}
      render={id => {
        const r = resume && resume.code && resume.id === id ? resume : null;
        const sv = !r && (SAVED[id]?.() ?? false);
        return <>
          <span className="rx-card-art">{ART[id]()}</span>
          <span className="rx-card-shade" aria-hidden="true" />
          {(r || sv) && <span className="rx-badge green">● {r ? `Room ${r.code}` : "Continue"}</span>}
          <span className="rx-badge dark">{PLAYERS[id]}</span>
          <span className="rx-ribbon"><span>{label(id)}</span></span>
        </>;
      }} />
    <GliderDots items={games} selected={game} label={label} onSelect={id => { onPick(id); buzz(8); }} />

    {fd && !fd.played ? <div className="rx-actions">
      {room && <button type="button" className="rx-slim rx-slim-live" onClick={() => onOpen(game)}>
        <span className="rx-slim-ico"><Icon name="play" size={18} /></span>
        <span className="rx-slim-text"><strong>Back to your room</strong><small>{tile.name} · Room {room.code}</small></span>
        <Icon name="chevron" size={18} />
      </button>}
      <StartHere game={game} onPlay={() => onOpen(game)} onFriends={roomGame || game === "chess" ? friends : null} />
      <FirstLock text="Missions, events and the shop show up here after your first game" />
    </div> : fd ? <div className="rx-actions">
      <div className="rx-two">
        <button type="button" className="rx-btn rx-green" onClick={() => onOpen(game)}><Icon name="bot" size={20} />{saved ? "Continue" : SOLO[game] ?? "vs Computer"}</button>
        <button type="button" className="rx-btn rx-blue" disabled={!roomGame && game !== "chess"} onClick={friends}><Icon name="friends" size={20} />With Friends</button>
      </div>
      {room && <button type="button" className="rx-slim rx-slim-live" onClick={() => onOpen(game)}>
        <span className="rx-slim-ico"><Icon name="play" size={18} /></span>
        <span className="rx-slim-text"><strong>Back to your room</strong><small>{tile.name} · Room {room.code}</small></span>
        <Icon name="chevron" size={18} />
      </button>}
      <FirstDaysStrip fd={fd} />
      <section className="rx-fd-new" aria-label="New today">
        <small className="rx-fd-kicker">NEW TODAY</small>
        {fd.day === 0 ? <><h2>Daily missions are open</h2><p>3 small goals each day, like winning a game or solving a puzzle. Each one pays coins.</p></>
          : <><h2>Shop and daily gift</h2><p>Collect a gift every day, and spend your coins on new looks for your games.</p></>}
        <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => onTab("rewards")}>{fd.day === 0 ? "SEE MISSIONS" : "OPEN REWARDS"}</button>
      </section>
      {fd.day >= 1 && <MissionsRow onOpen={() => onTab("rewards")} />}
      <button type="button" className="rx-slim" onClick={() => { onPick(other); onOpen(other); }}>
        <span className="rx-slim-ico"><Icon name="play" size={18} /></span>
        <span className="rx-slim-text"><strong>Try another game</strong><small>{other === "snakes" ? "Snakes & Ladders: 3 min, pure fun" : "Ludo: race your tokens home"}</small></span>
        <Icon name="chevron" size={18} />
      </button>
      <FirstLock text={fd.day === 0 ? "Shop and daily gift: new tomorrow" : "Events, season pass and leaderboard: new tomorrow"} />
    </div> : <div className="rx-actions">
      <div className="rx-two">
        <button type="button" className="rx-btn rx-green" onClick={() => onOpen(game)}><Icon name="bot" size={20} />{saved ? "Continue" : SOLO[game] ?? "vs Computer"}</button>
        <button type="button" className="rx-btn rx-blue" disabled={!roomGame && game !== "chess"} onClick={() => { if (game === "chess") onFriends("chess"); else if (roomGame) onFriends(roomGame); }}><Icon name="friends" size={20} />With Friends</button>
      </div>
      {room && <button type="button" className="rx-slim rx-slim-live" onClick={() => onOpen(game)}>
        <span className="rx-slim-ico"><Icon name="play" size={18} /></span>
        <span className="rx-slim-text"><strong>Back to your room</strong><small>{tile.name} · Room {room.code}</small></span>
        <Icon name="chevron" size={18} />
      </button>}
      <EventBanner onOpen={onOpen} />
      <PlayAgainRow onOpen={onOpen} />
      <MissionsRow onOpen={() => onTab("rewards")} />
      <button type="button" className="rx-slim" onClick={() => onTab("leaderboard")}>
        <span className="rx-slim-ico"><Icon name="trophy" size={18} /></span>
        <span className="rx-slim-text"><strong>Leaderboard</strong><small>{rankLine}</small></span>
        <Icon name="chevron" size={18} />
      </button>
      <a className="rx-slim" href={pageHref("/words/?tab=today")}>
        <span className="rx-slim-ico word">Aa</span>
        <span className="rx-slim-text"><strong>Word of the Day</strong><small>{wordLine}</small></span>
        <Icon name="chevron" size={18} />
      </a>
    </div>}
  </div>;
}

/* "Play again": the last game played against the computer (public/app-mode.js rcTally, rc-last-game), started again in
   one tap with the same settings: the React games read sessionStorage rc-autostart, the others open with ?play=1. Hidden
   when that game has a saved game (Home's Continue covers it) or it was more than 3 days ago. */
const AGAIN: Partial<Record<GameId, string>> = { ludo: "vs Computer", snakes: "vs Computer", ekah: "vs Computer", chess: "vs Computer", sudoku: "a new puzzle", words: "the next level" };
function PlayAgainRow({ onOpen }: { onOpen: (id: GameId) => void }) {
  let last: { g: GameId; at: number } | null = null;
  try { last = JSON.parse(window.localStorage.getItem("rc-last-game") ?? "null"); } catch { /* none */ }
  if (!last || !AGAIN[last.g] || !isListed(last.g) || Date.now() - last.at > 3 * 86400000 || (SAVED[last.g]?.() ?? false)) return null;
  const g = last.g, name = TILES.find(t => t.id === g)?.name ?? g;
  const go = () => {
    if (g === "ludo" || g === "snakes") { try { window.sessionStorage.setItem("rc-autostart", g); } catch { /* storage off */ } onOpen(g); return; }
    const url = pageHref(`/${g}/?play=1`), nav = (window as unknown as { rcNavigate?: (u: string) => void }).rcNavigate;
    if (nav) nav(url); else window.location.href = url;
  };
  return <button type="button" className="rx-slim rx-again" onClick={go}>
    <span className="rx-slim-ico"><Icon name="play" size={18} /></span>
    <span className="rx-slim-text"><strong>Play again</strong><small>{name} · {AGAIN[g]}</small></span>
    <Icon name="chevron" size={18} />
  </button>;
}

/* The week's event on Home: one game in the spotlight, double coins on its wins, 5 wins for the badge. */
function EventBanner({ onOpen }: { onOpen: (id: GameId) => void }) {
  const w = useWallet(), now = useNow(60_000);
  const e = R.eventView(w, now);
  if (!isListed(e.g as GameId)) return null;
  const days = Math.ceil(e.endsIn / 86_400_000);
  const ends = days <= 1 ? "Ends tonight" : `${days} days left`;
  return <section className="rx-event" aria-label={`${e.name} Week`}>
    <span className="rx-event-art" aria-hidden="true">{ART[e.g as GameId]?.()}</span>
    <div className="rx-event-text">
      <strong>{e.name} Week</strong>
      <p>{e.claimed ? "You're this week's champion!" : <><b>2× coins</b> on every win · win {e.goal} for a badge</>}</p>
      <div className="rx-event-bar"><span className="rx-xpbar" aria-hidden="true"><span style={{ width: `${(e.wins / e.goal) * 100}%` }} /></span><b>{e.wins} of {e.goal}</b></div>
      <small className="rx-event-ends">{e.claimed ? "A new game comes on Monday" : ends}</small>
    </div>
    {e.done && !e.claimed
      ? <button type="button" className="rx-btn rx-saffron rx-sm" onClick={() => { uiSfx("gift"); earn(claimEvent(), `${e.name} Week`); }}><Coin size={18} />{e.coins}</button>
      : !e.claimed && <button type="button" className="rx-btn rx-saffron rx-sm" onClick={() => onOpen(e.g as GameId)}>PLAY</button>}
  </section>;
}

/* The month's free season pass in Rewards: 30 levels, filled by the XP of any game. */
function SeasonCard() {
  const w = useWallet(), now = useNow(60_000);
  const s = R.seasonView(w, now);
  const from = Math.max(1, Math.min(R.SEASON_LEVELS - 4, s.level - 1));
  const track = Array.from({ length: 5 }, (_, i) => from + i);
  const nextBig = Array.from({ length: R.SEASON_LEVELS }, (_, i) => i + 1).find(l => l > s.level && l % 5 === 0);
  return <section className="rx-card-box rx-season" aria-label={s.name}>
    <div className="rx-season-head"><strong>{s.name}</strong><small>{s.daysLeft} day{s.daysLeft > 1 ? "s" : ""} left</small></div>
    <p className="rx-season-lvl"><b>Level {s.level} of {R.SEASON_LEVELS}</b>{s.level < R.SEASON_LEVELS && <span> · {s.into} of {R.SEASON_XP} XP to level {s.level + 1}</span>}</p>
    <span className="rx-xpbar big" aria-hidden="true"><span style={{ width: `${Math.round((s.into / R.SEASON_XP) * 100)}%` }} /></span>
    <ol className="rx-track">
      {track.map(l => <li key={l} className={`${s.got.includes(l) ? "got" : l <= s.level ? "ready" : ""}${l % 5 === 0 ? " big" : ""}`}>
        <span>{s.got.includes(l) ? <Icon name="check" size={18} /> : <Coin size={l % 5 === 0 ? 24 : 18} />}</span>
        <b>{R.seasonReward(l)}</b><small>Level {l}</small>
      </li>)}
    </ol>
    {s.ready.length > 0
      ? <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { uiSfx("gift"); earn(claimSeason(), "season pass"); }}>COLLECT {fmtCoins(s.readyCoins)}</button>
      : <p className="rx-small">{nextBig ? `Level ${nextBig} gives ${R.seasonReward(nextBig)} coins. ` : ""}Every game fills the bar: a win gives the most. Free for everyone; it starts again on the 1st.</p>}
  </section>;
}

/* Today's three missions on Home: how many are done, the next one to do, and coins waiting to be collected in Rewards. */
function MissionsRow({ onOpen }: { onOpen: () => void }) {
  const w = useWallet();
  const m = R.missionView(w, Date.now());
  const done = m.list.filter(x => x.done).length, waiting = m.list.filter(x => x.done && !x.claimed).length + (m.bonusReady ? 1 : 0);
  const next = m.list.find(x => !x.done);
  return <button type="button" className={`rx-slim rx-missions-row${waiting ? " ready" : ""}`} onClick={onOpen}>
    <span className="rx-slim-ico"><Icon name="target" size={18} /></span>
    <span className="rx-slim-text"><strong>Today's missions · {done}/{m.list.length}</strong>
      <small>{waiting ? `${waiting} reward${waiting > 1 ? "s" : ""} to collect` : next ? `${next.text}${next.goal > 1 ? ` (${next.progress}/${next.goal})` : ""}` : "All done for today. New ones tomorrow"}</small>
      <span className="rx-mbar" aria-hidden="true">{m.list.map(x => <i key={x.id} className={x.done ? "on" : ""} style={{ ["--p" as string]: `${Math.round(x.progress / x.goal * 100)}%` } as CSSProperties} />)}</span>
    </span>
    {waiting ? <span className="rx-mready">{waiting}</span> : <Icon name="chevron" size={18} />}
  </button>;
}

/* The wallet number at the top of Home. While a rewards card is open it holds back the coins just won
   (rc:coins-hold); when they are collected they fly into the wallet and the number ticks up (rc:coins-release). */
function CoinCount({ coins }: { coins: number }) {
  const [hold, setHold] = useState(0);
  useEffect(() => {
    const h = (e: Event) => setHold(Math.max(0, Number((e as CustomEvent<number>).detail) || 0));
    const r = () => setHold(0);
    window.addEventListener("rc:coins-hold", h); window.addEventListener("rc:coins-release", r);
    return () => { window.removeEventListener("rc:coins-hold", h); window.removeEventListener("rc:coins-release", r); };
  }, []);
  const target = Math.max(0, coins - hold);
  const [shown, setShown] = useState(target);
  const shownRef = useRef(shown); shownRef.current = shown;
  useEffect(() => {
    const from = shownRef.current;
    if (target <= from || motionReduced()) { setShown(target); return; }
    let raf = 0; const t0 = performance.now(), dur = 700;
    const step = (now: number) => { const k = Math.min(1, (now - t0) / dur); setShown(Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return <span>{fmtCoins(shown)}</span>;
}
/** A handful of coins flies from `from` into the wallet at the top of Home. */
function flyCoins(from: DOMRect | null) {
  const to = document.querySelector(".rx-coins")?.getBoundingClientRect();
  if (!from || !to || motionReduced()) return 0;
  for (let i = 0; i < 6; i++) {
    const c = document.createElement("img");
    c.src = "/brand/coin.webp"; c.alt = ""; c.className = "rx-flycoin";
    c.style.left = `${from.left + from.width / 2 - 13 + (i - 2.5) * 6}px`; c.style.top = `${from.top + from.height / 2 - 13}px`;
    document.body.appendChild(c);
    const dx = to.left + 12 - (from.left + from.width / 2 - 13 + (i - 2.5) * 6), dy = to.top + to.height / 2 - 13 - (from.top + from.height / 2 - 13);
    const a = c.animate([{ transform: "translate(0,0) scale(1.3)", opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 40}px) scale(1.1)`, opacity: 1, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(.7)`, opacity: .9 }],
      { duration: 650, delay: i * 70, easing: "cubic-bezier(.5,0,.4,1)", fill: "forwards" });
    a.onfinish = () => c.remove();
  }
  uiSfx("coins", { delay: .45 });   // as the first coins reach the wallet
  try { navigator.vibrate?.(12); } catch { /* none */ }
  return 650 + 5 * 70;
}

function EarnedDialog({ e, onClose }: { e: Earned; onClose: () => void }) {
  return <div className="rx-scrim" role="presentation" onClick={onClose}>
    <div className="rx-dialog rx-earned" role="dialog" aria-modal="true" aria-labelledby="rx-earned-t" onClick={x => x.stopPropagation()}>
      <span className="rx-rays" aria-hidden="true" />
      <h2 id="rx-earned-t">{e.levelUp ? `Level ${e.levelUp}!` : e.wins ? "Well played!" : "Game rewards"}</h2>
      <p>{e.games === 1 ? "From your last game" : `From your last ${e.games} games`}{e.wins ? ` · ${e.wins} win${e.wins > 1 ? "s" : ""}` : ""}</p>
      <div className="rx-earned-row">
        <span className="rx-pill"><Coin size={26} />+{fmtCoins(e.coins)}</span>
        <span className="rx-pill gold"><Icon name="star" size={20} />+{e.xp} XP</span>
      </div>
      {e.levelUp && <p className="rx-small">New level reached. Check Rewards for looks you can unlock.</p>}
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={onClose} autoFocus>COLLECT</button>
    </div>
  </div>;
}

/* ---------- rewards ---------- */
function RewardsTab() {
  const w = useWallet(), now = useNow();
  const lv = R.levelOf(w.xp);
  const daily = R.dailyStatus(w, now), chest = R.chestStatus(w, now), m = R.missionView(w, now);
  const next = R.SHOP.filter(s => s.id.startsWith("bg-") && !w.owned.includes(s.id)).sort((a, b) => a.level - b.level)[0];
  return <div className="rx-page rx-rewards">
    <h1 className="rx-title">Rewards</h1>

    <section className="rx-card-box rx-level" aria-label="Your level">
      <span className="rx-level-badge"><small>LEVEL</small>{lv.level}</span>
      <div className="rx-level-text">
        <strong>{fmtCoins(lv.into)} / {fmtCoins(lv.need)} XP</strong>
        <span className="rx-xpbar big" aria-hidden="true"><span style={{ width: `${Math.round(lv.pct * 100)}%` }} /></span>
        <small>{next ? `${next.name} unlocks free at level ${next.level}` : "Every game gives XP: a win gives more"}</small>
      </div>
    </section>

    <h2 className="rx-kicker">DAILY GIFT</h2>
    <section className="rx-card-box rx-ladder" aria-label="Daily gift ladder">
      <p className="rx-ladder-head"><b>Day {daily.index + 1} of 7</b>{daily.done && <span> · come back tomorrow for {R.DAILY_REWARDS[(daily.index + 1) % R.DAILY_REWARDS.length]}</span>}</p>
      <ol className="rx-cal">
        {R.DAILY_REWARDS.map((c, k) => {
          const got = daily.done ? k <= daily.index : k < daily.index, today = k === daily.index, last = k === R.DAILY_REWARDS.length - 1;
          return <li key={k} className={`${got ? "got" : ""}${today ? (daily.done ? " now" : " today") : ""}${last ? " big chest" : ""}`}>
            <small>{today && !daily.done ? "Today" : `Day ${k + 1}`}</small>
            {got ? <Icon name="check" size={22} /> : last ? <Icon name="gift" size={30} /> : <Coin size={24} />}
            <b>{last ? <>Chest · {c}</> : c}</b>
          </li>;
        })}
      </ol>
      {!daily.done && <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { uiSfx("gift"); earn(claimDaily(), daily.chest ? "day 7 chest" : `day ${daily.index + 1} gift`); }}>{daily.chest ? `OPEN THE CHEST · ${daily.coins}` : `COLLECT ${daily.coins}`}</button>}
      <p className="rx-small">{daily.missed && !daily.done ? "You missed a day, so you slipped back one step. Keep climbing!" : "Miss a day? You go back one step, not to Day 1."}</p>
    </section>

    <h2 className="rx-kicker">FREE GIFT</h2>
    <section className="rx-card-box rx-chest" aria-label="Free gift">
      <span className="rx-chest-ico"><Icon name="gift" size={34} /></span>
      <div><strong>{chest.ready ? `${chest.ready} free gift${chest.ready > 1 ? "s" : ""} ready` : "Next free gift"}</strong>
        <small>{chest.ready ? `${R.CHEST_COINS} coins in each. A new one every 4 hours.` : chest.nextAt ? `Opens in ${left(chest.nextAt - now)}` : ""}</small></div>
      <button type="button" className="rx-btn rx-saffron" disabled={!chest.ready} onClick={() => { uiSfx("gift"); earn(claimChest(), "free gift"); }}>OPEN</button>
    </section>

    <h2 className="rx-kicker">TODAY'S MISSIONS</h2>
    <section className="rx-card-box rx-missions" aria-label="Today's missions">
      {m.list.map(x => <div key={x.id} className="rx-mission">
        <div><strong>{x.text}</strong><span className="rx-xpbar" aria-hidden="true"><span style={{ width: `${(x.progress / x.goal) * 100}%` }} /></span><small>{x.progress}/{x.goal}</small></div>
        {x.claimed ? <span className="rx-done"><Icon name="check" size={18} />Done</span>
          : <button type="button" className="rx-btn rx-saffron rx-sm" disabled={!x.done} onClick={() => earn(claimMission(x.id), "mission")}><Coin size={18} />{R.MISSION_COINS}</button>}
      </div>)}
      <div className="rx-mission bonus">
        <div><strong>All three done</strong><small>Bonus gift</small></div>
        {m.bonusClaimed ? <span className="rx-done"><Icon name="check" size={18} />Done</span>
          : <button type="button" className="rx-btn rx-saffron rx-sm" disabled={!m.bonusReady} onClick={() => earn(claimMission("bonus"), "mission bonus")}><Coin size={18} />{R.MISSION_BONUS}</button>}
      </div>
    </section>

    <h2 className="rx-kicker">SEASON PASS</h2>
    <SeasonCard />

    <h2 className="rx-kicker">SPEND COINS</h2>
    <LookPicker />
    <GameLooks />
    <p className="rx-note">Coins are earned by playing and spent only on looks. They can't be bought, cashed out or used to bet.</p>
  </div>;
}

function LookPicker() {
  const w = useWallet(), bg = useBg();
  const [ask, setAsk] = useState<R.ShopItem | null>(null);
  const [won, setWon] = useState<typeof BGS[number] | null>(null);   // a picture theme just unlocked: its moment
  const shown = w.owned.includes(bg) ? bg : BGS[0].id;
  const star = BGS.find(b => b.art && b.id !== shown);   // the picture theme, shown big until it's the one in use
  const starS = star && R.unlockStatus(w, star.id);
  return <section className="rx-card-box" aria-label="Background colour">
    <strong className="rx-box-title">Background colour</strong>
    {star && starS && <div className="rx-feature" style={{ backgroundImage: `linear-gradient(90deg,rgba(3,26,21,.95) 0%,rgba(3,26,21,.6) 45%,transparent 75%),url(${star.art})` }}>
      <strong>{star.name}</strong>
      <span>A royal palace theme with painted peacock feathers</span>
      <button type="button" className="rx-feature-btn" onClick={() => starS.owned ? setBg(star.id) : starS.item && setAsk(starS.item)}>
        {starS.owned ? "USE IT" : starS.free ? "UNLOCK · FREE NOW" : <>UNLOCK · <Coin size={15} />{fmtCoins(starS.item?.price ?? 0)}</>}
      </button>
    </div>}
    <div className="rx-swatches">
      {BGS.map(b => {
        const s = R.unlockStatus(w, b.id);
        return <button key={b.id} type="button" className={`rx-swatch${shown === b.id ? " on" : ""}`} aria-pressed={shown === b.id}
          onClick={() => s.owned ? setBg(b.id) : s.item && setAsk(s.item)}>
          <span className={`rx-swatch-dot${b.art ? " art" : ""}`} style={{ background: b.art ? `url(${b.art}) 45% 25%/cover` : b.cream ? `linear-gradient(180deg, ${b.mid} 0 34%, #FFFBF3 34%, #F2DDBB)` : `radial-gradient(circle at 50% 30%, ${b.light}, ${b.mid} 60%, ${b.dark})` }}>
            {shown === b.id ? <Icon name="check" size={20} /> : !s.owned ? <Icon name="lock" size={18} /> : null}
          </span>
          <span className="rx-swatch-name">{b.name}</span>
          {!s.owned && s.item && <span className="rx-swatch-price">{s.free ? "Free now" : <><Coin size={14} />{fmtCoins(s.item.price)}</>}</span>}
        </button>;
      })}
    </div>
    {ask && (() => {
      const s = R.unlockStatus(w, ask.id);
      return <RxDialog title={`Unlock ${ask.name}?`}
        text={s.free ? `You've reached level ${ask.level}, so it's free.` : s.afford ? `It costs ${fmtCoins(ask.price)} coins. You have ${fmtCoins(w.coins)}. Or play on: it's free at level ${ask.level}.` : `It costs ${fmtCoins(ask.price)} coins and you have ${fmtCoins(w.coins)}. Keep playing to earn more, or reach level ${ask.level} to get it free.`}
        yes={s.afford ? (s.free ? "UNLOCK" : `UNLOCK · ${fmtCoins(ask.price)}`) : "OK"} no="Not now"
        onNo={() => setAsk(null)}
        onYes={() => {
          if (s.afford && unlockLook(ask.id)) {
            const art = BGS.find(b => b.id === ask.id && b.art);
            if (art) setWon(art); else { setBg(ask.id); toast(`${ask.name} unlocked`); }
          }
          setAsk(null);
        }} />;
    })()}
    {won && <div className="rx-unlock" role="dialog" aria-modal="true" aria-label={`${won.name} unlocked`}>
      <span className="rx-unlock-rays" aria-hidden="true" />
      <span className="rx-unlock-art" style={{ backgroundImage: `url(${won.art})` }} aria-hidden="true" />
      <small>NEW THEME UNLOCKED</small>
      <strong>{won.name}</strong>
      <span>Dress your whole app in royal peacock colours</span>
      <button type="button" className="rx-unlock-go" onClick={() => { setBg(won.id); setWon(null); }}>USE IT NOW</button>
      <button type="button" className="rx-unlock-later" onClick={() => setWon(null)}>Maybe later</button>
    </div>}
  </section>;
}

/* Looks for the games, bought with coins: Ludo tokens, Chess pieces, EKAH cards, a Snakes board (rules.ts SHOP). */
const LOOK_GAME: Record<string, { name: string; art: () => ReactNode }> = {
  ludo: { name: "Ludo", art: ART.ludo }, chess: { name: "Chess", art: ART.chess }, ekah: { name: "EKAH", art: ART.ekah }, snakes: { name: "Snakes & Ladders", art: ART.snakes },
  frame: { name: "Avatar frame", art: () => <span className="rx-frame-art" /> },
};
/* Shop shelves: one row of tabs, then that shelf's looks. */
const SHELVES: { id: string; name: string; has: (id: string) => boolean }[] = [
  { id: "all", name: "All", has: () => true },
  { id: "tokens", name: "Ludo tokens", has: id => id.startsWith("ludo-") },
  { id: "chess", name: "Chess", has: id => id.startsWith("chess-") },
  { id: "cards", name: "Card styles", has: id => id.startsWith("ekah-") },
  { id: "boards", name: "Boards", has: id => id.startsWith("snakes-") || id === "chess-board-marble" },
  { id: "frames", name: "Avatar frames", has: id => id.startsWith("frame-") },
];
function GameLooks() {
  const w = useWallet(), frame = useMyFrame(), av = useMyAvatar();
  const [ask, setAsk] = useState<R.ShopItem | null>(null);
  const [shelf, setShelf] = useState("all");
  const on = SHELVES.find(s => s.id === shelf) ?? SHELVES[0];
  const items = R.SHOP.filter(x => LOOK_GAME[R.lookGame(x.id)] && on.has(x.id));
  return <section className="rx-card-box" aria-label="Shop">
    <strong className="rx-box-title">Shop</strong>
    <div className="rx-shelves" role="tablist" aria-label="Shop shelves">
      {SHELVES.map(s => <button key={s.id} type="button" role="tab" aria-selected={shelf === s.id} className={shelf === s.id ? "on" : ""} onClick={() => setShelf(s.id)}>{s.name}</button>)}
    </div>
    <ul className="rx-looks">
      {items.map(x => {
        const g = LOOK_GAME[R.lookGame(x.id)], own = w.owned.includes(x.id), isFrame = x.id.startsWith("frame-");
        return <li key={x.id}>
          <span className="rx-looks-art" aria-hidden="true">{isFrame ? <span className={`av-framed ${x.id}`}><Avatar id={av} size={40} /></span> : g.art()}</span>
          <span className="rx-looks-txt"><strong>{isFrame ? FRAMES.find(f => f.id === x.id)?.name : x.name.replace(/ (chess pieces|chess board|EKAH cards|Snakes board)$/, "")}</strong><small>{g.name}{isFrame ? " · Home and Profile" : /pieces$/.test(x.name) ? " · pieces" : /cards$/.test(x.name) ? " · cards" : /board$/.test(x.name) ? " · board" : " · tokens"}</small></span>
          {own && isFrame ? <button type="button" className={`rx-btn rx-sm ${frame === x.id ? "rx-off" : "rx-saffron"}`} onClick={() => setMyFrame(frame === x.id ? "" : x.id)}>{frame === x.id ? "Take off" : "Wear"}</button>
            : own ? <span className="rx-looks-own"><Icon name="check" size={16} />Yours</span>
            : <button type="button" className="rx-btn rx-saffron rx-sm" onClick={() => setAsk(x)}><Coin size={16} />{fmtCoins(x.price)}</button>}
        </li>;
      })}
    </ul>
    {ask && (() => {
      const afford = w.coins >= ask.price;
      return <RxDialog title={`Unlock ${ask.name}?`}
        text={afford ? `It costs ${fmtCoins(ask.price)} coins. You have ${fmtCoins(w.coins)}. It's yours for good, and you can pick it in the game.` : `It costs ${fmtCoins(ask.price)} coins and you have ${fmtCoins(w.coins)}. Play games, finish missions and collect the daily gift to earn more.`}
        yes={afford ? `UNLOCK · ${fmtCoins(ask.price)}` : "OK"} no="Not now"
        onNo={() => setAsk(null)}
        onYes={() => { if (afford && unlockLook(ask.id)) { toast(`${ask.name} unlocked`); if (ask.id.startsWith("frame-")) setMyFrame(ask.id); } setAsk(null); }} />;
    })()}
  </section>;
}

/** A game sent the player here to unlock a look (public/rc-rewards.js rcLooks.ask: /?buy=<id>&back=<page>):
    take the coins and go straight back to the game, which then picks the new look. */
function BuyFromGame() {
  const ready = useWalletReady();
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search), id = q.get("buy"), back = q.get("back") || "/";
    if (!id || !ready) return;
    const safe = /^\/[a-z]+\/[^\s]*$/.test(back) && !back.startsWith("//") ? back : "/";
    const item = R.SHOP.find(x => x.id === id);
    const ok = !!item && unlockLook(id);
    setMsg(ok ? `${item!.name} unlocked` : "Not enough coins yet");
    const t = window.setTimeout(() => {
      const nav = (window as unknown as { rcNavigate?: (u: string) => void }).rcNavigate;
      if (nav) nav(pageHref(safe)); else window.location.href = pageHref(safe);
    }, ok ? 900 : 1600);
    return () => window.clearTimeout(t);
  }, [ready]);
  if (!msg) return null;
  return <div className="rx-scrim" role="presentation"><div className="rx-dialog" role="status"><h2>{msg}</h2><p>Taking you back to the game…</p></div></div>;
}

/* ---------- profile ---------- */
const STAT_GAMES: { id: string; name: string }[] = [
  { id: "ludo", name: "Ludo" }, { id: "snakes", name: "Snakes & Ladders" }, { id: "ekah", name: "EKAH" },
  { id: "chess", name: "Chess" }, { id: "sudoku", name: "Sudoku" }, { id: "words", name: "Word Puzzle" },
];
const PUZZLES = ["sudoku", "words"];
const mmss = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** My stats: one card, "All games" or one game picked from the list. Only 1st place counts as a win; a solved puzzle
    counts as won ("Solved" in Sudoku and Word Puzzle). Chess shows draws on their own. */
function StatsCard() {
  const w = useWallet();
  const [pick, setPick] = useState("all");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const games = w.life.games;
  const st = pick === "all" ? R.allStats(w.life) : R.gameStats(games[pick]);
  const puzzle = PUZZLES.includes(pick);
  const label = pick === "all" ? "All games" : STAT_GAMES.find(g => g.id === pick)?.name ?? pick;
  const cells: [string, string, string][] = pick === "chess"
    ? [["Played", fmtCoins(st.played), ""], ["Won", fmtCoins(st.won), "won"], ["Drawn", fmtCoins(st.drawn), ""], ["Lost", fmtCoins(st.lost), "lost"]]
    : [["Played", fmtCoins(st.played), ""], [puzzle ? "Solved" : "Won", fmtCoins(st.won), "won"], [puzzle ? "Not solved" : "Lost", fmtCoins(st.lost), "lost"], [puzzle ? "Solved %" : "Win %", `${st.rate}%`, "rate"]];
  let extra: string;
  if (pick === "all") {
    const best = STAT_GAMES.map(g => ({ g, w: games[g.id]?.w ?? 0 })).sort((a, b) => b.w - a.w)[0];
    extra = st.played === 0 ? "Play a game to start your stats" : best && best.w > 0 ? `Best game: ${best.g.name} · ${best.w} win${best.w === 1 ? "" : "s"}` : `${st.played} game${st.played === 1 ? "" : "s"} played so far`;
  } else if (st.played === 0 && !st.passPlay) extra = `No ${label} games yet`;
  else if (pick === "sudoku") extra = [st.bestTime ? `Best time ${mmss(st.bestTime)}` : "", `Daily puzzles: ${st.daily}`].filter(Boolean).join(" · ");
  else if (pick === "words") extra = `Daily puzzles: ${st.daily} · Best run: ${st.bestStreak}`;
  else if (pick === "chess") extra = `Win rate ${st.rate}%` + (st.won ? ` · Best win streak: ${st.bestStreak}` : "");
  else extra = [st.won ? `Best win streak: ${st.bestStreak}` : "No wins yet", st.top2 ? `Top-2 finishes: ${st.top2}` : ""].filter(Boolean).join(" · ");
  if (pick !== "all" && st.passPlay) extra += ` · Pass & Play: ${st.passPlay}`;
  const pickIt = (id: string) => { setPick(id); setOpen(false); buzz(10); };
  return <section className="rx-card-box rx-mystats" aria-label="My stats">
    <div className="rx-mystats-head">
      <h2>My stats</h2>
      <div className="rx-dd" ref={boxRef}>
        <button type="button" className="rx-dd-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen(o => !o); buzz(10); }}>
          {pick !== "all" && <img src={`/art/${pick}.svg`} alt="" width={24} height={24} />}
          <span>{label}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg>
        </button>
        {open && <div className="rx-dd-list" role="listbox" aria-label="Show stats for">
          {[{ id: "all", name: "All games" }, ...STAT_GAMES].map(g => <button key={g.id} type="button" role="option" aria-selected={pick === g.id} className={pick === g.id ? "on" : ""} onClick={() => pickIt(g.id)}>
            {g.id === "all" ? <span className="rx-dd-all"><Icon name="play" size={16} /></span> : <img src={`/art/${g.id}.svg`} alt="" width={30} height={30} />}
            <span>{g.name}</span><small>{fmtCoins(g.id === "all" ? R.allStats(w.life).played : R.gameStats(games[g.id]).played)}</small>
          </button>)}
        </div>}
      </div>
    </div>
    <div className="rx-mystats-nums">
      {cells.map(([t, v, k]) => <div key={t} className={k}><b>{v}</b><small>{t}</small></div>)}
    </div>
    <p className="rx-mystats-extra">{extra}</p>
  </section>;
}

function ProfileTab({ onTab, onAvatar, onGender }: { onTab: (t: AppTab) => void; onAvatar: () => void; onGender: () => void }) {
  const gender = useMyGender();
  const w = useWallet();
  const lv = R.levelOf(w.xp);
  const av = useMyAvatar(), frame = useMyFrame(), wl = useWallet();
  const { username, session, guest } = useAccount();
  const signedIn = !!session && !guest;
  return <div className="rx-page rx-profile">
    <h1 className="rx-title">Profile</h1>
    <button type="button" className="rx-me-card" onClick={onAvatar}>
      <Framed frame={frame} owned={wl.owned}><Avatar id={av} size={64} name={username ?? "Guest"} /></Framed>
      <span><strong>{signedIn ? username ?? "Player" : "Guest"}</strong><small className="ax-meta">{signedIn ? `${joined(session.user.created_at)}Saved ✓` : "Progress saved on this phone only"}</small><small>Tap to change your avatar</small></span>
      <Icon name="chevron" size={18} />
    </button>
    <section className="rx-stats rx-stats-2" aria-label="Level and streak">
      <div><b>{lv.level}</b><small>Level</small></div>
      <div><b>{w.streak}</b><small>Day streak</small></div>
    </section>
    <Achievements />
    <StatsCard />
    <section className="rx-card-box rx-list" aria-label="More">
      <button type="button" className="rx-row rx-link" onClick={onGender}><Icon name="user" size={20} /><span className="rx-row-text"><strong>Gender</strong><span>{GENDERS.find(g => g.id === gender)?.label ?? "Not chosen"}</span></span><span className="ax-chev">Change</span></button>
      <button type="button" className="rx-row rx-link" onClick={onAvatar}><Icon name="star" size={20} /><span className="rx-row-text"><strong>Avatar</strong><span>{av === NO_AVATAR ? "No avatar" : avatarList().find(x => x.id === av)?.name ?? ""}</span></span><span className="ax-chev">Change</span></button>
      <button type="button" className="rx-row rx-link" onClick={() => onTab("settings")}><Icon name="gear" size={20} /><span className="rx-row-text"><strong>Settings</strong></span><Icon name="chevron" size={18} /></button>
      <button type="button" className="rx-row rx-link" onClick={() => onTab("leaderboard")}><Icon name="trophy" size={20} /><span className="rx-row-text"><strong>Leaderboard</strong></span><Icon name="chevron" size={18} /></button>
    </section>
    <AccountSection />
  </div>;
}
const joined = (at?: string) => { if (!at) return ""; const d = new Date(at); return isNaN(+d) ? "" : `Joined ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} · `; };

/* Achievements: a badge for each goal (src/economy/rules.ts ACHIEVEMENTS), the medal in colour once earned, and its
   coins collected with a tap. Ready ones first, then the closest to done; collected ones last. */
function Achievements() {
  const w = useWallet();
  const [all, setAll] = useState(false);
  const list = R.achievementView(w).slice().sort((a, b) => Number(b.done && !b.claimed) - Number(a.done && !a.claimed) || Number(a.claimed) - Number(b.claimed) || b.now / b.goal - a.now / a.goal);
  const got = list.filter(a => a.claimed || a.done).length;
  const shown = all ? list : list.slice(0, 6);
  return <section className="rx-card-box rx-ach" aria-label="Achievements">
    <div className="rx-ach-head"><strong className="rx-box-title">Achievements</strong><span>{got} / {list.length}</span></div>
    <ul>{shown.map(a => <li key={a.id} className={a.claimed ? "claimed" : a.done ? "ready" : ""}>
      <span className={`rx-ach-medal${a.done ? "" : " off"}`}><AmbaroIcon name={(`medal${a.tier}`) as "medal1"} size={34} /></span>
      <span className="rx-ach-txt"><strong>{a.name}</strong><small>{a.text}</small>
        {!a.done && <span className="rx-ach-bar" aria-label={`${a.now} of ${a.goal}`}><i style={{ width: `${Math.round(a.now / a.goal * 100)}%` }} /></span>}
        {!a.done && <em>{a.now} / {a.goal}</em>}</span>
      {a.claimed ? <span className="rx-ach-done"><AmbaroIcon name="tick" size={22} /></span>
        : a.done ? <button type="button" className="rx-btn rx-saffron rx-sm" onClick={() => { const c = claimAchievement(a.id); if (c) toast(`${a.name}: +${fmtCoins(c)} coins`); }}><Coin size={16} />{fmtCoins(a.coins)}</button>
        : <span className="rx-ach-pay"><Coin size={14} />{fmtCoins(a.coins)}</span>}
    </li>)}</ul>
    {list.length > 6 && <button type="button" className="rx-ach-more" onClick={() => setAll(v => !v)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
  </section>;
}

/* ---------- friends ---------- */
const ROOM_GAME_NAMES: Record<RoomGame, string> = { ekah: "EKAH", ludo: "Ludo", snakes: "Snakes & Ladders", sudoku: "Sudoku race" };

function FriendsTab({ onOpen, onJoin, initial, onTurn, onNewTurn }: { onOpen: (id: GameId) => void; onJoin: (id: "ludo" | "snakes", code: string) => void; initial: RoomGame | null; onTurn: (g: TurnGame) => void; onNewTurn: () => void }) {
  const { username } = useAccount();
  const roomGames = RESUME.filter(r => isListed(r.id)).map(r => r.id);
  const [game, setGame] = useState<RoomGame>(initial && roomGames.includes(initial) ? initial : roomGames[0] ?? "ludo");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [resume] = useState(findResume);
  const live = resume && resume.code ? resume : null;

  const open = (g: RoomGame) => { if (g === "sudoku") openPage("/sudoku/"); else onOpen(g); };
  const join = (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(c)) { setErr("Enter the 4-letter room code."); return; }
    setErr("");
    if (game === "ekah" || game === "sudoku") { openPage(`/${game}/?room=${c}`); return; }
    onJoin(game, c);
  };

  return <div className="rx-page rx-friends">
    <h1 className="rx-title">Play with friends</h1>
    <p className="rx-note">{username ? <>Playing as <b>{username}</b>. Rooms are always free.</> : "Sign in with your username (Profile) to play rooms with friends. Rooms are always free."}</p>
    {live && (
      <section className="rx-card-box rx-live" aria-label="Your room">
        <span className="rx-live-art">{ART[live.id]()}</span>
        <span className="rx-live-text"><small>YOUR ROOM</small><strong>{live.name}</strong><span>Room {live.code}</span></span>
        <button type="button" className="rx-btn rx-saffron" onClick={() => onOpen(live.id)}>BACK</button>
      </section>
    )}
    <MyGames onPlay={onTurn} onNew={onNewTurn} />
    <section className="rx-card-box" aria-label="Pick a game">
      <strong className="rx-box-title">1 · Pick a game</strong>
      <div className="rx-gamepick" role="group" aria-label="Game">
        {roomGames.map(g => <button key={g} type="button" aria-pressed={game === g} className={`rx-gp${game === g ? " on" : ""}`} onClick={() => setGame(g)}>
          <span>{ART[g]()}</span>{ROOM_GAME_NAMES[g]}
        </button>)}
      </div>
    </section>
    <section className="rx-card-box" aria-label="Create a room">
      <strong className="rx-box-title">2 · Create a room</strong>
      <p className="rx-small">You get a room code to share on WhatsApp.</p>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => open(game)}>CREATE {ROOM_GAME_NAMES[game].toUpperCase()} ROOM</button>
    </section>
    <form className="rx-card-box" aria-label="Join a room" onSubmit={join}>
      <strong className="rx-box-title">Or join a friend's room</strong>
      <div className="rx-join">
        <input aria-label="Room code" value={code} maxLength={4} autoCapitalize="characters" placeholder="ABCD" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
        <button type="submit" className="rx-btn rx-blue">JOIN</button>
      </div>
      {err && <p className="rx-error" role="alert">{err}</p>}
      <p className="rx-small">Game: {ROOM_GAME_NAMES[game]}. Got an invite link? Just open it.</p>
    </form>
  </div>;
}

/* ---------- settings ---------- */
const VIBRATE_KEY = "rc-vibrate";
const readVibrate = () => { try { return window.localStorage.getItem(VIBRATE_KEY) !== "off"; } catch { return true; } };

function Switch({ label, sub, on, onChange, icon }: { label: string; sub: string; on: boolean; onChange: (v: boolean) => void; icon?: ReactNode }) {
  return <div className="rx-row">
    {icon && <span className="rx-row-ico" aria-hidden="true">{icon}</span>}
    <div className="rx-row-text"><strong>{label}</strong><span>{sub}</span></div>
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`rx-switch${on ? " on" : ""}`} onClick={() => onChange(!on)}><span /></button>
  </div>;
}
function LinkRow({ label, href }: { label: string; href: string }) {
  return <a className="rx-row rx-link" href={pageHref(href)}><span className="rx-row-text"><strong>{label}</strong></span><Icon name="chevron" size={18} /></a>;
}

/* One sound switch for every game. Each game keeps its own key (and format), so set them all together. */
const SOUND_KEYS: [string, string, string][] = [
  ["rc-ludo-sound", "on", "off"], ["rc-snakes-sound", "on", "off"], ["rc-sound", "on", "off"],
  ["rc-chess-sound", "true", "false"], ["rc-sudoku-sound", "true", "false"], ["ekahMuted", "0", "1"],
];
function readSound(): boolean {
  try { return SOUND_KEYS.some(([k, , off]) => window.localStorage.getItem(k) !== off); } catch { return true; }
}
function writeSound(on: boolean) {
  try { for (const [k, yes, no] of SOUND_KEYS) window.localStorage.setItem(k, on ? yes : no); } catch { /* storage off */ }
}

/* Asked once, right after a daily gift is collected: a reminder for tomorrow's gift, at a time the player picks.
   Android's own permission box only shows after "Yes, remind me". */
function ReminderAsk({ onClose }: { onClose: () => void }) {
  const w = useWallet();
  const [hour, setHour] = useState(() => readPrefs().hour);
  const daily = R.dailyStatus(w, Date.now());
  const tomorrow = R.DAILY_REWARDS[(daily.index + 1) % R.DAILY_REWARDS.length];
  const done = () => { markAsked(); onClose(); };
  const yes = async () => {
    writePrefs({ ...readPrefs(), hour });
    if (await askPermission()) void reschedule(w);
    done();
  };
  return <div className="rx-scrim ax-scrim" role="presentation" onClick={done}>
    <div className="ax-sheet rx-remind" role="dialog" aria-modal="true" aria-labelledby="rx-rm-t" onClick={e => e.stopPropagation()}>
      <span className="rx-remind-bell" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg></span>
      <h3 id="rx-rm-t">Today's gift collected!</h3>
      <p>Want a reminder when tomorrow's gift is ready? Tomorrow is <b>{tomorrow} coins</b>, and the gifts grow to <b>{R.DAILY_REWARDS[R.DAILY_REWARDS.length - 1]}</b> on day 7.</p>
      <div className="rx-remind-times"><span>Remind me at</span>
        <div role="radiogroup" aria-label="Reminder time">{REMINDER_HOURS.map(h => <button key={h} type="button" role="radio" aria-checked={h === hour} className={h === hour ? "on" : ""} onClick={() => setHour(h)}>{hourLabel(h)}</button>)}</div>
      </div>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => { void yes(); }}>YES, REMIND ME</button>
      <button type="button" className="rx-remind-no" onClick={done}>Not now</button>
      <small>A few reminders a day at most. Change them any time in Settings.</small>
    </div>
  </div>;
}

/* Settings → Reminders (app only). Turning one on asks Android for permission if it hasn't been given yet. */
function ReminderSettings() {
  const w = useWallet();
  const [p, setP] = useState<ReminderPrefs>(readPrefs);
  const [perm, setPerm] = useState<"granted" | "denied" | "prompt">("prompt");
  useEffect(() => { void permission().then(setPerm); }, []);
  const on = perm === "granted";
  const save = async (next: ReminderPrefs) => {
    setP(next); writePrefs(next); markAsked();
    let ok = on;
    if (!ok && (next.gift || next.streak || next.puzzles)) { ok = await askPermission(); setPerm(ok ? "granted" : await permission()); }
    if (!ok) return;
    if (!next.gift && !next.streak && !next.puzzles) void cancelAll(); else void reschedule(w);
  };
  const shown = (v: boolean) => on && v;
  const [alerts, setAlerts] = useState(alertsOn);
  if (!remindersAvailable()) return <section className="rx-card-box rx-list" aria-label="Alerts">
    <Switch label="Game alerts" sub="Your move in games by turns, and when time is running out" on={alerts} onChange={v => { setAlerts(v); void setAlertsOn(v); }} />
  </section>;
  return <section className="rx-card-box rx-list" aria-label="Reminders">
    {pushAvailable() && <Switch label="Game alerts" sub="Your move in games by turns, and when time is running out" on={alerts} onChange={v => { setAlerts(v); void setAlertsOn(v); }} />}
    {perm === "denied" && <p className="rx-small rx-remind-off">Notifications are turned off for Ambaro. Turn them on in your phone's Settings → Apps → Ambaro → Notifications.</p>}
    <Switch label="Daily gift" sub="When today's gift is ready and you haven't collected it" on={shown(p.gift)} onChange={v => { void save({ ...p, gift: v }); }} />
    <Switch label="Streak saver" sub="A 9 PM nudge if a 3+ day streak is about to end" on={shown(p.streak)} onChange={v => { void save({ ...p, streak: v }); }} />
    <Switch label="Daily puzzles" sub="Sudoku, Chess and the Word of the day, at 8 AM" on={shown(p.puzzles)} onChange={v => { void save({ ...p, puzzles: v }); }} />
    <div className="rx-row rx-remind-time">
      <div className="rx-row-text"><strong>Reminder time</strong><span>When the daily gift reminder comes</span></div>
      <div className="rx-seg3" role="radiogroup" aria-label="Reminder time">{REMINDER_HOURS.map(h => <button key={h} type="button" role="radio" aria-checked={p.hour === h} className={p.hour === h ? "on" : ""} onClick={() => { void save({ ...p, hour: h }); }}>{hourLabel(h)}</button>)}</div>
    </div>
  </section>;
}

function SettingsTab() {
  const [sound, setSound] = useState(readSound);
  const [bigText, setBigText] = useState(() => { try { return window.localStorage.getItem("rc-text") === "large"; } catch { return false; } });
  const [vibrate, setVibrate] = useState(readVibrate);
  const [lessMotion, setLessMotion] = useState(motionReduced);
  const [music, setMusic] = useState(() => { try { return window.localStorage.getItem("rc-music") === "on"; } catch { return false; } });
  const [friendly, setFriendly] = useState(() => { try { return window.localStorage.getItem("rc-friendly") !== "off"; } catch { return true; } });
  const [chatter, setChatter] = useState(chatterMode);
  const [version, setVersion] = useState("");
  const { username: myName, guest: isGuest } = useAccount();
  useEffect(() => { NativeApp.getInfo().then(i => setVersion(`${i.version} (${i.build})`)).catch(() => {}); }, []);
  return <div className="rx-page rx-settings">
    <h1 className="rx-title">Settings</h1>
    <h2 className="rx-kicker">LOOK</h2>
    <LookPicker />
    {(remindersAvailable() || pushAvailable()) && <><h2 className="rx-kicker">ALERTS AND REMINDERS</h2><ReminderSettings /></>}
    <h2 className="rx-kicker">GAME</h2>
    <section className="rx-card-box rx-list" aria-label="Game settings">
      <Switch label="Sound" sub="Game sounds in every game (each game's speaker button still works)" on={sound} onChange={v => { setSound(v); writeSound(v); }} />
      {!isIOSWeb() && <Switch label="Vibration" sub="Buzz on dice rolls, cuts and wins" on={vibrate} onChange={v => { setVibrate(v); try { window.localStorage.setItem(VIBRATE_KEY, v ? "on" : "off"); } catch { /* storage off */ } }} />}
      <Switch label="Larger text" sub="Bigger labels, notes and chat on every screen" on={bigText} onChange={v => {
        setBigText(v);
        const w = window as unknown as { rcSetBigText?: (on: boolean) => void };
        if (w.rcSetBigText) w.rcSetBigText(v);
        else try { if (v) window.localStorage.setItem("rc-text", "large"); else window.localStorage.removeItem("rc-text"); } catch { /* storage off */ }
      }} />
      <Switch label="Music" sub="A slow sitar melody in the background (off for now)" icon={<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>} on={music} onChange={v => {
        setMusic(v);
        const m = (window as unknown as { rcMusic?: { set: (on: boolean) => void } }).rcMusic;
        if (m) m.set(v); else try { if (v) window.localStorage.setItem("rc-music", "on"); else window.localStorage.removeItem("rc-music"); } catch { /* storage off */ }
      }} />
      <div className="rx-row">
        <div className="rx-row-text"><strong>Computer chatter</strong><span>What the computer players say at the table. Quiet: stickers only</span></div>
        <div className="rx-seg3" role="radiogroup" aria-label="Computer chatter">{(["lively", "quiet", "off"] as const).map(m =>
          <button key={m} type="button" role="radio" aria-checked={chatter === m} className={chatter === m ? "on" : ""} onClick={() => { setChatter(m); setChatterMode(m); }}>{m === "lively" ? "Lively" : m === "quiet" ? "Quiet" : "Off"}</button>)}</div>
      </div>
      <Switch label="Friendly computer" sub="On Easy and Normal, the computer eases off a little after you lose a few games in a row" on={friendly} onChange={v => {
        setFriendly(v);
        try { if (v) window.localStorage.removeItem("rc-friendly"); else window.localStorage.setItem("rc-friendly", "off"); } catch { /* storage off */ }
      }} />
      <Switch label="Less motion" sub="Fewer animations in Ludo, Snakes & Ladders and Chess" on={lessMotion} onChange={v => { setLessMotion(v); setMotionReduced(v); }} />
    </section>
    <h2 className="rx-kicker">ABOUT</h2>
    <section className="rx-card-box rx-list ax-list" aria-label="About">
      <FeedbackRow username={isGuest ? null : myName ?? null} />
      <LinkRow label="About Ambaro" href="/about/" />
      <LinkRow label="Contact us" href="/contact/" />
      <LinkRow label="Privacy Policy" href="/privacy/" />
      <LinkRow label="Terms of Service" href="/terms/" />
      <LinkRow label="Delete my account" href="/delete-account/" />
    </section>
    <p className="rx-note">Ambaro{version ? ` · version ${version}` : ""}</p>
  </div>;
}
