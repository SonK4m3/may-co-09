// The engine for the twenty powers. Pure: a state in, a state out.
//
// Two families: a THI TRIỂN power acts now; a TÍCH LUỸ power banks charges on
// its caster's meter and pays when the meter reaches state.meterThreshold, and
// the remainder stays banked for the rest of the match. The board is whatever
// size the state says, so nothing here counts to nine.

import { EMPTY, boardScore, scoreWith, emptyCells, linesFor } from "./score.js";
import {
  FAMILY_LABELS,
  POWER_BY_ID,
  POWER_CATALOG,
  POWER_ORDER,
  WEIGHTS,
  marksOf,
  other,
  availablePowers,
} from "./powers/catalog.js";

export const POWER_CHANCE = 0.6;
export const POWER_WEIGHTS = WEIGHTS;

export { POWER_ORDER, POWER_CATALOG, POWER_BY_ID, FAMILY_LABELS, other, availablePowers };

// One rand, one decision, so the same seed gives the same roll on both seats.
export function pickPower(state, rand = Math.random) {
  const list = state ? availablePowers(state) : POWER_ORDER;
  const total = list.reduce((sum, id) => sum + (WEIGHTS[id] || 0), 0);
  if (!total) return null;
  let roll = rand() * total;
  for (const id of list) {
    roll -= WEIGHTS[id] || 0;
    if (roll < 0) return id;
  }
  return list[list.length - 1];
}

/* ---------- targeting, all of it sized by the board ---------- */

function deltaIf(board, side, index, mode) {
  const now = boardScore(board, side);
  const put = mode === "steal" ? side : EMPTY;
  return scoreWith(board, side, [[index, put]]) - now;
}

function pickThreat(board, side, mode = "bomb", skip = []) {
  let best = null;
  let bestDelta = -Infinity;
  for (const index of marksOf(board, other(side))) {
    if (skip.includes(index)) continue;
    const delta = deltaIf(board, side, index, mode);
    if (delta > bestDelta) {
      bestDelta = delta;
      best = index;
    }
  }
  return best;
}

function pickLeastThreat(board, side, mode = "bomb", skip = []) {
  let worst = null;
  let worstDelta = Infinity;
  for (const index of marksOf(board, other(side))) {
    if (skip.includes(index)) continue;
    const delta = deltaIf(board, side, index, mode);
    if (delta < worstDelta) {
      worstDelta = delta;
      worst = index;
    }
  }
  return worst;
}

function pickEmpty(board, side, pick = "bestEmpty") {
  const free = emptyCells(board);
  if (free.length === 0) return null;
  if (pick === "anyEmpty") return free[0];
  let best = null;
  let bestDelta = -Infinity;
  for (const index of free) {
    const delta = scoreWith(board, side, [[index, side]]) - boardScore(board, side);
    if (delta > bestDelta) {
      bestDelta = delta;
      best = index;
    }
  }
  return best;
}

function pickSwap(board, side, pick = "best") {
  const rival = other(side);
  let best = null;
  let bestDelta = pick === "worst" ? Infinity : -Infinity;
  for (const mine of marksOf(board, side)) {
    for (const theirs of marksOf(board, rival)) {
      const next = board.slice();
      next[mine] = rival;
      next[theirs] = side;
      const delta = boardScore(next, side) - boardScore(board, side);
      const better = pick === "worst" ? delta < bestDelta : delta > bestDelta;
      if (better) {
        bestDelta = delta;
        best = { mine, theirs };
      }
    }
  }
  return best;
}

/* ---------- one effect, on one board ---------- */

function applyEffect(state, effect) {
  const board = state.board.slice();
  const side = state.turn;
  const cells = [];
  const base = { board, outcome: "applied", cells };

  if (effect.kind === "remove") {
    const targets = [];
    let skip = [];
    const count = Math.min(effect.count || 1, 2);
    for (let i = 0; i < count; i += 1) {
      const target = effect.pick === "least" ? pickLeastThreat(board, side, "bomb", skip) : pickThreat(board, side, "bomb", skip);
      if (target === null) break;
      board[target] = EMPTY;
      targets.push(target);
      skip = [...skip, target];
      cells.push({ index: target, action: "clear" });
    }
    if (targets.length === 0) return { ...base, outcome: "dud", cells: [] };
    return { ...base, targets, target: targets[0] };
  }

  if (effect.kind === "convert") {
    const target = effect.pick === "least" ? pickLeastThreat(board, side, "steal") : pickThreat(board, side, "steal");
    if (target === null) return { ...base, outcome: "dud", cells: [] };
    board[target] = side;
    return { ...base, target, cells: [{ index: target, action: "convert" }] };
  }

  if (effect.kind === "add") {
    const target = pickEmpty(board, side, effect.pick);
    if (target === null) return { ...base, outcome: "dud", cells: [] };
    board[target] = side;
    return { ...base, target, cells: [{ index: target, action: "add" }] };
  }

  if (effect.kind === "swap") {
    const pair = pickSwap(board, side, effect.pick);
    if (!pair) return { ...base, outcome: "none", cells: [] };
    board[pair.mine] = other(side);
    board[pair.theirs] = side;
    return {
      ...base,
      from: pair.mine,
      to: pair.theirs,
      cells: [
        { index: pair.mine, action: "out" },
        { index: pair.theirs, action: "in" },
      ],
    };
  }

  if (effect.kind === "freeze") return { ...base, skip: other(side) };
  if (effect.kind === "silence") return { ...base, silenced: other(side) };

  if (effect.kind === "hint") {
    const hint = pickEmpty(board, side, effect.pick);
    if (hint === null) return { ...base, outcome: "dud", cells: [] };
    return { ...base, hint, cells: [{ index: hint, action: "hint" }] };
  }

  return { ...base, outcome: "dud", cells: [] };
}

/* ---------- the public step rules.js calls ---------- */

export function resolvePower(state, powerId) {
  const power = POWER_BY_ID[powerId];
  const base = {
    board: state.board,
    skip: state.skip,
    silenced: state.silenced,
    outcome: "dud",
    cells: [],
    family: "cast",
    banked: 0,
    paid: false,
    power: powerId,
  };
  if (!power) return base;
  if (!availablePowers(state).includes(powerId)) return base;

  if (power.family === "bank") {
    const side = state.turn;
    const meters = { ...state.meters };
    meters[side] = (meters[side] || 0) + (power.effect.charges || 1);
    let paid = false;
    let payout = { board: state.board, cells: [], outcome: "none" };
    if (meters[side] >= state.meterThreshold) {
      meters[side] -= state.meterThreshold;
      paid = true;
      payout = applyEffect(state, power.effect.pay);
    }
    return {
      ...base,
      board: payout.board,
      skip: payout.skip ?? state.skip,
      silenced: payout.silenced ?? state.silenced,
      hint: payout.hint ?? null,
      target: payout.target ?? null,
      targets: payout.targets ?? null,
      from: payout.from ?? null,
      to: payout.to ?? null,
      cells: payout.cells || [],
      family: "bank",
      banked: power.effect.charges || 1,
      paid,
      meters,
      outcome: paid ? (payout.outcome === "dud" ? "dud" : "applied") : "applied",
    };
  }

  const result = applyEffect(state, power.effect);
  return { ...base, ...result, family: "cast" };
}

export function lineCount(board) {
  return linesFor(board).length;
}
