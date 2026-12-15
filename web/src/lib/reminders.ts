/* Reminder notifications (app only): the phone schedules them itself, so they need no server and work offline.
   - Daily gift: at the player's chosen hour (default 7 PM), only on days the gift isn't collected yet.
   - Ladder saver: 9 PM, only when a gift ladder of 3+ steps would slip back a step tonight.
   - Daily puzzles: 8 AM (Sudoku, Chess, Word of the day); a day the app was already opened before 8 AM skips it.
   Everything is rescheduled whenever the app opens or the wallet changes, so collecting the gift cancels the
   rest of that day's gift and streak reminders. The player is asked once, right after collecting a daily gift. */
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { isNativeApp } from "./native";
import * as R from "../economy/rules";

export interface ReminderPrefs { gift: boolean; streak: boolean; puzzles: boolean; hour: number }
const PREFS_KEY = "rc-reminders", ASKED_KEY = "rc-reminders-asked";
export const REMINDER_HOURS = [18, 19, 20, 21];
const DEFAULTS: ReminderPrefs = { gift: true, streak: true, puzzles: true, hour: 19 };
const STREAK_HOUR = 21, PUZZLE_HOUR = 8, DAYS_AHEAD = 7;
const CHANNEL = "reminders";

/** In the app, and only an app built with the notifications plugin (an older APK on a live update has none). */
export const remindersAvailable = (): boolean => isNativeApp() && Capacitor.isPluginAvailable("LocalNotifications");

export function readPrefs(): ReminderPrefs {
  try { const v = JSON.parse(window.localStorage.getItem(PREFS_KEY) || "null"); if (v && typeof v === "object") return { ...DEFAULTS, ...v }; } catch { /* storage off */ }
  return { ...DEFAULTS };
}
export function writePrefs(p: ReminderPrefs) { try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage off */ } }
export const wasAsked = (): boolean => { try { return !!window.localStorage.getItem(ASKED_KEY); } catch { return true; } };
export const markAsked = () => { try { window.localStorage.setItem(ASKED_KEY, "1"); } catch { /* storage off */ } };

export const hourLabel = (h: number) => `${h > 12 ? h - 12 : h} ${h >= 12 ? "PM" : "AM"}`;

/** "granted", "denied" or "prompt" (not asked yet). Always "denied" outside the app. */
export async function permission(): Promise<"granted" | "denied" | "prompt"> {
  if (!remindersAvailable()) return "denied";
  try { const s = await LocalNotifications.checkPermissions(); return s.display === "granted" ? "granted" : s.display === "denied" ? "denied" : "prompt"; } catch { return "denied"; }
}
/** Shows Android's own permission box (Android 13+); true when reminders may be shown. */
export async function askPermission(): Promise<boolean> {
  if (!remindersAvailable()) return false;
  try { const s = await LocalNotifications.requestPermissions(); return s.display === "granted"; } catch { return false; }
}

const at = (base: Date, dayOffset: number, hour: number, minute = 0) => { const d = new Date(base); d.setDate(d.getDate() + dayOffset); d.setHours(hour, minute, 0, 0); return d; };
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PUZZLE_LEVEL = ["hardest", "easy", "easy", "medium", "medium", "medium", "hard"];     // by getDay(): Sunday first

let busy: Promise<void> = Promise.resolve();
/** Cancels every Ambaro reminder and schedules the next week's again from the wallet and the settings. */
export function reschedule(w: R.Wallet): Promise<void> {
  busy = busy.then(() => doReschedule(w)).catch(() => {});
  return busy;
}
async function doReschedule(w: R.Wallet) {
  if (!remindersAvailable() || (await permission()) !== "granted") return;
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
  const p = readPrefs(), now = new Date(), t = now.getTime();
  const daily = R.dailyStatus(w, t);
  const list: Parameters<typeof LocalNotifications.schedule>[0]["notifications"] = [];
  const add = (id: number, when: Date, title: string, body: string, to: string, actionTypeId?: string) => {
    if (when.getTime() <= t + 60_000) return;
    list.push({ id, title, body, schedule: { at: when, allowWhileIdle: true }, channelId: CHANNEL, smallIcon: "ic_stat_ambaro", iconColor: "#E9C46A", extra: { to }, ...(actionTypeId ? { actionTypeId } : {}) });
  };
  for (let d = 0; d < DAYS_AHEAD; d++) {
    if (p.gift && !(d === 0 && daily.done)) {
      const body = d === 0 ? `Day ${daily.index + 1} of 7: ${daily.coins} lotus coins are waiting. Tap to collect.` : "Your lotus coins are waiting. Tap to collect.";
      add(100 + d, at(now, d, p.hour), "Your daily gift is ready", body, "gift", "gift");
    }
    if (p.puzzles) {
      const day = at(now, d, PUZZLE_HOUR);
      add(300 + d, day, "Today's puzzles are ready", `Sudoku, Chess and the Word of the day. ${DAY_NAMES[day.getDay()]} is ${PUZZLE_LEVEL[day.getDay()]}.`, "puzzles");
    }
  }
  if (p.streak) {
    // today: the streak (3+ days) ends tonight unless today's gift is collected
    if (!daily.done && !daily.missed && daily.streak - 1 >= 3) add(200, at(now, 0, STREAK_HOUR), `Don't slip back a step`,
      `Collect day ${daily.index + 1} of your gift ladder before midnight: ${daily.coins} coins.`, "gift", "gift");
    // tomorrow: after today's gift, a 3+ day streak needs tomorrow's too
    if (daily.done && w.streak >= 3) {
      const next = R.DAILY_REWARDS[(daily.index + 1) % R.DAILY_REWARDS.length];
      add(201, at(now, 1, STREAK_HOUR), `Don't slip back a step`, `Collect today's gift before midnight. It's ${next} coins.`, "gift", "gift");
    }
  }
  if (list.length) await LocalNotifications.schedule({ notifications: list });
}

let setupDone = false;
/** Once per app start: the channel, the Collect button, and where a tapped reminder goes. */
export async function setupReminders(onOpen: (to: string) => void) {
  if (!remindersAvailable() || setupDone) return;
  setupDone = true;
  try {
    await LocalNotifications.createChannel({ id: CHANNEL, name: "Reminders", description: "Daily gift, streak and daily puzzle reminders", importance: 3, visibility: 1 });
    await LocalNotifications.registerActionTypes({ types: [{ id: "gift", actions: [{ id: "collect", title: "COLLECT" }] }] });
    await LocalNotifications.addListener("localNotificationActionPerformed", a => { onOpen(String(a.notification.extra?.to ?? "")); });
  } catch { /* plugin missing in an older app: reminders stay off */ }
}

/** Turns every reminder off (and cancels the scheduled ones). */
export async function cancelAll() {
  if (!remindersAvailable()) return;
  try { const pending = await LocalNotifications.getPending(); if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) }); } catch { /* ignore */ }
}
