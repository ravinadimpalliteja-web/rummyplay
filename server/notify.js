'use strict';
/**
 * Phone alerts for games played by turns ("Ravi moved in Chess - your turn").
 * The rooms call notify(uid, { title, body, code, game }); the host decides how it reaches the phone
 * (cloudflare/worker.mjs sends it with Firebase Cloud Messaging when Firebase is set up). With no host sink
 * (tests, the Node server) alerts are simply dropped; the game still shows "Your turn" when the app is opened.
 */
const sinks = { send: null };
const sent = [];                         // the last alerts, for tests
function notify(uid, msg) {
  if (!uid || !msg) return;
  sent.push({ uid, ...msg }); if (sent.length > 50) sent.shift();
  if (typeof sinks.send === 'function') { try { sinks.send(uid, msg); } catch (e) { console.error('notify', e); } }
}
module.exports = { notify, sinks, sent };
