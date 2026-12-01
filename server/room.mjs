// One room: two seats, one authoritative game, one deterministic power stream.
// The room never invents a move the rules do not allow: it hands every turn to
// `playTurn` from `src/rules.js`, the same function the offline game uses.
//
// No socket here, so a test plays two seats against this module in Node.

import { createGame, playTurn } from "../src/rules.js";
import { X, O } from "../src/score.js";
import { randomCode, seedRand, validCell } from "../src/net/protocol.js";

export const MAX_IDLE_MS = 3 * 60 * 60 * 1000;

export function createRoom({ code, seed, classic = false, now = Date.now() }) {
  return {
    code,
    seed,
    classic: Boolean(classic),
    seats: { x: null, o: null },
    game: createGame({ classic }),
    rand: seedRand(seed),
    started: false,
    touched: now,
    moves: 0,
  };
}

export function newRoom({ now = Date.now(), taken = [], rand } = {}) {
  const code = randomCode(rand, taken);
  const seed = 100000 + Math.floor((rand ? rand() : Math.random()) * 900000);
  return createRoom({ code, seed, now });
}

export function seatOf(room, connId) {
  if (!connId) return null;
  if (room.seats.x === connId) return "x";
  if (room.seats.o === connId) return "o";
  return null;
}

export function full(room) {
  return Boolean(room.seats.x && room.seats.o);
}

export function join(room, connId) {
  if (!room) return { ok: false, error: "no-room" };
  const existing = seatOf(room, connId);
  if (existing) return { ok: true, seat: existing };
  if (!room.seats.x) {
    room.seats.x = connId;
    return { ok: true, seat: "x" };
  }
  if (!room.seats.o) {
    room.seats.o = connId;
    return { ok: true, seat: "o" };
  }
  return { ok: false, error: "room-full" };
}

export function leave(room, connId) {
  if (!room) return false;
  let changed = false;
  if (room.seats.x === connId) {
    room.seats.x = null;
    changed = true;
  }
  if (room.seats.o === connId) {
    room.seats.o = null;
    changed = true;
  }
  return changed;
}

export function start(room) {
  if (!room) return { ok: false, error: "no-room" };
  if (room.started && !room.game.over) return { ok: false, error: "already-started" };
  if (!room.seats.x || !room.seats.o) return { ok: false, error: "waiting" };
  room.game = createGame({ classic: room.classic });
  room.rand = seedRand(room.seed);
  room.started = true;
  room.moves = 0;
  room.touched = Date.now();
  return { ok: true };
}

// The one place a move is applied online. The seat comes from the connection,
// never from the message.
export function applyMove(room, connId, cell) {
  if (!room) return { ok: false, error: "no-room" };
  const seat = seatOf(room, connId);
  if (!seat) return { ok: false, error: "not-a-player" };
  if (!room.started) return { ok: false, error: "not-started" };
  if (room.game.over) return { ok: false, error: "over" };
  if (room.game.turn !== (seat === "x" ? X : O)) return { ok: false, error: "out-of-turn" };
  if (!validCell(cell)) return { ok: false, error: "bad-cell" };
  const result = playTurn(room.game, cell, room.rand);
  if (!result.ok) return { ok: false, error: result.error };
  room.game = result.state;
  room.moves += 1;
  room.touched = Date.now();
  return { ok: true, power: result.power ?? null, outcome: result.outcome ?? "none", reason: result.reason ?? null };
}

export function rematch(room, seed = room.seed) {
  if (!room) return { ok: false, error: "no-room" };
  room.seed = seed;
  room.game = createGame({ classic: room.classic });
  room.rand = seedRand(seed);
  room.started = true;
  room.moves = 0;
  room.touched = Date.now();
  return { ok: true };
}

export function status(room) {
  return {
    started: room.started,
    full: full(room),
    over: room.game.over,
    turn: room.game.turn,
    moves: room.moves,
  };
}

// What both seats render. The client never re-runs the rules in a room: it
// paints this snapshot, tape included, so the two papers cannot drift.
export function snapshot(room, seat = null) {
  return {
    code: room.code,
    seat,
    seed: room.seed,
    classic: room.classic,
    started: room.started,
    seats: { x: Boolean(room.seats.x), o: Boolean(room.seats.o) },
    status: status(room),
    game: {
      board: room.game.board.slice(),
      turn: room.game.turn,
      over: room.game.over,
      winner: room.game.winner,
      line: room.game.line ? room.game.line.slice() : null,
      skip: room.game.skip,
      silenced: room.game.silenced,
      turns: room.game.turns,
      classic: room.game.classic,
      tape: room.game.tape.map((line) => ({ ...line })),
      powers: room.game.powers.map((line) => ({ ...line })),
      lastEvent: room.game.lastEvent,
    },
  };
}

export function idle(room, now = Date.now(), max = MAX_IDLE_MS) {
  return !room || now - room.touched > max;
}
