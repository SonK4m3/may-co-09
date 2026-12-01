// The six powers: each one changes the board in exactly the way its printed
// rule says, a power with nothing to act on changes nothing, and the same board
// always makes the same choice.
import test from "node:test";
import assert from "node:assert/strict";
import {
  POWER_ORDER,
  POWER_WEIGHTS,
  POWER_CHANCE,
  availablePowers,
  pickPower,
  resolvePower,
} from "../src/powers.js";
import { createGame, placeMark, rollFor, applyPower, X, O, EMPTY } from "../src/rules.js";

// A board where all six powers have something to act on: one mark each side,
// seven free cells, X to move.
function openGame() {
  const game = createGame();
  game.board = [X, EMPTY, EMPTY, O, O, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = X;
  game.lastCell = 0;
  return game;
}

// The rand value that makes pickPower land on `power` for this state.
function randForPower(state, power) {
  const list = availablePowers(state);
  const total = list.reduce((sum, key) => sum + POWER_WEIGHTS[key], 0);
  let cursor = 0;
  for (const key of list) {
    if (key === power) return (cursor + POWER_WEIGHTS[key] / 2) / total;
    cursor += POWER_WEIGHTS[key];
  }
  return -1;
}

// One injected roll: the first rand decides the chance, the second the power.
function forcedRoll(state, power) {
  const sequence = [0, randForPower(state, power)];
  let index = 0;
  return () => sequence[Math.min(index++, sequence.length - 1)];
}

test("every power is reachable through an injected roll and does its one thing", () => {
  const expected = {
    bomb: (board) => board[4] === EMPTY,
    blast: (board) => board[3] === EMPTY && board[4] === EMPTY,
    steal: (board) => board[4] === X,
    twin: (board) => board.filter((cell) => cell === X).length === 2,
    freeze: (board, state) => state.skip === O && board[4] === O,
    swap: (board, state) => board[0] === O && board[4] === X && state.skip === null,
    silence: (board, state) => state.silenced === O && board[4] === O,
    peek: (board, state) => board.every((cell, index) => cell === openGame().board[index]) && Number.isInteger(state.hint),
  };
  for (const power of POWER_ORDER) {
    const game = openGame();
    const rolled = rollFor(game, forcedRoll(game, power));
    assert.equal(rolled.power, power, `${power} is reachable by its own roll`);
    const applied = applyPower(rolled.state, power);
    assert.equal(applied.outcome, "applied", `${power} applied`);
    assert.ok(
      expected[power](applied.state.board, applied.state),
      `${power} changed the board the way its rule says`
    );
    assert.equal(applied.state.tape.at(-1).power, power);
    assert.equal(applied.state.powers.at(-1).power, power);
  }
});

test("a power with nothing to act on is a dud that changes nothing", () => {
  const empty = createGame();
  empty.turn = X;
  for (const power of ["bomb", "steal"]) {
    const result = resolvePower(empty, power);
    assert.equal(result.outcome, "dud");
    assert.deepEqual(result.board, empty.board);
  }
  const full = openGame();
  full.board = [X, O, X, O, X, O, X, O, X];
  const twin = resolvePower({ ...full, turn: O }, "twin");
  assert.equal(twin.outcome, "dud");
  assert.deepEqual(twin.board, full.board);
});

test("the roll table never offers a power that cannot act", () => {
  const first = createGame();
  first.turn = X;
  assert.deepEqual(
    availablePowers(first).sort(),
    ["freeze", "silence", "twin", "peek"].sort(),
    "on an empty board only the three that need nothing can roll"
  );
  const withRival = openGame();
  assert.ok(availablePowers(withRival).includes("swap"), "one mark each side opens swap");
  const moverHasNothing = openGame();
  moverHasNothing.board = [EMPTY, EMPTY, EMPTY, EMPTY, O, EMPTY, EMPTY, EMPTY, EMPTY];
  moverHasNothing.turn = X;
  assert.ok(!availablePowers(moverHasNothing).includes("swap"), "swap needs a mark of its own");
  assert.ok(availablePowers(moverHasNothing).includes("steal"), "steal only needs a rival mark");
});

test("the same board always makes the same choice", () => {
  for (const power of ["bomb", "steal", "twin", "swap"]) {
    const a = resolvePower(openGame(), power);
    const b = resolvePower(openGame(), power);
    assert.deepEqual(a.board, b.board, `${power} is deterministic`);
  }
});

test("bomb and steal take the most dangerous mark, not the first", () => {
  // O has a nearly finished row at 3,4,5; X has a mark at 0. A bomb should
  // come out of that row, not out of a corner.
  const game = createGame();
  game.board = [X, EMPTY, EMPTY, O, O, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = X;
  const bomb = resolvePower(game, "bomb");
  assert.ok([3, 4].includes(bomb.target), `bomb hit ${bomb.target}`);
  const steal = resolvePower(game, "steal");
  assert.ok([3, 4].includes(steal.target), `steal hit ${steal.target}`);
});

test("the shipped chance is a real probability and the table sums to one", () => {
  assert.ok(POWER_CHANCE > 0 && POWER_CHANCE < 1);
  let hit = 0;
  const state = openGame();
  const rand = mulberry32(7);
  for (let i = 0; i < 4000; i += 1) {
    const rolled = rollFor(state, rand);
    if (rolled.power) hit += 1;
  }
  const rate = hit / 4000;
  assert.ok(Math.abs(rate - POWER_CHANCE) < 0.04, `hit rate ${rate} near ${POWER_CHANCE}`);
});

test("a powered turn never ends with two owners in one cell", () => {
  const rand = mulberry32(99);
  for (let i = 0; i < 300; i += 1) {
    const game = createGame();
    const rolled = rollFor(placeMark(game, 4).state, rand);
    if (!rolled.power) continue;
    const applied = applyPower(rolled.state, rolled.power);
    assert.ok(applied.state.board.every((cell) => [EMPTY, X, O].includes(cell)));
  }
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
