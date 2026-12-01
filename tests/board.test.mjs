// The board numbers: two board sizes, their winning lines and the paper limit.
// The 10x10 line set is checked against an independent brute-force walk of the
// grid, so no line count in this file is guessed.
import test from "node:test";
import assert from "node:assert/strict";
import {
  BOARDS,
  DEFAULT_BOARD,
  boardOf,
  isBoardId,
  cellCount,
  lineLength,
  paperTurns,
  allLines,
  linesThrough,
  rowCol,
} from "../src/board.js";

const small = boardOf("3x3");
const large = boardOf("10x10");

function lineKey(line) {
  return [...line].sort((a, b) => a - b).join(",");
}

// Independent enumeration: from every cell, walk all eight directions and keep
// the runs of `win` cells that stay on the board. A run and its reverse are
// normalised to the same key, so every physical line is counted once. This
// shares no code with the module, so a wrong direction, window or bound in the
// module shows up as a mismatch.
function bruteLines(size, win) {
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
    [0, -1],
    [-1, 0],
    [-1, -1],
    [-1, 1],
  ];
  const lines = new Map();
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      for (const [rowStep, colStep] of directions) {
        const cells = [];
        let r = row;
        let c = col;
        for (let step = 0; step < win; step += 1) {
          if (r < 0 || r >= size || c < 0 || c >= size) {
            cells.length = 0;
            break;
          }
          cells.push(r * size + c);
          r += rowStep;
          c += colStep;
        }
        if (cells.length !== win) continue;
        const key = lineKey(cells);
        if (!lines.has(key)) lines.set(key, cells);
      }
    }
  }
  return [...lines.values()];
}

test("each board carries its id, size, win length and paper limit", () => {
  assert.deepEqual({ ...BOARDS.small }, { id: "3x3", size: 3, win: 3, paperTurns: 12 });
  assert.deepEqual({ ...BOARDS.large }, { id: "10x10", size: 10, win: 4, paperTurns: 40 });
  assert.equal(Object.isFrozen(BOARDS.small), true);
  assert.equal(Object.isFrozen(BOARDS.large), true);
});

test("the default board names a real board", () => {
  assert.equal(DEFAULT_BOARD, "3x3");
  assert.equal(isBoardId(DEFAULT_BOARD), true);
  assert.equal(boardOf(DEFAULT_BOARD), BOARDS.small);
});

test("boardOf returns the canonical object and throws on nonsense", () => {
  assert.equal(boardOf("3x3"), BOARDS.small);
  assert.equal(boardOf("10x10"), BOARDS.large);
  for (const bad of ["4x4", "9x9", "", "small", "large", "3X3", null, undefined, 3, {}, ["3x3"]]) {
    assert.throws(() => boardOf(bad), /Unknown board id/, `boardOf(${String(bad)}) throws`);
  }
});

test("isBoardId accepts only the two real ids", () => {
  assert.equal(isBoardId("3x3"), true);
  assert.equal(isBoardId("10x10"), true);
  for (const bad of [
    "4x4",
    "",
    "small",
    "large",
    "toString",
    "constructor",
    "__proto__",
    null,
    undefined,
    3,
    {},
  ]) {
    assert.equal(isBoardId(bad), false, `isBoardId(${String(bad)}) is false`);
  }
});

test("3x3 exposes the eight classic lines in the historic order", () => {
  const lines = allLines(small);
  assert.equal(lines.length, 8);
  for (const line of lines) assert.equal(line.length, 3);
  assert.deepEqual(
    lines.map((line) => [...line]),
    [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ]
  );
});

test("10x10 lines match an independent brute-force enumeration", () => {
  const size = 10;
  const win = 4;
  const lines = allLines(large);
  const brute = bruteLines(size, win);

  // The brute-force walk agrees with the closed-form count for this geometry:
  // rows + columns + both diagonal directions.
  const sliding = size - win + 1;
  const expected = size * sliding + size * sliding + 2 * sliding * sliding;
  assert.equal(brute.length, expected, "the brute-force walk is complete");

  assert.equal(lines.length, brute.length, "the module exposes every brute-force line");
  assert.deepEqual(
    lines.map(lineKey).sort(),
    brute.map(lineKey).sort(),
    "the module and the brute-force walk agree on every line"
  );

  for (const line of lines) {
    assert.equal(line.length, win);
    assert.deepEqual([...new Set(line)], [...line], "a line never repeats a cell");
    assert.deepEqual([...line].sort((a, b) => a - b), [...line], "indexes ascend along the line");
    assert.ok(
      line.every((index) => Number.isInteger(index) && index >= 0 && index < size * size),
      "every index is a real cell"
    );
    // The cells must sit on one straight run: same row and column step all the way.
    const positions = line.map((index) => rowCol(large, index));
    const rowStep = positions[1].row - positions[0].row;
    const colStep = positions[1].col - positions[0].col;
    assert.ok(Math.abs(rowStep) <= 1 && Math.abs(colStep) <= 1);
    assert.ok(Math.abs(rowStep) + Math.abs(colStep) > 0);
    for (let step = 2; step < positions.length; step += 1) {
      assert.equal(positions[step].row - positions[step - 1].row, rowStep);
      assert.equal(positions[step].col - positions[step - 1].col, colStep);
    }
  }

  assert.deepEqual(
    lines.map(lineKey),
    [...new Set(lines.map(lineKey))],
    "no line is listed twice"
  );
});

test("every cell on both boards lies in at least one winning line", () => {
  for (const board of [small, large]) {
    const covered = new Array(cellCount(board)).fill(false);
    for (const line of allLines(board)) {
      for (const index of line) covered[index] = true;
    }
    assert.ok(covered.every(Boolean), `${board.id}: every cell lies in a line`);
  }
});

test("linesThrough returns exactly the winning lines that contain the cell", () => {
  for (const board of [small, large]) {
    const lines = allLines(board);
    const count = cellCount(board);
    const samples = [0, 1, Math.floor(count / 2), count - 1];
    for (const index of samples) {
      const through = linesThrough(board, index);
      const expected = lines.filter((line) => line.includes(index));
      assert.ok(through.length > 0, `${board.id}: cell ${index} is in a line`);
      assert.deepEqual(
        through.map(lineKey).sort(),
        expected.map(lineKey).sort(),
        `${board.id}: cell ${index} lists the right lines`
      );
    }
    // Center cells of both boards: the middle of the 3x3 and row 5, col 5 of the 10x10.
    const center = Math.floor(board.size / 2) * board.size + Math.floor(board.size / 2);
    assert.ok(linesThrough(board, center).length > 0, `${board.id}: the center is in a line`);
    assert.throws(() => linesThrough(board, -1), RangeError);
    assert.throws(() => linesThrough(board, count), RangeError);
    assert.throws(() => linesThrough(board, 1.5), RangeError);
    assert.throws(() => linesThrough(board, "0"), RangeError);
  }
});

test("cell counts, win lengths and paper limits are the board numbers", () => {
  assert.equal(cellCount(small), 9);
  assert.equal(lineLength(small), 3);
  assert.equal(paperTurns(small), 12);
  assert.equal(cellCount(large), 100);
  assert.equal(lineLength(large), 4);
  assert.equal(paperTurns(large), 40);
});

test("rowCol maps a cell index to its row and column", () => {
  for (const board of [small, large]) {
    for (let index = 0; index < cellCount(board); index += 1) {
      const { row, col } = rowCol(board, index);
      assert.equal(row, Math.floor(index / board.size));
      assert.equal(col, index % board.size);
      assert.equal(row * board.size + col, index);
    }
    assert.throws(() => rowCol(board, -1), RangeError);
    assert.throws(() => rowCol(board, cellCount(board)), RangeError);
    assert.throws(() => rowCol(board, 0.5), RangeError);
    assert.throws(() => rowCol(board, "0"), RangeError);
  }
  assert.deepEqual(rowCol(small, 4), { row: 1, col: 1 });
  assert.deepEqual(rowCol(large, 55), { row: 5, col: 5 });
});

test("winning lines are memoised per board id and read-only", () => {
  assert.equal(allLines(boardOf("3x3")), allLines(small));
  assert.equal(allLines({ ...BOARDS.large }), allLines(large), "a copy with the same id hits the memo");
  assert.notEqual(allLines(small), allLines(large));
  const lines = allLines(large);
  assert.equal(Object.isFrozen(lines), true);
  assert.equal(Object.isFrozen(lines[0]), true);
  assert.throws(() => lines.push([]), TypeError);
  assert.throws(() => lines[0].push(0), TypeError);
});

test("board helpers reject a raw id instead of guessing a board", () => {
  for (const call of [
    () => cellCount("3x3"),
    () => lineLength("3x3"),
    () => paperTurns("3x3"),
    () => allLines("10x10"),
    () => linesThrough("10x10", 0),
    () => rowCol("3x3", 0),
    () => cellCount(null),
    () => cellCount(undefined),
    () => allLines({ id: "4x4" }),
  ]) {
    assert.throws(call, TypeError);
  }
  // The error teaches the way out instead of leaving the caller stuck.
  assert.throws(() => allLines("10x10"), /boardOf\("10x10"\)/);
});
