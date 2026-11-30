import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";

/** True when Royal Club runs inside the Android/iOS app instead of a browser. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

/** Android back button inside the app. `onBack` returns true when it handled the press
    (for example, going from a game back to the home screen); otherwise the app closes. */
export function onNativeBack(onBack: () => boolean): () => void {
  if (!isNativeApp()) return () => {};
  const handle = NativeApp.addListener("backButton", () => {
    if (!onBack()) void NativeApp.exitApp();
  });
  return () => { void handle.then(h => h.remove()); };
}

/** Links to the plain-HTML game pages (EKAH, Chess). Inside the app the page file is named in full,
    because the app's built-in file server does not turn "/ekah/" into "/ekah/index.html" by itself. */
export function pageHref(href: string): string {
  if (!isNativeApp()) return href;
  return href.replace(/^(\/[a-z-]+\/)(\?|$)/, "$1index.html$2");
}

/** Invite links (https://royalclubgames.com/?join=ludo&room=K7QM&pass=4821, /chess/?room=…) open the app when it is
    installed (Android App Links: public/.well-known/assetlinks.json and the intent filter added in the app build).
    The app then moves to the same page inside itself, where the game reads the room code and passcode. */
const SITE_HOSTS = /^(www\.)?(test\.)?royalclubgames\.com$/;
export function routeSiteLink(url: string | undefined | null): boolean {
  if (!url) return false;
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" || !SITE_HOSTS.test(u.hostname)) return false;
  const here = window.location.pathname.replace(/index\.html$/, "") + window.location.search;
  const target = pageHref(u.pathname || "/") + u.search;
  if (here === (u.pathname || "/") + u.search) return true;
  window.location.href = target;
  return true;
}
export function listenForSiteLinks() {
  if (!isNativeApp()) return;
  try {
  void NativeApp.addListener("appUrlOpen", ({ url }) => { routeSiteLink(url); }).catch(() => undefined);
  // the link that started the app is handled once per launch (the app reloads its page when moving between games)
  void NativeApp.getLaunchUrl().then(r => {
    const url = r?.url; if (!url) return;
    try { if (sessionStorage.getItem("rc-launch-link") === url) return; sessionStorage.setItem("rc-launch-link", url); } catch { /* storage off */ }
    routeSiteLink(url);
  }).catch(() => undefined);
  } catch { /* the App plugin isn't there (older app build) */ }
}
