// The modules the base refactor pulled out of src/ui.js: storage, settings, the
// daily streak and the sound. Each one is tested without a browser.
import test from "node:test";
import assert from "node:assert/strict";
import { memoryStore, readJson, writeJson, KEYS } from "../src/store.js";
import { DEFAULTS, normalize, loadSettings, saveSettings, serverFromSearch, socketUrl } from "../src/settings.js";
import { emptyDaily, readDaily, streakIfPlayed, recordDaily, dayOutcome } from "../src/daily.js";
import { createAudio } from "../src/audio.js";

test("the store reads and writes JSON, and a broken value falls back", () => {
  const store = memoryStore();
  assert.deepEqual(readJson(store, KEYS.tally, { win: 0 }), { win: 0 });
  writeJson(store, KEYS.tally, { win: 3, loss: 1, draw: 2 });
  assert.deepEqual(readJson(store, KEYS.tally, {}), { win: 3, loss: 1, draw: 2 });
  store.setItem(KEYS.settings, "{not json");
  assert.deepEqual(readJson(store, KEYS.settings, { fallback: true }), { fallback: true });
  store.setItem(KEYS.daily, "42");
  assert.deepEqual(readJson(store, KEYS.daily, { fallback: true }), { fallback: true });
});

test("settings keep the old saved shape and fall back on nonsense", () => {
  assert.deepEqual(normalize(undefined), { ...DEFAULTS, server: "", name: "", announce: true });
  const v1 = normalize({ mode: "two", level: "hard" });
  assert.equal(v1.mode, "two");
  assert.equal(v1.level, "hard");
  assert.equal(v1.theme, "night");
  assert.equal(v1.sound, false);
  const bad = normalize({ mode: "robot", level: "impossible", theme: "sun", sound: "yes", classic: 1 });
  assert.equal(bad.mode, "machine");
  assert.equal(bad.level, "normal");
  assert.equal(bad.theme, "night");
  assert.equal(bad.sound, false);
  assert.equal(bad.classic, false);
  const online = normalize({ mode: "online", server: "  wss://x.test/ws  ", name: "a-very-long-name-here" });
  assert.equal(online.mode, "online");
  assert.equal(online.server, "wss://x.test/ws");
  assert.equal(online.name.length, 14);
  const store = memoryStore();
  saveSettings(store, { ...online, level: "easy" });
  assert.equal(loadSettings(store).level, "easy");
  assert.equal(loadSettings(store).server, "wss://x.test/ws");
});

test("a server in the query is accepted once, and a same origin socket is derived", () => {
  assert.equal(serverFromSearch("?server=wss%3A%2F%2Fa.test%2Fws"), "wss://a.test/ws");
  assert.equal(serverFromSearch("?server=https%3A%2F%2Fa.test"), null);
  assert.equal(serverFromSearch("?room=ABCD"), null);
  assert.equal(serverFromSearch(""), null);
  assert.equal(socketUrl({ server: "" }, { protocol: "https:", host: "x.test" }), "wss://x.test/ws");
  assert.equal(socketUrl({ server: "" }, { protocol: "http:", host: "127.0.0.1:61960" }), "ws://127.0.0.1:61960/ws");
  assert.equal(socketUrl({ server: "wss://p.test/ws" }, { protocol: "https:", host: "x.test" }), "wss://p.test/ws");
});

test("the streak counts consecutive days, once per day", () => {
  const day = 20261201;
  assert.deepEqual(emptyDaily(), { lastDay: 0, streak: 0, days: {} });
  const first = recordDaily({}, day, "win");
  assert.equal(first.changed, true);
  assert.equal(first.daily.streak, 1);
  assert.equal(streakIfPlayed(first.daily, day), 1);
  assert.equal(streakIfPlayed(first.daily, day + 1), 2);
  assert.equal(streakIfPlayed(first.daily, day + 2), 1);
  const again = recordDaily(first.daily, day, "loss");
  assert.equal(again.changed, false);
  assert.equal(again.daily.days[day], "win");
  const next = recordDaily(first.daily, day + 1, "draw");
  assert.equal(next.daily.streak, 2);
  assert.equal(next.daily.days[day + 1], "draw");
  assert.equal(readDaily({ lastDay: "x", streak: null, days: [] }).streak, 0);
  assert.equal(dayOutcome(0, 1, 2), "draw");
  assert.equal(dayOutcome(1, 1, 2), "win");
  assert.equal(dayOutcome(2, 1, 2), "loss");
});

function fakeCtx() {
  const calls = [];
  class FakeAudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 0;
      this.destination = {};
      calls.push("ctx");
    }
    createOscillator() {
      return {
        type: "square",
        frequency: { value: 0 },
        connect: () => ({ connect: (dest) => dest }),
        start: () => calls.push("start"),
        stop: () => calls.push("stop"),
      };
    }
    createGain() {
      const param = () => ({ setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} });
      return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (next) => ({ connect: () => ({}) }) };
    }
    close() {
      this.state = "closed";
    }
    resume() {}
  }
  return { FakeAudioContext, calls };
}

test("sound is silent until switched on, and a cue is one short tone", () => {
  const { FakeAudioContext, calls } = fakeCtx();
  let enabled = false;
  const audio = createAudio(() => enabled, FakeAudioContext);
  assert.equal(audio.cue("key"), null);
  assert.equal(calls.length, 0);
  enabled = true;
  audio.cue("key");
  assert.equal(calls.includes("start"), true);
  assert.equal(calls.includes("ctx"), true);
  enabled = false;
  audio.close();
  assert.equal(audio.context, null);
});
