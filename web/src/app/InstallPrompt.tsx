/* Getting Ambaro onto the phone.
   - iPhone / iPad in a browser tab: a small "Install Ambaro" card above the tabs. Install opens the three steps to
     add Ambaro to the Home Screen (Share → Add to Home Screen → Add); the Share button is in the address bar in
     Chrome and at the bottom in Safari. ✕ hides the card for 7 days. Not shown once Ambaro runs from the Home
     Screen icon, inside a game, or in Ludo / Snakes.
   - Android phones on the website: a "Get the Android app" bar at the top, once the app is on Google Play
     (ANDROID_APP_URL; empty until launch, so the bar stays hidden). */
import { useState } from "react";
import { isIOSWeb, isNativeApp, isStandalone } from "../lib/native";
import "./install.css";

const HIDE_KEY = "rc-install-hidden";
const WEEK = 7 * 24 * 60 * 60 * 1000;
/** The Google Play page, set when the app is published. Empty: no "Get the Android app" bar. */
export const ANDROID_APP_URL = "";

const ICON = "/brand/apple-touch-icon.png";
const hiddenNow = () => { try { return Date.now() - Number(window.localStorage.getItem(HIDE_KEY) || 0) < WEEK; } catch { return false; } };
/** Chrome on iPhone says "CriOS"; Firefox "FxiOS"; Edge "EdgiOS". Their Share button sits in the address bar. */
const inChrome = () => /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);

const ShareIcon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>;
const PlusIcon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" /></svg>;

const onboarded = () => { try { return !!window.localStorage.getItem("rc-onboarded"); } catch { return true; } };
export function IosInstall() {
  // not over the welcome screens on the very first launch
  const [hidden, setHidden] = useState(() => !isIOSWeb() || isStandalone() || hiddenNow() || !onboarded());
  const [steps, setSteps] = useState(false);
  if (hidden && !steps) return null;
  const hide = () => { try { window.localStorage.setItem(HIDE_KEY, String(Date.now())); } catch { /* storage off */ } setHidden(true); };
  const chrome = inChrome();
  return <>
    {!hidden && !steps && <div className="ip-card" role="region" aria-label="Install Ambaro">
      <img src={ICON} alt="" width={40} height={40} />
      <div className="ip-text"><b>Install Ambaro</b><span>Full screen, its own icon, opens faster.</span></div>
      <button type="button" className="ip-go" onClick={() => setSteps(true)}>Install</button>
      <button type="button" className="ip-x" aria-label="Not now" onClick={hide}>✕</button>
    </div>}
    {steps && <div className="ip-scrim" role="presentation" onClick={e => { if (e.target === e.currentTarget) setSteps(false); }}>
      {chrome && <span className="ip-point top" aria-hidden="true" />}
      <div className="ip-sheet" role="dialog" aria-modal="true" aria-labelledby="ip-title">
        <span className="ip-grab" aria-hidden="true" />
        <img className="ip-icon" src={ICON} alt="" width={56} height={56} />
        <h2 id="ip-title">Add Ambaro to your Home Screen</h2>
        <ol>
          <li><span className="ip-n">1</span><span>Tap <b className="ip-pill"><ShareIcon /> Share</b> {chrome ? "at the top right of the address bar" : "at the bottom of the screen"}</span></li>
          <li><span className="ip-n">2</span><span>Scroll down and tap <b className="ip-pill"><PlusIcon /> Add to Home Screen</b></span></li>
          <li><span className="ip-n">3</span><span>Tap <b className="ip-pill">Add</b>. Ambaro appears with your apps and opens full screen.</span></li>
        </ol>
        <p className="ip-note">{chrome ? "Using Safari? The Share button is at the bottom of the screen there." : "Using Chrome? The Share button is at the top right, in the address bar."}</p>
        <button type="button" className="ip-got" onClick={() => { setSteps(false); hide(); }}>Got it</button>
      </div>
      {!chrome && <span className="ip-point bottom" aria-hidden="true" />}
    </div>}
  </>;
}

/** Android phones on the website: a slim bar at the top pointing to the app on Google Play. */
export function AndroidAppBar() {
  const [hidden, setHidden] = useState(() => !ANDROID_APP_URL || isNativeApp() || !/Android/i.test(navigator.userAgent) || hiddenNow());
  if (hidden) return null;
  return <div className="ip-bar" role="region" aria-label="Ambaro for Android">
    <img src={ICON} alt="" width={34} height={34} />
    <div className="ip-text"><b>Ambaro for Android</b><span>Get the app on Google Play</span></div>
    <a className="ip-go" href={ANDROID_APP_URL}>Get</a>
    <button type="button" className="ip-x" aria-label="Not now" onClick={() => { try { window.localStorage.setItem(HIDE_KEY, String(Date.now())); } catch { /* storage off */ } setHidden(true); }}>✕</button>
  </div>;
}
