// Sampled checks for the two things the bounded model cannot decide: that a
// match always ends within the paper limit, and that a board which already holds
// a line never rolls a power.
import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  playTurn,
  rollFor,
  legalMoves,
  X,
  O,
  EMPTY,
  MAX_TURNS,
} from "../src/rules.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("every sampled match ends within the paper limit", () => {
  for (let seed = 1; seed <= 2000; seed += 1) {
    const roll = mulberry32(seed);
    let game = createGame();
    let guard = 0;
    while (!game.over && guard < 60) {
      const moves = legalMoves(game);
      assert.ok(moves.length > 0, `seed ${seed} has a legal move while it runs`);
      const cell = moves[Math.floor(roll() * moves.length)];
      game = playTurn(game, cell, roll).state;
      guard += 1;
    }
    assert.equal(game.over, true, `seed ${seed} reached an end`);
    assert.ok(game.turns <= MAX_TURNS, `seed ${seed} stayed inside ${MAX_TURNS} turns`);
    const marks = game.board.filter((cell) => cell === X || cell === O).length;
    assert.ok(marks <= 9, `seed ${seed} never put more than nine marks on the board`);
  }
});

test("no roll fires on a board that already holds a line", () => {
  const game = createGame();
  game.board = [X, X, X, O, O, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = O;
  const rolled = rollFor(game, () => 0); // a rand that would always hit
  assert.equal(rolled.power, null);
  assert.equal(rolled.reason, "won");
  assert.equal(rolled.state.tape.at(-1).kind, "winNoRoll");
});

test("a silenced side loses its roll exactly once", () => {
  const game = createGame();
  game.board = [X, EMPTY, EMPTY, EMPTY, O, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = O;
  game.silenced = O;
  const first = rollFor(game, () => 0);
  assert.equal(first.power, null);
  assert.equal(first.reason, "silenced");
  assert.equal(first.state.silenced, null);
  const second = rollFor(first.state, () => 0);
  assert.equal(second.reason, "hit");
  assert.ok(second.power, "the next turn rolls normally");
});
