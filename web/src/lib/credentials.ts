/* Sign in without retyping. In the Android app (from the APK that has web/native-plugins/AmbaroCredentials.java):
   Android's own "Save password?" and "Continue as …" sheets, and the last username kept where Android's backup
   restores it after a reinstall. Older apps and the website: the last username in this browser only, the rest is
   skipped quietly. */
import { Capacitor, registerPlugin } from "@capacitor/core";

type Saved = { username: string; password: string };
type Native = {
  save(o: Saved): Promise<void>;
  get(): Promise<Saved>;
  setLastUser(o: { username: string | null }): Promise<void>;
  getLastUser(): Promise<{ username: string | null }>;
};
const Plugin = registerPlugin<Native>("AmbaroCredentials");
const native = () => { try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("AmbaroCredentials"); } catch { return false; } };
const KEY = "rc-last-user";

/** Offer to save the username and password with Android (Google Password Manager). Never throws. */
export async function offerToSave(username: string, password: string): Promise<void> {
  if (!native()) return;
  try { await Plugin.save({ username, password }); } catch { /* "Not now", or no password service on this phone */ }
}

/** Android's "Continue as …" sheet. The saved username and password, or null (none saved, or the player said no). */
export async function savedSignIn(): Promise<Saved | null> {
  if (!native()) return null;
  try { const s = await Plugin.get(); return s?.username && s?.password ? s : null; } catch { return null; }
}

/** Remember the username used last on this phone. */
export async function rememberUser(username: string): Promise<void> {
  try { window.localStorage.setItem(KEY, username); } catch { /* storage off */ }
  if (native()) { try { await Plugin.setLastUser({ username }); } catch { /* older app */ } }
}

/** The username used last on this phone ("" when none). */
export async function lastUser(): Promise<string> {
  if (native()) { try { const r = await Plugin.getLastUser(); if (r?.username) return r.username; } catch { /* older app */ } }
  try { return window.localStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
