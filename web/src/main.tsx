import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import { startLiveUpdates } from "./lib/liveUpdate";
import { listenForSiteLinks } from "./lib/native";

startLiveUpdates();
listenForSiteLinks();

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