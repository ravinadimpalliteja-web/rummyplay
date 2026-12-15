/* Phone alerts for games by turns (Firebase Cloud Messaging through @capacitor/push-notifications).
   Switched off until the Firebase project is set up: the Android build only adds the push plugin when the
   GOOGLE_SERVICES_JSON secret exists (.github/workflows/android-app.yml), and without the plugin this file does nothing.
   With it: once a signed-in player has a game by turns, Android asks once to allow notifications; this phone's
   alert address goes to the room server (/turns/device), which sends "your move", nudges and 12-hours-left reminders.
   Tapping an alert opens that game (the "rc:open-turn" event, handled in App.tsx). */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { refreshTurns, registerDevice } from "./turns";

type Perm = { receive: "granted" | "denied" | "prompt" | "prompt-with-rationale" };
type Listener = { remove: () => Promise<void> };
interface PushPlugin {
  checkPermissions(): Promise<Perm>;
  requestPermissions(): Promise<Perm>;
  register(): Promise<void>;
  createChannel(c: { id: string; name: string; description?: string; importance?: number; vibration?: boolean }): Promise<void>;
  addListener(ev: "registration", f: (t: { value: string }) => void): Promise<Listener>;
  addListener(ev: "registrationError", f: (e: unknown) => void): Promise<Listener>;
  addListener(ev: "pushNotificationReceived", f: (n: unknown) => void): Promise<Listener>;
  addListener(ev: "pushNotificationActionPerformed", f: (a: { notification: { data?: Record<string, string> } }) => void): Promise<Listener>;
}
const Push = registerPlugin<PushPlugin>("PushNotifications");
const ASKED_KEY = "rc-push-asked", OFF_KEY = "rc-push-off";

/** Settings → Game alerts. Off: this phone is taken off the alert list on the room server. */
export const alertsOn = (): boolean => { try { return window.localStorage.getItem(OFF_KEY) !== "1"; } catch { return true; } };
export async function setAlertsOn(on: boolean): Promise<void> {
  try { if (on) window.localStorage.removeItem(OFF_KEY); else window.localStorage.setItem(OFF_KEY, "1"); } catch { /* storage off */ }
  if (!on) { if (token) { try { await registerDevice(token, true); } catch { /* try again next time */ } } sentFor = ""; return; }
  if (current) await setupPush(current);
}

export const pushAvailable = (): boolean => { try { return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("PushNotifications"); } catch { return false; } };

let started = false, token = "", sentFor = "";
/** Call once the player is signed in and has at least one game by turns. Safe to call often. */
export async function setupPush(uid: string): Promise<void> {
  if (!pushAvailable() || !uid) return;
  current = uid;
  if (!alertsOn()) return;
  if (!started) {
    started = true;
    try {
      await Push.createChannel({ id: "turns", name: "Your turn", description: "When a friend has moved in a game by turns", importance: 4, vibration: true });
      await Push.createChannel({ id: "reminders", name: "Reminders", description: "Time running out, nudges from friends, daily gift and streak (at most 3 a day, never at night)", importance: 3, vibration: false });
      await Push.addListener("registration", t => { token = t.value; void send(); });
      await Push.addListener("registrationError", e => console.error("push registration", e));
      await Push.addListener("pushNotificationReceived", () => { void refreshTurns(); });
      await Push.addListener("pushNotificationActionPerformed", a => {
        const d = a.notification.data ?? {};
        if (/^[A-Z]{5}$/.test(d.code ?? "") && (d.game === "chess" || d.game === "ludo")) window.dispatchEvent(new CustomEvent("rc:open-turn", { detail: { code: d.code, game: d.game } }));
      });
    } catch (e) { console.error("push setup", e); }
  }
  current = uid;
  try {
    let p = await Push.checkPermissions();
    if (p.receive !== "granted") {
      let asked = false; try { asked = window.localStorage.getItem(ASKED_KEY) === "1"; } catch { /* storage off */ }
      if (asked) return;
      try { window.localStorage.setItem(ASKED_KEY, "1"); } catch { /* storage off */ }
      p = await Push.requestPermissions();
      if (p.receive !== "granted") return;
    }
    await Push.register();
    void send();
  } catch (e) { console.error("push", e); }
}
let current = "";
async function send() {
  if (!alertsOn()) return;
  if (!token || !current || sentFor === current + token) return;
  try { await registerDevice(token); sentFor = current + token; } catch { /* try again next time */ }
}
