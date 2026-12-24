"""Adds new Word Puzzle worlds to web/public/words/levels.json (not shipped in the app).

Every word comes from meanings.json, so each one already has a checked, child-friendly meaning. A level is a base word
(its letters make the wheel) and the crossword of smaller words that can be spelled from those letters. The checker at the
end rebuilds every grid and fails if any line of two or more touching letters is not one of the level's words.

Run from the repo root:  python3 tools/words/gen-levels.py   (re-running replaces the generated worlds, keeps the first 20)
"""
import json, random, collections, sys

LEVELS = "web/public/words/levels.json"
MEAN = json.load(open("web/public/words/meanings.json"))["w"]
KEEP = 20                       # the hand-checked first 20 worlds stay exactly as they are
NEW = [                         # name, emoji, colour  (15 worlds x 15 levels -> 525 levels in all)
    ("Desert Safari", "🐪", "#C9853A"), ("Royal Palace", "🏰", "#8A2D4A"), ("Farm Life", "🚜", "#5E8C31"),
    ("Toy Shop", "🧸", "#C2557A"), ("Rainforest", "🌿", "#2F7D4F"), ("Bakery", "🥐", "#B5793A"),
    ("Zoo Day", "🦒", "#B0892B"), ("Riverside", "🛶", "#2D7690"), ("Temple Town", "🛕", "#A8562E"),
    ("Night Sky", "🌙", "#3A4C8C"), ("Art Studio", "🎨", "#7A4FA0"), ("Beach Holiday", "🏖️", "#2B94A8"),
    ("Snow Peaks", "🏔️", "#4F7FA8"), ("Library", "📚", "#7A5A3A"), ("Grand Finale", "👑", "#B8902F"),
]
MAX_SIDE = 9

def letters_ok(word, pool):
    need = collections.Counter(word)
    return all(pool[c] >= n for c, n in need.items())

def place_all(base, cands, want, rng):
    """Greedy crossword: the base across the middle, then each word crossing what is already there."""
    grid, placed = {}, []
    def fits(w, r, c, d):
        dr, dc = (0, 1) if d == "H" else (1, 0)
        cross = 0
        if grid.get((r - dr, c - dc)) or grid.get((r + dr * len(w), c + dc * len(w))): return False
        for i, ch in enumerate(w):
            p = (r + dr * i, c + dc * i); g = grid.get(p)
            if g:
                if g[0] != ch or d in g[1]: return False
                cross += 1
            else:
                for q in ((p[0] + dc, p[1] + dr), (p[0] - dc, p[1] - dr)):   # side neighbours of a new letter
                    if q in grid: return False
        if not cross: return False
        rows = [k[0] for k in grid] + [r, r + dr * (len(w) - 1)]
        cols = [k[1] for k in grid] + [c, c + dc * (len(w) - 1)]
        return max(rows) - min(rows) < MAX_SIDE and max(cols) - min(cols) < MAX_SIDE
    def put(w, r, c, d):
        dr, dc = (0, 1) if d == "H" else (1, 0)
        for i, ch in enumerate(w):
            p = (r + dr * i, c + dc * i); g = grid.get(p)
            grid[p] = (ch, (g[1] if g else "") + d)
        placed.append({"w": w, "r": r, "c": c, "d": d})
    put(base, 0, 0, "H")
    for w in cands:
        if len(placed) >= want: break
        spots = []
        for (pr, pc), (ch, dirs) in list(grid.items()):
            for i, x in enumerate(w):
                if x != ch: continue
                for d in ("H", "V"):
                    if d in dirs: continue
                    r, c = (pr, pc - i) if d == "H" else (pr - i, pc)
                    if fits(w, r, c, d): spots.append((r, c, d))
        if spots:
            put(w, *rng.choice(spots))
    r0 = min(k[0] for k in grid); c0 = min(k[1] for k in grid)
    for p in placed: p["r"] -= r0; p["c"] -= c0
    size = [max(k[0] for k in grid) - r0 + 1, max(k[1] for k in grid) - c0 + 1]
    return placed, size

def check(level):
    """Every run of 2+ touching letters, across and down, must be one of the level's words; all words must be there."""
    R, C = level["size"]; g = {}
    for x in level["words"]:
        dr, dc = (0, 1) if x["d"] == "H" else (1, 0)
        for i, ch in enumerate(x["w"]):
            p = (x["r"] + dr * i, x["c"] + dc * i)
            assert 0 <= p[0] < R and 0 <= p[1] < C, ("off grid", level["base"], x)
            assert g.get(p, ch) == ch, ("clash", level["base"], x); g[p] = ch
    words = {x["w"] for x in level["words"]}; runs = []
    for r in range(R):
        s = "".join(g.get((r, c), " ") for c in range(C)); runs += [t for t in s.split() if len(t) > 1]
    for c in range(C):
        s = "".join(g.get((r, c), " ") for r in range(R)); runs += [t for t in s.split() if len(t) > 1]
    assert sorted(runs) == sorted(x["w"] for x in level["words"]), ("stray letters", level["base"], runs)
    pool = collections.Counter(level["base"])
    for w in words | set(level["bonus"]): assert letters_ok(w, pool) and w in MEAN, ("bad word", level["base"], w)

def main():
    data = json.load(open(LEVELS))
    data["worlds"] = data["worlds"][:KEEP]
    used_bases = {l["base"] for w in data["worlds"] for l in w["levels"]}
    daily_bases = {l["base"] for l in data["daily"]}
    # every 7-letter word is already a level or a daily base: 6-letter wheels come from unused words, and the 7-letter
    # wheels reuse a daily puzzle's letters with a new crossword (never another level's)
    vocab = sorted(w for w in MEAN if w.isalpha() and w.islower() and 3 <= len(w) <= 7)
    rng = random.Random(20261224)
    pools = {6: [], 7: []}
    for b in vocab:
        if len(b) not in pools or b in used_bases or (len(b) == 6 and b in daily_bases) or (len(b) == 7 and b not in daily_bases): continue
        pool = collections.Counter(b)
        cands = [w for w in vocab if w != b and letters_ok(w, pool)]
        if len([w for w in cands if len(w) >= 4]) >= 4 and len(cands) >= 8: pools[len(b)].append((b, cands))
    for k in pools: rng.shuffle(pools[k])
    print("bases available:", {k: len(v) for k, v in pools.items()}, file=sys.stderr)
    worlds = []
    for wi, (name, emoji, colour) in enumerate(NEW):
        levels = []
        while len(levels) < 15:
            n = 6 if wi < 4 else 7                      # 6-letter wheels first, then 7-letter wheels
            if not pools[n]: n = 13 - n
            b, cands = pools[n].pop()
            want = min(5 + wi // 3 + len(levels) // 8, 10)    # more words as the worlds go on
            order = sorted(cands, key=lambda w: (-len(w), rng.random()))
            placed, size = place_all(b, order, want, rng)
            if len(placed) < max(5, want - 1): continue  # too few crossings: try another base
            on = {p["w"] for p in placed}
            level = {"base": b, "size": size, "words": placed, "bonus": [w for w in cands if w not in on][:8],
                     "title": b.capitalize(), "learn": {"w": b, "mean": MEAN[b]}}
            check(level); levels.append(level)
        worlds.append({"name": name, "emoji": emoji, "color": colour, "levels": levels})
    for w in data["worlds"]:
        for l in w["levels"]: check(l)
    data["worlds"] += worlds
    json.dump(data, open(LEVELS, "w"), ensure_ascii=False, separators=(",", ":"))
    print("worlds:", len(data["worlds"]), "levels:", sum(len(w["levels"]) for w in data["worlds"]), file=sys.stderr)

main()
