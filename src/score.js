// Pure board geometry and scoring. No DOM, no state, no randomness.
// Cells hold EMPTY, X or O. Board is a 9 item array, index = row * 3 + col.

export const EMPTY = 0;
export const X = 1;
export const O = 2;

export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function emptyCells(board) {
  const out = [];
  for (let i = 0; i < 9; i += 1) if (board[i] === EMPTY) out.push(i);
  return out;
}

export function fullLine(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    const v = board[a];
    if (v !== EMPTY && v === board[b] && v === board[c]) return { winner: v, line };
  }
  return null;
}

export function winnerOf(board) {
  const hit = fullLine(board);
  return hit ? hit.winner : null;
}

// The score of a board from one side's point of view. Two in a line and one
// empty is worth 10, one and two empty is worth 1. A blocked line is worth
// nothing. Positive is good for `side`.
export function boardScore(board, side) {
  const other = side === X ? O : X;
  let score = 0;
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const i of line) {
      if (board[i] === side) mine += 1;
      else if (board[i] === other) theirs += 1;
    }
    if (theirs === 0) score += [0, 1, 10, 1000][mine];
    else if (mine === 0) score -= [0, 1, 10, 1000][theirs];
  }
  return score;
}

// Score after pretending `changes` (a list of [index, value]) are applied.
export function scoreWith(board, side, changes) {
  const next = board.slice();
  for (const [index, value] of changes) next[index] = value;
  return boardScore(next, side);
}
