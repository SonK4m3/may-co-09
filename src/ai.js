// Three machine strengths. Pure: the same state and the same rand give the
// same move. The machine reads the board only, never the roll table, so it does
// not plan around a power it has not rolled yet.

import { EMPTY, X, O, legalMoves, fullLine, boardScore } from "./rules.js";
import { other } from "./powers.js";

export const LEVELS = ["easy", "normal", "hard"];

function winningMove(board, side) {
  for (const index of legalMoves({ board, over: false })) {
    const next = board.slice();
    next[index] = side;
    if (fullLine(next)) return index;
  }
  return null;
}

function bestByScore(board, side) {
  let best = null;
  let bestScore = -Infinity;
  for (const index of legalMoves({ board, over: false })) {
    const next = board.slice();
    next[index] = side;
    const score = boardScore(next, side);
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  }
  return best;
}

// Win, then block, then the greedy best cell. Beatable by a player who sets up
// two threats at once, which is the point of the middle strength.
function normalMove(board, side) {
  const win = winningMove(board, side);
  if (win !== null) return win;
  const block = winningMove(board, other(side));
  if (block !== null) return block;
  return bestByScore(board, side);
}

function minimax(board, side, toMove, depth) {
  const hit = fullLine(board);
  if (hit) return hit.winner === side ? 10 - depth : depth - 10;
  if (!board.includes(EMPTY)) return 0;
  const moves = legalMoves({ board, over: false });
  let best = toMove === side ? -Infinity : Infinity;
  for (const index of moves) {
    const next = board.slice();
    next[index] = toMove;
    const value = minimax(next, side, other(toMove), depth + 1);
    if (toMove === side) best = Math.max(best, value);
    else best = Math.min(best, value);
  }
  return best;
}

function perfectMove(board, side) {
  let best = null;
  let bestValue = -Infinity;
  for (const index of legalMoves({ board, over: false })) {
    const next = board.slice();
    next[index] = side;
    const value = minimax(next, side, other(side), 1);
    if (value > bestValue) {
      bestValue = value;
      best = index;
    }
  }
  return best;
}

export function chooseMove(state, level = "normal", rand = Math.random) {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;
  if (level === "easy") {
    const pick = Math.floor(rand() * moves.length);
    return moves[Math.min(pick, moves.length - 1)];
  }
  // Minimax only fits the small board; the big board is too wide to search, so
  // it gets the same win-then-block-then-greedy move at every strength.
  if (level === "hard") return state.board.length === 9 ? perfectMove(state.board, state.turn) : normalMove(state.board, state.turn);
  return normalMove(state.board, state.turn);
}

export { X, O, EMPTY };
