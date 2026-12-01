// Sampled checks for the two helpers that carry logic outside the board rules:
// the strength of the machine and the match code that replays a game.
import test from "node:test";
import assert from "node:assert/strict";
import { chooseMove } from "../src/ai.js";
import { createGame, playTurn, legalMoves, winnerOf, X, O } from "../src/rules.js";
import { mulberry32, randomSeed, seedFromSearch, todaySeed, linkForSeed } from "../src/seeded.js";

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("the hard machine does not lose to a player who picks at random", () => {
  const noRoll = () => 1;
  for (let seed = 1; seed <= 120; seed += 1) {
    const rand = rng(seed);
    let game = createGame();
    let guard = 0;
    while (!game.over && guard < 20) {
      const moves = legalMoves(game);
      const cell =
        game.turn === O ? chooseMove(game, "hard", rand) : moves[Math.floor(rand() * moves.length)];
      game = playTurn(game, cell, noRoll).state;
      guard += 1;
    }
    assert.notEqual(winnerOf(game.board), X, `seed ${seed} let the random player win`);
  }
});

test("a match code replays the same rolls and a different code does not", () => {
  const draw = (seed) => {
    const next = mulberry32(seed);
    return [next(), next(), next(), next(), next()];
  };
  assert.deepEqual(draw(424242), draw(424242), "the same code gives the same rolls");
  assert.notDeepEqual(draw(424242), draw(111111), "a different code gives different rolls");
  assert.equal(seedFromSearch("?seed=424242"), 424242);
  assert.equal(seedFromSearch("?seed=abc"), null);
  assert.equal(seedFromSearch("?seed=999999999"), null);
  assert.equal(seedFromSearch(""), null);
  const link = linkForSeed(424242, "http://127.0.0.1:4173/?seed=1");
  assert.ok(link.endsWith("?seed=424242"), `the link carries the code: ${link}`);
  const seed = randomSeed(() => 0.5);
  assert.ok(Number.isInteger(seed) && seed >= 100000 && seed <= 999999);
  assert.match(String(todaySeed(new Date("2026-12-01T10:00:00"))), /^20261201$/);
});
