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

const MAX_MESSAGE = 8192;          // same limit as the Node server (wslite.js)
const TICK_MS = 20000;
const SAVE_DELAY_MS = 250;         // changes within this time are saved together
const KEY = "room:";
const CORS = { "Access-Control-Allow-Origin": "*" };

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
    hub.saver.onChange = () => this.saveSoon();
    // rooms saved before a restart or deploy come back before the first player reconnects
    ctx.blockConcurrencyWhile(async () => {
      try {
        const saved = await ctx.storage.list({ prefix: KEY });
        if (saved.size) hub.restore([...saved.values()]);
      } catch (e) { console.error("restore rooms", e); }
      this.wake();
      if (hub.busy()) this.keepAwake();
    });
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
  }

  async fetch(request) {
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

  keepAwake() {
    if (this.alarmSet) return;
    this.alarmSet = true;
    this.ctx.storage.setAlarm(Date.now() + TICK_MS).catch(() => { this.alarmSet = false; });
  }

  async alarm() {
    this.alarmSet = false;
    hub.heartbeat();
    for (const [ws, s] of this.sockets) if (!s.open) this.drop(ws);
    hub.sweep();
    await this.save();
    if (hub.busy()) this.keepAwake();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/healthz") return new Response("ok", { headers: CORS });
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("Royal Club room server is running.\n", { headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });
    }
    const id = env.ROOMS.idFromName("all-rooms");
    return env.ROOMS.get(id, { locationHint: "apac" }).fetch(request);
  },
};
