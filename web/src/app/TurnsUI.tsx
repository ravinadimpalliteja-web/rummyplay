/* Games by turns in the app: the Home "Your turn" card, the With Friends choice and start sheet, and My games
   (under Friends). The games themselves: Ludo (LudoGame turnCode) and Chess (/chess/?turn=CODE). */
import { useState, type ReactNode } from "react";
import { Avatar } from "./avatar";
import { openAuth, useAccount } from "../auth/account";
import { openPage } from "../lib/native";
import { shareOnWhatsApp, siteUrl } from "../lib/share";
import {
  TURN_HOURS, hoursLabel, nudgeTurn, opponents, startTurnGame, timeLeft, useFriends, useTurns,
  type Friend, type TurnGame, type TurnGameKind,
} from "../lib/turns";

const NAME: Record<TurnGameKind, string> = { chess: "Chess", ludo: "Ludo" };

/** A friendly empty list: a picture, one line, one clear button (and an optional second one). */
export function EmptyState({ title, text, action, onAction, second, onSecond, small }: { title: string; text: string; action: string; onAction: () => void; second?: string; onSecond?: () => void; small?: boolean }) {
  return <div className={`rx-empty${small ? " small" : ""}`}>
    <span className="rx-empty-art" aria-hidden="true"><svg viewBox="0 0 48 48" width="40" height="40"><circle cx="18" cy="17" r="7" fill="currentColor" opacity=".9" /><path d="M5 38c1.5-7 6.5-11 13-11s11.5 4 13 11" fill="currentColor" opacity=".9" /><path d="M37 14v14M30 21h14" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg></span>
    <strong>{title}</strong>
    <p>{text}</p>
    <button type="button" className="rx-btn rx-saffron rx-wide" onClick={onAction}>{action}</button>
    {second && onSecond && <button type="button" className="rx-btn rx-wa rx-wide" onClick={onSecond}>{second}</button>}
  </div>;
}
/** Invite a friend to the app on WhatsApp (no room yet). */
export const inviteToApp = () => shareOnWhatsApp(`Come play Ludo, Chess and more with me on Ambaro: ${siteUrl()}`);
/** Add friends by username (the Family Board). */
export const addFriends = () => openPage("/words/daily/");
const myAv = () => { try { return (window as unknown as { rcAvatars?: { mine: () => string } }).rcAvatars?.mine() ?? null; } catch { return null; } };
const ago = (at: number) => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60e3));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 24 * 60 ? `${Math.round(m / 60)} h ago` : m < 48 * 60 ? "yesterday" : `${Math.round(m / 1440)} days ago`;
};
const vs = (g: TurnGame) => { const o = opponents(g); return o.length === 1 ? `${NAME[g.game]} vs ${o[0].name}` : `${NAME[g.game]} · ${o.map(p => p.name).join(", ")}`; };

const ytTitle = (g: TurnGame) => {
  const o = opponents(g);
  if (o.length > 1) return `${NAME[g.game]} with ${o.map(p => p.name).join(", ")}`;
  return g.last === "New game" ? vs(g) : `${o[0]?.name ?? "Your friend"} moved in ${NAME[g.game]}`;
};
function Faces({ g }: { g: TurnGame }) {
  const o = opponents(g).slice(0, 3);
  return <span className={`tx-faces n${o.length}`} aria-hidden="true">{o.map(p => <span key={p.seat}><Avatar id={p.av} size={o.length > 1 ? 30 : 40} name={p.name} /></span>)}</span>;
}

/* ---------- Home: the Continue card. The game waiting on you comes first, large, with one Continue button;
   up to two more games (yours or waiting for a friend) sit under it as small rows. ---------- */
const withWho = (g: TurnGame) => { const o = opponents(g); return `${NAME[g.game]} with ${o.length ? o.map(p => p.name).join(", ") : "friends"}`; };
const lastLine = (g: TurnGame) => g.last === "New game" ? (g.yourTurn ? "You go first" : "New game") : g.last;
export function YourTurnCard({ onPlay, onAll }: { onPlay: (g: TurnGame) => void; onAll: () => void }) {
  const { games } = useTurns();
  const live = games.filter(g => g.phase === "playing").sort((a, b) => Number(b.yourTurn) - Number(a.yourTurn) || (a.due ?? Infinity) - (b.due ?? Infinity));
  if (!live.length) return null;
  const [top, ...rest] = live;
  const more = rest.slice(0, 2);
  const left = (g: TurnGame) => timeLeft(g.due);
  return <section className="tx-continue" aria-label="Continue your games">
    <div className={`tx-ct-main${top.yourTurn ? " hot" : ""}`}>
      <div className="tx-ct-top">
        <Faces g={top} />
        <span className="tx-yt-text"><b>{withWho(top)}</b>
          <small>{lastLine(top)}{left(top) ? ` · ${left(top)}` : ` · ${ago(top.at)}`}</small></span>
        {top.yourTurn ? <span className="tx-pill">Your turn</span> : <span className="tx-pill wait">Waiting</span>}
      </div>
      <button type="button" className="rx-btn rx-saffron tx-ct-go" onClick={() => onPlay(top)}>{top.yourTurn ? "Continue" : "Open game"}</button>
    </div>
    {more.map(g => <button key={g.code} type="button" className="tx-ct-row" onClick={() => onPlay(g)}>
      <Faces g={g} />
      <span className="tx-yt-text"><b>{withWho(g)}</b>
        <small>{g.yourTurn ? `Your turn${left(g) ? " · " + left(g) : ""}` : `Waiting for ${g.turnName ?? "your friend"}`}</small></span>
      {g.yourTurn ? <span className="tx-pill">Play</span> : <span className="tx-chev" aria-hidden="true">›</span>}
    </button>)}
    {live.length > 3 && <button type="button" className="tx-ct-all" onClick={onAll}>See all {live.length} games ›</button>}
  </section>;
}

/* ---------- With Friends: play now together, or by turns ---------- */
export function FriendsChoice({ game, onNow, onTurns, onClose }: { game: TurnGameKind; onNow: () => void; onTurns: () => void; onClose: () => void }) {
  return <Sheet title={`${NAME[game]} with friends`} onClose={onClose}>
    <p className="tx-q">How do you want to play?</p>
    <button type="button" className="tx-opt" onClick={onNow}>
      <span className="tx-opt-ico now" aria-hidden="true">⚡</span>
      <span><b>Play now together</b><small>Live room · everyone online at the same time</small></span>
    </button>
    <button type="button" className="tx-opt on" onClick={onTurns}>
      <span className="tx-opt-ico" aria-hidden="true">⏳</span>
      <span><b>Play by turns <em>NEW</em></b><small>Move whenever you're free. We'll tell your friend it's their turn.</small></span>
    </button>
  </Sheet>;
}

/* ---------- start a game by turns: friends, time per move, send ---------- */
export function NewTurnSheet({ game: first, onClose, onStarted }: { game: TurnGameKind; onClose: () => void; onStarted: (g: TurnGame) => void }) {
  const { session, guest, username } = useAccount();
  const signedIn = !!session && !guest && !!username;
  const { friends, ready } = useFriends();
  const [game, setGame] = useState<TurnGameKind>(first);
  const [picked, setPicked] = useState<Friend[]>([]);
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const max = game === "chess" ? 1 : 3;
  const toggle = (f: Friend) => setPicked(p => p.some(x => x.id === f.id) ? p.filter(x => x.id !== f.id) : max === 1 ? [f] : p.length < max ? [...p, f] : p);
  const send = async () => {
    if (!picked.length) { setErr(game === "chess" ? "Pick a friend to play." : "Pick 1 to 3 friends to play."); return; }
    setBusy(true); setErr("");
    try { const r = await startTurnGame(game, hours, picked, myAv()); onStarted(r.game); }
    catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  };
  const who = picked.length === 1 ? picked[0].name.toUpperCase() : picked.length ? `${picked.length} FRIENDS` : "";
  return <Sheet title="Play by turns" onClose={onClose}>
    <div className="tx-seg" role="radiogroup" aria-label="Game">
      {(["chess", "ludo"] as const).map(k => <button key={k} type="button" role="radio" aria-checked={game === k} className={game === k ? "on" : ""} onClick={() => { setGame(k); setPicked(p => p.slice(0, k === "chess" ? 1 : 3)); }}>{NAME[k]}</button>)}
    </div>
    {!signedIn ? <>
      <p className="tx-note">Sign in with your Ambaro username to play by turns with friends.</p>
      <button type="button" className="rx-btn rx-saffron rx-wide" onClick={() => openAuth("rooms")}>SIGN IN</button>
    </> : <>
      <p className="tx-label">CHOOSE {max === 1 ? "A FRIEND" : "UP TO 3 FRIENDS"}</p>
      <div className="tx-chips">
        {!ready && [0, 1, 2].map(i => <span key={i} className="rc-shimmer tx-chip-skel" role={i ? undefined : "status"} aria-label={i ? undefined : "Loading your friends"} />)}
        {friends.map(f => { const on = picked.some(x => x.id === f.id); return <button key={f.id} type="button" aria-pressed={on} className={`tx-chip${on ? " on" : ""}`} onClick={() => toggle(f)}>
          <Avatar id={f.av ?? null} size={24} name={f.name} />{f.name}{on && <span aria-hidden="true"> ✓</span>}</button>; })}
        <button type="button" className="tx-chip add" onClick={() => openPage("/words/daily/")}>+ Add friends</button>
      </div>
      {ready && !friends.length && <EmptyState title="Games are better with friends" text="Add a friend by username, or invite them to Ambaro on WhatsApp."
        action="ADD A FRIEND" onAction={addFriends} second="INVITE ON WHATSAPP" onSecond={inviteToApp} />}
      <p className="tx-label">TIME FOR EACH MOVE</p>
      <div className="tx-chips" role="radiogroup" aria-label="Time for each move">
        {TURN_HOURS.map(h => <button key={h} type="button" role="radio" aria-checked={hours === h} className={`tx-chip${hours === h ? " on" : ""}`} onClick={() => setHours(h)}>{hoursLabel(h)}</button>)}
      </div>
      <p className="tx-small">{game === "chess" ? "Miss your time and you lose the game." : "Miss your time and your turn is skipped. After 3 skips, a computer player takes the seat."}</p>
      {err && <p className="rx-error" role="alert">{err}</p>}
      <button type="button" className="rx-btn rx-saffron rx-wide" disabled={busy} onClick={() => { void send(); }}>{busy ? "SENDING…" : `SEND CHALLENGE${who ? " TO " + who : ""}`}</button>
    </>}
  </Sheet>;
}

/* ---------- My games (Friends tab) ---------- */
export function MyGames({ onPlay, onNew }: { onPlay: (g: TurnGame) => void; onNew: () => void }) {
  const { games, ready, signedIn } = useTurns();
  const { username } = useAccount();
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState("");
  /* signed in but the list isn't here yet: show the shape of what's coming */
  if (!ready && username) return <section className="tx-mygames" role="status" aria-label="Loading your games">
    <div className="tx-mg-head"><strong className="rx-box-title">My games</strong></div>
    {[0, 1].map(i => <span key={i} className="rc-shimmer tx-row-skel" />)}
  </section>;
  if (!ready || !signedIn) return null;
  const yours = games.filter(g => g.phase === "playing" && g.yourTurn);
  const theirs = games.filter(g => g.phase === "playing" && !g.yourTurn);
  const done = games.filter(g => g.phase === "gameEnd");
  const nudge = async (g: TurnGame) => { setBusy(g.code); setMsg(""); try { await nudgeTurn(g.code); } catch (e) { setMsg(e instanceof Error ? e.message : "Could not nudge."); } finally { setBusy(""); } };
  const rematch = async (g: TurnGame) => {
    setBusy(g.code); setMsg("");
    try { const f = opponents(g).filter(p => p.id).map(p => ({ id: p.id!, name: p.name, av: p.av })); const r = await startTurnGame(g.game, g.hours, f, myAv()); onPlay(r.game); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Could not start a rematch."); } finally { setBusy(""); }
  };
  const result = (g: TurnGame) => {
    const o = opponents(g), name = o.length === 1 ? o[0].name : "everyone";
    return g.result === "won" ? <>You beat {name} <span aria-hidden="true">👑</span></> : g.result === "lost" ? <>{o.length === 1 ? `${name} won` : "You lost"}</> : g.result === "draw" ? <>Draw with {name}</> : <>You came {g.result?.replace("place", "")}{({ "2": "nd", "3": "rd", "4": "th" } as Record<string, string>)[g.result?.replace("place", "") ?? ""] ?? ""}</>;
  };
  return <section className="tx-mygames" aria-label="My games" id="rc-mygames">
    <div className="tx-mg-head"><strong className="rx-box-title">My games</strong><button type="button" className="tx-new" onClick={onNew}>+ New</button></div>
    {!games.length && <EmptyState title="No games by turns yet" text="Start one with a friend and move whenever you're free. You get a reminder when it's your turn."
      action="START A GAME" onAction={onNew} small />}
    {msg && <p className="rx-error" role="alert">{msg}</p>}
    {yours.length > 0 && <Group title={`YOUR TURN · ${yours.length}`}>{yours.map(g => <Row key={g.code} g={g} hot
      sub={<>{g.last} · {ago(g.at)}</>} warn={g.due ? <>⏳ {timeLeft(g.due)}</> : null}
      act={<button type="button" className="rx-btn rx-saffron tx-play" onClick={() => onPlay(g)}>Play</button>} />)}</Group>}
    {theirs.length > 0 && <Group title={`THEIR TURN · ${theirs.length}`}>{theirs.map(g => {
      const soon = g.due && g.due - Date.now() < 6 * 3600e3;
      return <Row key={g.code} g={g} onOpen={() => onPlay(g)}
        sub={<>{g.turnBot ? `${g.turnName} (computer) is playing` : `Waiting for ${g.turnName}`} · {ago(g.at)}</>}
        warn={soon ? <span className="tx-red">{g.game === "chess" ? "Loses" : "Skips"} in {timeLeft(g.due).replace(" left", "")}</span> : null}
        act={g.turnBot ? null : g.nudged ? <span className="tx-nudged">Nudged ✓</span>
          : <button type="button" className="tx-ghost" disabled={busy === g.code} onClick={() => { void nudge(g); }}><span aria-hidden="true">👋</span> Nudge</button>} />;
    })}</Group>}
    {done.length > 0 && <Group title="FINISHED">{done.map(g => <Row key={g.code} g={g} title={result(g)} onOpen={() => onPlay(g)}
      sub={<>{NAME[g.game]} · {ago(g.at)}</>}
      act={<button type="button" className="tx-ghost" disabled={busy === g.code || !opponents(g).some(p => p.id)} onClick={() => { void rematch(g); }}>Rematch</button>} />)}</Group>}
  </section>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <div className="tx-group"><p className="tx-label">{title}</p>{children}</div>;
}
function Row({ g, title, sub, warn, act, hot, onOpen }: { g: TurnGame; title?: ReactNode; sub: ReactNode; warn?: ReactNode; act: ReactNode; hot?: boolean; onOpen?: () => void }) {
  return <div className={`tx-row${hot ? " hot" : ""}`}>
    <Faces g={g} />
    <button type="button" className="tx-row-text" onClick={onOpen} disabled={!onOpen} aria-label={`Open ${vs(g)}`}>
      <b>{title ?? vs(g)}</b><small>{sub}</small>{warn && <small className="tx-warn">{warn}</small>}
    </button>
    {act && <span className="tx-act">{act}</span>}
  </div>;
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="rx-scrim ax-scrim tx-scrim" role="presentation" onClick={onClose}>
    <div className="ax-sheet tx-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
      <div className="tx-sheet-head"><h3>{title}</h3><button type="button" className="tx-x" aria-label="Close" onClick={onClose}>✕</button></div>
      {children}
    </div>
  </div>;
}
