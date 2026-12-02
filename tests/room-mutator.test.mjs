// One room, one mutator: both seats draw it from the room seed, see it before
// the start, and keep it through a rejoin.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, pick, start, snapshot, rematch, leave } from "../server/room.mjs";
import { mutatorForSeed } from "../src/mutators.js";
import { availablePowers } from "../src/powers.js";

function roomWith(seed) {
  return createRoom({ code: "MUTA", seed });
}

test("a room draws its mutator from the room seed before anyone joins", () => {
  const room = roomWith(4);
  assert.equal(room.game.mutator.id, mutatorForSeed(4));
  assert.equal(room.game.mutator.id, "short-paper");
  assert.equal(room.game.paperLimit, 9);
  const snap = snapshot(room, null);
  assert.equal(snap.game.mutator.id, "short-paper");
  assert.equal(snap.game.paperLimit, 9);
});

test("both seats see the same mutator before and after the start", () => {
  const room = roomWith(4);
  join(room, "a");
  join(room, "b");
  pick(room, "a", "shield");
  pick(room, "b", "tailor");
  const before = snapshot(room, "o");
  assert.equal(before.game.mutator.id, "short-paper");
  start(room);
  const afterX = snapshot(room, "x");
  const afterO = snapshot(room, "o");
  assert.equal(afterX.game.mutator.id, afterO.game.mutator.id);
  assert.equal(afterX.game.paperLimit, afterO.game.paperLimit);
  assert.equal(afterX.game.mutator.name, "GIẤY NGẮN");
});

test("a rematch with a new seed draws a new mutator", () => {
  const room = roomWith(4);
  join(room, "a");
  join(room, "b");
  start(room);
  rematch(room, 10);
  assert.equal(room.game.mutator.id, mutatorForSeed(10));
  assert.equal(room.game.mutator.id, "lucky");
  assert.equal(room.game.powerChance, 0.75);
});

test("a blocked-power room carries one blocked id on the snapshot", () => {
  const room = roomWith(9);
  join(room, "a");
  join(room, "b");
  start(room);
  const snap = snapshot(room, "x");
  assert.equal(snap.game.blockedPowers.length, 1);
  const blocked = snap.game.blockedPowers[0];
  assert.equal(availablePowers(room.game).includes(blocked), false);
});

test("a dropped seat keeps the same mutator when it comes back", () => {
  const room = roomWith(4);
  join(room, "a", "tok-a");
  join(room, "b", "tok-b");
  start(room);
  const before = room.game.mutator.id;
  leave(room, "a");
  join(room, "a2", "tok-a");
  assert.equal(room.game.mutator.id, before);
});

test("the snapshot stays plain JSON with the mutator fields", () => {
  const room = roomWith(9);
  join(room, "a");
  join(room, "b");
  start(room);
  const snap = snapshot(room, "x");
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
});
