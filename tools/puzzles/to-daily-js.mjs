/* Turns tools/puzzles/out/daily.json (made by the puzzle-daily workflow) into web/public/chess/daily-puzzles.js. */
import { readFileSync, writeFileSync } from "node:fs";
const START = "2026-12-07";   // a Monday: day one of the daily puzzles
const src = JSON.parse(readFileSync(new URL("./out/daily.json", import.meta.url), "utf8"));
const bands = src.bands.map((list) => list.map(({ id, fen, moves, rating, url }) => ({ id, fen, moves, rating, url })));
const body = `/* Daily chess puzzles: one a day for everyone, easy on Monday and hardest on Sunday (bands[0] = Monday).
   Positions from real games, from the Lichess puzzle database (https://database.lichess.org/#puzzles, CC0). Picked
   and checked with Stockfish by tools/puzzles/daily.py (build time only). In each puzzle the first move is the
   opponent's; the player finds every move after it. Generated file. */
(function (root) {
  root.RoyalChessDaily = { start: '${START}', source: 'Lichess puzzle database (CC0)', bands: ${JSON.stringify(bands)} };
})(typeof self !== 'undefined' ? self : this);
`;
writeFileSync(new URL("../../web/public/chess/daily-puzzles.js", import.meta.url), body);
console.log(bands.map((b) => b.length).join(" "), "total", bands.reduce((a, b) => a + b.length, 0), "bytes", body.length);
