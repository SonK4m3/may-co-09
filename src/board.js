// Every board number in one place: the ids, the sizes, the win length, the
// paper limit and the winning lines. Pure data and pure functions: no DOM, no
// globals, no randomness. The rules, the room server, the tests and the UI all
// read these numbers from here instead of hard-coding 9, 8, 12 or a line.
//
// Contract: boardOf(id) is the only way to turn an id into a board object, and
// every other function takes that board object. Passing a raw id throws, so a
// caller never gets quietly different geometry. One input, one contract, no
// optional behaviour.

const SMALL = Object.freeze({ id: "3x3", size: 3, win: 3, paperTurns: 12 });
const LARGE = Object.freeze({ id: "10x10", size: 10, win: 4, paperTurns: 40 });

// Board objects by role. `id` is the value that travels in the URL, the room
// ticket and the saved profile.
export const BOARDS = Object.freeze({ small: SMALL, large: LARGE });

// The board the machine starts on when nothing else is asked for.
export const DEFAULT_BOARD = "3x3";

const BOARD_BY_ID = new Map([
  [SMALL.id, SMALL],
  [LARGE.id, LARGE],
]);

const KNOWN_IDS = [...BOARD_BY_ID.keys()];

// Winning lines per board id, built once on first use and then frozen: a caller
// may read the lines but cannot corrupt the memo for everyone else.
const linesByBoard = new Map();

// Winning lines that contain each cell, per board id; derived from linesByBoard.
const throughByBoard = new Map();

function describe(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "symbol") return value.toString();
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  if (typeof value === "object") return "an object";
  return String(value);
}

function resolveBoard(board) {
  if (board !== null && typeof board === "object" && isBoardId(board.id)) {
    return BOARD_BY_ID.get(board.id);
  }
  const hint =
    typeof board === "string"
      ? ` Use boardOf(${JSON.stringify(board)}) to turn an id into a board.`
      : "";
  throw new TypeError(`Expected a board object from boardOf(), got ${describe(board)}.${hint}`);
}

function assertCell(board, index) {
  const count = board.size * board.size;
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new RangeError(`Cell ${describe(index)} is outside ${board.id} (0..${count - 1}).`);
  }
}

function run(size, win, startRow, startCol, rowStep, colStep) {
  const line = [];
  for (let step = 0; step < win; step += 1) {
    line.push((startRow + rowStep * step) * size + startCol + colStep * step);
  }
  return Object.freeze(line);
}

function buildLines({ size, win }) {
  const lines = [];
  // Rows, then columns, then both diagonal directions: the order the old 3x3
  // LINES table used, so a 3x3 win still reports the same line.
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col <= size - win; col += 1) lines.push(run(size, win, row, col, 0, 1));
  }
  for (let col = 0; col < size; col += 1) {
    for (let row = 0; row <= size - win; row += 1) lines.push(run(size, win, row, col, 1, 0));
  }
  for (let row = 0; row <= size - win; row += 1) {
    for (let col = 0; col <= size - win; col += 1) lines.push(run(size, win, row, col, 1, 1));
  }
  for (let row = 0; row <= size - win; row += 1) {
    for (let col = win - 1; col < size; col += 1) lines.push(run(size, win, row, col, 1, -1));
  }
  return Object.freeze(lines);
}

function buildThrough(board) {
  const count = board.size * board.size;
  const through = Array.from({ length: count }, () => []);
  for (const line of allLines(board)) {
    for (const index of line) through[index].push(line);
  }
  return Object.freeze(through.map((lines) => Object.freeze(lines)));
}

export function isBoardId(id) {
  return typeof id === "string" && BOARD_BY_ID.has(id);
}

export function boardOf(id) {
  if (isBoardId(id)) return BOARD_BY_ID.get(id);
  throw new Error(`Unknown board id ${describe(id)}. Known ids: ${KNOWN_IDS.join(", ")}.`);
}

export function cellCount(board) {
  const resolved = resolveBoard(board);
  return resolved.size * resolved.size;
}

export function lineLength(board) {
  return resolveBoard(board).win;
}

export function paperTurns(board) {
  return resolveBoard(board).paperTurns;
}

// Every winning line as an array of cell indexes, in a stable order. The 3x3
// board returns the eight classic lines; the 10x10 board returns every
// horizontal, vertical and diagonal run of exactly four cells.
export function allLines(board) {
  const resolved = resolveBoard(board);
  let lines = linesByBoard.get(resolved.id);
  if (lines === undefined) {
    lines = buildLines(resolved);
    linesByBoard.set(resolved.id, lines);
  }
  return lines;
}

// The winning lines that contain one cell, most useful to score threats.
export function linesThrough(board, index) {
  const resolved = resolveBoard(board);
  assertCell(resolved, index);
  let through = throughByBoard.get(resolved.id);
  if (through === undefined) {
    through = buildThrough(resolved);
    throughByBoard.set(resolved.id, through);
  }
  return through[index];
}

// Row and column of a cell index; the inverse of row * size + col.
export function rowCol(board, index) {
  const resolved = resolveBoard(board);
  assertCell(resolved, index);
  return { row: Math.floor(index / resolved.size), col: index % resolved.size };
}
