// Pure board geometry and scoring. No DOM, no state, no randomness.
// Cells hold EMPTY, X or O. The board array is square and comes from src/board.js,
// so the same helpers work for the 3x3 machine and the 10x10 one.

import { boardOf, allLines, isBoardId } from "./board.js";

export const EMPTY = 0;
export const X = 1;
export const O = 2;

// Kept for the 3x3 callers that still read the constant: rows, columns, diagonals.
export const LINES = allLines(boardOf("3x3"));

const CACHE = new Map();

export function boardForLength(length) {
  for (const id of ["3x3", "10x10"]) {
    const board = boardOf(id);
    if (board.size * board.size === length) return board;
  }
  throw new Error(`no board of ${length} cells`);
}

export function linesFor(board) {
  const key = board.length;
  if (!CACHE.has(key)) CACHE.set(key, allLines(key === 9 ? boardOf("3x3") : boardOf("10x10")));
  return CACHE.get(key);
}

export function emptyCells(board) {
  const out = [];
  for (let i = 0; i < board.length; i += 1) if (board[i] === EMPTY) out.push(i);
  return out;
}

export function fullLine(board) {
  const lines = linesFor(board);
  for (const line of lines) {
    const first = board[line[0]];
    if (first === EMPTY) continue;
    let all = true;
    for (let i = 1; i < line.length; i += 1) {
      if (board[line[i]] !== first) {
        all = false;
        break;
      }
    }
    if (all) return { winner: first, line };
  }
  return null;
}

export function winnerOf(board) {
  const hit = fullLine(board);
  return hit ? hit.winner : null;
}

// The score of a board from one side's point of view. The 3x3 numbers are the
// ones the AI was tuned on (two in a line and one empty is worth 10); the big
// board uses the same idea, scaled to four in a line.
export function boardScore(board, side) {
  const other = side === X ? O : X;
  const lines = linesFor(board);
  const win = lines[0].length;
  const worth = (count) => {
    if (win === 3) return [0, 1, 10, 1000][count] ?? 1000;
    return [0, 1, 6, 36, 216, 1296][count] ?? 1296;
  };
  let score = 0;
  for (const line of lines) {
    let mine = 0;
    let theirs = 0;
    for (const i of line) {
      if (board[i] === side) mine += 1;
      else if (board[i] === other) theirs += 1;
    }
    if (theirs === 0) score += worth(mine);
    else if (mine === 0) score -= worth(theirs);
  }
  return score;
}

// Score after pretending `changes` (a list of [index, value]) are applied.
export function scoreWith(board, side, changes) {
  const next = board.slice();
  for (const [index, value] of changes) next[index] = value;
  return boardScore(next, side);
}

export { isBoardId };
