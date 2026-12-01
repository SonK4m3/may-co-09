// The local player profile: the one saved shape the panel reads, and the pure
// functions that keep it valid. No browser is involved: the store is a
// memoryStore() from src/store.js, exactly like the other persisted modules.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryStore, readJson, writeJson } from "../src/store.js";
import {
  PROFILE_KEY,
  BOARD_IDS,
  FACES,
  DEFAULT_NAME,
  statBlock,
  defaultProfile,
  normalizeProfile,
  loadProfile,
  saveProfile,
  recordMatch,
  renameProfile,
  setFace,
  resetProfile,
} from "../src/profile.js";

test("the default profile is one small, readable shape", () => {
  assert.equal(PROFILE_KEY, "mayco09.profile");
  assert.equal(DEFAULT_NAME, "BẠN");
  assert.equal(FACES.length, 6);
  assert.deepEqual(FACES.map((face) => face.id), ["led", "dial", "tape", "gear", "bulb", "antenna"]);
  assert.equal(new Set(FACES.map((face) => face.id)).size, FACES.length);
  for (const face of FACES) {
    assert.equal(typeof face.label, "string");
    assert.ok(face.label.length > 0);
    assert.equal(face.label, face.label.toUpperCase());
    assert.match(face.label, /[\u00C0-\u024F\u1E00-\u1EFF]/u);
  }
  assert.deepEqual(statBlock(), { matches: 0, wins: 0, losses: 0, draws: 0, powers: {} });
  assert.deepEqual(defaultProfile(), {
    name: "BẠN",
    face: 0,
    createdAt: 0,
    stats: { "3x3": statBlock(), "10x10": statBlock() },
  });
  assert.deepEqual(Object.keys(defaultProfile().stats), BOARD_IDS);
});

test("an empty store loads the default profile", () => {
  const store = memoryStore();
  assert.deepEqual(loadProfile(store), defaultProfile());
  assert.notEqual(loadProfile(store), loadProfile(store));
});

test("a saved value that is not a profile loads the default", () => {
  const store = memoryStore();
  for (const raw of ["{not json", "42", "null", '"text"', "[1,2,3]"]) {
    store.setItem(PROFILE_KEY, raw);
    assert.deepEqual(loadProfile(store), defaultProfile());
  }
});

test("normalizeProfile repairs broken data instead of throwing", () => {
  const broken = {
    name: "x".repeat(100),
    face: 99,
    createdAt: "some day",
    stats: {
      // Powers come back from JSON, so "__proto__" here is an own key to drop.
      "3x3": {
        matches: "five",
        wins: 2.5,
        losses: -3,
        draws: 1,
        powers: JSON.parse('{"bomb":2,"steal":0,"ghost":-1,"half":1.5,"__proto__":4}'),
      },
      "10x10": "not a block",
      "4x4": { matches: 9 },
    },
  };
  const profile = normalizeProfile(broken);
  assert.equal(profile.name.length, 14);
  assert.equal(profile.face, 5);
  assert.equal(profile.createdAt, 0);
  assert.deepEqual(Object.keys(profile.stats), BOARD_IDS);
  assert.deepEqual(profile.stats["3x3"], {
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 1,
    powers: { bomb: 2 },
  });
  assert.deepEqual(profile.stats["10x10"], statBlock());
});

test("normalizeProfile trims the name, clamps the face and is idempotent", () => {
  const profile = normalizeProfile({ name: "   LAN   ", face: -4 });
  assert.equal(profile.name, "LAN");
  assert.equal(profile.face, 0);
  assert.equal(normalizeProfile({ face: 3.7 }).face, 3);
  const once = normalizeProfile({ name: "ỐC", face: 2, stats: { "10x10": { matches: 2, powers: { bomb: 1 } } } });
  assert.deepEqual(normalizeProfile(once), once);
  for (const nothing of [null, undefined, "nope", 7, [], () => {}]) {
    assert.deepEqual(normalizeProfile(nothing), defaultProfile());
  }
});

test("recordMatch adds one 3x3 win without mutating the profile", () => {
  const before = defaultProfile();
  const after = recordMatch(before, "3x3", "win", ["bomb", "peek"]);
  assert.notEqual(after, before);
  assert.notEqual(after.stats, before.stats);
  assert.equal(after.stats["3x3"].matches, 1);
  assert.equal(after.stats["3x3"].wins, 1);
  assert.equal(after.stats["3x3"].losses, 0);
  assert.equal(after.stats["3x3"].draws, 0);
  assert.deepEqual(after.stats["3x3"].powers, { bomb: 1, peek: 1 });
  assert.deepEqual(after.stats["10x10"], statBlock());
  assert.equal(after.name, before.name);
  assert.deepEqual(before, defaultProfile());
});

test("recordMatch counts a 10x10 loss and a draw on it", () => {
  const lost = recordMatch(defaultProfile(), "10x10", "loss");
  assert.deepEqual(lost.stats["10x10"], {
    matches: 1,
    wins: 0,
    losses: 1,
    draws: 0,
    powers: {},
  });
  const drawn = recordMatch(lost, "10x10", "draw", ["blast"]);
  assert.equal(drawn.stats["10x10"].matches, 2);
  assert.equal(drawn.stats["10x10"].draws, 1);
  assert.deepEqual(drawn.stats["10x10"].powers, { blast: 1 });
  assert.equal(drawn.stats["3x3"].matches, 0);
});

test("power counts accumulate, a duplicate counts twice, junk ids are skipped", () => {
  const first = recordMatch(defaultProfile(), "3x3", "win", ["bomb", "bomb"]);
  assert.deepEqual(first.stats["3x3"].powers, { bomb: 2 });
  const second = recordMatch(first, "3x3", "draw", ["bomb", "peek"]);
  assert.deepEqual(second.stats["3x3"].powers, { bomb: 3, peek: 1 });
  assert.deepEqual(first.stats["3x3"].powers, { bomb: 2 });
  // The printer's own tape entries are accepted, junk entries are not.
  const third = recordMatch(second, "3x3", "win", [{ power: "steal" }, null, 42, "", { power: 7 }]);
  assert.deepEqual(third.stats["3x3"].powers, { bomb: 3, peek: 1, steal: 1 });
});

test("an unknown board or outcome is a no-op that changes nothing", () => {
  const base = recordMatch(defaultProfile(), "3x3", "win", ["bomb"]);
  const unknownBoard = recordMatch(base, "5x5", "win", ["bomb"]);
  assert.deepEqual(unknownBoard, base);
  assert.notEqual(unknownBoard, base);
  const unknownOutcome = recordMatch(base, "3x3", "tie", ["bomb"]);
  assert.deepEqual(unknownOutcome, base);
  const snapshot = JSON.stringify(base);
  recordMatch(base, "nope", "nope", ["bomb"]);
  assert.equal(JSON.stringify(base), snapshot);
});

test("resetProfile clears stats and keeps the name, face and createdAt", () => {
  const played = normalizeProfile({
    name: "LAN",
    face: 3,
    createdAt: 123,
    stats: {
      "3x3": { matches: 4, wins: 2, losses: 1, draws: 1, powers: { bomb: 4 } },
      "10x10": { matches: 2, wins: 1, losses: 1 },
    },
  });
  const fresh = resetProfile(played);
  assert.deepEqual(fresh.stats, defaultProfile().stats);
  assert.equal(fresh.name, "LAN");
  assert.equal(fresh.face, 3);
  assert.equal(fresh.createdAt, 123);
  assert.notEqual(fresh, played);
  assert.equal(played.stats["3x3"].matches, 4);
});

test("save then load round-trips through memoryStore, and saves are repaired", () => {
  const store = memoryStore();
  const profile = recordMatch(defaultProfile(), "10x10", "win", ["blast"]);
  assert.equal(saveProfile(store, profile), true);
  assert.deepEqual(loadProfile(store), profile);
  assert.equal(JSON.parse(store.getItem(PROFILE_KEY)).stats["10x10"].matches, 1);
  saveProfile(store, { name: "  MÁY  ", face: 99, stats: { "3x3": { matches: "x" }, "4x4": {} } });
  const repaired = loadProfile(store);
  assert.equal(repaired.name, "MÁY");
  assert.equal(repaired.face, 5);
  assert.deepEqual(Object.keys(repaired.stats), BOARD_IDS);
  assert.deepEqual(repaired.stats["3x3"], statBlock());
  store.setItem(PROFILE_KEY, "{not json");
  assert.deepEqual(loadProfile(store), defaultProfile());
});

test("the { read, write } adapter src/ui.js builds also round-trips", () => {
  const raw = memoryStore();
  const adapter = {
    read: (key, fallback) => readJson(raw, key, fallback),
    write: (key, value) => writeJson(raw, key, value),
  };
  const profile = recordMatch(defaultProfile(), "3x3", "draw", ["peek"]);
  assert.equal(saveProfile(adapter, profile), true);
  assert.deepEqual(loadProfile(adapter), profile);
  assert.deepEqual(loadProfile(memoryStore()), defaultProfile());
  assert.equal(saveProfile(undefined, profile), false);
});

test("renameProfile trims, caps at 14 characters and keeps Vietnamese", () => {
  const profile = recordMatch(normalizeProfile({ name: "LAN", face: 2 }), "3x3", "win", ["bomb"]);
  const named = renameProfile(profile, "  THẢO  ");
  assert.equal(named.name, "THẢO");
  assert.equal(named.face, 2);
  assert.deepEqual(named.stats, profile.stats);
  assert.equal(profile.name, "LAN");
  assert.equal(renameProfile(profile, "x".repeat(100)).name.length, 14);
  assert.equal(renameProfile(profile, "   ").name, DEFAULT_NAME);
  assert.equal(renameProfile(profile, 42).name, "LAN");
  assert.equal(renameProfile(profile, "ỐC ỐC").name, "ỐC ỐC");
});

test("setFace clamps to the wheel and leaves the record alone", () => {
  const profile = normalizeProfile({ name: "LAN", face: 1, stats: { "3x3": { matches: 2 } } });
  assert.equal(setFace(profile, 3).face, 3);
  assert.equal(setFace(profile, 99).face, 5);
  assert.equal(setFace(profile, -4).face, 0);
  assert.equal(setFace(profile, 2.9).face, 2);
  assert.equal(setFace(profile, "4").face, 4);
  assert.equal(setFace(profile, "abc").face, 1);
  assert.deepEqual(setFace(profile, 3).stats, profile.stats);
  assert.equal(profile.face, 1);
  assert.notEqual(setFace(profile, 3), profile);
});
