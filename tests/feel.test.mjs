// V9 feel helpers: the win segment on both boards, the meter pips, the ghost.
import test from "node:test";
import assert from "node:assert/strict";
import { GHOST, ghostMark, pipState, winSegment } from "../src/feel.js";

test("a row draws between the first and last cell centres on the 3x3", () => {
  const segment = winSegment([0, 1, 2], 3);
  assert.equal(segment.x1, 0.5);
  assert.equal(segment.y1, 0.5);
  assert.equal(segment.x2, 2.5);
  assert.equal(segment.y2, 0.5);
  assert.equal(segment.length, 2);
});

test("a column draws down the board", () => {
  const segment = winSegment([1, 4, 7], 3);
  assert.equal(segment.x1, 1.5);
  assert.equal(segment.y1, 0.5);
  assert.equal(segment.x2, 1.5);
  assert.equal(segment.y2, 2.5);
});

test("both diagonals draw corner to corner", () => {
  const down = winSegment([0, 4, 8], 3);
  assert.deepEqual([down.x1, down.y1, down.x2, down.y2], [0.5, 0.5, 2.5, 2.5]);
  const up = winSegment([2, 4, 6], 3);
  assert.deepEqual([up.x1, up.y1, up.x2, up.y2], [2.5, 0.5, 0.5, 2.5]);
});

test("a four-line on the 10x10 maps into cell units", () => {
  const segment = winSegment([44, 45, 46, 47], 10);
  assert.deepEqual([segment.x1, segment.y1, segment.x2, segment.y2], [4.5, 4.5, 7.5, 4.5]);
  assert.equal(segment.length, 3);
});

test("a segment is drawn from any two ends of a line, not only the first two", () => {
  const segment = winSegment([1, 5, 9, 13], 10);
  assert.deepEqual([segment.y1, segment.y2], [0.5, 1.5]);
});

test("nonsense lines have no segment", () => {
  assert.equal(winSegment(null, 3), null);
  assert.equal(winSegment([1], 3), null);
  assert.equal(winSegment([0, 1, 2], 0), null);
});

test("pips clamp the meter to the threshold a mutator may change", () => {
  assert.equal(pipState({ 1: 2, 2: 0 }, 1, 3).count, 2);
  assert.equal(pipState({ 1: 5, 2: 0 }, 1, 3).count, 3);
  assert.equal(pipState({ 1: 1, 2: 0 }, 1, 2).count, 1);
  assert.equal(pipState({ 1: 1, 2: 0 }, 1, 2).total, 2);
  assert.equal(pipState({ 1: 4, 2: 0 }, 1, 2).count, 2);
  assert.equal(pipState({ 1: 1, 2: 0 }, 1, 2).label, "điện 1 trên 2");
});

test("a meter with no value still draws a full row of empty pips", () => {
  const state = pipState(undefined, 2, 3);
  assert.equal(state.count, 0);
  assert.equal(state.total, 3);
  assert.deepEqual(state.filled, [false, false, false]);
});

test("the ghost is the side to move and nothing at the end", () => {
  assert.equal(GHOST[1], "X");
  assert.equal(GHOST[2], "O");
  assert.equal(ghostMark(1), "X");
  assert.equal(ghostMark(2), "O");
  assert.equal(ghostMark(1, true), "");
  assert.equal(ghostMark(9), "");
});
