/**
 * Royal Club room server on Cloudflare (Workers + one Durable Object).
 *
 * The rooms and every game's rules are the same files the Node server uses (../hub.js and the engines);
 * this file only connects Cloudflare's WebSockets to them.
 *
 * - Every WebSocket goes to one Durable Object ("all-rooms"), so all rooms live together in memory exactly as on
 *   the Node server, and a room code works for everyone. It is placed in Asia-Pacific, near the players.
 * - Cloudflare has no server-side WebSocket ping, so the heartbeat sends {"t":"ping"} and the games answer
 *   {"t":"pong"} (web/src/domain/online.ts, web/public/ekah/client.js). Any message counts as alive.
 * - While rooms exist, a Durable Object alarm every 20 seconds runs the heartbeat and removes rooms idle for
 *   30 minutes. The alarm also keeps the rooms in memory: Cloudflare evicts an object a minute or two after its
 *   last incoming event, and an alarm counts as one (a setInterval only held it for 15 minutes, after which a room
 *   with nobody connected was lost and its code stopped working). When the last room is gone no new alarm is set
 *   and the object can sleep (no cost).
 * - Rooms are saved in the object's storage (../persist.js) a moment after every change, and loaded back when the
 *   object starts again. So a new deploy or a restart no longer ends games: the games reconnect, say hello with
 *   their room code, and carry on where they were.
 */
import { DurableObject } from "cloudflare:workers";
import hub from "../hub.js";
import notifyMod from "../notify.js";

const MAX_MESSAGE = 8192;          // same limit as the Node server (wslite.js)
const TICK_MS = 20000;
const SAVE_DELAY_MS = 250;         // changes within this time are saved together
const KEY = "room:";
const CORS = { "Access-Control-Allow-Origin": "*" };
const API_CORS = { ...CORS, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "86400" };
const DEV = "dev:";                 // dev:<uid> -> the player's phones (Firebase tokens) for alerts
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...API_CORS, "Content-Type": "application/json" } });

/* ---------- phone alerts with Firebase Cloud Messaging ----------
   Needs the secret FIREBASE_SERVICE_ACCOUNT (the service-account JSON file from the Firebase console, saved as a
   Cloudflare secret). Without it alerts are skipped and players see "Your turn" when they open the app. */
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlText = (t) => b64url(new TextEncoder().encode(t));
let fcmAccess = null;               // { token, until }
async function fcmAccessToken(sa) {
  if (fcmAccess && fcmAccess.until > Date.now()) return fcmAccess.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlText(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64urlText(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: sa.token_uri || "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = String(sa.private_key).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claims));
  const res = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + head + "." + claims + "." + b64url(sig),
  });
  const out = await res.json();
  if (!out.access_token) throw new Error("Firebase sign-in failed");
  fcmAccess = { token: out.access_token, until: Date.now() + 50 * 60 * 1000 };
  return fcmAccess.token;
}

/** Wraps a Cloudflare WebSocket in the small socket shape hub.js expects. */
class CfSocket {
  constructor(ws) { this.ws = ws; this.open = true; }
  send(text) {
    if (!this.open) return;
    try { this.ws.send(text); } catch { this.open = false; }
    this.remember();
  }
  ping() { this.send('{"t":"ping"}'); }
  /** Cloudflare keeps the connection open while the object sleeps (hibernation) but forgets everything else. Each
   *  connection carries a note of its room and seat, so after waking it is put back in its seat (see Rooms). */
  remember() {
    const c = this.ctx, seat = c && c.room.seats[c.seat];
    const key = seat ? c.room.code + ":" + c.seat + ":" + seat.token : "";
    if (key === this.memo) return;
    this.memo = key;
    const note = seat ? { t: "hello", game: c.room.kind, code: c.room.code, token: seat.token, ...(seat.av ? { av: seat.av } : {}) } : null;
    try { this.ws.serializeAttachment(note); } catch { /* closed */ }
  }
  terminate() {
    if (!this.open) return;
    this.open = false;
    try { this.ws.close(1000, "closed"); } catch { /* already closed */ }
  }
}

export class Rooms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sockets = new Map();      // Cloudflare WebSocket -> CfSocket
    this.alarmSet = false;
    this.saveTimer = null;
    this.alarmAt = null;
    this.pending = new Set();      // alerts being sent
    hub.saver.onChange = () => this.saveSoon();
    notifyMod.sinks.send = (uid, msg) => this.alert(uid, msg);
    // rooms saved before a restart or deploy come back before the first player reconnects
    ctx.blockConcurrencyWhile(async () => {
      try {
        const saved = await ctx.storage.list({ prefix: KEY });
        if (saved.size) hub.restore([...saved.values()]);
      } catch (e) { console.error("restore rooms", e); }
      this.wake();
      this.keepAwake();
    });
  }

  /** Sends one alert to every phone the player signed in on (games by turns). */
  alert(uid, msg) {
    let sa = null;
    try { sa = this.env && this.env.FIREBASE_SERVICE_ACCOUNT ? JSON.parse(this.env.FIREBASE_SERVICE_ACCOUNT) : null; } catch { sa = null; }
    if (!sa || !sa.project_id) return;
    const p = (async () => {
      const phones = (await this.ctx.storage.get(DEV + uid)) || [];
      if (!phones.length) return;
      const access = await fcmAccessToken(sa);
      const gone = [];
      for (const token of phones) {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: "POST", headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
          body: JSON.stringify({ message: {
            token, notification: { title: msg.title, body: msg.body },
            data: { code: String(msg.code || ""), game: String(msg.game || ""), url: msg.code ? `/?turn=${msg.code}&game=${msg.game}` : "/" },
            android: { priority: "high", notification: { channel_id: msg.kind === "remind" ? "reminders" : "turns", tag: msg.code ? "turn-" + msg.code : undefined } },
          } }),
        });
        if (res.status === 404 || res.status === 400) gone.push(token);      // the app was removed or the token changed
      }
      if (gone.length) await this.ctx.storage.put(DEV + uid, phones.filter((t) => !gone.includes(t)));
    })().catch((e) => console.error("alert", e)).finally(() => this.pending.delete(p));
    this.pending.add(p);
    try { if (this.ctx.waitUntil) this.ctx.waitUntil(p); } catch { /* not available */ }
  }
  async flushAlerts() { while (this.pending.size) await Promise.allSettled([...this.pending]); }

  /** HTTP for games by turns: /turns/mine, /turns/new, /turns/nudge, and /turns/device (this phone, for alerts). */
  async api(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: API_CORS });
    const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    let body = null;
    if (request.method === "POST") {
      const text = await request.text();
      if (text.length > 16384) return json(413, { error: "Too large" });
      try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    }
    if (url.pathname === "/turns/device" && request.method === "POST") {
      let who;
      try { who = await hub.whoIs(token); } catch { return json(401, { error: "Sign in again, please." }); }
      const t = body && typeof body.token === "string" ? body.token.trim() : "";
      if (!t || t.length > 4096) return json(400, { error: "Bad device" });
      const list = ((await this.ctx.storage.get(DEV + who.id)) || []).filter((x) => x !== t);
      if (!body.remove) list.unshift(t);
      await this.ctx.storage.put(DEV + who.id, list.slice(0, 5));
      return json(200, { ok: true });
    }
    const [status, out] = await hub.turnsApi(request.method, url.pathname, body, token);
    await this.save();
    await this.flushAlerts();
    return json(status, out);
  }

  /** After sleeping (or a restart), players whose connection stayed open are put back in their seats at once.
   *  Without this the room thought they were offline: a friend who joined became host and the creator never saw them. */
  wake() {
    // connections from before the sleep (if this copy of the code stayed loaded): their players go offline here and
    // come straight back below when their connection is still open
    const stale = [...hub.sockets];
    for (const old of stale) old.open = false;
    for (const old of stale) hub.closed(old);
    const open = typeof this.ctx.getWebSockets === "function" ? this.ctx.getWebSockets() : [];
    for (const ws of open) {
      const s = new CfSocket(ws);
      this.sockets.set(ws, s);
      hub.connected(s);
      let note = null;
      try { note = ws.deserializeAttachment(); } catch { /* none */ }
      if (note && note.t === "hello") hub.message(s, JSON.stringify(note));
    }
  }

  saveSoon() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.save(); }, SAVE_DELAY_MS);
  }

  async save() {
    const put = {}, del = [];
    for (const { code, text } of hub.takeChanged()) { if (text) put[KEY + code] = text; else del.push(KEY + code); }
    try {
      const keys = Object.keys(put);
      for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.put(Object.fromEntries(keys.slice(i, i + 128).map((k) => [k, put[k]])));
      for (let i = 0; i < del.length; i += 128) await this.ctx.storage.delete(del.slice(i, i + 128));
    } catch (e) { console.error("save rooms", e); }
    this.keepAwake();
  }

  async fetch(request) {
    if (new URL(request.url).pathname.startsWith("/turns/")) return this.api(request);
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const s = new CfSocket(server);
    this.sockets.set(server, s);
    hub.connected(s);
    this.keepAwake();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    const s = this.sockets.get(ws);
    if (!s) { try { ws.close(1012, "restart"); } catch { /* gone */ } return; }   // from before a restart: the game reconnects
    const text = typeof msg === "string" ? msg : new TextDecoder().decode(msg);
    if (text.length > MAX_MESSAGE) { s.terminate(); this.drop(ws); return; }
    hub.message(s, text);
    s.remember();
  }

  webSocketClose(ws) {
    try { ws.close(1000, "closed"); } catch { /* already closed */ }
    this.drop(ws);
  }
  webSocketError(ws) { this.drop(ws); }

  drop(ws) {
    const s = this.sockets.get(ws);
    if (!s) return;
    this.sockets.delete(ws);
    s.open = false;
    hub.closed(s);
  }

  /** Sets the next alarm: every 20 s while live rooms or connections exist, otherwise at the next deadline of a game
   *  played by turns (the object sleeps, at no cost, until then), otherwise none. */
  keepAwake() {
    const wake = hub.nextWake();
    const at = hub.busy() ? Date.now() + TICK_MS : wake ? Math.max(Date.now() + 1000, wake) : null;
    if (at === null) return;
    if (this.alarmSet && this.alarmAt !== null && this.alarmAt <= at) return;
    this.alarmSet = true; this.alarmAt = at;
    this.ctx.storage.setAlarm(at).catch(() => { this.alarmSet = false; this.alarmAt = null; });
  }

  async alarm() {
    this.alarmSet = false; this.alarmAt = null;
    hub.runDue();
    hub.heartbeat();
    for (const [ws, s] of this.sockets) if (!s.open) this.drop(ws);
    hub.sweep();
    await this.save();
    await this.flushAlerts();
    this.keepAwake();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/healthz") return new Response("ok", { headers: CORS });
    if (url.pathname.startsWith("/turns/")) {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: API_CORS });
      return env.ROOMS.get(env.ROOMS.idFromName("all-rooms"), { locationHint: "apac" }).fetch(request);
    }
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("Royal Club room server is running.\n", { headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });
    }
    const id = env.ROOMS.idFromName("all-rooms");
    return env.ROOMS.get(id, { locationHint: "apac" }).fetch(request);
  },
};
