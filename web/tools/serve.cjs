/* Tiny static server for a built dist folder, used by the screenshot check.
     node tools/serve.cjs dist 5180
   Folders serve their index.html; unknown paths fall back to the app's index.html (like the real host). */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(process.argv[2] || "dist");
const PORT = Number(process.argv[3] || 5180);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json", ".txt": "text/plain" };

function pick(urlPath) {
  let p = path.join(ROOT, decodeURIComponent(urlPath.split("?")[0]));
  if (!p.startsWith(ROOT)) return null;
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, "index.html"); } catch { /* not there */ }
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  return path.extname(p) ? null : path.join(ROOT, "index.html");
}

http.createServer((req, res) => {
  const f = pick(req.url);
  if (!f) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log(`serving ${ROOT} on http://localhost:${PORT}`));
