// Picks in a room: a seat owns a champion, both seats see both, the pick locks
// when the match starts, and a rematch keeps it.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, start, pick, snapshot, rematch, vote, applyMove, leave } from "../server/room.mjs";
import { DEFAULT_CHAMPION, CHAMPION_IDS } from "../src/champions.js";

function room() {
  return createRoom({ code: "CHMP", seed: 123456 });
}

test("a fresh room starts both seats on the default champion", () => {
  const r = room();
  assert.deepEqual(r.picks, { x: DEFAULT_CHAMPION, o: DEFAULT_CHAMPION });
});

test("each seat picks its own champion and both see both picks", () => {
  const r = room();
  join(r, "a");
  join(r, "b");
  const xPick = pick(r, "a", "shield");
  const oPick = pick(r, "b", "tailor");
  assert.equal(xPick.ok, true);
  assert.equal(oPick.ok, true);
  assert.equal(r.picks.x, "shield");
  assert.equal(r.picks.o, "tailor");
  const snap = snapshot(r, "o");
  assert.deepEqual(snap.picks, { x: "shield", o: "tailor" });
  start(r);
  const started = snapshot(r, "o");
  assert.deepEqual(started.game.champions, { x: "shield", o: "tailor" });
});

test("a nonsense pick falls back to the default instead of breaking the room", () => {
  const r = room();
  join(r, "a");
  const result = pick(r, "a", "not-a-champion");
  assert.equal(result.ok, true);
  assert.equal(r.picks.x, DEFAULT_CHAMPION);
});

test("a pick locks when the match starts", () => {
  const r = room();
  join(r, "a");
  join(r, "b");
  pick(r, "a", "battery");
  start(r);
  const refused = pick(r, "b", "seer");
  assert.equal(refused.ok, false);
  assert.equal(refused.error, "started");
  assert.equal(r.game.champions.x, "battery");
  assert.equal(r.game.champions.o, DEFAULT_CHAMPION);
});

test("a rematch keeps the two picks", () => {
  const r = room();
  join(r, "a");
  join(r, "b");
  pick(r, "a", "deaf");
  pick(r, "b", "shield");
  start(r);
  rematch(r, 999);
  assert.deepEqual(r.picks, { x: "deaf", o: "shield" });
  assert.deepEqual(r.game.champions, { x: "deaf", o: "shield" });
});

test("a vote restart also keeps the picks", () => {
  const r = room();
  join(r, "a");
  join(r, "b");
  pick(r, "a", "seer");
  pick(r, "b", "tailor");
  start(r);
  r.game = { ...r.game, over: true, winner: 0 };
  vote(r, "a");
  const restarted = vote(r, "b");
  assert.equal(restarted.restarted, true);
  assert.deepEqual(r.game.champions, { x: "seer", o: "tailor" });
});

test("a spectator connection cannot pick", () => {
  const r = room();
  const result = pick(r, "nobody", "shield");
  assert.equal(result.ok, false);
  assert.equal(result.error, "not-a-player");
});

test("a dropped seat keeps its pick when it comes back", () => {
  const r = room();
  join(r, "a", "tok-a");
  join(r, "b", "tok-b");
  pick(r, "a", "tailor");
  leave(r, "a");
  const back = join(r, "a2", "tok-a");
  assert.equal(back.ok, true, "the token gets the seat back");
  assert.equal(r.picks.x, "tailor", "the pick survived the drop");
});

test("every catalog id is a legal pick on either seat", () => {
  const r = room();
  join(r, "a");
  join(r, "b");
  for (const id of CHAMPION_IDS) {
    assert.equal(pick(r, "a", id).ok, true);
    assert.equal(pick(r, "b", id).ok, true);
  }
});

test("a snapshot stays plain JSON with picks on it", () => {
  const r = room();
  join(r, "a");
  join(r, "b");
  pick(r, "a", "shield");
  start(r);
  applyMove(r, "a", 4);
  const snap = snapshot(r, "x");
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
});
