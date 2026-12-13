'use strict';
/**
 * Royal Club room server for Node (Render).
 *   node server.js        (PORT env, default 3000; SPEED=20 shortens every timer, for tests only)
 * The rooms themselves live in hub.js, which the Cloudflare version (cloudflare/worker.js) shares.
 */
const http = require('http');
const { WebSocketServer } = require('./wslite');
const hub = require('./hub');

const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (url === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (url.startsWith('/turns/')) return turns(req, res, url);
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Royal Club room server is running.\n');
});

/** Games by turns (hub.turnsApi): JSON in and out, the player's Supabase token in the Authorization header. */
function turns(req, res, url) {
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > 16384) req.destroy(); });
  req.on('end', async () => {
    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { /* bad JSON: treated as empty */ }
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const [status, out] = await hub.turnsApi(req.method, url, body, token);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(out));
  });
}

const wss = new WebSocketServer({ server });
wss.on('connection', (ws) => {
  hub.connected(ws);
  ws.on('pong', () => { ws.alive = true; });       // Node sends real WebSocket pings (wslite)
  ws.on('message', (raw) => hub.message(ws, raw));
  ws.on('close', () => hub.closed(ws));
});

setInterval(hub.heartbeat, 20000).unref();
setInterval(() => hub.sweep(), 60000).unref();
setInterval(() => hub.runDue(), 60000).unref();      // games by turns: deadlines and reminders

if (require.main === module) server.listen(PORT, () => console.log(`Royal Club room server on port ${PORT} (${hub.CONFIG.rounds} rounds, speed x${hub.SPEED})`));
module.exports = { server, rooms: hub.rooms };
