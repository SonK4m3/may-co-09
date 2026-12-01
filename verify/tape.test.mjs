// Sampled check for the printed tape: every line names the side that caused it,
// names only a power that exists, and the paper holds one line per power that
// actually fired.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, playTurn, legalMoves, X, O } from "../src/rules.js";
import { POWER_ORDER } from "../src/powers.js";

const KINDS = new Set(["miss", "silenced", "winNoRoll", "power", "skip", "win", "full", "paper"]);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("every tape line names the side that caused it and the paper matches the powers", () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    const roll = mulberry32(seed);
    let game = createGame();
    let guard = 0;
    while (!game.over && guard < 60) {
      const mover = game.turn;
      const before = game.tape.length;
      const moves = legalMoves(game);
      const next = playTurn(game, moves[Math.floor(roll() * moves.length)], roll).state;
      const fresh = next.tape.length > before ? next.tape.slice(before) : [];
      for (const line of fresh) {
        // The skip, the win and the paper limit are not caused by a mark.
        if (["skip", "win", "full", "paper"].includes(line.kind)) continue;
        assert.equal(
          line.side,
          mover,
          `seed ${seed}: a ${line.kind} line was credited to the other side`
        );
      }
      game = next;
      guard += 1;
    }
    for (const line of game.tape) {
      assert.ok(KINDS.has(line.kind), `seed ${seed}: unknown tape kind ${line.kind}`);
      assert.ok(line.side === X || line.side === O, `seed ${seed}: a line names no side`);
      if (line.kind === "power") {
        assert.ok(POWER_ORDER.includes(line.power), `seed ${seed}: a power line names ${line.power}`);
        assert.ok(Number.isInteger(line.cell) && line.cell >= 0 && line.cell <= 8, `seed ${seed}: a power line names no cell`);
      }
    }
    const printed = game.tape.filter((line) => line.kind === "power");
    assert.equal(
      printed.length,
      game.powers.length,
      `seed ${seed}: the paper printed ${printed.length} powers but the match resolved ${game.powers.length}`
    );
    for (const power of game.powers) {
      assert.ok(power.side === X || power.side === O, `seed ${seed}: a resolved power names no side`);
      assert.ok(POWER_ORDER.includes(power.power), `seed ${seed}: a resolved power names ${power.power}`);
    }
  }
});
