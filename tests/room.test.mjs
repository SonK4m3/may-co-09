// A room is a referee, not a second set of rules: every move it accepts must be
// one the offline rules would accept, from the seat whose turn it is, and both
// seats must be able to render the same snapshot.
import test from "node:test";
import assert from "node:assert/strict";
import {
  createRoom,
  newRoom,
  join,
  leave,
  start,
  applyMove,
  rematch,
  snapshot,
  seatOf,
  full,
} from "../server/room.mjs";
import { seedRand } from "../src/net/protocol.js";
import { legalMoves, createGame } from "../src/rules.js";
import { X } from "../src/score.js";

function roomOf(seed = 424242) {
  return createRoom({ code: "ABCD", seed });
}

test("two seats join, and a third is refused", () => {
  const room = roomOf();
  assert.equal(join(room, "c1").seat, "x");
  assert.equal(join(room, "c2").seat, "o");
  assert.equal(join(room, "c3").ok, false);
  assert.equal(full(room), true);
  assert.equal(seatOf(room, "c1"), "x");
  assert.equal(seatOf(room, "c3"), null);
});

test("a move out of turn is refused and the board does not move", () => {
  const room = roomOf();
  join(room, "c1");
  join(room, "c2");
  assert.equal(start(room).ok, true);
  const before = snapshot(room, "x");
  const wrong = applyMove(room, "c2", 4);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, "out-of-turn");
  assert.deepEqual(snapshot(room, "x").game.board, before.game.board);
});

test("an occupied or out of range cell is refused", () => {
  const room = roomOf();
  join(room, "c1");
  join(room, "c2");
  start(room);
  assert.equal(applyMove(room, "c1", 4).ok, true);
  assert.equal(applyMove(room, "c2", 4).ok, false);
  assert.equal(applyMove(room, "c2", 9).ok, false);
  assert.equal(applyMove(room, "c2", -1).ok, false);
});

test("a full match ends inside the paper limit and both seats see the same board and tape", () => {
  const room = roomOf(731211);
  join(room, "host");
  join(room, "guest");
  start(room);
  let guard = 0;
  while (!room.game.over && guard < 20) {
    const seat = room.game.turn === X ? "host" : "guest";
    const cells = legalMoves(room.game);
    assert.equal(applyMove(room, seat, cells[guard % cells.length]).ok, true);
    guard += 1;
  }
  assert.equal(room.game.over, true);
  assert.equal(room.game.turns <= 12, true);
  const a = snapshot(room, "x");
  const b = snapshot(room, "o");
  assert.deepEqual(a.game.board, b.game.board);
  assert.deepEqual(a.game.tape, b.game.tape);
  assert.deepEqual(a.game.line, b.game.line);
});

test("the same seed and the same moves print the same strips, every time", () => {
  function play(seed) {
    const room = createRoom({ code: "ABCE", seed });
    join(room, "a");
    join(room, "b");
    start(room);
    let guard = 0;
    while (!room.game.over && guard < 20) {
      const seat = room.game.turn === X ? "a" : "b";
      const cells = legalMoves(room.game);
      applyMove(room, seat, cells[0]);
      guard += 1;
    }
    return snapshot(room, "x").game.tape;
  }
  assert.deepEqual(play(555001), play(555001));
  assert.notDeepEqual(play(555001), play(555002));
});

test("a classic room never rolls a power", () => {
  const room = createRoom({ code: "CLASS", seed: 123456, classic: true });
  join(room, "a");
  join(room, "b");
  start(room);
  let guard = 0;
  while (!room.game.over && guard < 20) {
    const seat = room.game.turn === X ? "a" : "b";
    const cells = legalMoves(room.game);
    applyMove(room, seat, cells[0]);
    guard += 1;
  }
  assert.equal(room.game.powers.length, 0);
  assert.equal(snapshot(room, "x").game.tape.filter((line) => line.kind === "power").length, 0);
});

test("a rematch clears the board and keeps the seats", () => {
  const room = roomOf();
  join(room, "a");
  join(room, "b");
  start(room);
  applyMove(room, "a", 4);
  rematch(room, 999001);
  assert.equal(room.seed, 999001);
  assert.equal(room.game.turns, 0);
  assert.equal(room.game.board.filter(Boolean).length, 0);
  assert.equal(room.seats.x, "a");
  assert.equal(room.seats.o, "b");
});

test("a snapshot is plain JSON, so it can cross the wire", () => {
  const room = roomOf();
  join(room, "a");
  join(room, "b");
  start(room);
  applyMove(room, "a", 0);
  const snap = snapshot(room, "o");
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  assert.equal(snap.status.full, true);
  assert.equal(snap.game.tape.length > 0, true);
});

test("a room code is four letters and a seed is a six digit number", () => {
  const room = newRoom({ rand: seedRand(1) });
  assert.match(room.code, /^[A-Z0-9]{4}$/);
  assert.equal(Number.isInteger(room.seed) && room.seed >= 100000, true);
  const another = newRoom({ rand: seedRand(1) });
  assert.equal(createGame({}).board.length, 9);
  leave(room, "nobody");
  assert.equal(room.seats.x, null);
});
