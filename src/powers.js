// The six hidden powers. Pure functions of the game state: a power takes the
// board it lands on and gives back the board after its effect, plus the cells
// it touched so the screen can animate exactly those cells.
//
// No DOM, no clock, no randomness beyond the injected `rand`.

import { EMPTY, X, O, emptyCells, boardScore, scoreWith } from "./score.js";

// Chance that one pick rolls a power at all. Tuned by ask 10, one place only.
export const POWER_CHANCE = 0.45;

// Relative weights inside a hit. Bomb is the most common because it is the
// easiest to read from the board alone.
export const POWER_WEIGHTS = {
  bomb: 28,
  steal: 18,
  twin: 18,
  swap: 14,
  freeze: 12,
  silence: 10,
};

export const POWER_ORDER = ["bomb", "steal", "twin", "freeze", "swap", "silence"];

export function other(side) {
  return side === X ? O : X;
}

function marksOf(board, side) {
  const out = [];
  for (let i = 0; i < 9; i += 1) if (board[i] === side) out.push(i);
  return out;
}

// A power that has nothing to act on is never rolled, so a hit always does
// something. Steal and bomb need a mark to take, twin needs a free cell, and
// swap needs one mark on each side.
export function availablePowers(state) {
  const side = state.turn;
  const rivalMarks = marksOf(state.board, other(side)).length;
  const ownMarks = marksOf(state.board, side).length;
  const free = emptyCells(state.board).length;
  return POWER_ORDER.filter((key) => {
    if (key === "bomb" || key === "steal") return rivalMarks > 0;
    if (key === "twin") return free > 0;
    if (key === "swap") return ownMarks > 0 && rivalMarks > 0;
    return true;
  });
}

// Pick a power from the table for this state. `rand` returns [0, 1) and is
// consumed once, so a test can force a power by returning a fixed number.
export function pickPower(state, rand = Math.random) {
  const list = state ? availablePowers(state) : POWER_ORDER;
  const total = list.reduce((sum, key) => sum + POWER_WEIGHTS[key], 0);
  if (!total) return null;
  let roll = rand() * total;
  for (const key of list) {
    roll -= POWER_WEIGHTS[key];
    if (roll < 0) return key;
  }
  return list[list.length - 1];
}

// The opponent mark worth removing (bomb) or taking (steal), as the index that
// most improves the mover's score. Ties go to the lowest index so the same
// board always makes the same choice.
function bestOpponentTarget(board, side, mode) {
  const rival = other(side);
  const now = boardScore(board, side);
  let best = null;
  let bestDelta = -Infinity;
  for (const index of marksOf(board, rival)) {
    const put = mode === "steal" ? side : EMPTY;
    const delta = scoreWith(board, side, [[index, put]]) - now;
    if (delta > bestDelta) {
      bestDelta = delta;
      best = index;
    }
  }
  return best;
}

function bestEmptyCell(board, side) {
  const now = boardScore(board, side);
  let best = null;
  let bestDelta = -Infinity;
  for (const index of emptyCells(board)) {
    const delta = scoreWith(board, side, [[index, side]]) - now;
    if (delta > bestDelta) {
      bestDelta = delta;
      best = index;
    }
  }
  return best;
}

function bestSwap(board, side) {
  const rival = other(side);
  const now = boardScore(board, side);
  let best = null;
  let bestDelta = -Infinity;
  for (const mine of marksOf(board, side)) {
    for (const theirs of marksOf(board, rival)) {
      const swapped = board.slice();
      swapped[mine] = rival;
      swapped[theirs] = side;
      const delta = boardScore(swapped, side) - now;
      // Prefer the biggest gain, then the pair closest to the placed mark.
      if (delta > bestDelta) {
        bestDelta = delta;
        best = { mine, theirs, delta };
      }
    }
  }
  return best;
}

// Resolve one power. Returns a fresh object; the input state is never changed.
// outcome is "applied", "dud" (no legal target, board unchanged) or "none"
// (a power that changed nothing on purpose, so it cannot hurt the mover).
export function resolvePower(state, power) {
  const board = state.board.slice();
  const side = state.turn;
  const rival = other(side);
  const base = {
    board,
    skip: state.skip,
    silenced: state.silenced,
    outcome: "applied",
    cells: [],
  };

  if (power === "bomb") {
    const target = bestOpponentTarget(state.board, side, "bomb");
    if (target === null) return { ...base, outcome: "dud", power };
    board[target] = EMPTY;
    return { ...base, board, target, cells: [{ index: target, action: "clear" }], power };
  }

  if (power === "steal") {
    const target = bestOpponentTarget(state.board, side, "steal");
    if (target === null) return { ...base, outcome: "dud", power };
    board[target] = side;
    return { ...base, board, target, cells: [{ index: target, action: "convert" }], power };
  }

  if (power === "twin") {
    const target = bestEmptyCell(state.board, side);
    if (target === null) return { ...base, outcome: "dud", power };
    board[target] = side;
    return { ...base, board, target, cells: [{ index: target, action: "add" }], power };
  }

  if (power === "freeze") {
    return { ...base, skip: rival, cells: [], power };
  }

  if (power === "silence") {
    return { ...base, silenced: rival, cells: [], power };
  }

  if (power === "swap") {
    const pair = bestSwap(state.board, side);
    if (!pair || pair.delta <= 0) {
      return { ...base, outcome: "none", cells: [], power };
    }
    board[pair.mine] = rival;
    board[pair.theirs] = side;
    return {
      ...base,
      board,
      from: pair.mine,
      to: pair.theirs,
      cells: [
        { index: pair.mine, action: "out" },
        { index: pair.theirs, action: "in" },
      ],
      power,
    };
  }

  // An unknown power is not allowed to change the board.
  return { ...base, outcome: "dud", power };
}
