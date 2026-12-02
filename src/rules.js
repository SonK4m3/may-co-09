// The game state machine. Pure: every function takes a state and returns a new
// state, so the same state and the same rand always give the same result. The
// screen calls the steps one at a time to animate between them; a test or the
// property checker calls playTurn, which runs the same steps in the same order.
//
// The board is not always nine cells: src/board.js owns the size, the win
// length and the paper limit, and every step here reads them from the state.

import { EMPTY, X, O, fullLine, winnerOf, emptyCells, boardScore, scoreWith } from "./score.js";
import { POWER_CHANCE, pickPower, resolvePower } from "./powers.js";
import { boardOf, DEFAULT_BOARD, isBoardId } from "./board.js";
import { passiveOf, normalizeChampion } from "./champions.js";
import { mutatorById, blockedPowerForSeed } from "./mutators.js";

export { EMPTY, X, O, winnerOf, emptyCells, fullLine, boardScore };
export { boardOf, isBoardId };

export const MAX_TURNS = 12; // the 3x3 paper limit, kept for the old callers
export const METER_THRESHOLD = 3;

export function other(side) {
  return side === X ? O : X;
}

export function createGame(options = {}) {
  const id = options.boardId && isBoardId(options.boardId) ? options.boardId : DEFAULT_BOARD;
  const config = boardOf(id);
  const champions = options.champions
    ? { x: normalizeChampion(options.champions.x), o: normalizeChampion(options.champions.o) }
    : null;
  const battery = (side) => (passiveOf(champions, side) === "meterStart" ? 1 : 0);
  const mutator = options.mutator ? mutatorById(options.mutator) : null;
  const effect = mutator ? mutator.apply : {};
  const basePaper = config.paperTurns;
  const paperLimit = effect.paperScale
    ? Math.max(3, Math.round(basePaper * effect.paperScale))
    : effect.paperBonus
      ? basePaper + effect.paperBonus
      : basePaper;
  const seed = Number.isFinite(options.seed) ? options.seed : 0;
  const blockedPowers = effect.blockCount ? [blockedPowerForSeed(seed, mutator.id)] : [];
  return {
    boardId: id,
    boardSize: config.size,
    winLength: config.win,
    paperLimit,
    classic: Boolean(options.classic),
    board: new Array(config.size * config.size).fill(EMPTY),
    turn: X,
    lastCell: null,
    over: false,
    winner: null, // null ongoing, 0 draw, X or O
    line: null,
    skip: null, // side that loses its next turn
    silenced: null, // side whose next roll is cancelled
    turns: 0, // completed turns, capped by paperLimit
    roll: null, // the power rolled on the current turn, if any
    hint: null, // the cell the NHÌN power points at, for this turn only
    meterThreshold: effect.meterThreshold ?? METER_THRESHOLD,
    powerChance: effect.chance ?? POWER_CHANCE,
    blockedPowers,
    mutator: mutator ? { id: mutator.id, name: mutator.name, rule: mutator.rule, short: mutator.short, changed: mutator.changed } : null,
    champions,
    championUsed: champions ? { [X]: { firstRoll: false, shields: 1 }, [O]: { firstRoll: false, shields: 1 } } : null,
    meters: { [X]: battery(X) + (effect.meterStart ?? 0), [O]: battery(O) + (effect.meterStart ?? 0) }, // banked TÍCH LUỸ charges, one meter per side
    tape: [], // newest last: {kind, side, power, outcome, effect, target}
    powers: [], // every power that fired this match: {side, power, outcome, family}
    lastEvent: null,
  };
}

function bestCellFor(board, side) {
  let best = null;
  let bestDelta = -Infinity;
  const now = boardScore(board, side);
  for (const index of emptyCells(board)) {
    const delta = scoreWith(board, side, [[index, side]]) - now;
    if (delta > bestDelta) {
      bestDelta = delta;
      best = index;
    }
  }
  return best;
}

export function legalMoves(state) {
  if (state.over) return [];
  return emptyCells(state.board);
}

export function canPlay(state, cell) {
  return (
    !state.over &&
    Number.isInteger(cell) &&
    cell >= 0 &&
    cell < state.board.length &&
    state.board[cell] === EMPTY
  );
}

function pushTape(state, entry) {
  const line = { ...entry, side: entry.side ?? state.turn };
  return { ...state, tape: [...state.tape, line].slice(-24) };
}

// Step 1. Put the mark down. Does not pass the turn yet, because the roll
// happens between the mark and the hand over.
export function placeMark(state, cell) {
  if (!canPlay(state, cell)) {
    return { state, ok: false, error: "illegal-cell" };
  }
  const board = state.board.slice();
  board[cell] = state.turn;
  return {
    state: { ...state, board, lastCell: cell, roll: null },
    ok: true,
  };
}

// Step 2. Roll. A board that already holds a line does not roll: the win is
// decided by the board, so no power may fire after it.
export function rollFor(state, rand = Math.random) {
  if (state.over) return { state, power: null, reason: "over" };
  if (fullLine(state.board)) {
    return {
      state: pushTape({ ...state, roll: null }, { kind: "winNoRoll" }),
      power: null,
      reason: "won",
    };
  }
  if (state.classic) {
    return { state: { ...state, roll: null }, power: null, reason: "classic" };
  }
  const passive = passiveOf(state.champions, state.turn);
  if (state.silenced === state.turn) {
    if (passive === "deaf") {
      // NGƯỜI ĐIẾC: the silence is spent, and the roll still happens this turn.
      const key = state.turn === X ? "x" : "o";
      state = pushTape(
        { ...state, silenced: null },
        { kind: "champion", champion: state.champions[key], trigger: "deaf", side: state.turn }
      );
    } else {
      const next = pushTape({ ...state, silenced: null }, { kind: "silenced", cell: state.lastCell });
      return { state: next, power: null, reason: "silenced" };
    }
  }
  const used = state.championUsed;
  const flags = used ? used[state.turn] : null;
  const forced = passive === "firstRollHit" && flags && !flags.firstRoll;
  let marks = state;
  if (forced) {
    marks = {
      ...state,
      championUsed: { ...used, [state.turn]: { ...flags, firstRoll: true } },
    };
    marks = pushTape(marks, {
      kind: "champion",
      champion: state.champions[state.turn === X ? "x" : "o"],
      trigger: "printer",
      side: state.turn,
    });
  }
  const baseChance = Number.isFinite(state.powerChance) ? state.powerChance : POWER_CHANCE;
  const chance = passive === "chance" ? Math.max(0.68, baseChance) : baseChance;
  if (!forced && rand() >= chance) {
    const next = pushTape(marks, { kind: "miss", cell: marks.lastCell });
    return { state: next, power: null, reason: "miss" };
  }
  const power = pickPower(marks, rand);
  if (!power) {
    const next = pushTape(marks, { kind: "miss", cell: marks.lastCell });
    return { state: next, power: null, reason: "miss" };
  }
  return { state: { ...marks, roll: power }, power, reason: "hit" };
}

// Step 3. Resolve the rolled power on the board: a THI TRIỂN power acts now, a
// TÍCH LUỸ power banks charges and pays when its meter crosses the threshold.
export function applyPower(state, power) {
  if (!power) return { state, outcome: "none", cells: [] };
  const result = resolvePower(state, power);
  // KHIÊN: the first mark a rival power would remove from its owner survives,
  // once per match. The engine stays pure: the board is corrected here.
  const victim = other(state.turn);
  let championBoard = result.board;
  let championUsed = state.championUsed;
  let championLine = null;
  if (
    state.champions &&
    passiveOf(state.champions, victim) === "shield" &&
    state.championUsed &&
    state.championUsed[victim].shields > 0 &&
    (result.cells || []).some((cell) => cell.action === "clear" && state.board[cell.index] === victim)
  ) {
    const cleared = (result.cells || []).find(
      (cell) => cell.action === "clear" && state.board[cell.index] === victim
    );
    championBoard = result.board.slice();
    championBoard[cleared.index] = victim;
    championUsed = {
      ...state.championUsed,
      [victim]: { ...state.championUsed[victim], shields: 0 },
    };
    championLine = {
      kind: "champion",
      champion: state.champions[victim === X ? "x" : "o"],
      trigger: "shield",
      side: victim,
    };
  }
  const next = {
    ...state,
    board: championBoard,
    championUsed,
    hint: result.hint ?? null,
    skip: result.skip,
    silenced: result.silenced,
    meters: result.meters ?? state.meters,
    roll: null,
    powers: [
      ...state.powers,
      {
        side: state.turn,
        power,
        outcome: result.outcome,
        family: result.family ?? "cast",
        banked: result.banked ?? 0,
        paid: result.paid ?? false,
      },
    ],
  };
  const withPower = pushTape(next, {
      kind: "power",
      power,
      family: result.family ?? "cast",
      outcome: result.outcome,
      banked: result.banked ?? 0,
      meter: result.meters ? result.meters[state.turn] : null,
      paid: result.paid ?? false,
      hint: result.hint ?? null,
      targets: result.targets ?? null,
      cell: state.lastCell,
      target: result.target ?? null,
      from: result.from ?? null,
      to: result.to ?? null,
    });
  return {
    state: championLine ? pushTape(withPower, championLine) : withPower,
    outcome: result.outcome,
    cells: result.cells,
    family: result.family ?? "cast",
  };
}

// Step 4. Decide the match and hand the turn over.
function withSeer(state, side) {
  if (!state.champions || passiveOf(state.champions, side) !== "seer") return state;
  const hint = bestCellFor(state.board, side);
  if (hint === null) return state;
  const key = side === X ? "x" : "o";
  const used = state.championUsed ? state.championUsed[side] : null;
  if (used && used.seerPrinted) return { ...state, hint };
  const next = {
    ...state,
    hint,
    championUsed: state.championUsed
      ? { ...state.championUsed, [side]: { ...state.championUsed[side], seerPrinted: true } }
      : state.championUsed,
  };
  return pushTape(next, {
    kind: "champion",
    champion: state.champions[key],
    trigger: "seer",
    side,
  });
}

export function endTurn(state) {
  // A finished match does not end again and does not count another turn.
  if (state.over) return state;
  const turns = state.turns + 1;
  const hit = fullLine(state.board);
  if (hit) {
    return pushTape(
      {
        ...state,
        turns,
        over: true,
        winner: hit.winner,
        line: hit.line,
        skip: null,
        silenced: null,
        lastEvent: { type: "win", winner: hit.winner, line: hit.line },
      },
      { kind: "win", winner: hit.winner }
    );
  }
  if (emptyCells(state.board).length === 0) {
    return pushTape(
      { ...state, turns, over: true, winner: 0, lastEvent: { type: "draw", reason: "full" } },
      { kind: "full" }
    );
  }
  if (turns >= state.paperLimit) {
    return pushTape(
      { ...state, turns, over: true, winner: 0, lastEvent: { type: "draw", reason: "paper" } },
      { kind: "paper" }
    );
  }
  const sideToHint = other(state.turn);
  const next = other(state.turn);
  if (state.skip === next) {
    return pushTape(
      {
        ...state,
        turns,
        skip: null,
        turn: state.turn,
        lastEvent: { type: "skip", side: next },
      },
      { kind: "skip", side: next }
    );
  }
  return withSeer({ ...state, turns, turn: next, lastEvent: { type: "turn", side: next } }, next);
}

// One whole turn in the order the screen plays it: place, roll, resolve, hand
// over. Tests and the property checker use this; the screen calls the four
// steps itself so it can animate between them.
export function playTurn(state, cell, rand = Math.random) {
  const placed = placeMark(state, cell);
  if (!placed.ok) return { state, ok: false, error: placed.error };
  let next = placed.state;
  const rolled = rollFor(next, rand);
  next = rolled.state;
  let outcome = "none";
  let family = null;
  if (rolled.power) {
    const applied = applyPower(next, rolled.power);
    next = applied.state;
    outcome = applied.outcome;
    family = applied.family;
  }
  next = endTurn(next);
  return { state: next, ok: true, power: rolled.power, outcome, family, reason: rolled.reason };
}
