import type { ReactNode } from "react";
/* Leaderboard (app): This week / Today / All time, Everyone or Friends, all games or one game.
   Data: Supabase leaderboard() (supabase/migrations/20261201_leaderboards_avatars.sql). Points come from finished
   games: friends games count most, practice games a little. */
import { useEffect, useState } from "react";
import { loadSupabase } from "../lib/supabase";
import { openAuth, useAccount } from "../auth/account";
import { Avatar, useMyAvatar } from "./avatar";
import { Icon } from "./AppShell";
import { AmbaroIcon } from "../ui/AmbaroIcon";
import { EmptyState, addFriends, inviteToApp } from "./TurnsUI";

type Period = "week" | "today" | "all";
type Row = { rank: number; name: string; avatar: string | null; points: number; wins: number; me: boolean };
type Board = { top: Row[]; me: { rank: number; points: number } | null };

const GAMES: { id: string | null; name: string }[] = [
  { id: null, name: "All games" }, { id: "ludo", name: "Ludo" }, { id: "snakes", name: "Snakes & Ladders" }, { id: "ekah", name: "EKAH" },
  { id: "chess", name: "Chess" }, { id: "sudoku", name: "Sudoku" }, { id: "wordpuzzle", name: "Word Puzzle" },
];
const PERIODS: { id: Period; name: string }[] = [{ id: "week", name: "This week" }, { id: "today", name: "Today" }, { id: "all", name: "All time" }];
const ME_KEY = "rc-lb-me", WHO_KEY = "rc-lb-who";
/** Days until the weekly board starts again (Monday, India time, as the server counts it). */
export function weekDaysLeft(now = Date.now()) {
  const ist = new Date(now + 5.5 * 3600e3), dow = (ist.getUTCDay() + 6) % 7;   // 0 = Monday
  return 7 - dow;
}

async function fetchBoard(period: Period, game: string | null, friends: boolean): Promise<Board | "error"> {
  const c = await loadSupabase().catch(() => null);
  if (!c) return "error";
  const { data, error } = await c.rpc("leaderboard", { p_period: period, p_game: game, p_friends: friends });
  if (error || !data) return "error";
  return data as Board;
}

/** "You're #23 this week" for the home screen, from the last leaderboard check (refreshed once per app start). */
let checked = false;
export function useMyRankLine(): string {
  const { session, guest } = useAccount();
  const [line, setLine] = useState(() => { try { return window.localStorage.getItem(ME_KEY) ?? ""; } catch { return ""; } });
  useEffect(() => {
    if (checked || !session || guest) return;
    checked = true;
    void fetchBoard("week", null, false).then(b => {
      if (b === "error") return;
      const t = b.me ? `You're #${b.me.rank} this week` : "Play a game to get on the board";
      setLine(t);
      try { window.localStorage.setItem(ME_KEY, t); } catch { /* storage off */ }
    });
  }, [session, guest]);
  if (!session || guest) return "Top players this week";
  return line || "Top players this week";
}

/** Word of the Day line for the home screen: today's state and the streak (from the Word Puzzle's own save). */
export function useWordLine(): ReactNode {
  try {
    const s = JSON.parse(window.localStorage.getItem("rc-words:local") ?? "null") as { stats?: { classic?: { streak: number; lastWin: number | null } } } | null;
    const st = s?.stats?.classic;
    const today = Math.floor((Date.now() + 5.5 * 3600e3) / 86400e3);
    const streak = st && st.lastWin != null && st.lastWin >= today - 1 ? st.streak : 0;
    if (st && st.lastWin === today) return <>Solved today · <AmbaroIcon name="flame" size={14} /> {streak}-day streak</>;
    return streak ? <>New word today · <AmbaroIcon name="flame" size={14} /> {streak}-day streak</> : "A new word every day";
  } catch { return "A new word every day"; }
}

export default function Leaderboard({ onBack }: { onBack: () => void }) {
  const { session, guest } = useAccount();
  const signedIn = !!session && !guest;
  const myAv = useMyAvatar();
  const [period, setPeriod] = useState<Period>("week");
  /* Friends this week is the default once signed in (the race everyone has a chance in); the choice is remembered. */
  const [friendsPick, setFriendsPick] = useState(() => { try { return window.localStorage.getItem(WHO_KEY) !== "everyone"; } catch { return true; } });
  const friends = friendsPick && signedIn;
  const setFriends = (f: boolean) => { setFriendsPick(f); try { window.localStorage.setItem(WHO_KEY, f ? "friends" : "everyone"); } catch { /* storage off */ } };
  const [game, setGame] = useState<string | null>(null);
  const [board, setBoard] = useState<Board | "error" | null>(null);

  // keep the account's avatar in step with this device, so other players see the same one
  // the avatar is saved to the account by src/auth/look.ts
  useEffect(() => {
    let live = true;
    setBoard(null);
    void fetchBoard(period, game, friends && signedIn).then(b => { if (live) setBoard(b); });
    return () => { live = false; };
  }, [period, game, friends, signedIn]);

  const top = board && board !== "error" ? board.top : [];
  const podium = top.slice(0, 3);
  const rest = top.slice(3);
  const me = board && board !== "error" ? board.me : null;
  const meShown = top.some(r => r.me);

  return <div className="rx-page rx-lb">
    <div className="rx-lb-head">
      <button type="button" className="rx-back" onClick={onBack} aria-label="Back to Home"><span aria-hidden="true">‹</span></button>
      <h1 className="rx-title">Leaderboard</h1>
    </div>
    <div className="rx-seg" role="tablist" aria-label="Period">
      {PERIODS.map(p => <button key={p.id} type="button" role="tab" aria-selected={period === p.id} className={period === p.id ? "on" : ""} onClick={() => setPeriod(p.id)}>{p.name}</button>)}
    </div>
    <div className="rx-lb-filters">
      <div className="rx-seg small" role="tablist" aria-label="Who">
        <button type="button" role="tab" aria-selected={!friends} className={!friends ? "on" : ""} onClick={() => setFriends(false)}>Everyone</button>
        <button type="button" role="tab" aria-selected={friends} className={friends ? "on" : ""} onClick={() => signedIn ? setFriends(true) : openAuth("signin")}>Friends</button>
      </div>
      <label className="rx-select"><span className="sr-only">Game</span>
        <select value={game ?? ""} onChange={e => setGame(e.target.value || null)}>
          {GAMES.map(g => <option key={g.name} value={g.id ?? ""}>{g.name}</option>)}
        </select>
      </label>
    </div>

    {period === "week" && <p className="rx-lb-week">
      <span>Starts again on Monday · {weekDaysLeft() === 1 ? "last day" : `${weekDaysLeft()} days left`}</span>
      {(() => {
        const lead = top[0], mine = top.find(r => r.me) ?? (me ? { rank: me.rank, points: me.points } : null);
        if (!lead || !mine) return null;
        if (mine.rank === 1) return <b>You're in 1st place</b>;
        return <b>{(lead.points - mine.points + 1).toLocaleString("en-IN")} points to 1st</b>;
      })()}
    </p>}
    {board === null && <div className="rx-lb-skel" role="status" aria-label="Loading the leaderboard">
      <div className="rx-lb-skel-pod">{[52, 62, 52].map((h, i) => <span key={i} className="rc-shimmer" style={{ height: 96 + (i === 1 ? 24 : 0) }} />)}</div>
      {[0, 1, 2, 3, 4].map(i => <span key={i} className="rc-shimmer rx-lb-skel-row" />)}
    </div>}
    {board === "error" && <p className="rx-lb-msg">The leaderboard isn't available right now. Check your connection and try again.</p>}
    {board && board !== "error" && top.length === 0 && (friends
      ? <EmptyState title="No scores among your friends yet" text="Add friends by username, then win a game this week to be first on the board."
          action="ADD A FRIEND" onAction={addFriends} second="INVITE ON WHATSAPP" onSecond={inviteToApp} />
      : <p className="rx-lb-msg">No scores yet. Win a game to be first on the board!</p>)}

    {podium.length > 0 && <div className="rx-podium" aria-label="Top three">
      {[1, 0, 2].map(i => podium[i] && <div key={i} className={`rx-pd p${i + 1}${podium[i].me ? " me" : ""}`}>
        {i === 0 && <span className="rx-crown" aria-hidden="true"><AmbaroIcon name="crown" size={30} /></span>}
        <Avatar id={podium[i].avatar} size={i === 0 ? 62 : 52} name={podium[i].name} />
        <strong>{podium[i].name}</strong>
        <small>{podium[i].points.toLocaleString("en-IN")} pts</small>
        <span className="rx-pd-step">{podium[i].rank}</span>
      </div>)}
    </div>}
    {rest.length > 0 && <ol className="rx-lb-list">
      {rest.map(r => <li key={r.rank + r.name} className={r.me ? "me" : ""}>
        <span className="rx-lb-rank">{r.rank}</span><Avatar id={r.avatar} size={34} name={r.name} />
        <span className="rx-lb-name">{r.name}</span><span className="rx-lb-pts">{r.points.toLocaleString("en-IN")}</span>
      </li>)}
    </ol>}
    {signedIn && me && !meShown && <div className="rx-lb-list rx-lb-mine"><li className="me">
      <span className="rx-lb-rank">{me.rank}</span><Avatar id={myAv} size={34} /><span className="rx-lb-name">You</span><span className="rx-lb-pts">{me.points.toLocaleString("en-IN")}</span>
    </li></div>}
    {!signedIn && <button type="button" className="rx-slim" onClick={() => openAuth("signin")}>
      <span className="rx-slim-ico"><Icon name="user" size={18} /></span>
      <span className="rx-slim-text"><strong>Sign in to join the leaderboard</strong><small>Your games count once you're signed in</small></span>
      <Icon name="chevron" size={18} />
    </button>}
    <p className="rx-note">Points: a win against friends 10, 2nd place 5, 3rd place 3, every game 1. Games against the computer: a win 2.</p>
  </div>;
}
