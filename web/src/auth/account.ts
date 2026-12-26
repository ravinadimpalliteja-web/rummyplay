/**
 * The player's Ambaro account, shared by the header, the sign-in dialog and the room screens.
 *
 * Username accounts are Supabase email/password accounts under a private address made from the username
 * (`<username>@players.royalclubgames.com`), so players never type or need an email. Every account — username or
 * Google — has a unique username in `player_profiles.username`. Guests can play on this device only; rooms need
 * a signed-in account with a username.
 */
import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, loadSupabase } from "../lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/** Inside the Android app, Google sign-in opens in the phone's browser and comes back into the app through this app
    link (the Android manifest declares it, see .github/workflows/android-app.yml). Supabase must list it under
    Authentication › URL Configuration › Redirect URLs, otherwise Google sends players to the website instead. */
export const APP_AUTH_CALLBACK = "com.royalclubgames.app://auth-callback";
export const isNativeApp = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
export const USERNAME_HINT = "3–16 letters, numbers or _";
const USERNAME_DOMAIN = "players.royalclubgames.com";
export const usernameEmail = (name: string) => `${name.trim().toLowerCase()}@${USERNAME_DOMAIN}`;
/** Signed up with a username and password (not Google, not a guest). */
export const isUsernameAccount = (s: Session | null) => !!s && !s.user.is_anonymous && (s.user.app_metadata?.provider ?? "email") === "email";
const isPrivateAddress = (email?: string | null) => !email || email.endsWith("@" + USERNAME_DOMAIN);
/** The confirmed recovery email on a username account, or null. */
export const recoveryEmail = (s: Session | null) => (isUsernameAccount(s) && !isPrivateAddress(s?.user.email) ? s!.user.email! : null);
/** An email change waiting for the player to click the confirmation link. */
export const pendingEmail = (s: Session | null) => (s?.user.new_email && !isPrivateAddress(s.user.new_email) ? s.user.new_email : null);

export type Account = {
  ready: boolean;            // first session check finished
  session: Session | null;
  guest: boolean;            // anonymous sign-in
  username: string | null;   // null for guests and for accounts that haven't picked one yet
  recovering: boolean;       // arrived from a "reset your password" email: ask for a new password
};

const NAME_KEY = "rc-username";
let state: Account = { ready: !isSupabaseConfigured, session: null, guest: false, username: null, recovering: false };
const subs = new Set<() => void>();
function set(patch: Partial<Account>) {
  state = { ...state, ...patch };
  try {
    if (state.username) window.localStorage.setItem(NAME_KEY, state.username);
    if (state.username && state.session && !state.session.user.is_anonymous) window.localStorage.setItem(NAME_KEY + ":" + state.session.user.id, state.username);
    else if (state.ready) window.localStorage.removeItem(NAME_KEY);
  } catch { /* storage off */ }
  subs.forEach(f => f());
}
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getAccount = () => state;
export const useAccount = () => useSyncExternalStore(subscribe, getAccount, getAccount);

/** The account's username; null when it has none yet; undefined when it couldn't be read (no internet). */
async function loadUsername(session: Session | null): Promise<string | null | undefined> {
  const c = await loadSupabase().catch(() => null);
  if (!c || !session || session.user.is_anonymous) return null;
  const { data, error } = await c.from("player_profiles").select("username").eq("user_id", session.user.id).maybeSingle();
  if (error) { console.error("Could not read the player profile:", error.message); return undefined; }
  return (data?.username as string | null | undefined) ?? null;
}

let started = false;
/** Start following the Supabase session (safe to call more than once). */
export function startAccount() {
  if (started || !isSupabaseConfigured) return;
  started = true;
  // the library loads now, just after the first screen (lib/supabase.ts); the account is "ready" once it has
  // (a failed load never counts as "signed out": that would show a signed-in player the guest's coins; it tries again)
  const load = (wait: number) => void loadSupabase().then(c => { if (c) follow(c); }, () => window.setTimeout(() => load(Math.min(wait * 2, 30000)), wait));
  load(1000);
}
function follow(c: SupabaseClient) {
  const apply = async (session: Session | null, first = false) => {
    const uid = session?.user.id ?? null, same = uid !== null && uid === state.session?.user.id;
    set({ session, guest: !!session?.user.is_anonymous, username: same ? state.username : null });
    if (same && state.username) { if (!state.ready) set({ ready: true }); return; }
    /* A username this phone already knows for the account: ready at once, so the player's own coins show even with no
       internet (the lookup below can retry for a long time offline). The plain rc-username belongs to the last account,
       which is the one restored at start-up, so it counts for that first check only (phones from before this kept no other). */
    let known: string | null = null;
    if (uid && !session!.user.is_anonymous) {
      try { known = window.localStorage.getItem(NAME_KEY + ":" + uid) || (first ? window.localStorage.getItem(NAME_KEY) : null); } catch { /* storage off */ }
    }
    if (known) set({ username: known, ready: true });
    const username = await loadUsername(session);
    if ((state.session?.user.id ?? null) !== uid) return;
    if (username === undefined) { if (!known) set({ username: null, ready: true }); return; }   // offline: keep what is known
    if (username === null && uid) { try { window.localStorage.removeItem(NAME_KEY + ":" + uid); } catch { /* storage off */ } }
    if (username !== state.username || !state.ready) set({ username, ready: true });
  };
  void c.auth.getSession().then(({ data }) => apply(data.session, true));
  listenForAppSignIn(c);
  c.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") set({ recovering: true });
    try { if (event === "SIGNED_OUT") window.localStorage.setItem(OUT_KEY, "1"); else if (event === "SIGNED_IN") window.localStorage.removeItem(OUT_KEY); } catch { /* storage off */ }
    window.setTimeout(() => void apply(session), 0);
  });
}

/** The app was opened by the sign-in app link (Google finished in the phone's browser): finish signing in here.
    Handles both the PKCE (?code=) and implicit (#access_token=) answers, and a cold start opened by the link. */
function listenForAppSignIn(c: SupabaseClient) {
  if (!isNativeApp()) return;
  const finish = async (url: string | undefined) => {
    if (!url || !url.startsWith(APP_AUTH_CALLBACK)) return;
    let u: URL;
    try { u = new URL(url); } catch { return; }
    const q = u.searchParams, h = new URLSearchParams(u.hash.replace(/^#/, ""));
    const problem = q.get("error_description") || h.get("error_description") || q.get("error") || h.get("error");
    const fail = (msg: string) => window.dispatchEvent(new CustomEvent("rc:auth-error", { detail: msg }));
    if (problem) { fail(/expired|invalid/i.test(problem) ? "That sign-in link has expired. Please try again." : "Sign-in didn't work this time. Please try again."); return; }
    const code = q.get("code"), access = h.get("access_token"), refresh = h.get("refresh_token");
    const { error } = code ? await c.auth.exchangeCodeForSession(code)
      : access && refresh ? await c.auth.setSession({ access_token: access, refresh_token: refresh })
      : { error: new Error("no session in the link") };
    if (error) fail("Sign-in didn't work this time. Please try again.");
  };
  void NativeApp.addListener("appUrlOpen", ({ url }) => void finish(url)).catch(() => undefined);
  void NativeApp.getLaunchUrl().then((r) => finish(r?.url)).catch(() => undefined);
}

/** True when the name has a bad word in it (public/rc-filter.js, the same filter as the chat). */
export const rudeName = (name: string) => { try { return !!(window as unknown as { rcFilter?: { isBad: (t: string) => boolean } }).rcFilter?.isBad(name); } catch { return false; } };
export const RUDE_NAME = "Please choose a polite username.";

/** True when nobody has that username yet (case-insensitive). */
export async function usernameAvailable(name: string): Promise<boolean | null> {
  const c = await loadSupabase().catch(() => null);
  if (!c || !USERNAME_RE.test(name)) return null;
  const { data, error } = await c.rpc("username_available", { name });
  if (error) return null;
  return data === true;
}

/** Save the username on the signed-in account. Returns an error message, or "" on success. */
export async function claimUsername(name: string): Promise<string> {
  const c = await loadSupabase(), s = state.session;
  if (!c || !s) return "Please sign in first.";
  if (!USERNAME_RE.test(name)) return `Usernames are ${USERNAME_HINT}.`;
  if (rudeName(name)) return RUDE_NAME;
  const { error } = await c.from("player_profiles").upsert({
    user_id: s.user.id, username: name, display_name: name, updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (error) return error.code === "23505" ? "That username is taken. Try another one." : "Could not save your username. Please try again.";
  set({ username: name });
  return "";
}

/** Make a username account and sign in to it (a guest's session is swapped for it). Returns an error message, or "". */
export async function createAccount(name: string, password: string): Promise<string> {
  const c = await loadSupabase(), u = name.trim();
  if (!c) return "Accounts are not available right now.";
  if (!USERNAME_RE.test(u)) return `Usernames are ${USERNAME_HINT}.`;
  if (rudeName(u)) return RUDE_NAME;
  if (password.length < 6) return "Use a password with at least 6 characters.";
  if (await usernameAvailable(u) === false) return "That username is taken. Try another one.";
  try {
    if (state.guest) await c.auth.signOut();
    const { data, error } = await c.auth.signUp({ email: usernameEmail(u), password, options: { data: { username: u } } });
    if (error) {
      if (/already registered|already exists/i.test(error.message)) return "That username is taken. Try another one.";
      if (/rate limit|too many/i.test(error.message)) return "Too many tries. Please wait a minute and try again.";
      return "Could not create the account. Please try again.";
    }
    if (!data.session) return "Account created, but sign-in is waiting for email confirmation.";
    return await claimUsername(u);
  } catch { return "Could not create the account. Please try again."; }
}

export type AuthReason = "signin" | "signup" | "rooms" | "username";
/** Open the sign-in dialog (the header listens for this). */
export function openAuth(reason: AuthReason = "signin") {
  window.dispatchEvent(new CustomEvent<AuthReason>("rc:auth", { detail: reason }));
}

export const ROOM_SIGNIN_MSG = "Sign in with your Ambaro username to play with friends.";

/**
 * What a room create/join needs: a fresh sign-in token and the username. When the player is a guest, signed out or
 * has no username yet, opens the right dialog and returns null.
 */
export async function roomAccount(): Promise<{ token: string; username: string } | null> {
  const c = await loadSupabase().catch(() => null);
  if (!c) { openAuth("rooms"); return null; }
  const { data } = await c.auth.getSession();           // refreshes an expired token
  const s = data.session;
  if (!s || s.user.is_anonymous) { openAuth("rooms"); return null; }
  const username = (state.session?.user.id === s.user.id && state.username) || await loadUsername(s);
  if (!username) { openAuth("username"); return null; }
  return { token: s.access_token, username };
}

/**
 * Joining a friend's room: the account when signed in with a username; "guest" when signed out or a guest, so the
 * game can offer "Join as guest" (no dialog is opened); null when an account still needs a username (the username
 * dialog opens).
 */
export async function joinAccount(): Promise<{ token: string; username: string } | "guest" | null> {
  const c = await loadSupabase().catch(() => null);
  if (!c) { openAuth("rooms"); return null; }
  const { data } = await c.auth.getSession();
  const s = data.session;
  if (!s || s.user.is_anonymous) return "guest";
  const username = (state.session?.user.id === s.user.id && state.username) || await loadUsername(s);
  if (!username) { openAuth("username"); return null; }
  return { token: s.access_token, username };
}

/** Getting back into a room after a dropped connection: the account, or the guest with the name used before. */
export async function rejoinAccount(): Promise<{ token: string; username: string } | null> {
  const me = await joinAccount();
  if (me !== "guest") return me;
  const name = savedGuestName();
  if (!name) { openAuth("rooms"); return null; }
  try { return await guestJoinAccount(name); } catch { return null; }
}

const GUEST_NAME_KEY = "rc-guest-name";
export const savedGuestName = () => { try { return window.localStorage.getItem(GUEST_NAME_KEY) || ""; } catch { return ""; } };
/** A guest joining a room from an invite: signs in as a guest on this device if needed, and returns the token and
    the name they typed (the room server shows that name; guest results are not recorded). Throws a friendly message. */
export async function guestJoinAccount(name: string): Promise<{ token: string; username: string }> {
  const c = await loadSupabase().catch(() => null);
  if (!c) throw new Error("Accounts are not set up in this version.");
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 2) throw new Error("Type a name of at least 2 letters.");
  if (rudeName(clean)) throw new Error("Please pick a different name.");
  let { data: { session } } = await c.auth.getSession();
  if (!session) {
    try {
      const r = await c.auth.signInAnonymously();
      if (r.error || !r.data.session) throw new Error(r.error?.message || "no session");
      session = r.data.session;
    } catch (e) {
      throw new Error(isNetworkError(e instanceof Error ? e.message : String(e)) ? "No internet connection. Check your Wi-Fi or mobile data." : "Could not join as a guest. Please try again.");
    }
  }
  try { window.localStorage.setItem(GUEST_NAME_KEY, clean); } catch { /* storage off */ }
  return { token: session.access_token, username: clean };
}

/** The server turned the sign-in down (expired, guest, no username): show the dialog again. */
export function onRoomAuthError(m: Record<string, unknown>) {
  if (m.t === "err" && m.auth) openAuth(state.session && !state.guest && !state.username ? "username" : "rooms");
}

/** How your own seat is labelled in games: "RaviKing (you)", or "You" for guests. Other names pass through. */
export function useSeatLabel() {
  const { session, guest, username } = useAccount();
  const me = session && !guest && username ? `${username} (you)` : "You";
  return (name: string) => (name === "You" ? me : name);
}

export const doneRecovering = () => set({ recovering: false });

/**
 * Sign in with a username. Accounts without a recovery email sign in directly; once a player has added a recovery
 * email, their sign-in address is that email, so a small Supabase function looks it up privately and signs them in.
 */
/** True when a failure came from the phone's connection, not from the account (offline, dropped, timed out). */
export function isNetworkError(message: string): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|load failed|networkerror|network request failed|fetch.*(abort|fail)|failed to send|timed? ?out|retryable/i.test(message);
}

export async function signInWithUsername(name: string, password: string): Promise<string> {
  const first = await signInOnce(name, password);
  if (!first || !isNetworkError(first)) return first;
  await new Promise(r => setTimeout(r, 1200));            // one quiet retry: a short drop should not show an error
  return signInOnce(name, password);
}

async function signInOnce(name: string, password: string): Promise<string> {
  const c = await loadSupabase().catch(() => null);
  if (!c) return "Accounts are not set up in this version of the site.";
  let first;
  try { first = await c.auth.signInWithPassword({ email: usernameEmail(name), password }); }
  catch (x) { return x instanceof Error ? x.message : String(x); }
  if (!first.error) return "";
  if (!/invalid login credentials/i.test(first.error.message)) return first.error.message;
  const { data, error } = await c.functions.invoke("username-signin", { body: { username: name, password } });
  if (error && isNetworkError(String(error.message || error))) return String(error.message || error);
  if (error || !data?.access_token || !data?.refresh_token) return "Invalid login credentials";
  const { error: setErr } = await c.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
  return setErr ? setErr.message : "";
}

/** Add or change the recovery email; Supabase emails a confirmation link. Returns an error message or "". */
export async function setRecoveryEmail(email: string): Promise<string> {
  const c = await loadSupabase().catch(() => null);
  if (!c) return "Accounts are not set up in this version of the site.";
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return "Enter a valid email address.";
  if (clean.endsWith("@" + USERNAME_DOMAIN)) return "Enter your own email address.";
  const { error } = await c.auth.updateUser({ email: clean }, { emailRedirectTo: `${window.location.origin}/?email=confirmed` });
  if (!error) return "";
  if (/already.*(registered|exists|used)/i.test(error.message)) return "That email is already used by another account.";
  if (/rate limit|too many|security purposes/i.test(error.message)) return "Please wait a minute before trying again.";
  return "Could not send the confirmation email. Please try again.";
}

/** Email a password-reset link to a recovery email. Always says the same thing, so it can't be used to find accounts. */
export async function sendPasswordReset(email: string): Promise<string> {
  const c = await loadSupabase().catch(() => null);
  if (!c) return "Accounts are not set up in this version of the site.";
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return "Enter the recovery email on your account.";
  const { error } = await c.auth.resetPasswordForEmail(clean, { redirectTo: `${window.location.origin}/` });
  if (error && /rate limit|too many|security purposes/i.test(error.message)) return "Please wait a minute before trying again.";
  return "";
}

/** Email a one-time sign-in link to the recovery email (it opens the app, or the website, already signed in).
    Never creates an account, and always says the same thing, so it can't be used to find accounts. */
export async function sendSignInLink(email: string): Promise<string> {
  const c = await loadSupabase().catch(() => null);
  if (!c) return "Accounts are not set up in this version of the site.";
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) || clean.endsWith("@" + USERNAME_DOMAIN)) return "Enter the recovery email on your account.";
  const { error } = await c.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: false, emailRedirectTo: isNativeApp() ? APP_AUTH_CALLBACK : `${window.location.origin}/` } });
  if (error && /rate limit|too many|security purposes/i.test(error.message)) return "Please wait a minute before trying again.";
  return "";
}

/** A player who signs out on purpose isn't signed straight back in by "Continue as …" (until they sign in again). */
const OUT_KEY = "rc-signed-out";
export const signedOutOnPurpose = () => { try { return window.localStorage.getItem(OUT_KEY) === "1"; } catch { return false; } };

/** Remember that a game was played on this device (the "Protect your account" reminder waits for this). */
export function markPlayed() { try { window.localStorage.setItem("rc-played", "1"); } catch { /* storage off */ } }
