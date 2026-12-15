'use strict';
/**
 * Player sign-in check for creating and joining rooms.
 *
 * The website sends the player's Supabase access token with `create` / `join`. We ask Supabase who it belongs to,
 * then read that player's Ambaro username (row-level security lets a player read only their own profile).
 * Guests (anonymous sign-ins) may JOIN a friend's room from an invite link (their results are not recorded);
 * creating rooms and games by turns need an account with a username.
 *
 * Settings (environment):
 *   ROOM_AUTH=off              turn the check off (used by the automated tests)
 *   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY   default to the Royal Club project; both are public values.
 */
const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://cveqalxcpenkncahnexd.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_o89SjkD_5i4ay4JdKhVydw_VzNWbi8G';
const CACHE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 8000;

const required = () => String(process.env.ROOM_AUTH || '').toLowerCase() !== 'off';
const cache = new Map(); // token -> { user, until }

class AuthError extends Error {}

async function getJson(url, token) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, signal: ctl.signal });
    if (res.status === 401 || res.status === 403) return null;
    if (!res.ok) throw new Error(`Sign-in check failed (${res.status})`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

/** Default verifier: asks Supabase. Returns { id, username } or throws AuthError with a player-friendly message. */
async function supabaseVerify(token) {
  const user = await getJson(`${SUPABASE_URL}/auth/v1/user`, token);
  if (!user || !user.id) throw new AuthError('Your sign-in has expired. Please sign in again.');
  if (user.is_anonymous) return { id: user.id, username: '', guest: true };
  const rows = await getJson(`${SUPABASE_URL}/rest/v1/player_profiles?select=username&user_id=eq.${encodeURIComponent(user.id)}`, token);
  const username = Array.isArray(rows) && rows[0] && rows[0].username;
  if (!username) throw new AuthError('Pick your Ambaro username to play with friends.');
  return { id: user.id, username: String(username) };
}

let verifier = supabaseVerify;
/** Tests can swap in a fake verifier. */
function setVerifier(fn) { verifier = fn || supabaseVerify; cache.clear(); }

const GUEST_MSG = 'Create a Ambaro username to play with friends.';
/** Asks the verifier (or the 5-minute cache) who a token belongs to. */
async function check(token) {
  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  const user = await verifier(token);
  cache.set(token, { user, until: Date.now() + CACHE_MS });
  return user;
}

/** Returns the signed-in player for a create/join message ({ guest: true } for a guest joining by link), or null when the check is turned off. */
async function playerFor(m) {
  if (!required()) return null;
  const token = typeof m.auth === 'string' ? m.auth.trim() : '';
  if (!token || token.length > 4096) throw new AuthError('Sign in with your Ambaro username to play with friends.');
  const user = await check(token);
  if (user.guest && m.t !== 'join') throw new AuthError(GUEST_MSG);
  if (cache.size > 2000) { const now = Date.now(); for (const [k, v] of cache) if (v.until <= now) cache.delete(k); }
  return user;
}

/** The signed-in player for a by-turns request (Authorization: Bearer <Supabase access token>). Always checked. */
async function playerForToken(token) {
  token = String(token || '').trim();
  if (!token || token.length > 4096) throw new AuthError('Sign in with your Ambaro username to play with friends.');
  const user = await check(token);
  if (user.guest) throw new AuthError(GUEST_MSG);
  return user;
}

/** The ids of the player's accepted friends (row-level security lets a player read only their own friendships). */
async function supabaseFriends(token, uid) {
  const rows = await getJson(`${SUPABASE_URL}/rest/v1/friendships?select=user_id,friend_id&status=eq.accepted`, token);
  const out = new Set();
  for (const r of Array.isArray(rows) ? rows : []) out.add(r.user_id === uid ? r.friend_id : r.user_id);
  out.delete(uid);
  return out;
}
let friendsLookup = supabaseFriends;
/** Tests can swap in a fake friends list. */
function setFriendsLookup(fn) { friendsLookup = fn || supabaseFriends; }
const friendsOf = (token, uid) => friendsLookup(token, uid);

module.exports = { playerFor, playerForToken, friendsOf, setFriendsLookup, setVerifier, AuthError, required };
