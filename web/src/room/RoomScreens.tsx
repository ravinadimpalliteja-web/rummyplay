import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./room.css";
import { guestJoinAccount, openAuth, savedGuestName, useAccount } from "../auth/account";
import { copyText, shareOnWhatsApp } from "../lib/share";
import { isAppView } from "../lib/native";
import AppLobby from "../app/AppLobby";
import { AmbaroIcon } from "../ui/AmbaroIcon";

/* The Royal Club room format, shared by every game (modelled on EKAH). Use these two screens for any new game:

   1. <PlayStart>    one start screen: a "Play vs computer" box and a "Play with friends" box
                     (create a room in one tap, or join with the room code and passcode). Extra boxes (for example
                     Ludo's pass & play) go in `extra`; the game's rules go in `rules`.
   2. <WaitingRoom>  the room code card (code, passcode, Copy invite), the players list (Host, Computer, You, offline),
                     the host's Add computer / Remove computer buttons, the Start button, then anything game-specific
                     (for example the token picker) in `children`, and Leave room.

   The room server side is the same for every game: rooms hold 2 to 4 seats; the host adds or removes computer players in
   the waiting room ('addBot' / 'removeBot'); a friend joining a full waiting room takes a computer player's seat; the
   state sent to each player lists seats as { seat, name, bot, connected } and says who the host is (hostSeat). */

/** The player's name, shared by every game on this device (EKAH's saved name is used if there is none yet). */
const NAME_KEY = "rc-player-name";
export function savedName(): string {
  try { return window.localStorage.getItem(NAME_KEY) || window.localStorage.getItem("ekahName") || ""; } catch { return ""; }
}
export function saveName(n: string) { try { window.localStorage.setItem(NAME_KEY, n.trim()); } catch { /* storage off: still works for this visit */ } }

export type StartProps = {
  game: string;                         // e.g. "Snakes & Ladders"
  tagline: string;                      // one line under the title
  onBack: () => void;
  /** Play vs computer: how many computer players, and what starts it. */
  vsComputer: { count: number; options: number[]; onCount: (n: number) => void; onPlay: () => void; playLabel?: string;
    /** Computer level chips (Easy / Normal / Hard), when the game has them. */
    level?: { value: CpuLevel; onLevel: (l: CpuLevel) => void } };
  /** Play with friends. `busy` while connecting. */
  friends: { onCreate: () => void; onQuick?: () => void; code: string; onCode: (c: string) => void; pass: string; onPass: (p: string) => void; onJoin: () => void; busy: boolean };
  msg?: string;
  extra?: ReactNode;                    // above the tabs (for example "Return to your room")
  passPlay?: ReactNode;                 // inside the With Friends tab, under the room boxes (for example pass & play)
  after?: ReactNode;                    // below the boxes (for example style choices)
  rules?: ReactNode;                    // shown under "How to play"
  className?: string;
  /* Used by the Android app's lobby (src/app/AppLobby.tsx): */
  art?: ReactNode;                      // the game's artwork for the top of the lobby
  meta?: string;                        // short line under the name, e.g. "2–4 players · about 15 min"
  passStart?: () => void;               // starts pass & play (shows the Pass & Play mode card with `passPlay` as its options)
  /** A small switch under the artwork for the game's main variant (Ludo: Classic / Quick). */
  variant?: { label: string; value: string; options: { id: string; name: string; sub?: string }[]; onChange: (id: string) => void };
  /** "Look": small live previews (board, tokens, dice…) above the Start button; tapping one opens `content` in a sheet,
      scrolled to the element with id `look-<key>`. When set, it replaces `after` in the app lobby. */
  look?: { items: { key: string; label: string; value: string; thumb: ReactNode }[]; content: ReactNode | ((key: string) => ReactNode); dark?: boolean };
};

/** Who you'll be in rooms: your username, or a prompt to sign in. */
export function RoomAccountLine() {
  const a = useAccount();
  if (a.session && !a.guest && a.username) return <p className="rs-note rs-account"><span>Playing as <b>{a.username}</b></span></p>;
  return <p className="rs-note rs-account"><span>{a.session && !a.guest ? "Pick a username to play with friends." : "Sign in with your username to play with friends."}</span>
    <button type="button" className="text-button" onClick={() => openAuth(a.session && !a.guest ? "username" : "rooms")}>{a.session && !a.guest ? "Pick username" : "Sign in"}</button></p>;
}

/** Opened from a friend's invite without an account: "Join as guest" with just a name, or sign in. Guests play the
    room game; their wins are not saved until they make a username (the save-progress prompt offers it afterwards). */
export function GuestJoinSheet({ game, code, onJoin, onClose }: { game: string; code: string; onJoin: (me: { token: string; username: string }) => void; onClose: () => void }) {
  const [name, setName] = useState(() => savedGuestName() || savedName());
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const go = async () => {
    setBusy(true); setErr("");
    try { const me = await guestJoinAccount(name); onJoin(me); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not join. Please try again."); setBusy(false); }
  };
  return <div className="rs-guest-scrim al-sheet-scrim" role="presentation" onClick={onClose}>
    <div className="rs-guest" role="dialog" aria-modal="true" aria-labelledby="rs-guest-t" onClick={e => e.stopPropagation()}>
      <small className="rs-guest-eyebrow">{game.toUpperCase()} · ROOM {code}</small>
      <h2 id="rs-guest-t">Join your friend's game</h2>
      <p>No account needed. Type the name your friends will see.</p>
      <form onSubmit={e => { e.preventDefault(); if (!busy) void go(); }}>
        <label className="rs-guest-field">Your name
          <input ref={input} value={name} maxLength={16} autoComplete="nickname" enterKeyHint="go" placeholder="e.g. Pinky" onChange={e => setName(e.target.value)} />
        </label>
        {err && <p className="rs-guest-err" role="alert">{err}</p>}
        <button type="submit" className="gold-button rs-wide" disabled={busy || name.trim().length < 2}>{busy ? "Joining…" : "Join as guest"}</button>
      </form>
      <button type="button" className="text-button rs-guest-signin" onClick={() => { onClose(); openAuth("rooms"); }}>I have an account · <b>Sign in</b></button>
      <p className="rs-guest-note">Guest wins aren't saved. Make a free username after the game to keep your coins.</p>
    </div>
  </div>;
}

/** The top row used by Chess and Sudoku: a square ← button, then the Royal Club badge and the game's name. */
export function ClubBar({ game, onBack }: { game: string; onBack: () => void }) {
  return <div className="rs-clubbar">
    <button type="button" className="rs-club-back" onClick={onBack} aria-label="Back">←</button>
    <span className="rs-brand"><img src="/brand/badge-logo-small.webp" alt="" width="320" height="269" /><span><strong>AMBARO</strong><small>{game.toUpperCase()}</small></span></span>
  </div>;
}

type Tab = "computer" | "friends" | "online";
const TAB_KEY = (game: string) => `rc-tab-${game.toLowerCase().replace(/[^a-z]+/g, "-")}`;

/** The start screen. In the Android app: the app-style lobby (AppLobby). On the website: laid out like EKAH's, with tabs
    (Vs Computer / With Friends; Online once it is ready), one panel at a time. */
const NATIVE = isAppView();
export type CpuLevel = "easy" | "normal" | "hard";
export const CPU_LEVELS: { id: CpuLevel; name: string; note: string }[] = [
  { id: "easy", name: "Easy", note: "Relaxed" }, { id: "normal", name: "Normal", note: "Fair fight" }, { id: "hard", name: "Hard", note: "No mercy" },
];
/** Remembered per game on this device. */
export const readLevel = (game: string): CpuLevel => { try { const v = window.localStorage.getItem(`rc-${game}-level`); return v === "easy" || v === "hard" ? v : "normal"; } catch { return "normal"; } };
export const keepLevel = (game: string, l: CpuLevel) => { try { window.localStorage.setItem(`rc-${game}-level`, l); } catch { /* storage off */ } };
export function PlayStart(p: StartProps) {
  return NATIVE ? <AppLobby {...p} /> : <WebPlayStart {...p} />;
}
function WebPlayStart(p: StartProps) {
  const f = p.friends;
  const [tab, setTabState] = useState<Tab>(() => {
    if (p.msg) return "friends";
    try { const t = window.localStorage.getItem(TAB_KEY(p.game)); return t === "friends" ? "friends" : "computer"; } catch { return "computer"; }
  });
  const setTab = (t: Tab) => { setTabState(t); if (t !== "online") try { window.localStorage.setItem(TAB_KEY(p.game), t); } catch { /* storage off */ } };
  // An "Online" tab joins these when matchmaking with other players is ready (the panel below is kept for then).
  const ONLINE_READY = false;
  const tabs: [Tab, ReactNode][] = [["computer", "Vs Computer"], ["friends", "With Friends"], ...(ONLINE_READY ? [["online", "Online"] as [Tab, ReactNode]] : [])];
  return <section className={`mode-page rs-page ${p.className ?? ""}`}>
    <div className="rs-watermark" aria-hidden="true" />
    <ClubBar game={p.game} onBack={p.onBack} />
    <div className="rs-head">
      <div className="eyebrow">AMBARO · {p.game.toUpperCase()}</div>
      <h1>{p.game}</h1>
      <p>{p.tagline}</p>
    </div>
    <div className="rs-stack">
      {p.extra}
      <div className="rs-modes">
        <div className="rs-tabs" role="tablist" aria-label="How to play">
          {tabs.map(([id, label]) => <button key={id} role="tab" type="button" id={`rs-tab-${id}`} aria-controls={`rs-panel-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} className={tab === id ? "on" : ""} onClick={() => setTab(id)}
            onKeyDown={e => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; const i = tabs.findIndex(t => t[0] === id), to = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length][0]; setTab(to); document.getElementById(`rs-tab-${to}`)?.focus(); }}>{label}</button>)}
        </div>

        {tab === "computer" && <div className="rs-panel rs-tabpanel" role="tabpanel" id="rs-panel-computer" aria-labelledby="rs-tab-computer">
          <div className="rs-field">Computer players
            <div className="rs-chips" role="group" aria-label="Computer players">{p.vsComputer.options.map(n => <button key={n} type="button" className={p.vsComputer.count === n ? "on" : ""} aria-pressed={p.vsComputer.count === n} onClick={() => p.vsComputer.onCount(n)}>{n}</button>)}</div>
          </div>
          {p.vsComputer.level && <div className="rs-field">Computer level
            <div className="rs-chips rs-level" role="radiogroup" aria-label="Computer level">{CPU_LEVELS.map(l => <button key={l.id} type="button" role="radio" className={p.vsComputer.level!.value === l.id ? "on" : ""} aria-checked={p.vsComputer.level!.value === l.id} onClick={() => p.vsComputer.level!.onLevel(l.id)}>{l.name}<small>{l.note}</small></button>)}</div>
          </div>}
          <button className="gold-button rs-wide" onClick={p.vsComputer.onPlay}>{p.vsComputer.playLabel ?? "Start Game"}</button>
        </div>}

        {tab === "friends" && <div className="rs-panel rs-tabpanel" role="tabpanel" id="rs-panel-friends" aria-labelledby="rs-tab-friends">
          <RoomAccountLine />
          {f.onQuick && <button type="button" className="al-quick" disabled={f.busy} onClick={f.onQuick}>
            <span className="al-quick-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg></span>
            <span className="al-quick-tx"><b>Quick match</b><small>Play people online now · computers fill empty seats after 10 s</small></span>
          </button>}
          <button className="gold-button rs-wide" disabled={f.busy} onClick={f.onCreate}>{f.busy ? "Connecting…" : "Create a room"}</button>
          <p className="rs-or"><span>or join a friend's room</span></p>
          <div className="rs-row">
            <input id="rs-code" value={f.code} maxLength={4} autoCapitalize="characters" autoComplete="off" aria-label="Room code" placeholder="Code" onChange={e => f.onCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <input id="rs-pass" value={f.pass} maxLength={4} inputMode="numeric" autoComplete="off" aria-label="Passcode" placeholder="Passcode" onChange={e => f.onPass(e.target.value.replace(/\D/g, ""))} />
            <button className="ghost-button" disabled={f.busy} onClick={f.onJoin}>Join</button>
          </div>
          <p className="rs-note">Friends join with the room code and passcode. You can add computer players to fill empty seats.</p>
          {p.msg && <p className="room-msg rs-msg" role="alert">{p.msg}</p>}
          {p.passPlay && <div className="rs-pass">{p.passPlay}</div>}
        </div>}

        {ONLINE_READY && tab === "online" && <div className="rs-panel rs-tabpanel rs-soon" role="tabpanel" id="rs-panel-online" aria-labelledby="rs-tab-online">
          <span className="rs-soon-badge">Coming soon</span>
          <h3>Play online</h3>
          <p className="rs-note">Get matched with players from around the world. Until then, create a room and play with your friends.</p>
          <button className="ghost-button rs-wide" type="button" disabled>Find a match</button>
        </div>}
      </div>
      {tab !== "friends" && p.msg && <p className="room-msg rs-msg" role="alert">{p.msg}</p>}
      {p.after}
      {p.rules && <details className="rs-rules"><summary>How to play</summary>{p.rules}</details>}
    </div>
  </section>;
}

export type WaitSeat = { seat: number; name: string; bot?: boolean; connected: boolean };
export type WaitProps = {
  game: string;
  onBack: () => void;
  code: string; passcode: string;
  /** Invite message for WhatsApp and "Copy invite" (code, passcode and a join link). */
  invite: string;
  seats: (WaitSeat | null)[];
  you: number; hostSeat?: number; isHost: boolean;
  /** Small picture or colour for each seat (token image, colour dot); defaults to the first letter. */
  avatar?: (s: WaitSeat) => ReactNode;
  colors?: string[];
  onAddBot: () => void; onRemoveBot: () => void;
  onStart: () => void;
  /** A reason the game can't start yet (shown instead of the Start button), e.g. an outdated room server. */
  blocked?: ReactNode;
  msg?: string; onMsg: (m: string) => void;
  onLeave: () => void;
  note?: ReactNode;
  children?: ReactNode;                 // game-specific choices before the start (for example the token picker)
  className?: string;
  /** Quick match: when the computer players fill the empty seats and the game starts (this phone's clock). */
  quickUntil?: number;
};

export function WaitingRoom(p: WaitProps) {
  const seated = p.seats.filter(Boolean) as WaitSeat[];
  const humansOk = seated.filter(s => !s.bot).every(s => s.connected);
  const ready = seated.length >= 2 && humansOk;
  const full = seated.length >= p.seats.length, anyBot = seated.some(s => s.bot);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void copyText(p.invite).then(ok => {
      if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
      else p.onMsg(p.invite);             // couldn't copy: show the message so it can be copied by hand
    });
  };
  const hostSeat = p.hostSeat ?? (p.isHost ? p.you : undefined);
  const [, tick] = useState(0);
  useEffect(() => { if (!p.quickUntil) return; const id = window.setInterval(() => tick(n => n + 1), 250); return () => window.clearInterval(id); }, [p.quickUntil]);
  const qLeft = p.quickUntil ? Math.max(0, Math.ceil((p.quickUntil - Date.now()) / 1000)) : 0;
  if (p.quickUntil && Date.now() < p.quickUntil + 5000) return <section className={`mode-page rs-page rs-wait rs-quick ${p.className ?? ""}`}>
    <div className="rs-watermark" aria-hidden="true" />
    <ClubBar game={p.game} onBack={p.onBack} />
    <div className="rs-stack">
      <div className="rs-panel rs-qm-card" role="status" aria-live="polite">
        <div className="rs-qm-ring" aria-hidden="true"><span>{qLeft}</span></div>
        <h2>Finding players…</h2>
        <p className="rs-note">{qLeft > 0 ? `Computer players fill the empty seats in ${qLeft} second${qLeft === 1 ? "" : "s"}.` : "Starting the game…"}</p>
      </div>
      <div className="rs-panel">
        <h2>Players <span className="rs-count">{seated.length} / 4</span></h2>
        <ul className="rs-seats">
          {seated.map(s => <li key={s.seat} className={s.seat === p.you ? "you" : ""}>
            <span className="rs-avatar">{p.avatar ? p.avatar(s) : s.name.slice(0, 1).toUpperCase()}</span>
            <span className="rs-name">{s.name}{s.seat === p.you ? " (you)" : ""}</span>
            <span className="rs-tag">{!s.connected ? "Offline" : "Ready"}</span>
          </li>)}
          {Array.from({ length: Math.max(0, 4 - seated.length) }, (_, i) => <li key={"open" + i} className="open searching"><span className="rs-avatar">…</span><span className="rs-name">Looking for a player</span></li>)}
        </ul>
        {p.msg && <p className="room-msg rs-msg" role="alert">{p.msg}</p>}
      </div>
      <button className="ghost-button rs-wide rs-leave" onClick={p.onLeave}>Cancel</button>
    </div>
  </section>;
  return <section className={`mode-page rs-page rs-wait ${p.children ? "has-extra" : ""} ${p.className ?? ""}`}>
    <div className="rs-watermark" aria-hidden="true" />
    <ClubBar game={p.game} onBack={p.onBack} />
    <div className="rs-stack">
      <div className="rs-panel rs-code-card">
        <small>ROOM CODE</small>
        <b className="rs-code">{p.code}</b>
        <p className="rs-pass">Passcode <b>{p.passcode}</b></p>
        <p className="rs-note">Share the code and passcode with friends.</p>
        <div className="rs-share">
          <button className="gold-button rs-wa" onClick={() => shareOnWhatsApp(p.invite)}>Share on WhatsApp</button>
          <button className="ghost-button" onClick={copy}>{copied ? "Invite copied ✓" : "Copy invite"}</button>
        </div>
      </div>
      <div className="rs-panel">
        <h2>Players <span className="rs-count">{seated.length} / {p.seats.length}</span></h2>
        <ul className="rs-seats">
          {seated.map(s => <li key={s.seat} className={s.seat === p.you ? "you" : ""}>
            <span className="rs-avatar" style={p.colors ? { borderColor: p.colors[s.seat] } : undefined}>{p.avatar ? p.avatar(s) : (s.bot ? <AmbaroIcon name="bot" size={20} /> : s.name.slice(0, 1).toUpperCase())}</span>
            <span className="rs-name">{s.name}{s.seat === p.you ? " (you)" : ""}</span>
            <span className="rs-tag">{s.bot ? "Computer" : !s.connected ? "Offline" : s.seat === hostSeat ? "Host" : ""}</span>
          </li>)}
          {Array.from({ length: p.seats.length - seated.length }, (_, i) => <li key={"open" + i} className="open"><span className="rs-avatar">+</span><span className="rs-name">Open seat</span></li>)}
        </ul>
        {p.isHost && <div className="rs-row rs-tools">
          <button className="ghost-button" disabled={full} onClick={p.onAddBot}>Add computer</button>
          <button className="ghost-button" disabled={!anyBot} onClick={p.onRemoveBot}>Remove computer</button>
        </div>}
        {p.blocked ? <div className="rs-blocked">{p.blocked}</div>
          : p.isHost ? <button className="gold-button rs-wide" disabled={!ready} onClick={p.onStart}>{ready ? `Start game with ${seated.length} players →` : seated.length < 2 ? "Invite a friend or add a computer" : "Waiting for everyone to come online"}</button>
          : <p className="rs-note rs-center">Waiting for the host to start the game.</p>}
        {p.msg && <p className="room-msg rs-msg" role="alert">{p.msg}</p>}
      </div>
      {p.children && <div className="rs-extra">{p.children}</div>}
      <button className="ghost-button rs-wide rs-leave" onClick={p.onLeave}>Leave room</button>
      {p.note && <p className="rs-note rs-center">{p.note}</p>}
    </div>
  </section>;
}

/** The 👁 button at the top right of a room game: shows the room code and passcode (to invite someone, or to rejoin
    after a dropped connection), with Copy and WhatsApp. Everyone in the room can see them. */
export function RoomEye({ code, pass, game }: { code: string; pass: string; game: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", off);
    return () => window.removeEventListener("pointerdown", off);
  }, [open]);
  const invite = `Join my ${game} room on Ambaro. Room code ${code}, passcode ${pass}.`;
  return <div className="rs-eye" ref={box}>
    <button type="button" className="icon-button rs-eye-btn" aria-label={open ? "Hide room code and passcode" : "Show room code and passcode"} aria-expanded={open} onClick={() => setOpen(v => !v)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />{open ? <circle cx="12" cy="12" r="3" /> : <><circle cx="12" cy="12" r="3" /><path d="M4 4l16 16" /></>}
      </svg>
    </button>
    {open && <div className="rs-eye-pop" role="dialog" aria-label="Room details">
      <div><small>Room code</small><b>{code}</b></div>
      <div><small>Passcode</small><b>{pass}</b></div>
      <div className="rs-eye-btns">
        <button type="button" onClick={() => { void copyText(invite).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); }}>{copied ? "Copied" : "Copy"}</button>
        <button type="button" onClick={() => shareOnWhatsApp(invite)}>WhatsApp</button>
      </div>
    </div>}
  </div>;
}

/** The room chip under the game's name in the top bar ("ROOM K7QM ▾"): tap it for the room code and passcode, with
    Copy and WhatsApp. Gold on dark, so it reads on every game's theme. Replaces the old eye button. */
export function RoomChip({ code, pass, game, invite: given }: { code: string; pass: string; game: string; invite?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", off);
    return () => window.removeEventListener("pointerdown", off);
  }, [open]);
  const invite = given ?? `Join my Ambaro ${game} room!\nRoom code: ${code}\nPasscode: ${pass}`;
  return <span className="rs-chip-wrap" ref={box}>
    <button type="button" className="rc-chip rs-chip" aria-expanded={open} aria-label={`Room ${code}. ${open ? "Hide" : "Show"} the code and passcode`} onClick={() => setOpen(v => !v)}>ROOM {code} <span aria-hidden="true">▾</span></button>
    {open && <div className="rs-eye-pop rs-chip-pop" role="dialog" aria-label="Room details">
      <div><small>Room code</small><b>{code}</b></div>
      <div><small>Passcode</small><b>{pass}</b></div>
      <div className="rs-eye-btns">
        <button type="button" onClick={() => { void copyText(invite).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); }}>{copied ? "Copied" : "Copy"}</button>
        <button type="button" onClick={() => shareOnWhatsApp(invite)}>WhatsApp</button>
      </div>
    </div>}
  </span>;
}

/* ---------- room chat (text + Ambaro elephant stickers), the shared widget in /rc-chat.js ---------- */
type ChatApi = { receive: (m: unknown) => void; setVisible: (v: boolean) => void; destroy: () => void };
export type ChatMsg = { seat: number; name?: string; av?: string; text?: string; sticker?: string };
type MountOpts = { parent?: HTMLElement; dock?: HTMLElement; local?: boolean; emojis?: string[]; phrases?: string[]; send: (m: object) => void; mySeat: () => number; show?: (m: ChatMsg) => boolean };
declare global { interface Window { rcChat?: { mount: (o: MountOpts) => ChatApi } } }
export type ChatOpts = { local?: boolean; emojis?: string[]; phrases?: string[] };

/** Chat for a React game. Put <div ref={chat.dock} /> at the bottom of the table (wide Chat + Stickers buttons), or
    <span ref={chat.host} /> in the game bar (a chat icon); pass every server message to chat.receive. With
    opts.local the chat works without a room (against the computer): send gets each message to show it. Give the dock
    element a React key that changes with the options, so it mounts again with the new ones. */
export function useRoomChat(send: (m: object) => void, mySeat: number | undefined, show?: (m: ChatMsg) => boolean, opts?: ChatOpts) {
  const api = useRef<ChatApi | null>(null);
  const sendRef = useRef(send), seatRef = useRef(mySeat ?? -1), showRef = useRef(show), optsRef = useRef(opts);
  sendRef.current = send; seatRef.current = mySeat ?? -1; showRef.current = show; optsRef.current = opts;
  const pending = useRef<unknown[]>([]);
  const mount = (el: HTMLElement | null, where: "parent" | "dock") => {
    if (!el) { api.current?.destroy(); api.current = null; return; }
    if (!window.rcChat || api.current) return;
    const o = optsRef.current ?? {};
    api.current = window.rcChat.mount({ [where]: el, local: o.local, emojis: o.emojis, phrases: o.phrases, send: m => sendRef.current(m), mySeat: () => seatRef.current, show: m => !!showRef.current?.(m) });
    for (const m of pending.current) api.current.receive(m);
    pending.current = [];
  };
  const host = useCallback((el: HTMLSpanElement | null) => mount(el, "parent"), []);
  const dock = useCallback((el: HTMLDivElement | null) => mount(el, "dock"), []);
  const receive = useCallback((m: { t?: unknown; [k: string]: unknown }) => {
    if (m.t !== "say" && m.t !== "sayLog" && m.t !== "err") return;
    if (api.current) api.current.receive(m);
    else if (m.t !== "err") pending.current = [...pending.current.filter(x => (x as { t?: unknown }).t !== "sayLog" || m.t !== "sayLog"), m].slice(-40);
  }, []);
  return { host, dock, receive };
}
