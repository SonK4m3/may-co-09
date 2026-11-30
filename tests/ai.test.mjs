// The three machine strengths: easy is a coin flip, normal wins and blocks,
// hard does not lose to a player who picks at random.
import test from "node:test";
import assert from "node:assert/strict";
import { chooseMove } from "../src/ai.js";
import { createGame, playTurn, legalMoves, winnerOf, X, O, EMPTY } from "../src/rules.js";

const noRoll = () => 1; // every roll misses, so only the board decides

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("every strength answers with a legal empty cell", () => {
  for (const level of ["easy", "normal", "hard"]) {
    const game = createGame();
    const cell = chooseMove(game, level, mulberry32(3));
    assert.ok(Number.isInteger(cell) && game.board[cell] === EMPTY, `${level} picked ${cell}`);
  }
});

test("normal takes the win when one is standing", () => {
  const game = createGame();
  game.board = [X, X, EMPTY, O, O, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = X;
  assert.equal(chooseMove(game, "normal", mulberry32(1)), 2);
});

test("normal blocks the line the player is about to complete", () => {
  const game = createGame();
  game.board = [X, X, EMPTY, O, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = O;
  assert.equal(chooseMove(game, "normal", mulberry32(1)), 2);
});

test("hard does not lose a match against a player who picks at random", () => {
  for (let seed = 1; seed <= 120; seed += 1) {
    const rand = mulberry32(seed);
    let game = createGame();
    let guard = 0;
    while (!game.over && guard < 20) {
      const moves = legalMoves(game);
      const cell =
        game.turn === O
          ? chooseMove(game, "hard", rand)
          : moves[Math.floor(rand() * moves.length)];
      game = playTurn(game, cell, noRoll).state;
      guard += 1;
    }
    assert.notEqual(winnerOf(game.board), X, `seed ${seed} let the random player win`);
  }
});

test("hard returns nothing on a finished board", () => {
  const game = createGame();
  game.over = true;
  assert.equal(chooseMove(game, "hard", mulberry32(1)), null);
});
