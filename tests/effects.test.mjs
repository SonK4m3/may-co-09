// The two beats around a turn: where the player pressed, and where the power
// acted. Pure data, so the plan can be tested without a screen.
import test from "node:test";
import assert from "node:assert/strict";
import { planPlacement, planResolution, effectClass, planDuration, PRESS_MS } from "../src/effects.js";

test("a placement plans one press on the chosen cell", () => {
  const plan = planPlacement(4);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].index, 4);
  assert.equal(plan[0].kind, "press");
  assert.equal(plan[0].ms, PRESS_MS);
  assert.equal(planDuration(plan), PRESS_MS);
});

test("an invalid placement plans nothing", () => {
  assert.deepEqual(planPlacement(-1), []);
  assert.deepEqual(planPlacement(1.5), []);
  assert.deepEqual(planPlacement("4"), []);
});

test("reduced motion keeps the state change and drops the time", () => {
  const place = planPlacement(0, { reducedMotion: true });
  const acted = planResolution([{ index: 3, action: "clear" }], { reducedMotion: true });
  assert.equal(place[0].ms, 0);
  assert.equal(acted[0].ms, 0);
  assert.equal(planDuration(acted), 0);
});

test("a power acts on every cell it touched, staggered in order", () => {
  const plan = planResolution([
    { index: 1, action: "add" },
    { index: 7, action: "clear" },
  ]);
  assert.equal(plan.length, 2);
  assert.equal(plan[0].index, 1);
  assert.equal(plan[1].index, 7);
  assert.equal(plan[0].delay > 0, true);
  assert.equal(plan[1].delay > plan[0].delay, true);
});

test("a plan that touches no cell is empty", () => {
  assert.deepEqual(planResolution([]), []);
  assert.deepEqual(planResolution(null), []);
  assert.deepEqual(planResolution([{ index: "x" }]), []);
});

test("the effect class names are stable and sanitised", () => {
  assert.equal(effectClass("press"), "is-pressed");
  assert.equal(effectClass("acted", "clear"), "is-acted is-acted--clear");
  assert.equal(effectClass("acted", "bad action!"), "is-acted is-acted--add");
  assert.equal(effectClass("acted"), "is-acted is-acted--add");
});

test("the plan duration covers the last beat", () => {
  const plan = planResolution([
    { index: 0, action: "clear" },
    { index: 1, action: "clear" },
    { index: 2, action: "clear" },
  ]);
  const last = plan[plan.length - 1];
  assert.equal(planDuration(plan), last.delay + last.ms);
});
