/* Slow-phone check: opens the app the way the Android app sees it, on a CPU slowed 6x (like a budget phone), and
   times the things players feel. Fails (exit 1) if any step is over its budget or a page throws an error.

     cd web && npm run build && (npx vite preview --port 5180 --strictPort &) && npm run slow-phone

   Needs Playwright with Chromium (already installed in the cloud sessions). BASE=http://host:port to point elsewhere,
   SLOW=4 to change the slowdown. */
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:5180";
const SLOW = Number(process.env.SLOW || 6);
// milliseconds, at the slowdown above
const BUDGET = { home: 4000, ludoLobby: 3000, snakesLobby: 3500, backHome: 2000, chess: 4000, ekah: 4000, sudoku: 4000, snakesFrames: 45 };

async function page(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.androidBridge = { postMessage() {} };                                  // React pages: app mode
    try { localStorage.setItem("rc-onboarded", "1"); } catch { /* storage off */ }
  });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: 1.5e6 / 8, uploadThroughput: 750e3 / 8 });
  return p;
}

async function timed(name, fn, results) {
  const t = Date.now();
  try { await fn(); results.push([name, Date.now() - t]); }
  catch (e) { results.push([name, NaN, String(e.message || e).split("\n")[0]]); }
}

(async () => {
  const browser = await chromium.launch();
  const results = [], errors = [];
  const p = await page(browser);
  p.on("pageerror", e => { if (!/plugin is not implemented/.test(e.message)) errors.push(e.message); });

  await timed("home", async () => { await p.goto(BASE + "/"); await p.waitForSelector(".rx-home .rx-actions", { timeout: 20000 }); }, results);
  const openFromHome = async id => {
    await p.evaluate(g => localStorage.setItem("rc-app-game", g), id);
    await p.goto(BASE + "/"); await p.waitForSelector(".rx-home .rx-actions .rx-green", { timeout: 20000 });
    const t = Date.now();
    await p.click(".rx-home .rx-actions .rx-green");
    await p.waitForSelector(".al-page .al-play", { timeout: 20000 });
    return Date.now() - t;
  };
  for (const id of ["ludo", "snakes"]) {
    try { results.push([id + "Lobby", await openFromHome(id)]); } catch (e) { results.push([id + "Lobby", NaN, String(e.message || e).split("\n")[0]]); }
  }
  await timed("backHome", async () => { await p.goto(BASE + "/"); await p.waitForSelector(".rx-home .rx-actions", { timeout: 20000 }); }, results);
  for (const [name, path, sel] of [["chess", "/chess/", "#setup, .board"], ["ekah", "/ekah/", "#home, #houseLocal"], ["sudoku", "/sudoku/", "#setup"]]) {
    await timed(name, async () => { await p.goto(BASE + path); await p.waitForSelector(sel, { state: "attached", timeout: 20000 }); }, results);
  }

  // Snakes & Ladders: frames per second while the game is on screen (start vs computer)
  try {
    await openFromHome("snakes");
    await p.click(".al-page .al-play");
    await p.waitForTimeout(2000);
    const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
    results.push(["snakesFrames", Math.round(fps)]);
  } catch (e) { results.push(["snakesFrames", NaN, String(e.message || e).split("\n")[0]]); }

  await browser.close();
  let bad = errors.length > 0;
  console.log(`Slow-phone check · CPU ${SLOW}x slower · ${BASE}\n`);
  for (const [name, v, err] of results) {
    const limit = BUDGET[name];
    const frames = name === "snakesFrames";
    const ok = Number.isFinite(v) && (frames ? v >= limit : v <= limit);
    if (!ok) bad = true;
    console.log(`${ok ? "ok  " : "SLOW"}  ${name.padEnd(13)} ${Number.isFinite(v) ? (frames ? `${v} fps (want ${limit}+)` : `${v} ms (budget ${limit})`) : "failed: " + err}`);
  }
  if (errors.length) console.log("\nPage errors:\n  " + errors.join("\n  "));
  process.exit(bad ? 1 : 0);
})();
