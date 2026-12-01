// The game state machine. Pure: every function takes a state and returns a new
// state, so the same state and the same rand always give the same result. The
// screen calls the steps one at a time to animate between them; a test or the
// property checker calls playTurn, which runs the same steps in the same order.
//
// The board is not always nine cells: src/board.js owns the size, the win
// length and the paper limit, and every step here reads them from the state.

import { EMPTY, X, O, fullLine, winnerOf, emptyCells, boardScore } from "./score.js";
import { POWER_CHANCE, pickPower, resolvePower } from "./powers.js";
import { boardOf, DEFAULT_BOARD, isBoardId } from "./board.js";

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
  return {
    boardId: id,
    boardSize: config.size,
    winLength: config.win,
    paperLimit: config.paperTurns,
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
    meterThreshold: METER_THRESHOLD,
    meters: { [X]: 0, [O]: 0 }, // banked TÍCH LUỸ charges, one meter per side
    tape: [], // newest last: {kind, side, power, outcome, effect, target}
    powers: [], // every power that fired this match: {side, power, outcome, family}
    lastEvent: null,
  };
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
  if (state.silenced === state.turn) {
    const next = pushTape({ ...state, silenced: null }, { kind: "silenced", cell: state.lastCell });
    return { state: next, power: null, reason: "silenced" };
  }
  if (rand() >= POWER_CHANCE) {
    const next = pushTape(state, { kind: "miss", cell: state.lastCell });
    return { state: next, power: null, reason: "miss" };
  }
  const power = pickPower(state, rand);
  if (!power) {
    const next = pushTape(state, { kind: "miss", cell: state.lastCell });
    return { state: next, power: null, reason: "miss" };
  }
  return { state: { ...state, roll: power }, power, reason: "hit" };
}

// Step 3. Resolve the rolled power on the board: a THI TRIỂN power acts now, a
// TÍCH LUỸ power banks charges and pays when its meter crosses the threshold.
export function applyPower(state, power) {
  if (!power) return { state, outcome: "none", cells: [] };
  const result = resolvePower(state, power);
  const next = {
    ...state,
    board: result.board,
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
  return {
    state: pushTape(next, {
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
    }),
    outcome: result.outcome,
    cells: result.cells,
    family: result.family ?? "cast",
  };
}

// Step 4. Decide the match and hand the turn over.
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
  return { ...state, turns, turn: next, lastEvent: { type: "turn", side: next } };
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
