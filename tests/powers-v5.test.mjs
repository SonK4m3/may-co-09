// The twenty-power engine: both families, every effect kind, both boards, and
// the rule that no roll decides a match on its own.
import test from "node:test";
import assert from "node:assert/strict";
import {
  POWER_CATALOG,
  POWER_BY_ID,
  POWER_ORDER,
  POWER_WEIGHTS,
  FAMILY_LABELS,
  availablePowers,
  resolvePower,
  pickPower,
  other,
} from "../src/powers.js";
import { createGame, placeMark } from "../src/rules.js";
import { X, O, EMPTY } from "../src/score.js";

function stateOn(size = 3, extra = {}) {
  const game = createGame({ boardId: size === 10 ? "10x10" : "3x3" });
  return { ...game, ...extra };
}

function marks(board, side) {
  return board.filter((value) => value === side).length;
}

test("the catalogue has twenty powers, two families and weights summing to 100", () => {
  assert.equal(POWER_CATALOG.length, 20);
  assert.equal(new Set(POWER_ORDER).size, 20);
  const total = POWER_ORDER.reduce((sum, id) => sum + POWER_WEIGHTS[id], 0);
  assert.equal(total, 100);
  const cast = POWER_CATALOG.filter((power) => power.family === "cast").length;
  const bank = POWER_CATALOG.filter((power) => power.family === "bank").length;
  assert.equal(cast + bank, 20);
  assert.equal(cast >= 6 && bank >= 6, true);
  assert.equal(FAMILY_LABELS.cast, "THI TRIỂN");
  assert.equal(FAMILY_LABELS.bank, "TÍCH LUỸ");
  for (const power of POWER_CATALOG) {
    assert.equal(typeof power.name, "string");
    assert.equal(power.name.length > 0, true, `${power.id} has a Vietnamese name`);
    assert.equal(power.rule.length > 0, true, `${power.id} has a rule`);
    assert.equal(Number.isInteger(power.weight) && power.weight > 0, true);
    assert.equal(typeof power.effect, "object");
  }
});

test("a power whose condition cannot hold is never offered", () => {
  const empty = stateOn(3);
  const offered = availablePowers(empty);
  for (const id of offered) {
    const needs = POWER_BY_ID[id].needs;
    assert.equal(needs.includes("rivalMark"), false, `${id} needs a rival mark but was offered on an empty board`);
    assert.equal(needs.includes("rivalMarks2"), false);
    assert.equal(needs.includes("ownAndRival"), false);
  }
  assert.equal(offered.includes("bomb"), false);
  assert.equal(offered.includes("freeze"), true);
  assert.equal(offered.includes("twin"), true);

  const withRival = { ...empty, board: empty.board.map((value, index) => (index === 0 ? X : index === 4 ? O : value)) };
  assert.equal(availablePowers(withRival).includes("bomb"), true);
});

test("the same rand sequence picks the same power", () => {
  const game = stateOn(3);
  const a = [0.1, 0.5, 0.9].map((value) => pickPower(game, () => value));
  const b = [0.1, 0.5, 0.9].map((value) => pickPower(game, () => value));
  assert.deepEqual(a, b);
});

test("every cast power does one bounded thing on a board that meets its needs", () => {
  for (const power of POWER_CATALOG.filter((entry) => entry.family === "cast")) {
    const game = stateOn(3);
    const board = [X, O, EMPTY, EMPTY, X, EMPTY, O, EMPTY, EMPTY];
    const state = { ...game, board, turn: X, meters: { [X]: 0, [O]: 0 } };
    assert.equal(availablePowers(state).includes(power.id), true, `${power.id} should be available`);
    const before = marks(board, X) - marks(board, O);
    const result = resolvePower(state, power.id);
    const after = marks(result.board, X) - marks(result.board, O);
    const delta = after - before;
    // convert moves the difference by two (one mark lost, one gained); nothing moves further.
    assert.equal(delta >= -2 && delta <= 2, true, `${power.id} moved the difference by ${delta}`);
    if (result.outcome === "dud") assert.deepEqual(result.board, board, `${power.id} dud leaves the board`);
  }
});

test("every bank power banks charges and pays exactly at the threshold", () => {
  for (const power of POWER_CATALOG.filter((entry) => entry.family === "bank")) {
    const game = stateOn(3);
    const board = [X, O, EMPTY, EMPTY, X, EMPTY, O, EMPTY, EMPTY];
    const low = { ...game, board, turn: X, meters: { [X]: 0, [O]: 0 } };
    const first = resolvePower(low, power.id);
    assert.equal(first.family, "bank");
    assert.equal(first.paid, false, `${power.id} does not pay at one charge`);
    assert.equal(first.meters[X], power.effect.charges);
    assert.deepEqual(first.board, board, "banking changes no cell before it pays");

    const near = { ...game, board, turn: X, meters: { [X]: 3 - power.effect.charges, [O]: 0 } };
    const paid = resolvePower(near, power.id);
    assert.equal(paid.family, "bank");
    assert.equal(paid.paid, true, `${power.id} pays at the threshold`);
    assert.equal(paid.meters[X], 0, `${power.id} spends exactly the threshold`);
    assert.equal(paid.meters[X] >= 0, true);
  }
});

test("a meter never goes negative and keeps a remainder", () => {
  const game = stateOn(3);
  const board = [X, O, EMPTY, EMPTY, X, EMPTY, O, EMPTY, EMPTY];
  const state = { ...game, board, turn: X, meters: { [X]: 2, [O]: 0 } };
  const battery = resolvePower(state, "battery");
  assert.equal(battery.meters[X], 1, "two charges on top of two leaves one");
  assert.equal(battery.meters[X] >= 0, true);
});

test("the effects read the board size: a 10x10 board works and nothing indexes past it", () => {
  for (const power of POWER_CATALOG) {
    const game = stateOn(10);
    const board = game.board.slice();
    board[0] = X;
    board[55] = X;
    board[7] = O;
    board[93] = O;
    const state = { ...game, board, turn: X, meters: { [X]: 0, [O]: 0 } };
    if (!availablePowers(state).includes(power.id)) continue;
    const result = resolvePower(state, power.id);
    assert.equal(result.board.length, 100, `${power.id} keeps the board size`);
    for (const cell of result.cells || []) {
      assert.equal(cell.index >= 0 && cell.index < 100, true, `${power.id} touched a real cell`);
    }
  }
});

test("a dud changes nothing and says so", () => {
  const game = stateOn(3);
  const state = { ...game, board: [X, X, X, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY], turn: X, meters: { [X]: 0, [O]: 0 } };
  const result = resolvePower(state, "bomb");
  assert.equal(result.outcome, "dud");
  assert.deepEqual(result.board, state.board);
});

test("the engine and the rules agree that a power exists for a placed state", () => {
  const game = stateOn(3);
  const placed = placeMark(game, 4).state;
  assert.equal(other(X), O);
  assert.equal(placed.turn, X);
  assert.equal(availablePowers(placed).length > 0, true);
});
