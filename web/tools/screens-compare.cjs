/* Screenshot check, part 2: compares two runs of tools/screens.cjs (main branch vs pull request).

     node tools/screens-compare.cjs base-dir pr-dir report-dir

   Writes report-dir/index.html (changed screens side by side, with the changed pixels in red) and
   report-dir/summary.md (for the GitHub job summary). Exits 1 only on things that are clearly broken:
     - a screen that loaded on main but fails in the pull request
     - new sideways scrolling (page wider than the phone)
     - new page errors
     - a board that got more than 8% smaller
     - a lobby on a tall phone (800px+) that leaves more than 90px blank above its Play button
   Pictures that merely look different are listed for a person to look at, never failed on. */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const [A, B, OUT] = [process.argv[2] || "screens-base", process.argv[3] || "screens-pr", process.argv[4] || "screens-report"];
const SHRINK = 0.08;
const EMPTY = 90;   // px of blank space above a lobby's docked Play button on a tall phone before it counts as too empty
const read = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d, "metrics.json"), "utf8")); } catch { return {}; } };

/* Pixel diff in the browser: returns the share of changed pixels and a picture with the changes in red. */
async function diff(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = Math.max(ia.width, ib.width), h = Math.max(ia.height, ib.height);
    const px = (img) => { const c = new OffscreenCanvas(w, h), x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h); };
    const da = px(ia), db = px(ib), out = new ImageData(w, h);
    let changed = 0;
    for (let i = 0; i < da.data.length; i += 4) {
      const d = Math.abs(da.data[i] - db.data[i]) + Math.abs(da.data[i + 1] - db.data[i + 1]) + Math.abs(da.data[i + 2] - db.data[i + 2]);
      const g = (db.data[i] + db.data[i + 1] + db.data[i + 2]) / 3;
      if (d > 24) { changed++; out.data[i] = 235; out.data[i + 1] = 30; out.data[i + 2] = 50; out.data[i + 3] = 255; }
      else { out.data[i] = out.data[i + 1] = out.data[i + 2] = g * 0.35 + 160; out.data[i + 3] = 255; }
    }
    const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(out, 0, 0);
    const blob = await c.convertToBlob({ type: "image/png" });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { share: changed / (w * h), sizeChanged: ia.width !== ib.width || ia.height !== ib.height, png: btoa(s) };
  }, [a, b]);
}

const uri = (f) => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

(async () => {
  fs.mkdirSync(path.join(OUT, "img"), { recursive: true });
  const ma = read(A), mb = read(B);
  const problems = [];
  for (const name of Object.keys({ ...ma, ...mb }).sort()) {
    const a = ma[name], b = mb[name];
    if (!b) continue;                                 // screen removed from the list: nothing to judge
    if (b.fail && !(a && a.fail)) problems.push(`${name}: did not load (${b.fail})`);
    for (const part of ["lobby", "table"]) {
      const pa = a && a[part], pb = b[part];
      if (!pb) continue;
      if (pb.scrollW > pb.vw + 1 && !(pa && pa.scrollW > pa.vw + 1)) problems.push(`${name} ${part}: scrolls sideways (${pb.scrollW}px on a ${pb.vw}px screen)`);
      if (pb.offRight > (pa ? pa.offRight : 0)) problems.push(`${name} ${part}: ${pb.offRight} item(s) stick out past the right edge`);
      if (pa && pa.board && pb.board != null && pb.board < pa.board * (1 - SHRINK)) problems.push(`${name} ${part}: board shrank ${pa.board}px → ${pb.board}px`);
      // a lobby on a tall phone that leaves a big empty band above its Play button (new, or worse than before)
      if (part === "lobby" && pb.empty != null && pb.vh >= 800 && pb.vw < 600 && pb.empty > EMPTY && !(pa && pa.empty != null && pa.empty >= pb.empty))
        problems.push(`${name} lobby: too empty, ${pb.empty}px of blank space above the Play button`);
    }
    const newErr = (b.errors || []).filter((e) => !(a && (a.errors || []).includes(e)));
    if (newErr.length) problems.push(`${name}: new page error: ${newErr[0]}`);
  }

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const pics = fs.readdirSync(B).filter((f) => f.endsWith(".png")).sort();
  const changed = [], added = [], live = [];
  const isLive = (f) => { const m = f.match(/^(.*)-table\.png$/); return !!(m && mb[m[1]] && mb[m[1]].live); };
  let same = 0;
  for (const f of pics) {
    const fa = path.join(A, f), fb = path.join(B, f);
    if (isLive(f)) { live.push(f); fs.copyFileSync(fb, path.join(OUT, "img", f)); continue; }
    if (!fs.existsSync(fa)) { added.push(f); fs.copyFileSync(fb, path.join(OUT, "img", f)); continue; }
    const d = await diff(page, uri(fa), uri(fb));
    if (d.share < 0.0005 && !d.sizeChanged) { same++; continue; }
    fs.copyFileSync(fa, path.join(OUT, "img", "main-" + f));
    fs.copyFileSync(fb, path.join(OUT, "img", f));
    fs.writeFileSync(path.join(OUT, "img", "diff-" + f), Buffer.from(d.png, "base64"));
    changed.push({ f, pct: (d.share * 100).toFixed(2) });
  }
  await browser.close();
  changed.sort((x, y) => y.pct - x.pct);

  const md = [
    `### Screenshot check`,
    problems.length ? `**${problems.length} problem(s) found**` : `No broken screens.`,
    ...problems.map((p) => `- ${p}`),
    ``,
    `${pics.length} pictures: ${same} unchanged, ${changed.length} changed, ${added.length} new, ${live.length} live (game moving on its own, not compared).`,
    ...changed.slice(0, 40).map((c) => `- ${c.f.replace(".png", "")}: ${c.pct}% of pixels changed`),
    changed.length > 40 ? `- …and ${changed.length - 40} more` : ``,
    ``,
    `Download the **screens-report** artifact and open index.html to see them side by side.`,
  ].join("\n");
  fs.writeFileSync(path.join(OUT, "summary.md"), md);

  const card = (c) => `<figure><figcaption><b>${esc(c.f.replace(".png", ""))}</b> · ${c.pct}% changed</figcaption>
    <div class="row"><div><small>main</small><img src="img/main-${esc(c.f)}"></div><div><small>this change</small><img src="img/${esc(c.f)}"></div><div><small>difference</small><img src="img/diff-${esc(c.f)}"></div></div></figure>`;
  fs.writeFileSync(path.join(OUT, "index.html"), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screenshot check</title>
<style>body{font:15px system-ui,sans-serif;margin:0 16px 40px;background:#f6f3ec;color:#222}h1{font-size:22px}.bad{background:#fde3e3;border:1px solid #e9a2a2;padding:10px 14px;border-radius:8px}
figure{margin:18px 0;background:#fff;border:1px solid #ddd;border-radius:10px;padding:10px}.row{display:flex;gap:10px;overflow-x:auto}.row div{flex:0 0 auto}.row img{max-height:520px;display:block;border:1px solid #ccc}small{color:#777}</style>
<h1>Screenshot check</h1>
${problems.length ? `<div class="bad"><b>${problems.length} problem(s)</b><ul>${problems.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>` : "<p>No broken screens.</p>"}
<p>${pics.length} pictures: ${same} unchanged, ${changed.length} changed, ${added.length} new, ${live.length} live.</p>
${changed.map(card).join("\n")}
${live.length ? `<h2>Live tables (not compared)</h2><div class="row">${live.map((f) => `<div><small>${esc(f.replace(".png", ""))}</small><img src="img/${esc(f)}"></div>`).join("")}</div>` : ""}
${added.length ? `<h2>New screens</h2>${added.map((f) => `<figure><figcaption>${esc(f)}</figcaption><img src="img/${esc(f)}" style="max-height:520px"></figure>`).join("")}` : ""}`);

  console.log(md);
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
