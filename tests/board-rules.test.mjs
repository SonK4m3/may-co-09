// The board is a parameter now: both sizes must play a legal match, win on the
// configured line and end inside the configured paper limit.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, playTurn, legalMoves, canPlay, fullLine } from "../src/rules.js";
import { chooseMove } from "../src/ai.js";
import { boardOf } from "../src/board.js";

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("a 10x10 game starts with a hundred cells and the big rules", () => {
  const game = createGame({ boardId: "10x10" });
  assert.equal(game.board.length, 100);
  assert.equal(game.boardSize, 10);
  assert.equal(game.winLength, 4);
  assert.equal(game.paperLimit, 40);
  assert.equal(legalMoves(game).length, 100);
  assert.equal(canPlay(game, 99), true);
  assert.equal(canPlay(game, 100), false);
  assert.equal(canPlay(game, -1), false);
});

test("the 3x3 game keeps its old numbers", () => {
  const game = createGame();
  assert.equal(game.board.length, 9);
  assert.equal(game.winLength, 3);
  assert.equal(game.paperLimit, 12);
});

test("four in a row wins on the big board and three does not", () => {
  const four = [0, 1, 2, 3].map((col) => col);
  const board = new Array(100).fill(0);
  for (const cell of four) board[cell] = 1;
  assert.equal(fullLine(board).winner, 1);
  board[3] = 0;
  assert.equal(fullLine(board), null, "three in a row is not a win");
});

test("a 10x10 match ends inside the paper limit", () => {
  for (const seed of [1, 2, 3]) {
    const rand = seeded(seed);
    let game = createGame({ boardId: "10x10" });
    let guard = 0;
    while (!game.over && guard < 60) {
      const moves = legalMoves(game);
      game = playTurn(game, moves[Math.floor(rand() * moves.length)], rand).state;
      guard += 1;
    }
    assert.equal(game.over, true);
    assert.equal(game.turns <= 40, true);
    assert.equal(game.board.filter(Boolean).length <= 40, true);
  }
});

test("the machine plays a legal move on the big board quickly", () => {
  const game = createGame({ boardId: "10x10" });
  const started = Date.now();
  const move = chooseMove(game, "hard", seeded(9));
  assert.equal(Number.isInteger(move), true);
  assert.equal(canPlay(game, move), true);
  assert.equal(Date.now() - started < 800, true, "the big board move stays cheap");
});

test("the machine takes an immediate win on the big board", () => {
  const game = createGame({ boardId: "10x10" });
  const board = game.board.slice();
  board[10] = 1;
  board[11] = 1;
  board[12] = 1;
  const state = { ...game, board, turn: 1 };
  const move = chooseMove(state, "normal", seeded(4));
  assert.equal(move, 13);
});

test("the board module and the rules agree on every size", () => {
  for (const id of ["3x3", "10x10"]) {
    const config = boardOf(id);
    const game = createGame({ boardId: id });
    assert.equal(game.board.length, config.size * config.size);
    assert.equal(game.paperLimit, config.paperTurns);
    assert.equal(game.winLength, config.win);
  }
});
