import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, start, applyMove, vote, leave, snapshot, seatOfToken } from "../server/room.mjs";
import { legalMoves } from "../src/rules.js";
import { X } from "../src/score.js";

function roomWithTwo(seed = 909090) {
  const room = createRoom({ code: "TOKN", seed });
  const host = join(room, "c1", "", () => "tok-a");
  const guest = join(room, "c2", "", () => "tok-b");
  return { room, host, guest };
}

test("a token claims the same seat again after a drop", () => {
  const { room, host } = roomWithTwo();
  assert.equal(host.seat, "x");
  leave(room, "c1");
  assert.equal(room.seats.x, null);
  const back = join(room, "c9", "tok-a");
  assert.equal(back.seat, "x");
  assert.equal(seatOfToken(room, "tok-a"), "x");
  assert.equal(room.events.some((line) => line.type === "returned"), true);
});

test("a stranger with no token takes a free seat, and a third is refused", () => {
  const { room } = roomWithTwo();
  leave(room, "c2");
  const stranger = join(room, "c3", "tok-unknown");
  assert.equal(stranger.ok, true);
  assert.equal(stranger.seat, "o");
  const third = join(room, "c4", "");
  assert.equal(third.ok, false);
  assert.equal(third.error, "room-full");
});

test("the room records joins, leaves and starts as numbered events", () => {
  const { room } = roomWithTwo();
  start(room);
  const types = room.events.map((line) => line.type);
  assert.deepEqual(types, ["joined", "joined", "started"]);
  assert.deepEqual(room.events.map((line) => line.seq), [1, 2, 3]);
  assert.equal(snapshot(room, "x").events.length, 3);
});

test("a drop freezes the board and changes no cell", () => {
  const { room } = roomWithTwo(121212);
  start(room);
  applyMove(room, "c1", 4);
  const before = snapshot(room, "x").game.board.slice();
  leave(room, "c2");
  const after = snapshot(room, "x").game.board.slice();
  assert.deepEqual(before, after);
  assert.equal(snapshot(room, "x").status.phase, "dropped");
});

test("playing again needs both votes and then restarts with a new seed", () => {
  const { room } = roomWithTwo(565656);
  start(room);
  let guard = 0;
  while (!room.game.over && guard < 20) {
    const seat = room.game.turn === X ? "c1" : "c2";
    const cells = legalMoves(room.game);
    applyMove(room, seat, cells[0]);
    guard += 1;
  }
  assert.equal(room.game.over, true);
  const seedBefore = room.seed;
  assert.equal(vote(room, "c1").restarted, false);
  assert.equal(room.game.over, true, "one vote does not restart");
  assert.equal(vote(room, "c2").restarted, true);
  assert.notEqual(room.seed, seedBefore);
  assert.equal(room.game.over, false);
  assert.equal(room.game.turns, 0);
  assert.equal(room.events.some((line) => line.type === "restarted"), true);
});

test("THOÁT forgets the token, so the seat is really free for someone else", () => {
  const { room } = roomWithTwo();
  leave(room, "c1", true);
  assert.equal(room.tokens.x, "");
  const next = join(room, "c5", "");
  assert.equal(next.seat, "x");
});

test("a vote before the match ends is refused", () => {
  const { room } = roomWithTwo();
  start(room);
  assert.equal(vote(room, "c1").ok, false);
  assert.equal(vote(room, "c1").error, "not-over");
});
