// The six champions: names, one passive each, and the fallback that keeps a
// seat playable when a pick is nonsense.
import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAMPIONS,
  CHAMPION_IDS,
  DEFAULT_CHAMPION,
  championById,
  isChampionId,
  normalizeChampion,
  passiveOf,
} from "../src/champions.js";
import { X, O } from "../src/score.js";

test("six champions, unique ids, Vietnamese names and one passive each", () => {
  assert.equal(CHAMPIONS.length, 6);
  assert.equal(new Set(CHAMPION_IDS).size, 6);
  for (const champion of CHAMPIONS) {
    assert.equal(champion.name.length > 0, true, `${champion.id} has a name`);
    assert.equal(champion.name, champion.name.toUpperCase(), `${champion.id} is uppercase like the machine`);
    assert.equal(champion.rule.length > 0, true, `${champion.id} has a rule`);
    assert.equal(typeof champion.passive, "string");
    assert.equal(champion.trigger.length > 0, true);
  }
  const passives = new Set(CHAMPIONS.map((champion) => champion.passive));
  assert.equal(passives.size, 6, "every champion has its own passive");
});

test("the default champion exists and is the printer", () => {
  assert.equal(DEFAULT_CHAMPION, "printer");
  assert.equal(isChampionId(DEFAULT_CHAMPION), true);
});

test("a nonsense pick falls back to the default and never throws", () => {
  assert.equal(normalizeChampion("nope"), DEFAULT_CHAMPION);
  assert.equal(normalizeChampion(null), DEFAULT_CHAMPION);
  assert.equal(normalizeChampion(42), DEFAULT_CHAMPION);
  assert.equal(normalizeChampion("shield"), "shield");
});

test("championById throws on nonsense and returns the real champion otherwise", () => {
  assert.throws(() => championById("nope"), /unknown champion/);
  assert.equal(championById("tailor").name, "THỢ MAY");
});

test("the passive of a side is read from that side's pick", () => {
  assert.equal(passiveOf(null, X), null, "no champions passed means no passives");
  assert.equal(passiveOf({ x: "shield", o: "deaf" }, X), "shield");
  assert.equal(passiveOf({ x: "shield", o: "deaf" }, O), "deaf");
  assert.equal(passiveOf({ x: "nonsense", o: "deaf" }, X), "firstRollHit");
});

test("the six passives are the ones the rules implement", () => {
  const expected = ["firstRollHit", "meterStart", "shield", "deaf", "seer", "chance"];
  assert.deepEqual([...CHAMPIONS.map((champion) => champion.passive)].sort(), expected.sort());
});
