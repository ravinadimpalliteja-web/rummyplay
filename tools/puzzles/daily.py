"""Picks two years of daily chess puzzles from the Lichess puzzle database (CC0) and checks every solution move
with Stockfish. Runs in GitHub Actions (see .github/workflows/puzzle-daily.yml); not shipped in the app.

Like newspaper puzzles: easy on Monday, hardest on Sunday. 7 weekday bands x 105 weeks = 735 puzzles.
Output: daily.json  {"bands": [[{id, fen, moves:[uci...], rating, url, themes}, ...105], ...7]}  (band 0 = Monday)
In Lichess puzzles the FIRST move is the opponent's move that sets the puzzle up; the player then plays every
other move."""
import csv, hashlib, io, json, os, subprocess, sys
import chess, chess.engine

BANDS = [(850, 1050), (1050, 1200), (1200, 1350), (1350, 1500), (1500, 1650), (1650, 1800), (1800, 2000)]
WEEKS = 105
CAP = 2500                     # candidates kept per band (by a stable hash, so reruns pick the same ones)

def key(pid): return hashlib.sha1(("daily:" + pid).encode()).hexdigest()

skip = set()
try:
    for lst in json.load(open(os.path.join(os.path.dirname(__file__), "out", "puzzles.json"))).values():
        skip.update(p["id"] for p in lst)              # not the Learn Chess practice puzzles again
except FileNotFoundError:
    pass

pools = [[] for _ in BANDS]
src = io.TextIOWrapper(subprocess.Popen(["zstd", "-dc", sys.argv[1]], stdout=subprocess.PIPE).stdout, encoding="utf-8")
for row in csv.DictReader(src):
    try:
        r, rd, pop, plays = int(row["Rating"]), int(row["RatingDeviation"]), int(row["Popularity"]), int(row["NbPlays"])
    except ValueError:
        continue
    if rd > 80 or pop < 90 or plays < 2000 or row["PuzzleId"] in skip: continue
    moves = row["Moves"].split()
    if len(moves) > 7 or len(moves) < 2: continue    # at most 3 player moves
    band = next((i for i, (lo, hi) in enumerate(BANDS) if lo <= r < hi), None)
    if band is None: continue
    pools[band].append((key(row["PuzzleId"]), row))
    if len(pools[band]) > CAP * 3:                    # keep memory small: hold the lowest hashes only
        pools[band].sort(key=lambda x: x[0]); del pools[band][CAP:]

eng = chess.engine.SimpleEngine.popen_uci("/usr/games/stockfish")
eng.configure({"Threads": 2, "Hash": 128})

def verified(row):
    b = chess.Board(row["FEN"]); moves = row["Moves"].split()
    b.push_uci(moves[0])
    for i in range(1, len(moves), 2):
        sol = chess.Move.from_uci(moves[i])
        b2 = b.copy(); b2.push(sol)
        if i == len(moves) - 1 and b2.is_checkmate():  # any mate is accepted at the end anyway
            b.push(sol); continue
        info = eng.analyse(b, chess.engine.Limit(depth=18), multipv=2)
        if info[0]["pv"][0] != sol: return False
        if len(info) > 1:                             # the solution must stand out from the next best move
            s1 = info[0]["score"].pov(b.turn); s2 = info[1]["score"].pov(b.turn)
            if not s1.is_mate() or s1.mate() < 0:
                if s2.score(mate_score=100000) is not None and s1.score(mate_score=100000) - s2.score(mate_score=100000) < 150: return False
            elif s2.is_mate() and s2.mate() > 0 and s2.mate() <= s1.mate(): return False
        b.push(sol)
        if i + 1 < len(moves): b.push_uci(moves[i + 1])
    return True

out = []
for band, pool in enumerate(pools):
    pool.sort(key=lambda x: x[0])
    got, themes = [], {}
    for _, row in pool:
        th = row["Themes"].split()
        main = next((t for t in th if t.startswith("mateIn")), "other")
        if main == "mateIn1" and themes.get(main, 0) >= WEEKS // 4: continue    # not too many one-move mates
        if not verified(row): continue
        themes[main] = themes.get(main, 0) + 1
        got.append({"id": row["PuzzleId"], "fen": row["FEN"], "moves": row["Moves"].split(), "rating": int(row["Rating"]),
                    "url": row["GameUrl"], "themes": th})
        if len(got) == WEEKS: break
    print("band", band, BANDS[band], "picked", len(got), "of", len(pool), themes, flush=True)
    out.append(got)
eng.quit()
json.dump({"bands": out}, open("daily.json", "w"), indent=0)
print("total", sum(len(b) for b in out))
