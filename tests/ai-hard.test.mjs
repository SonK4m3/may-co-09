// The 10x10 hard brain: it takes a forced win, it blocks a forced loss, and a
// move stays under the 400 ms cap.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/rules.js";
import { chooseMove } from "../src/ai.js";
import { X, O } from "../src/score.js";

function boardOf(cells) {
  const game = createGame({ boardId: "10x10", classic: true });
  const board = game.board.slice();
  for (const [index, value] of Object.entries(cells)) board[Number(index)] = value;
  return { ...game, board };
}

test("hard takes the fourth cell on the big board", () => {
  const state = boardOf({ 10: X, 11: X, 12: X });
  assert.equal(chooseMove(state, "hard"), 13);
});

test("hard blocks the rival's fourth cell on the big board", () => {
  const state = boardOf({ 10: O, 11: O, 12: O });
  assert.equal(chooseMove(state, "hard"), 13);
});

test("hard takes a win before a block", () => {
  const state = boardOf({ 10: X, 11: X, 12: X, 20: O, 21: O, 22: O });
  assert.equal(chooseMove(state, "hard"), 13);
});

test("a 10x10 hard move stays under the time cap", () => {
  const game = createGame({ boardId: "10x10", classic: true });
  const started = Date.now();
  const cell = chooseMove(game, "hard");
  const spent = Date.now() - started;
  assert.equal(Number.isInteger(cell), true);
  assert.equal(spent < 400, true, `took ${spent} ms`);
});

test("the 3x3 hard brain still returns a winning move", () => {
  const game = createGame({ classic: true });
  const board = game.board.slice();
  board[0] = X;
  board[1] = X;
  assert.equal(chooseMove({ ...game, board }, "hard"), 2);
});
