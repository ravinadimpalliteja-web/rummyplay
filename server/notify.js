'use strict';
/**
 * Phone alerts for games played by turns ("Ravi moved in Chess - your turn").
 * The rooms call notify(uid, { title, body, code, game, kind }); the host decides how it reaches the phone
 * (cloudflare/worker.mjs sends it with Firebase Cloud Messaging when Firebase is set up). With no host sink
 * (tests, the Node server) alerts are simply dropped; the game still shows "Your turn" when the app is opened.
 *
 * Two kinds: "move" (a friend moved, a game started or ended) always goes out, because the game waits on it.
 * "remind" (time running out, a nudge, a computer took your seat) is kept polite: at most 3 a day per player,
 * and none at night (10 PM to 8 AM India time).
 */
const sinks = { send: null };
const sent = [];                         // the last alerts, for tests
const REMIND_PER_DAY = 3;
const reminded = new Map();              // uid -> times reminders went out in the last 24 hours
const IST = 5.5 * 3600 * 1000;
const quietAt = (t) => { const h = new Date(t + IST).getUTCHours(); return h >= 22 || h < 8; };

const policy = { on: true };            // tests of the games switch it off, so the time of day can't change them
function allowed(uid, msg, now) {
  if (msg.kind !== 'remind' || !policy.on) return true;
  if (quietAt(now)) return false;
  const recent = (reminded.get(uid) || []).filter((t) => now - t < 24 * 3600 * 1000);
  if (recent.length >= REMIND_PER_DAY) { reminded.set(uid, recent); return false; }
  recent.push(now); reminded.set(uid, recent);
  if (reminded.size > 5000) reminded.delete(reminded.keys().next().value);
  return true;
}

function notify(uid, msg, now = Date.now()) {
  if (!uid || !msg) return;
  if (!allowed(uid, msg, now)) return;
  sent.push({ uid, ...msg }); if (sent.length > 50) sent.shift();
  if (typeof sinks.send === 'function') { try { sinks.send(uid, msg); } catch (e) { console.error('notify', e); } }
}
module.exports = { notify, sinks, sent, quietAt, policy };
