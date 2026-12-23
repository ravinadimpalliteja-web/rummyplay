/* "Please update" notice for the Play Store app.
   web/public/app-version.json on GitHub (main branch) says which app builds are current:
     { "latest": 0, "minimum": 0, "note": "" }
   - latest:  builds below this see a gentle banner on Home ("A new version is ready"), which can be closed for 3 days.
   - minimum: builds below this can't use online rooms until they update (rc-chat.js rcUpdate.showMust()). Games
              against the computer keep working.
   Build numbers are the Android versionCode (the GitHub run number of the "Ambaro Android app" build).
   Most changes reach phones by live update (liveUpdate.ts), so this is only for changes that need a new app.
   The app reads the file when it starts and when it comes back to the front, at most every 6 hours, and keeps the
   answer in localStorage (rc-update), with its own build number (rc-app-build) for the plain-HTML games. */
import { useEffect, useState } from "react";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { App } from "@capacitor/app";

const FILE_URL = "https://raw.githubusercontent.com/ravinadimpalliteja-web/rummyplay/main/web/public/app-version.json";
const KEY = "rc-update", BUILD_KEY = "rc-app-build", HIDE_KEY = "rc-update-hide";
const EVERY = 6 * 3600_000, HIDE_FOR = 3 * 86400_000;

interface Saved { latest: number; minimum: number; note: string; at: number }
export type UpdateLevel = "none" | "soft" | "must";
export interface UpdateState { level: UpdateLevel; note: string; latest: number; hidden: boolean }

const listeners = new Set<() => void>();
const changed = () => listeners.forEach(f => f());

function readSaved(): Saved | null {
  try { const s = JSON.parse(window.localStorage.getItem(KEY) ?? "null"); return s && typeof s === "object" ? s as Saved : null; } catch { return null; }
}
function myBuild(): number { try { return Number(window.localStorage.getItem(BUILD_KEY)) || 0; } catch { return 0; } }

/** What this app should show now, from the saved file and this app's build. */
export function updateState(): UpdateState {
  const s = readSaved(), b = myBuild();
  const level: UpdateLevel = !s || !b ? "none" : b < s.minimum ? "must" : b < s.latest ? "soft" : "none";
  let hidden = false;
  try { const h = JSON.parse(window.localStorage.getItem(HIDE_KEY) ?? "null"); hidden = !!h && h.latest === s?.latest && Date.now() < h.until; } catch { /* storage off */ }
  return { level, note: s?.note ?? "", latest: s?.latest ?? 0, hidden };
}

/** "×" on the banner: hide it for 3 days (a newer "latest" shows it again). */
export function hideUpdateBanner(): void {
  try { window.localStorage.setItem(HIDE_KEY, JSON.stringify({ latest: readSaved()?.latest ?? 0, until: Date.now() + HIDE_FOR })); } catch { /* storage off */ }
  changed();
}

export function openStore(): void {
  const u = (window as unknown as { rcUpdate?: { openStore: () => void } }).rcUpdate;
  if (u) u.openStore(); else window.location.href = "https://play.google.com/store/apps/details?id=com.royalclubgames.app";
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

let checking = false;
async function check(force = false): Promise<void> {
  if (checking) return;
  const s = readSaved();
  if (!force && s && Date.now() - s.at < EVERY) return;
  checking = true;
  try {
    const res = await CapacitorHttp.get({ url: `${FILE_URL}?t=${Date.now()}`, responseType: "json" });
    const d = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    if (res.status !== 200 || !d || typeof d !== "object") return;
    const next: Saved = { latest: num(d.latest), minimum: num(d.minimum), note: typeof d.note === "string" ? d.note.slice(0, 60) : "", at: Date.now() };
    window.localStorage.setItem(KEY, JSON.stringify(next));
    changed();
    if (updateState().level === "must") (window as unknown as { rcUpdate?: { showMust: () => void } }).rcUpdate?.showMust();
  } catch { /* offline: keep the last answer */ } finally { checking = false; }
}

/** Call once when the app starts. Does nothing on the website. */
export function startUpdateCheck(): void {
  if (!Capacitor.isNativePlatform()) return;
  void App.getInfo().then(i => {
    try { window.localStorage.setItem(BUILD_KEY, String(Number(i.build) || 0)); } catch { /* storage off */ }
    changed();
    if (updateState().level === "must") (window as unknown as { rcUpdate?: { showMust: () => void } }).rcUpdate?.showMust();
    void check();
  }).catch(() => {});
  void App.addListener("resume", () => { void check(); });
}

export function useAppUpdate(): UpdateState {
  const [s, set] = useState(updateState);
  useEffect(() => { const f = () => set(updateState()); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  return s;
}
