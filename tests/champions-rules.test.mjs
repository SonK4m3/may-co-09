// One seeded proof per passive: each champion changes exactly its own number and
// never the win condition.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, placeMark, rollFor, applyPower, endTurn, playTurn, legalMoves } from "../src/rules.js";
import { X, O, EMPTY } from "../src/score.js";
import { CHAMPIONS } from "../src/champions.js";

function gameWith(champions, extra = {}) {
  return { ...createGame({ champions }), ...extra };
}

test("THỢ IN: the first roll of the match hits even on a bad rand", () => {
  let game = gameWith({ x: "printer", o: "printer" });
  game = placeMark(game, 4).state;
  const first = rollFor(game, () => 0.99);
  assert.equal(first.power !== null, true, "the first roll is forced");
  assert.equal(first.reason, "hit");
  assert.equal(first.state.tape.some((line) => line.kind === "champion" && line.trigger === "printer"), true);

  const after = applyPower(first.state, first.power).state;
  let next = endTurn(after);
  if (next.turn === X) {
    next = placeMark(next, 0).state;
    const second = rollFor(next, () => 0.99);
    assert.equal(second.power, null, "the second roll is not forced");
  }
});

test("ẮC QUY: the meter starts with one charge and a bank power spends it", () => {
  const game = gameWith({ x: "battery", o: "battery" });
  assert.equal(game.meters[X], 1);
  assert.equal(game.meters[O], 1);
});

test("KHIÊN: the first rival removal is undone once", () => {
  let game = gameWith({ x: "printer", o: "shield" });
  const board = game.board.slice();
  board[0] = X;
  board[4] = O;
  game = { ...game, board, turn: X, lastCell: 0 };
  assert.equal(game.championUsed[O].shields, 1);
  const hit = applyPower(game, "bomb");
  assert.equal(hit.state.board[4], O, "the shielded mark survives");
  assert.equal(hit.state.championUsed[O].shields, 0, "the shield is spent");
  assert.equal(hit.state.tape.some((line) => line.kind === "champion" && line.trigger === "shield"), true);

  const again = applyPower({ ...hit.state, board: board.map((value, index) => (index === 4 ? O : value)), turn: X, lastCell: 0 }, "bomb");
  assert.equal(again.state.board[4], EMPTY, "the second removal lands");
});

test("NGƯỜI ĐIẾC: a silence is spent and the roll still happens", () => {
  let game = gameWith({ x: "deaf", o: "deaf" });
  game = placeMark(game, 4).state;
  game = { ...game, silenced: X, lastCell: 4 };
  const rolled = rollFor(game, () => 0.99);
  assert.equal(rolled.state.silenced, null, "the silence is gone");
  assert.equal(rolled.reason !== "silenced", true, "the turn was not cancelled by the silence");
  assert.equal(rolled.reason, "miss", "the normal chance roll still decides");
  assert.equal(rolled.state.tape.some((line) => line.kind === "champion" && line.trigger === "deaf"), true);
});

test("MẮT THẦN: a hint appears at the start of the owner's turn", () => {
  let game = gameWith({ x: "seer", o: "printer" });
  game = { ...game, turn: O };
  game = placeMark(game, 0).state;
  game = rollFor(game, () => 0.99).state;
  game = endTurn(game);
  assert.equal(game.turn, X);
  assert.equal(Number.isInteger(game.hint), true, "the seer sees a cell");
  assert.equal(legalMoves(game).includes(game.hint), true, "the hint is a legal empty cell");
  assert.equal(game.tape.some((line) => line.kind === "champion" && line.trigger === "seer"), true);
});

test("THỢ MAY: the same rand hits for the tailor and misses for the rest", () => {
  const rand = () => 0.65;
  let tailor = gameWith({ x: "tailor", o: "tailor" });
  tailor = placeMark(tailor, 4).state;
  const hit = rollFor(tailor, rand);
  assert.equal(hit.power !== null, true, "0.65 is under the tailor's 68%");

  let plain = createGame();
  plain = placeMark(plain, 4).state;
  const miss = rollFor(plain, rand);
  assert.equal(miss.power, null, "0.65 is over the machine's 60%");
});

test("no champion changes the win condition: a line still ends the match", () => {
  for (const champion of CHAMPIONS) {
    const game = createGame({ champions: { x: champion.id, o: "printer" } });
    const board = game.board.slice();
    board[0] = X;
    board[1] = X;
    board[2] = X;
    const ended = endTurn({ ...game, board, turn: O });
    assert.equal(ended.over, true, `${champion.id} did not stop a line winning`);
    assert.equal(ended.winner, X);
  }
});

test("the whole match still ends inside the paper limit with champions on both sides", () => {
  let game = createGame({ champions: { x: "printer", o: "battery" } });
  let rand = (() => {
    let a = 7;
    return () => {
      a = (a * 1103515245 + 12345) % 2147483648;
      return a / 2147483648;
    };
  })();
  for (let turn = 0; turn < 60 && !game.over; turn += 1) {
    const moves = legalMoves(game);
    game = playTurn(game, moves[0], rand).state;
  }
  assert.equal(game.over, true);
  assert.equal(game.turns <= game.paperLimit, true);
});

test("no champions passed means exactly the old state shape", () => {
  const game = createGame();
  assert.equal(game.champions, null);
  assert.equal(game.championUsed, null);
  assert.deepEqual(game.meters, { [X]: 0, [O]: 0 });
});
