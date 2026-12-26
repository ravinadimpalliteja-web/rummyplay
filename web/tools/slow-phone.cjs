/* Slow-phone check: opens the app the way the Android app sees it, on a CPU slowed 6x (like a budget phone), and
   times the things players feel. Fails (exit 1) if any step is over its budget or a page throws an error.

     cd web && npm run build && (npx vite preview --port 5180 --strictPort &) && npm run slow-phone

   Measures: opening Home, the Ludo and Snakes lobbies, Chess, EKAH, Sudoku and Word Puzzle; frames per second while
   Ludo and Snakes are really being played; how long a dice tap takes to answer; and the memory the app holds at the end.

   Needs Playwright with Chromium (already installed in the cloud sessions). BASE=http://host:port to point elsewhere,
   SLOW=4 to change the slowdown. */
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:5180";
const SLOW = Number(process.env.SLOW || 6);
// milliseconds, at the slowdown above
const BUDGET = { home: 4000, ludoLobby: 3000, snakesLobby: 3500, backHome: 2000, chess: 4000, ekah: 4000, sudoku: 4000, words: 4000, wordsLevel: 2500,
  ludoFrames: 40, snakesFrames: 40, ludoDiceTap: 250, snakesDiceTap: 250, memoryMB: 120 };
const FRAMES = new Set(["ludoFrames", "snakesFrames"]);

async function page(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.androidBridge = { postMessage() {} };                                  // React pages: app mode
    try { for (const k of ["rc-onboarded", "rc-coach-ludo", "rc-coach-snakes"]) localStorage.setItem(k, "1"); } catch { /* storage off */ }
  });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: 1.5e6 / 8, uploadThroughput: 750e3 / 8 });
  p.cdp = cdp;
  return p;
}
/* frames drawn per second over 3 seconds */
const fps = p => p.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(Math.round(n / 3)); }; requestAnimationFrame(f); }));
/* a tap on the die that is ready: milliseconds until the screen answers (the die stops being "ready") */
async function diceTap(p, sel) {
  await p.waitForSelector(sel, { timeout: 20000 });
  // the die stops being "ready", or is swapped for a new one (Ludo redraws it)
  await p.evaluate(s => { window.__tapT = 0; const d = document.querySelector(s); const hit = o => { if (!window.__tapT && (!d.isConnected || !d.classList.contains("ready"))) { window.__tapT = performance.now(); o.disconnect(); } };
    new MutationObserver((m, o) => hit(o)).observe(document.body, { attributes: true, childList: true, subtree: true }); }, sel);
  const t0 = await p.evaluate(() => performance.now());
  await p.locator(sel).first().click({ force: true });    // force: the ready die pulses, so it never "settles"
  await p.waitForFunction(() => window.__tapT > 0, null, { timeout: 5000 });
  return Math.round(await p.evaluate(() => window.__tapT) - t0);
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
  for (const [name, path, sel] of [["chess", "/chess/", "#setup, .board"], ["ekah", "/ekah/", "#home, #houseLocal"], ["sudoku", "/sudoku/", "#setup"], ["words", "/words/", ".node.current"]]) {
    await timed(name, async () => { await p.goto(BASE + path); await p.waitForSelector(sel, { state: "attached", timeout: 20000 }); }, results);
  }

  // Word Puzzle: from tapping the next level to its letter wheel on screen
  await timed("wordsLevel", async () => { await p.evaluate(() => { const n = document.querySelector(".node.current"); n.scrollIntoView(); n.click(); }); await p.waitForSelector(".cell", { timeout: 20000 }); }, results);

  // Ludo and Snakes, really playing against the computer: smoothness while pieces move, and the dice tap
  for (const [id, die] of [["ludo", ".ld-sdie.ready.live"], ["snakes", ".sl-pdie.ready.live"]]) {
    try {
      await openFromHome(id);
      await p.click(".al-page .al-play");
      if (id === "snakes") { await p.waitForSelector(".al-page .al-play", { timeout: 20000 }); await p.click(".al-page .al-play"); }
      await p.waitForTimeout(1500);
      if (await p.$(".rcc-skip")) await p.click(".rcc-skip");
      results.push([id + "DiceTap", await diceTap(p, die)]);
      results.push([id + "Frames", await fps(p)]);              // the roll, the move and the computer's turns
    } catch (e) { results.push([id + "Frames", NaN, String(e.message || e).split("\n")[0]]); }
  }
  try { const h = await p.cdp.send("Runtime.getHeapUsage"); results.push(["memoryMB", Math.round(h.usedSize / 1048576)]); } catch (e) { results.push(["memoryMB", NaN, String(e.message || e)]); }

  await browser.close();
  let bad = errors.length > 0;
  console.log(`Slow-phone check · CPU ${SLOW}x slower · ${BASE}\n`);
  for (const [name, v, err] of results) {
    const limit = BUDGET[name];
    const frames = FRAMES.has(name), mem = name === "memoryMB";
    const ok = Number.isFinite(v) && (frames ? v >= limit : v <= limit);
    if (!ok) bad = true;
    console.log(`${ok ? "ok  " : "SLOW"}  ${name.padEnd(13)} ${Number.isFinite(v) ? (frames ? `${v} fps (want ${limit}+)` : mem ? `${v} MB (budget ${limit})` : `${v} ms (budget ${limit})`) : "failed: " + err}`);
  }
  if (errors.length) console.log("\nPage errors:\n  " + errors.join("\n  "));
  process.exit(bad ? 1 : 0);
})();
