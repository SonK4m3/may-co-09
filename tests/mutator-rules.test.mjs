// The mutators inside the rules: each one changes exactly its number, and no
// mutator is exactly the V7 game.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, placeMark, rollFor, applyPower, endTurn, playTurn, legalMoves } from "../src/rules.js";
import { POWER_CHANCE, availablePowers, pickPower } from "../src/powers.js";
import { POWER_ORDER } from "../src/powers/catalog.js";
import { X, O, EMPTY } from "../src/score.js";
import { MUTATOR_IDS, mutatorForSeed } from "../src/mutators.js";

const plain = () => createGame();

test("no mutator is exactly the V7 game", () => {
  const game = plain();
  assert.equal(game.mutator, null);
  assert.equal(game.paperLimit, 12);
  assert.equal(game.meterThreshold, 3);
  assert.equal(game.powerChance, POWER_CHANCE);
  assert.deepEqual(game.blockedPowers, []);
  assert.deepEqual(game.meters, { [X]: 0, [O]: 0 });
});

test("paper mutators change the paper limit on both boards", () => {
  const short3 = createGame({ mutator: "short-paper" });
  const short10 = createGame({ mutator: "short-paper", boardId: "10x10" });
  assert.equal(short3.paperLimit, 9);
  assert.equal(short10.paperLimit, 30);
  const long3 = createGame({ mutator: "long-paper" });
  const long10 = createGame({ mutator: "long-paper", boardId: "10x10" });
  assert.equal(long3.paperLimit, 15);
  assert.equal(long10.paperLimit, 43);
  assert.equal(short3.mutator.id, "short-paper");
  assert.equal(short3.mutator.name, "GIẤY NGẮN");
});

test("ĐIỆN ĐẦU starts both meters at one, and stacks with the battery champion", () => {
  const game = createGame({ mutator: "first-energy" });
  assert.equal(game.meters[X], 1);
  assert.equal(game.meters[O], 1);
  const stacked = createGame({ mutator: "first-energy", champions: { x: "battery", o: "battery" } });
  assert.equal(stacked.meters[X], 2);
});

test("ẮC QUY NHANH pays at two charges instead of three", () => {
  const game = createGame({ mutator: "fast-bank" });
  assert.equal(game.meterThreshold, 2);
  const board = game.board.slice();
  board[4] = X;
  const state = { ...game, board, turn: X, lastCell: 4, meters: { [X]: 1, [O]: 0 } };
  const paid = applyPower(state, "capacitor");
  assert.equal(paid.state.boards === undefined, true);
  assert.equal(paid.state.meters[X], 0, "two charges pay the meter and leave zero");
  assert.equal(paid.state.powers.some((entry) => entry.power === "capacitor" && entry.paid), true);
});

test("CẤM MỘT removes exactly one real power from the table", () => {
  const game = createGame({ mutator: "blocked-power", seed: 20261202 });
  assert.equal(game.mutator.id, "blocked-power");
  assert.equal(game.blockedPowers.length, 1);
  assert.equal(POWER_ORDER.includes(game.blockedPowers[0]), true);
  const offered = availablePowers(game);
  assert.equal(offered.includes(game.blockedPowers[0]), false, "the blocked power is not offered");
  const picked = new Set();
  for (let i = 0; i < 40; i += 1) picked.add(pickPower(game, () => i / 40));
  assert.equal(picked.has(game.blockedPowers[0]), false, "the roll table never returns it");
});

test("MAY raises the roll chance to 75%, so a 0.7 rand hits where it missed before", () => {
  const lucky = createGame({ mutator: "lucky" });
  assert.equal(lucky.powerChance, 0.75);
  const rand = () => 0.7;
  let withLuck = placeMark(lucky, 4).state;
  const hit = rollFor(withLuck, rand);
  assert.equal(hit.power !== null, true);
  let old = placeMark(plain(), 4).state;
  const miss = rollFor(old, rand);
  assert.equal(miss.power, null);
});

test("a short-paper match never passes nine turns", () => {
  // The known 3x3 draw order, so the board fills instead of winning early.
  const draw = [0, 1, 2, 4, 3, 5, 7, 6, 8];
  let game = createGame({ mutator: "short-paper" });
  const rand = () => 0.99;
  for (const cell of draw) {
    if (game.over) break;
    const result = playTurn(game, cell, rand);
    assert.equal(result.ok, true);
    game = result.state;
  }
  assert.equal(game.over, true);
  assert.equal(game.turns <= 9, true, "turns " + game.turns);
  assert.equal(["paper", "full"].includes(game.lastEvent.reason), true, "reason " + game.lastEvent.reason);
});

test("a mutator never changes the win rule: a line still ends the match", () => {
  for (const id of MUTATOR_IDS) {
    const game = createGame({ mutator: id });
    const board = game.board.slice();
    board[0] = X;
    board[1] = X;
    board[2] = X;
    const ended = endTurn({ ...game, board, turn: O });
    assert.equal(ended.over, true, `${id} stopped a line winning`);
    assert.equal(ended.winner, X);
  }
});

test("a seeded draw survives a reload: same seed, same mutator", () => {
  for (const seed of [1, 2, 3, 77, 2026]) {
    assert.equal(createGame({ mutator: mutatorForSeed(seed), seed }).mutator.id, mutatorForSeed(seed));
  }
});
