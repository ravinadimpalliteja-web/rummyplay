/* Avatar and gender follow the account (player_profiles.avatar / .gender):
   - signing in loads the account's avatar and gender onto this phone (a new account takes the ones already chosen);
   - while signed in, a new choice is saved to the account;
   - the guest's own avatar and gender are kept aside and come back after signing out. */
import { loadSupabase } from "../lib/supabase";
import { subscribe, getAccount } from "./account";
import { isAvatarId, myAvatarId, myGender, setMyAvatar, setMyGender, type Gender } from "../app/avatar";

const OWNER_KEY = "rc-look-owner", GUEST_KEY = "rc-guest-look";
const read = (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* storage off */ } };
const isGender = (g: unknown): g is Gender => g === "male" || g === "female" || g === "other";

let owner: string | null = null, applying = false;
function applyLook(avatar: unknown, gender: unknown) {
  applying = true;
  try { if (isAvatarId(avatar) && avatar !== myAvatarId()) setMyAvatar(avatar); if (isGender(gender) && gender !== myGender()) setMyGender(gender); }
  finally { applying = false; }
}
async function save(avatar: string | null, gender: Gender | null) {
  const c = await loadSupabase().catch(() => null);
  if (!c || !owner || owner === "guest") return;
  const { error } = await c.rpc("set_my_look", { p_avatar: avatar, p_gender: gender });
  if (error) console.warn("Could not save the avatar to the account:", error.message);
}

async function follow() {
  const a = getAccount();
  if (!a.ready) return;
  const uid = a.session && !a.guest ? a.session.user.id : "guest";
  if (uid === owner) return;
  const was = owner ?? read(OWNER_KEY) ?? "guest";
  owner = uid;
  if (uid === "guest") {                                   // signed out: the guest's own look comes back
    if (was !== "guest") { try { const g = JSON.parse(read(GUEST_KEY) || "null"); if (g) applyLook(g.avatar, g.gender); } catch { /* bad value */ } }
    write(OWNER_KEY, "guest");
    return;
  }
  if (was === "guest") write(GUEST_KEY, JSON.stringify({ avatar: myAvatarId(), gender: myGender() }));
  write(OWNER_KEY, uid);
  const c = await loadSupabase().catch(() => null); if (!c) return;
  const { data, error } = await c.from("player_profiles").select("avatar, gender").eq("user_id", uid).maybeSingle();
  if (owner !== uid || error) return;
  if (data && (data.avatar || data.gender)) applyLook(data.avatar, data.gender);
  if (data && (!data.avatar || !data.gender)) void save(data.avatar ? null : myAvatarId(), data.gender ? null : myGender());   // a new account takes this phone's choice
}

let started = false;
export function startLookSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  subscribe(() => void follow());
  void follow();
  const changed = () => { if (!applying) void save(myAvatarId(), myGender()); };
  window.addEventListener("rc-avatar", changed);
  window.addEventListener("rc-gender", changed);
  window.addEventListener("storage", (e) => { if (e.key === "rc-avatar" || e.key === "rc-gender") changed(); });   // chosen on a game page
}
