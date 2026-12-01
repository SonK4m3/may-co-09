// Sampled check for classic mode: with the switch on, the roll table is off for
// the whole match, and with it off the table still fires (so the check is not
// vacuous).
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, playTurn, legalMoves, rollFor, placeMark } from "../src/rules.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("a classic match never rolls a power, over 300 seeded matches", () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const rand = mulberry32(seed);
    let game = createGame({ classic: true });
    let guard = 0;
    while (!game.over && guard < 40) {
      const moves = legalMoves(game);
      game = playTurn(game, moves[Math.floor(rand() * moves.length)], rand).state;
      guard += 1;
    }
    assert.equal(game.powers.length, 0, `seed ${seed} rolled a power in classic mode`);
    assert.equal(game.tape.filter((line) => line.kind === "power").length, 0);
    assert.equal(game.turns <= 12, true);
  }
});

test("the classic switch is not vacuous: a powered match does roll", () => {
  let total = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    const rand = mulberry32(seed);
    let game = createGame();
    let guard = 0;
    while (!game.over && guard < 40) {
      const moves = legalMoves(game);
      game = playTurn(game, moves[Math.floor(rand() * moves.length)], rand).state;
      guard += 1;
    }
    total += game.powers.length;
  }
  assert.ok(total > 50, `100 powered matches rolled ${total} powers`);
});

test("a roll asked of a classic state answers classic and changes nothing", () => {
  const game = placeMark(createGame({ classic: true }), 4).state;
  const rolled = rollFor(game, () => 0);
  assert.equal(rolled.power, null);
  assert.equal(rolled.reason, "classic");
  assert.equal(rolled.state.tape.length, 0);
  assert.deepEqual(rolled.state.board, game.board);
});
