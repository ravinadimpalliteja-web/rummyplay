/* Games by turns: Chess and Ludo with friends, one move at a time, whenever each player is free.
   The room server keeps the games (server/hub.js turnsApi); this file talks to it over HTTPS with the player's
   sign-in token, and reads the friends list from Supabase (friend_list). */
import { useEffect, useState, useSyncExternalStore } from "react";
import { serverUrl } from "../domain/online";
import { loadSupabase, whenSupabase } from "./supabase";

export type TurnGameKind = "chess" | "ludo";
export type TurnPlayer = { seat: number; id: string | null; name: string; av: string | null; me: boolean; bot: boolean };
export type TurnGame = {
  code: string; game: TurnGameKind; hours: number; by: string; players: TurnPlayer[];
  yourTurn: boolean; turnName: string | null; turnBot: boolean; due: number | null;
  phase: "playing" | "gameEnd"; result: string | null; last: string; at: number; nudged: boolean;
};
export type Friend = { id: string; name: string; av?: string | null };
export const TURN_HOURS = [12, 24, 72] as const;
export const hoursLabel = (h: number) => (h === 12 ? "12 hours" : h === 24 ? "1 day" : h === 72 ? "3 days" : `${h} hours`);

/** https://host of the room server (its wss:// address turned round), or "" when rooms are not set up. */
export const turnsBase = () => {
  const ws = serverUrl(); if (!ws) return "";
  try { const u = new URL(ws.replace(/^ws/, "http")); return u.origin; } catch { return ""; }
};

async function token(): Promise<string | null> {
  const c = await loadSupabase().catch(() => null);
  if (!c) return null;
  const { data } = await c.auth.getSession();
  const s = data.session;
  return s && !s.user.is_anonymous ? s.access_token : null;
}

async function call<T>(method: "GET" | "POST", path: string, body?: object): Promise<T> {
  const base = turnsBase(); if (!base) throw new Error("Games by turns are not available right now.");
  const t = await token(); if (!t) throw new Error("Sign in with your Ambaro username to play by turns.");
  let res: Response;
  try {
    res = await fetch(base + path, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error("No connection. Check your internet and try again."); }
  const j = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new Error(j.error || "Something went wrong. Please try again.");
  return j;
}

/* ---------- one shared list, refreshed every 30 s while the app is open ---------- */
type Store = { games: TurnGame[]; ready: boolean; signedIn: boolean };
let store: Store = { games: [], ready: false, signedIn: false };
const subs = new Set<() => void>();
const set = (s: Store) => { store = s; subs.forEach(f => f()); };
let loading: Promise<void> | null = null;

export function refreshTurns(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    try {
      if (!turnsBase() || !(await token())) { set({ games: [], ready: true, signedIn: false }); return; }
      const r = await call<{ games: TurnGame[] }>("GET", "/turns/mine");
      set({ games: r.games ?? [], ready: true, signedIn: true });
    } catch { set({ ...store, ready: true }); }
  })().finally(() => { loading = null; });
  return loading;
}

let users = 0, timer = 0;
const onVisible = () => { if (!document.hidden) void refreshTurns(); };
/** The player's games by turns (your turn first), kept fresh while any screen shows them. */
export function useTurns(): Store & { refresh: () => Promise<void> } {
  const s = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => store, () => store);
  useEffect(() => {
    if (users++ === 0) {
      void refreshTurns();
      timer = window.setInterval(() => { if (!document.hidden) void refreshTurns(); }, 30000);
      document.addEventListener("visibilitychange", onVisible);
    }
    let sub: { data: { subscription: { unsubscribe: () => void } } } | null = null;
    const offLoad = whenSupabase(c => { sub = c.auth.onAuthStateChange(() => { void refreshTurns(); }); });
    return () => {
      offLoad(); sub?.data.subscription.unsubscribe();
      if (--users === 0) { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); }
    };
  }, []);
  return { ...s, refresh: refreshTurns };
}

export async function startTurnGame(game: TurnGameKind, hours: number, friends: Friend[], av?: string | null, quick?: boolean) {
  const r = await call<{ code: string; game: TurnGame }>("POST", "/turns/new", { game, hours, friends: friends.map(f => ({ id: f.id, name: f.name, av: f.av ?? null })), av: av ?? null, quick: !!quick });
  void refreshTurns();
  return r;
}
export async function nudgeTurn(code: string) { await call("POST", "/turns/nudge", { code }); void refreshTurns(); }
export async function registerDevice(pushToken: string, remove = false) { await call("POST", "/turns/device", { token: pushToken, remove }); }

/** Accepted friends from Supabase (the same list the Word Puzzle page manages). */
export function useFriends(): { friends: Friend[]; ready: boolean } {
  const [s, setS] = useState<{ friends: Friend[]; ready: boolean }>({ friends: [], ready: false });
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const c = await loadSupabase().catch(() => null);
        if (!c) throw new Error();
        const { data, error } = await c.rpc("friend_list");
        if (error) throw error;
        const list = (Array.isArray(data) ? data : []) as { id: string; name: string; status: string; av?: string | null }[];
        if (live) setS({ friends: list.filter(f => f.status === "friend").map(f => ({ id: f.id, name: f.name, av: f.av ?? null })), ready: true });
      } catch { if (live) setS({ friends: [], ready: true }); }
    })();
    return () => { live = false; };
  }, []);
  return s;
}

/** "23h left", "45m left", "2 days left" */
export function timeLeft(due: number | null, now = Date.now()): string {
  if (!due) return "";
  const ms = Math.max(0, due - now), h = Math.floor(ms / 3600e3);
  if (h >= 48) return `${Math.floor(h / 24)} days left`;
  if (h >= 1) return `${h}h left`;
  return `${Math.max(1, Math.ceil(ms / 60e3))}m left`;
}
export const opponents = (g: TurnGame) => g.players.filter(p => !p.me);
export const turnLink = (g: { code: string; game: TurnGameKind }) => (g.game === "chess" ? `/chess/?turn=${g.code}` : `/?turn=${g.code}&game=ludo`);
