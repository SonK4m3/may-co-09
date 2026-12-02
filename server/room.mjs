// One room: two seats, one authoritative game, one deterministic power stream,
// numbered events and rematch votes. The room never invents a move the rules do
// not allow: every turn goes through `playTurn` from `src/rules.js`.
//
// A seat belongs to a token, not to a connection, so a browser that drops can
// come back to the same seat and the same match.

import { createGame, playTurn } from "../src/rules.js";
import { DEFAULT_CHAMPION, isChampionId, normalizeChampion } from "../src/champions.js";
import { mutatorForSeed } from "../src/mutators.js";
import { X, O } from "../src/score.js";
import { randomCode, randomSeed, seedRand, validCell } from "../src/net/protocol.js";

export const MAX_IDLE_MS = 3 * 60 * 60 * 1000;
export const MAX_EVENTS = 8;

export function createRoom({ code, seed, classic = false, boardId = "3x3", now = Date.now() }) {
  return {
    code,
    seed,
    boardId,
    picks: { x: DEFAULT_CHAMPION, o: DEFAULT_CHAMPION },
    classic: Boolean(classic),
    seats: { x: null, o: null },
    tokens: { x: "", o: "" },
    game: createGame({ classic, boardId, seed, mutator: mutatorForSeed(seed) }),
    rand: seedRand(seed),
    started: false,
    touched: now,
    moves: 0,
    events: [],
    seq: 0,
    votes: { x: false, o: false },
  };
}

function event(room, type, seat = null) {
  room.seq += 1;
  room.events.push({ seq: room.seq, type, seat });
  if (room.events.length > MAX_EVENTS) room.events = room.events.slice(-MAX_EVENTS);
  return room.events[room.events.length - 1];
}

export function newRoom({ now = Date.now(), taken = [], rand, boardId = "3x3" } = {}) {
  const code = randomCode(rand, taken);
  const seed = randomSeed(rand);
  return createRoom({ code, seed, boardId, now });
}

export function seatOf(room, connId) {
  if (!connId) return null;
  if (room.seats.x === connId) return "x";
  if (room.seats.o === connId) return "o";
  return null;
}

export function seatOfToken(room, token) {
  if (!token) return null;
  if (room.tokens.x && room.tokens.x === token) return "x";
  if (room.tokens.o && room.tokens.o === token) return "o";
  return null;
}

export function full(room) {
  return Boolean(room.seats.x && room.seats.o);
}

// A token that matches a seat claims that seat again; an unseen token takes the
// first free seat and remembers where it sat.
export function join(room, connId, token = "", issue = () => "") {
  if (!room) return { ok: false, error: "no-room" };
  const existing = seatOf(room, connId);
  if (existing) return { ok: true, seat: existing, token: room.tokens[existing] };

  const claimed = seatOfToken(room, token);
  if (claimed) {
    room.seats[claimed] = connId;
    event(room, "returned", claimed);
    return { ok: true, seat: claimed, token: room.tokens[claimed] };
  }
  const free = room.seats.x ? (room.seats.o ? null : "o") : "x";
  if (!free) return { ok: false, error: "room-full" };
  const fresh = token || issue();
  room.seats[free] = connId;
  room.tokens[free] = fresh;
  room.votes[free] = false;
  event(room, "joined", free);
  return { ok: true, seat: free, token: fresh };
}

// A socket drop keeps the token, so the same link rejoins the same seat; an
// explicit leave (THOÁT) forgets it, so the seat is really free.
export function leave(room, connId, forget = false) {
  if (!room) return false;
  const seat = seatOf(room, connId);
  if (!seat) return false;
  room.seats[seat] = null;
  room.votes[seat] = false;
  if (forget) room.tokens[seat] = "";
  event(room, "left", seat);
  return true;
}

export function start(room) {
  if (!room) return { ok: false, error: "no-room" };
  if (room.started && !room.game.over) return { ok: false, error: "already-started" };
  if (!room.seats.x || !room.seats.o) return { ok: false, error: "waiting" };
  room.game = createGame({ classic: room.classic, boardId: room.boardId, champions: { ...room.picks }, seed: room.seed, mutator: mutatorForSeed(room.seed) });
  room.rand = seedRand(room.seed);
  room.started = true;
  room.moves = 0;
  room.votes = { x: false, o: false };
  room.touched = Date.now();
  event(room, "started");
  return { ok: true };
}

// A pick belongs to a seat and locks when the match starts. A reconnect keeps
// the pick because it lives on the room, not on the connection.
export function pick(room, connId, championId) {
  if (!room) return { ok: false, error: "no-room" };
  const seat = seatOf(room, connId);
  if (!seat) return { ok: false, error: "not-a-player" };
  if (room.started) return { ok: false, error: "started" };
  room.picks[seat] = normalizeChampion(championId);
  room.touched = Date.now();
  event(room, "picked", seat);
  return { ok: true, seat, champion: room.picks[seat] };
}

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

// A vote to play again: the room restarts only when both seats voted, and only
// after the match is over.
export function vote(room, connId) {
  if (!room) return { ok: false, error: "no-room" };
  const seat = seatOf(room, connId);
  if (!seat) return { ok: false, error: "not-a-player" };
  if (!room.game.over) return { ok: false, error: "not-over" };
  room.votes[seat] = true;
  event(room, "voted", seat);
  if (room.votes.x && room.votes.o) {
    const seed = randomSeed();
    room.seed = seed;
    room.game = createGame({ classic: room.classic, boardId: room.boardId, champions: { ...room.picks }, seed, mutator: mutatorForSeed(seed) });
    room.rand = seedRand(seed);
    room.started = true;
    room.moves = 0;
    room.votes = { x: false, o: false };
    room.touched = Date.now();
    event(room, "restarted");
    return { ok: true, restarted: true, seed };
  }
  return { ok: true, restarted: false };
}

export function rematch(room, seed = room.seed) {
  if (!room) return { ok: false, error: "no-room" };
  room.seed = seed;
  room.game = createGame({ classic: room.classic, boardId: room.boardId, champions: { ...room.picks }, seed, mutator: mutatorForSeed(seed) });
  room.rand = seedRand(seed);
  room.started = true;
  room.moves = 0;
  room.votes = { x: false, o: false };
  room.touched = Date.now();
  return { ok: true };
}

export function phaseOf(room) {
  if (!room) return "none";
  if (!full(room)) return room.started ? "dropped" : "waiting";
  if (!room.started) return "waiting";
  return room.game.over ? "over" : "playing";
}

export function status(room) {
  return {
    started: room.started,
    full: full(room),
    over: room.game.over,
    turn: room.game.turn,
    moves: room.moves,
    phase: phaseOf(room),
    votes: { ...room.votes },
  };
}

// What both seats render. The client never re-runs the rules in a room: it
// paints this snapshot, tape and events included, so the two papers cannot drift.
export function snapshot(room, seat = null) {
  return {
    code: room.code,
    boardId: room.boardId,
    seat,
    seed: room.seed,
    classic: room.classic,
    started: room.started,
    picks: { ...room.picks },
    seats: { x: Boolean(room.seats.x), o: Boolean(room.seats.o) },
    status: status(room),
    events: room.events.map((line) => ({ ...line })),
    game: {
      board: room.game.board.slice(),
      mutator: room.game.mutator ? { ...room.game.mutator } : null,
      meters: { ...room.game.meters },
      paperLimit: room.game.paperLimit,
      meterThreshold: room.game.meterThreshold,
      powerChance: room.game.powerChance,
      blockedPowers: room.game.blockedPowers ? room.game.blockedPowers.slice() : [],
      champions: room.game.champions ? { ...room.game.champions } : null,
      championUsed: room.game.championUsed ? JSON.parse(JSON.stringify(room.game.championUsed)) : null,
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
