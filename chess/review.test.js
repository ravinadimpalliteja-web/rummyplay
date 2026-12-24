import test from "node:test";
import assert from "node:assert/strict";
import { AI } from "./load.js";

test("game review: mate in one is the great move, hanging the queen is a blunder", () => {
  const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 2 3";
  const list = AI.analyse(fen);
  assert.equal(list[0].uci, "f3f7");
  assert.equal(AI.classify(list, "f3f7").label, "great");
  assert.equal(AI.classify(list, "f3f6").label, "blunder");           // queen walks into the knight... or worse
  const quiet = AI.classify(list, "b1c3");
  assert.ok(["mistake", "blunder"].includes(quiet.label), "missing mate in one is not good");
  assert.equal(quiet.best, "f3f7");
});

test("game review: a normal opening move is good", () => {
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const list = AI.analyse(start);
  assert.equal(AI.classify(list, "e2e4").label, "good");
});

test("game review: the move that allows mate in one is a blunder", () => {
  const list = AI.analyse("rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2");
  assert.equal(AI.classify(list, "g2g4").label, "blunder");
});
