// The six mutators: a stable draw from the seed, one rule each, one blocked
// power drawn from the same seed.
import test from "node:test";
import assert from "node:assert/strict";
import {
  MUTATORS,
  MUTATOR_IDS,
  blockedPowerForSeed,
  isMutatorId,
  mutatorById,
  mutatorForSeed,
  seedHash,
} from "../src/mutators.js";
import { POWER_ORDER } from "../src/powers/catalog.js";

test("six mutators, unique ids, a Vietnamese name and a one-line rule each", () => {
  assert.equal(MUTATORS.length, 6);
  assert.equal(new Set(MUTATOR_IDS).size, 6);
  for (const mutator of MUTATORS) {
    assert.equal(mutator.name.length > 0, true);
    assert.equal(mutator.name, mutator.name.toUpperCase(), `${mutator.id} name is uppercase`);
    assert.equal(mutator.rule.length > 0, true);
    assert.equal(typeof mutator.apply, "object");
    assert.equal(mutator.rule.includes(mutator.name) || mutator.rule.length > 10, true);
  }
  const changed = new Set(MUTATORS.map((mutator) => mutator.changed));
  assert.deepEqual([...changed].sort(), ["chance", "meter", "paper", "power"]);
});

test("the same seed always draws the same mutator, and every draw is a real one", () => {
  for (const seed of [0, 1, 42, 424242, 20261202, -7]) {
    const first = mutatorForSeed(seed);
    const second = mutatorForSeed(seed);
    assert.equal(first, second);
    assert.equal(isMutatorId(first), true, `${seed} drew a real mutator`);
  }
});

test("different seeds reach more than one mutator", () => {
  const drawn = new Set();
  for (let seed = 1; seed <= 40; seed += 1) drawn.add(mutatorForSeed(seed));
  assert.equal(drawn.size >= 3, true, `40 seeds drew ${[...drawn].join(", ")}`);
});

test("a nonsense id is no mutator, never a crash", () => {
  assert.equal(mutatorById("nope"), null);
  assert.equal(mutatorById(null), null);
  assert.equal(isMutatorId(42), false);
  assert.equal(mutatorById("lucky").name, "MAY");
});

test("the blocked power is drawn from the seed and is a real power", () => {
  const a = blockedPowerForSeed(123, "blocked-power");
  const b = blockedPowerForSeed(123, "blocked-power");
  assert.equal(a, b);
  assert.equal(POWER_ORDER.includes(a), true);
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed += 1) seen.add(blockedPowerForSeed(seed, "blocked-power"));
  assert.equal(seen.size >= 2, true, "the block is not always the same power");
});

test("the hash is a finite unsigned integer for any seed", () => {
  for (const seed of [0, 1, -1, 2 ** 31, "x", null, undefined]) {
    const hash = seedHash(seed);
    assert.equal(Number.isInteger(hash), true);
    assert.equal(hash >= 0, true);
  }
});
