/* Theme clean-up helper: finds the !important marks in one stylesheet that change nothing, and removes them.

     node tools/css-prune.cjs http://localhost:5182 public/app-skin.css [--write]

   How it proves "nothing changes":
     1. Opens each game's start screen the way the Android app shows it (both themes, three screen sizes, the same
        frozen clock and seeded random numbers as tools/screens.cjs) and records the computed style of every element,
        including ::before and ::after.
     2. Serves the stylesheet with the candidate !important marks removed, records again and compares.
     3. Where anything changed, the marks go back on the declarations whose rule matches that element and sets that
        property. Repeat until nothing changes.
   A mark whose rule never matched anything on the tested screens (a sheet that was not open, :hover, a media query
   for another size...) is kept: it was not tested, so it is not touched. Needs Playwright with Chromium. */
const playwright = require("playwright");
const postcss = require("postcss");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:5182";
const FILE = process.argv[3] || "public/app-skin.css";
const WRITE = process.argv.includes("--write");
const URL_PATH = "/" + path.relative("public", FILE).split(path.sep).join("/");

const SIZES = [[360, 640], [390, 844], [768, 1024]];
const THEMES = { emerald: { "rc-app-bg": "bg-emerald" }, ivory: { "rc-app-bg": "bg-cream" } };
const PAGES = (process.env.PAGES || "app:ludo,app:snakes,/chess/,/ekah/,/sudoku/,/words/").split(",");
const LOBBY = { "app:ludo": ".al-play", "app:snakes": ".al-play", "/chess/": "#startBtn", "/ekah/": "#playLocal", "/sudoku/": "#sdkPlay", "/words/": "#whPlay" };
const QUIET = "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important;caret-color:transparent!important}";

function setup(storage) {
  let s = 20261209;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  window.androidBridge = { postMessage() {} };
  if (location.pathname.length > 1) window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: {} };
  const base = { "rc-onboarded": "1", "rc-gender": "male", "rc-avatar": "p0", "rc-ludo-bots": "3", "rc-coach-ludo": "1", "rc-coach-chess": "1", "rc-coach-snakes": "1", "rc-coach-ekah": "1", "rc-music": "off", "rc-sound": "off" };
  for (const [k, v] of Object.entries({ ...base, ...storage })) localStorage.setItem(k, v);
}

/* ---------- the stylesheet's !important declarations ---------- */
const original = fs.readFileSync(FILE, "utf8");
const root = postcss.parse(original);
const decls = [];                       // { id, node, sel: [selectors], pseudo: null|"before"|"after", media: [queries], prop }
root.walkDecls((d) => {
  if (!d.important || d.parent.type !== "rule") return;
  const media = [];
  let unknownAt = false;
  for (let p = d.parent.parent; p && p.type !== "root"; p = p.parent) {
    if (p.type === "atrule" && p.name === "media") media.push(p.params);
    else if (p.type === "atrule" && p.name === "supports") { /* assumed true in Chromium */ }
    else unknownAt = true;              // @keyframes and friends: leave alone
  }
  if (unknownAt) return;
  const sels = d.parent.selectors.map((s) => {
    const m = s.match(/::?(before|after)\s*$/);
    if (/::(?!before|after)[\w-]+|:(?:-webkit-|-moz-)[\w-]+/.test(s)) return null;   // ::placeholder, scrollbars...: untestable
    return { css: m ? s.slice(0, m.index) || "*" : s, pseudo: m ? m[1] : null };
  });
  if (sels.some((x) => !x)) return;
  decls.push({ id: decls.length, node: d, sels, media, prop: d.prop.toLowerCase() });
});
const cssWithout = (ids) => { const set = new Set(ids); for (const d of decls) d.node.important = !set.has(d.id); const t = root.toString(); for (const d of decls) d.node.important = true; return t; };

/* a computed (longhand) property that a declared property can set */
const SHORT = { font: ["font-", "line-height"], inset: ["top", "right", "bottom", "left"], gap: ["row-gap", "column-gap"], "place-items": ["align-items", "justify-items"],
  "place-content": ["align-content", "justify-content"], "place-self": ["align-self", "justify-self"], overflow: ["overflow-"], flex: ["flex-"], grid: ["grid-"],
  "grid-area": ["grid-row", "grid-column"], background: ["background-"], border: ["border-"], outline: ["outline-"], margin: ["margin-"], padding: ["padding-"],
  "list-style": ["list-style-"], "text-decoration": ["text-decoration-"], transition: ["transition-"], animation: ["animation-"], columns: ["column-"], mask: ["mask-", "-webkit-mask-"] };
function related(decl, longhand) {
  if (decl.startsWith("--")) return true;                       // a variable can change anything
  if (longhand === decl || longhand.startsWith(decl + "-")) return true;
  if (decl.startsWith("-webkit-") && related(decl.slice(8), longhand)) return true;
  return (SHORT[decl] || []).some((x) => (x.endsWith("-") ? longhand.startsWith(x) : longhand === x));
}

/* ---------- pages ---------- */
async function open(browser, page, theme, [w, h], cssText) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const app = page.startsWith("app:") ? page.slice(4) : null;
  await ctx.addInitScript(setup, { ...THEMES[theme], ...(app ? { "rc-app-game": app } : {}) });
  await ctx.clock.install({ time: new Date("2026-12-09T10:00:00Z") });
  if (cssText !== null) await ctx.route((u) => new URL(u).pathname === URL_PATH, (r) => r.fulfill({ status: 200, contentType: "text/css", body: cssText }));
  const p = await ctx.newPage();
  if (app) { await p.goto(BASE + "/"); await p.waitForSelector(".rx-home .rx-actions .rx-green"); await p.click(".rx-home .rx-actions .rx-green"); }
  else await p.goto(BASE + page);
  for (let t = 0; t < 200 && !(await p.$(LOBBY[page]).then((e) => e && e.isVisible()).catch(() => false)); t++) { await p.clock.runFor(100); await p.waitForTimeout(20); }
  await p.addStyleTag({ content: QUIET });
  await p.clock.runFor(900);
  await p.waitForLoadState("networkidle").catch(() => {});
  await p.evaluate(() => document.fonts.ready);
  // pages that size themselves with a script (Sudoku's board) do it once at start, racing the app bar: ask again now
  for (let i = 0; i < 3; i++) { await p.evaluate(() => dispatchEvent(new Event("resize"))); await p.clock.runFor(300); await p.waitForTimeout(40); }
  return { ctx, p };
}
/* every element's computed style (and its ::before / ::after), as one string per element */
const snapshot = (p) => p.evaluate(() => {
  const all = [...document.querySelectorAll("*")];
  const css = (e, ps) => { const c = getComputedStyle(e, ps), out = []; for (let i = 0; i < c.length; i++) out.push(c[i] + ":" + c.getPropertyValue(c[i])); return out.sort().join(";") + ";"; };   // sorted: custom properties come in no fixed order
  return all.map((e) => [e.tagName + "#" + e.id + "." + e.getAttribute("class"), css(e), css(e, "::before"), css(e, "::after")]);
});
/* for changed elements: the changed properties, and which candidate declarations match the element */
const blame = (p, changed, base, cands) => p.evaluate(([changed, base, cands]) => {
  const all = [...document.querySelectorAll("*")];
  const parse = (s) => Object.fromEntries(s.split(";").filter(Boolean).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; }));
  const out = [];
  for (const i of changed) {
    const e = all[i]; if (!e) continue;
    const now = [getComputedStyle(e), getComputedStyle(e, "::before"), getComputedStyle(e, "::after")];
    for (let k = 0; k < 3; k++) {
      const was = parse(base[i][k + 1]), props = [];
      for (const prop of Object.keys(was)) if (now[k].getPropertyValue(prop) !== was[prop]) props.push(prop);
      if (!props.length) continue;
      const pseudo = [null, "before", "after"][k];
      const hits = cands.filter((d) => d.media.every((m) => matchMedia(m).matches) && d.sels.some((s) => s.pseudo === pseudo && (() => { try { return e.matches(s.css); } catch { return false; } })()));
      out.push({ props, hits: hits.map((d) => [d.id, d.prop]) });
    }
  }
  return out;
}, [changed, base, cands]);
const marksOn = (p, idx, cands) => p.evaluate(([idx, cands]) => {
  const all = [...document.querySelectorAll("*")], out = new Set();
  for (const i of idx) { const e = all[i]; if (!e) continue;
    for (const d of cands) if (d.sels.some((s) => { try { return e.matches(s.css); } catch { return false; } })) out.add(d.id); }
  return [...out];
}, [idx, cands]);
const everMatched = (p, cands) => p.evaluate((cands) => cands.filter((d) => d.media.every((m) => matchMedia(m).matches) && d.sels.some((s) => { try { return !!document.querySelector(s.css); } catch { return false; } })).map((d) => d.id), cands);

(async () => {
  const browser = await playwright.chromium.launch();
  const lite = decls.map(({ id, sels, media, prop }) => ({ id, sels, media, prop }));
  const runs = [];
  for (const page of PAGES) for (const theme of Object.keys(THEMES)) for (const size of SIZES) runs.push([page, theme, size]);
  // baseline: the stylesheet as it is
  const base = [], matched = new Set();
  for (const r of runs) {
    if (process.env.DEBUG) console.log("  baseline", r.join(" "));
    const { ctx, p } = await open(browser, ...r, null);
    base.push(await snapshot(p));
    for (const id of await everMatched(p, lite)) matched.add(id);
    await ctx.close();
  }
  if (process.env.SELFTEST) {         // the same page twice, nothing changed: must be identical
    for (let k = 0; k < runs.length; k++) {
      const { ctx, p } = await open(browser, ...runs[k], null);
      const now = await snapshot(p); await ctx.close();
      const bad = now.map((x, i) => [x, base[k][i]]).filter(([x, y]) => y && x.join() !== y.join());
      const props = new Set();
      for (const [x, y] of bad.slice(0, 50)) for (let j = 1; j < 4; j++) { const A = new Set(x[j].split(";")); for (const q of y[j].split(";")) if (!A.has(q)) props.add(q.split(":")[0]); }
      console.log("  selftest", runs[k].join(" "), now.length, base[k].length, bad.length, [...props].slice(0, 12).join(" "), bad[0] && bad[0][0][0]);
    }
    process.exit(0);
  }
  let removable = new Set(decls.filter((d) => matched.has(d.id)).map((d) => d.id));
  // load every page a second time with nothing changed: elements that differ anyway (things still settling) are
  // never compared, and every mark that touches them stays
  const unstable = [], keep = new Set();
  for (let k = 0; k < runs.length; k++) {
    const { ctx, p } = await open(browser, ...runs[k], null);
    const now = await snapshot(p), idx = [];
    if (now.length !== base[k].length) throw new Error("page is not steady: " + runs[k].join(" "));
    now.forEach((x, i) => { if (x.join() !== base[k][i].join()) idx.push(i); });
    unstable.push(new Set(idx));
    if (idx.length) for (const id of await marksOn(p, idx, lite)) keep.add(id);
    await ctx.close();
  }
  for (const id of keep) removable.delete(id);
  console.log(`  unsteady elements: ${unstable.reduce((n, u) => n + u.size, 0)}; marks kept for them: ${keep.size}`);
  console.log(`${FILE}: ${decls.length} !important marks; ${removable.size} match something on the tested screens`);
  let done = false;
  for (let round = 1; round <= 12; round++) {
    const text = cssWithout([...removable]), back = new Set();
    let diffs = 0;
    for (let k = 0; k < runs.length; k++) {
      const { ctx, p } = await open(browser, ...runs[k], text);
      const now = await snapshot(p);
      if (now.length !== base[k].length || now.some((x, i) => x[0] !== base[k][i][0])) {
        console.log("  the page itself changed (", runs[k].join(" "), ") - keeping every mark it matches");
        for (const id of await everMatched(p, lite)) if (removable.has(id)) back.add(id);
        await ctx.close(); continue;
      }
      const changed = []; now.forEach((x, i) => { if (unstable[k].has(i)) return; if (x[1] !== base[k][i][1] || x[2] !== base[k][i][2] || x[3] !== base[k][i][3]) changed.push(i); });
      if (changed.length) {
        diffs += changed.length;
        const cands = lite.filter((d) => removable.has(d.id));
        for (const { props, hits } of await blame(p, changed, base[k], cands)) {
          const rel = hits.filter(([, dp]) => props.some((pp) => related(dp, pp)));
          for (const [id] of rel.length ? rel : hits) if (removable.has(id)) back.add(id);
        }
      }
      await ctx.close();
    }
    console.log(`  round ${round}: ${diffs} changed element(s); ${back.size} mark(s) go back`);
    if (!diffs && !back.size) { done = true; break; }
    if (!back.size && diffs) { console.log("  changes that no candidate explains - stopping without removing anything"); removable = new Set(); break; }
    for (const id of back) removable.delete(id);
  }
  if (!done) { console.log("  did not settle in 12 rounds - nothing is removed"); removable = new Set(); }
  console.log(`  can go: ${removable.size} of ${decls.length}`);
  if (WRITE && removable.size) {
    // only strip the "!important" text of those declarations, keeping the file's own formatting
    const cut = [];
    for (const d of decls) if (removable.has(d.id)) {
      const raw = d.node.raws.important || "!important";
      const end = d.node.source.end.offset, start = d.node.source.start.offset;
      const src = original.slice(start, end + 1), at = src.lastIndexOf(raw.trim());
      if (at < 0) throw new Error("could not find !important in " + src);
      cut.push([start + at, start + at + raw.trim().length]);
    }
    cut.sort((a, b) => b[0] - a[0]);
    let out = original;
    for (const [a, b] of cut) out = out.slice(0, a).replace(/\s+$/, "") + out.slice(b);
    fs.writeFileSync(FILE, out);
    console.log("  written:", FILE);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
