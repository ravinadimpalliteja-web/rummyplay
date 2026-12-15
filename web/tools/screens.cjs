/* Screenshot check, part 1: captures every game's lobby and table, in each theme, on nine screen sizes, the way the
   Android app shows them. Writes OUT/<name>.png and OUT/metrics.json (board size, sideways overflow, the empty band above a docked
   Play button, page errors).

     node tools/screens.cjs http://localhost:5180 out-dir

   Part 2 (tools/screens-compare.cjs) compares two runs: the pull request against the main branch.
   Needs Playwright with Chromium. Random numbers are seeded and animations are switched off, so two runs of the
   same build give the same pictures. */
const playwright = require("playwright");
/* ENGINE=webkit takes the same pictures with Safari's engine (what every iPhone browser uses), on two iPhone sizes
   in the default theme; their names start with "ios-" so they are compared with main's iPhone pictures. */
const ENGINE = process.env.ENGINE === "webkit" ? "webkit" : "chromium";
const IOS = ENGINE === "webkit";
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:5180";
const OUT = process.argv[3] || "screens";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;   // e.g. ONLY=ludo to capture one game

/* phone shapes: small, short, common tall Androids (OnePlus / Pixel / Samsung), the largest phones, two tablets */
const SIZES = [["s360x640", 360, 640], ["p390x664", 390, 664], ["a360x800", 360, 800], ["t390x844", 390, 844], ["a384x854", 384, 854],
  ["o412x915", 412, 915], ["x430x932", 430, 932], ["tab768x1024", 768, 1024], ["tab1024x1366", 1024, 1366]];
if (IOS) SIZES.splice(0, SIZES.length, ["se375x667", 375, 667], ["i390x844", 390, 844]);
const THEMES = { emerald: { "rc-app-bg": "bg-emerald" }, ivory: { "rc-app-bg": "bg-cream" } };
const CHESS_EXTRA = { marble: { "rc-app-bg": "bg-emerald", "rc-chess-board-theme": JSON.stringify("marble") } };

/* How to reach each game's lobby and table. `board` is measured (width in px) to catch a board that shrank.
   `live` tables keep moving on their own (computer players), so their pictures are shown but never pixel-compared. */
const GAMES = {
  ludo: { app: "ludo", lobby: ".al-play", go: [".al-play"], table: ".ld-board-wrap", board: ".ld-board-wrap" },
  snakes: { app: "snakes", lobby: ".al-play", go: [".al-play", ".al-play"], table: ".sl-board", board: ".sl-board" },
  chess: { url: "/chess/", lobby: "#startBtn", go: ["#startBtn"], table: "#game:not([hidden]) #board .sq", board: "#boardWrap" },
  ekah: { url: "/ekah/", lobby: "#playLocal", go: ["#playLocal", "#startGame"], table: "#hand", board: "#game", live: true },
  sudoku: { url: "/sudoku/", lobby: "#sdkPlay", go: ["#sdkPlay"], table: "#board", board: "#board" },
  words: { url: "/words/", lobby: "#whPlay", go: ["#whPlay"], table: "#grid", board: "#grid" },
};

const QUIET = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important;caret-color:transparent!important}";

function setup(storage) {
  // seeded random numbers: the same names, dice and deals in every run
  let s = 20261209;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  window.__reseed = () => { s = 20261209; };     // called right before Play, so names and deals don't depend on timing
  window.androidBridge = { postMessage() {} };
  if (location.pathname.length > 1) window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: {} };
  try {
    const base = { "rc-onboarded": "1", "rc-gender": "male", "rc-avatar": "p0", "rc-ludo-bots": "3", "rc-coach-ludo": "1", "rc-coach-chess": "1", "rc-coach-snakes": "1", "rc-coach-ekah": "1", "rc-music": "off", "rc-sound": "off" };
    for (const [k, v] of Object.entries({ ...base, ...storage })) localStorage.setItem(k, v);
  } catch { /* storage off */ }
}

/* The page runs on a frozen clock (same date every run); time only moves when we say, so computer turns and
   deals are always at the same point when the picture is taken. */
const START = new Date("2026-12-09T10:00:00Z");
async function tick(p, ms) { await p.clock.runFor(ms); }
async function waitFor(p, sel) {
  for (let t = 0; t < 200; t++) {
    if (await p.$(sel).then((e) => e && e.isVisible()).catch(() => false)) return;
    await tick(p, 100); await p.waitForTimeout(25);
  }
  throw new Error("timed out waiting for " + sel);
}
async function settle(p) {
  await p.addStyleTag({ content: QUIET }).catch(() => {});
  await tick(p, 900);
  await p.waitForLoadState("networkidle").catch(() => {});
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))])).catch(() => {});
  for (let i = 0; i < 4; i++) { await tick(p, 250); await p.waitForTimeout(40); }   // a few frames with real gaps so canvases repaint
}

async function measure(p, g) {
  return p.evaluate((sel) => {
    const d = document.documentElement, b = document.querySelector(sel), r = b && b.getBoundingClientRect();
    // visible things that stick out past the right edge and are not clipped by a scrolling/hidden-overflow parent
    let off = 0;
    for (const e of document.querySelectorAll("body *")) {
      const q = e.getBoundingClientRect();
      if (!q.width || !q.height || q.right <= innerWidth + 2 || q.left >= innerWidth) continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === "hidden" || cs.position === "fixed" && cs.pointerEvents === "none") continue;
      let clipped = false;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a);
        if (o.overflowX !== "visible" && a.getBoundingClientRect().right <= innerWidth + 2) { clipped = true; break; }
      }
      if (!clipped) off++;
    }
    // lobbies: the empty band between the last thing on screen and the docked Play button ("too empty" on tall phones)
    let empty = null;
    const play = [...document.querySelectorAll(".al-play, .as-dockbtn")].find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== "hidden");
    if (play) {
      const top = play.getBoundingClientRect().top; let low = 0;
      for (const e of document.querySelectorAll("body *")) {
        if (play.contains(e) || e.contains(play)) continue;
        const leaf = /^(BUTTON|IMG|SVG|CANVAS|INPUT|SELECT)$/i.test(e.tagName) || (e.childElementCount === 0 && (e.textContent || "").trim());
        if (!leaf) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === "hidden" || +cs.opacity === 0 || cs.position === "fixed") continue;
        const q = e.getBoundingClientRect();
        if (!q.width || !q.height || q.height > innerHeight * 0.5 || q.top < 0 || q.bottom > top + 1) continue;
        const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, q.left + q.width / 2)), q.top + q.height / 2);
        if (!hit || !(e.contains(hit) || hit.contains(e))) continue;   // covered by something else
        low = Math.max(low, q.bottom);
      }
      empty = Math.round(top - low);
    }
    return { scrollW: d.scrollWidth, vw: innerWidth, vh: innerHeight, board: r ? Math.round(r.width) : null, offRight: off, empty };
  }, g.board);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright[ENGINE].launch();
  const metrics = {};
  for (const [game, g] of Object.entries(GAMES)) {
    const themes = IOS ? { emerald: THEMES.emerald } : game === "chess" ? { ...THEMES, ...CHESS_EXTRA } : THEMES;
    for (const [theme, storage] of Object.entries(themes)) {
      for (const [sizeName, w, h] of SIZES) {
        const name = `${IOS ? "ios-" : ""}${game}-${theme}-${sizeName}`;
        if (ONLY && !ONLY.test(name)) continue;
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        await ctx.addInitScript(setup, { ...storage, ...(g.app ? { "rc-app-game": g.app } : {}) });
        await ctx.clock.install({ time: START });
        const p = await ctx.newPage();
        const errors = [];
        p.on("pageerror", (e) => { if (!/plugin is not implemented|ResizeObserver loop/.test(e.message)) errors.push(e.message.split("\n")[0]); });
        const result = { lobby: null, table: null, errors, live: !!g.live };   // live: the table moves on its own
        try {
          if (g.app) {
            await p.goto(BASE + "/");
            await waitFor(p, ".rx-home .rx-actions");
            await p.click(".rx-home .rx-actions .rx-green");
          } else await p.goto(BASE + g.url);
          await waitFor(p, g.lobby);
          await settle(p);
          await p.screenshot({ path: path.join(OUT, `${name}-lobby.png`) });
          result.lobby = await measure(p, g);
          await p.evaluate(() => window.__reseed && window.__reseed());
          for (const sel of g.go) {
            const b = await p.$(sel);
            if (b && await b.isVisible()) { await b.click(); await tick(p, 700); }
          }
          await waitFor(p, g.table);
          await settle(p);
          await p.screenshot({ path: path.join(OUT, `${name}-table.png`) });
          result.table = await measure(p, g);
        } catch (e) { result.fail = String(e.message || e).split("\n")[0]; }
        metrics[name] = result;
        process.stdout.write(`${name}: ${result.fail ? "FAILED " + result.fail : "ok"}\n`);
        await ctx.close();
      }
    }
  }
  await browser.close();
  const file = path.join(OUT, "metrics.json");               // a second run (iPhone) adds to the first run's numbers
  const before = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  fs.writeFileSync(file, JSON.stringify({ ...before, ...metrics }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
