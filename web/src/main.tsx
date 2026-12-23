import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import { startLiveUpdates } from "./lib/liveUpdate";
import { listenForSiteLinks } from "./lib/native";
import { startUpdateCheck } from "./lib/appUpdate";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

startLiveUpdates();
listenForSiteLinks();
startUpdateCheck();
// crash reports from this page go through /app-mode.js, which reads these (the game pages get them from /ekah/config.js)
{
  const w = window as unknown as Record<string, string | undefined>;
  w.RC_SUPABASE_URL ??= (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  w.RC_SUPABASE_KEY ??= (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
}

/* Instant home (see index.html): when the app leaves the home screen for another page, keep a picture of it. */
window.addEventListener("pagehide", () => {
  try {
    const root = document.getElementById("root");
    if (!root || !document.querySelector(".rx-home")) return;
    const html = root.innerHTML;
    if (html.length < 900_000) sessionStorage.setItem("rc-snap", JSON.stringify({ html, at: Date.now() }));
  } catch { /* storage full or off */ }
});

const rootEl = document.getElementById("root")!;
ReactDOM.createRoot(rootEl).render(
  <React.StrictMode><App /></React.StrictMode>
);
// the saved home picture (index.html) has been replaced by the live app
requestAnimationFrame(() => rootEl.removeAttribute("data-snap"));
/* Android: the launch splash (capacitor.config.ts, launchAutoHide off) stays up until Home has drawn, so the app
   never shows an empty screen between the splash and Home. app-mode.js also hides it after 4 s, whatever happens. */
if (Capacitor.isNativePlatform()) requestAnimationFrame(() => requestAnimationFrame(() => { void SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {}); }));