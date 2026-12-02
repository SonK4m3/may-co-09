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

// The 10x10 is too wide for a full search, so hard looks two plies deep over a
// small candidate set: the best heuristic cells and the cells next to the last
// move. Wins and blocks are still taken before anything else.
function hardBigMove(state) {
  const board = state.board;
  const side = state.turn;
  const foe = other(side);
  const win = winningMove(board, side);
  if (win !== null) return win;
  const block = winningMove(board, foe);
  if (block !== null) return block;

  const size = Math.round(Math.sqrt(board.length));
  const moves = legalMoves(state);
  const scored = moves
    .map((index) => {
      const next = board.slice();
      next[index] = side;
      return { index, score: boardScore(next, side) };
    })
    .sort((a, b) => b.score - a.score);
  const candidates = [];
  const push = (index) => {
    if (index >= 0 && index < board.length && board[index] === EMPTY && !candidates.includes(index)) candidates.push(index);
  };
  for (const entry of scored.slice(0, 8)) push(entry.index);
  if (Number.isInteger(state.lastCell)) {
    push(state.lastCell - 1);
    push(state.lastCell + 1);
    push(state.lastCell - size);
    push(state.lastCell + size);
  }
  if (!candidates.length) return normalMove(board, side);

  let best = candidates[0];
  let bestValue = -Infinity;
  for (const index of candidates) {
    const next = board.slice();
    next[index] = side;
    // the opponent's best answer from a small set: their win, or their best score
    const foeWin = winningMove(next, foe);
    if (foeWin !== null) continue;
    let worst = Infinity;
    const replies = emptyCellsOf(next);
    const replyScored = replies
      .map((reply) => {
        const after = next.slice();
        after[reply] = foe;
        return { reply, score: boardScore(after, side) };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, 6);
    for (const reply of replyScored) worst = Math.min(worst, reply.score);
    if (!Number.isFinite(worst)) worst = boardScore(next, side);
    if (worst > bestValue) {
      bestValue = worst;
      best = index;
    }
  }
  return best;
}

function emptyCellsOf(board) {
  const out = [];
  for (let index = 0; index < board.length; index += 1) if (board[index] === EMPTY) out.push(index);
  return out;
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
  if (level === "hard") return state.board.length === 9 ? perfectMove(state.board, state.turn) : hardBigMove(state);
  return normalMove(state.board, state.turn);
}

export { X, O, EMPTY };
