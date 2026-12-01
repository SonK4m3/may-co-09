// Fun density, measured instead of guessed: 1000 seeded matches, how many
// powers actually roll, and how long a match lasts.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, playTurn, legalMoves } from "../src/rules.js";
import { chooseMove } from "../src/ai.js";
import { POWER_CHANCE } from "../src/powers.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playMatch(seed) {
  const roll = mulberry32(seed);
  const quiet = mulberry32(seed * 31 + 7);
  let game = createGame();
  let guard = 0;
  while (!game.over && guard < 40) {
    const moves = legalMoves(game);
    const cell = chooseMove(game, game.turn === 1 ? "normal" : "normal", quiet) ?? moves[0];
    game = playTurn(game, cell, roll).state;
    guard += 1;
  }
  return game;
}

test("a thousand matches roll roughly three powers each", () => {
  const counts = [];
  const turns = [];
  for (let seed = 1; seed <= 1000; seed += 1) {
    const game = playMatch(seed);
    counts.push(game.powers.length);
    turns.push(game.turns);
  }
  const sorted = [...counts].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const p5 = sorted[Math.floor(sorted.length * 0.05)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const zero = counts.filter((n) => n === 0).length;
  const mean = counts.reduce((sum, n) => sum + n, 0) / counts.length;
  const meanTurns = turns.reduce((sum, n) => sum + n, 0) / turns.length;
  const report = {
    chance: POWER_CHANCE,
    matches: counts.length,
    mean: +mean.toFixed(2),
    median,
    p5,
    p95,
    zeroPercent: +((zero / counts.length) * 100).toFixed(1),
    meanTurns: +meanTurns.toFixed(2),
  };
  console.log("density", JSON.stringify(report));
  assert.equal(median >= 3 && median <= 5, true, `the median match rolls ${median} powers`);
  assert.ok(p5 >= 1 && p95 <= 9, `90 percent of matches land between 1 and 9, got ${p5}..${p95}`);
  assert.ok(report.zeroPercent <= 2, `almost no match rolls nothing, got ${report.zeroPercent}%`);
});
