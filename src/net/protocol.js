// The wire between two browsers and the room server. One module owns the
// message shapes, their validators and the deterministic power sequence, so the
// client and the server cannot disagree about a field name.
//
// Nothing here touches a DOM, a socket or a clock.

export const PROTOCOL = 1;

export const MSG = {
  hello: "hello",
  created: "created",
  joined: "joined",
  create: "create",
  vote: "vote",
  pick: "pick",
  leave: "leave",
  left: "left",
  join: "join",
  start: "start",
  move: "move",
  snapshot: "snapshot",
  refused: "refused",
  left: "left",
  error: "error",
  ping: "ping",
  pong: "pong",
};

export const SEAT = { X: "x", O: "o", SPECTATOR: "watch" };

const SEATS = [SEAT.X, SEAT.O, SEAT.SPECTATOR];

export function encode(type, payload = {}) {
  return JSON.stringify({ t: type, v: PROTOCOL, ...payload });
}

export function decode(raw) {
  if (typeof raw !== "string" || raw.length > 8192) return { ok: false, error: "bad frame" };
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, error: "bad json" };
  }
  if (!value || typeof value !== "object" || typeof value.t !== "string") {
    return { ok: false, error: "bad message" };
  }
  const type = value.t;
  const known = Object.values(MSG).includes(type);
  if (!known) return { ok: false, error: "unknown type" };
  if (value.v !== undefined && value.v !== PROTOCOL) return { ok: false, error: "protocol mismatch" };
  return { ok: true, message: value };
}

export function validCode(code) {
  return typeof code === "string" && /^[A-Z0-9]{4}$/.test(code);
}

export function validCell(cell) {
  return Number.isInteger(cell) && cell >= 0 && cell <= 8;
}

export function validSeat(seat) {
  return SEATS.includes(seat);
}

export const BOARD_IDS = ["3x3", "10x10"];

export function validBoard(id) {
  return BOARD_IDS.includes(id);
}

export function validSeed(seed) {
  return Number.isInteger(seed) && seed >= 100000 && seed <= 999999;
}

export function validSnapshot(snap) {
  return Boolean(
    snap &&
      typeof snap === "object" &&
      Array.isArray(snap.board) &&
      snap.board.length === 9 &&
      snap.board.every((cell) => cell === null || typeof cell === "string") &&
      typeof snap.turn === "string" &&
      Array.isArray(snap.tape)
  );
}

// A deterministic stream from a match code, so both seats derive the same power
// rolls: the same seed and the same move count always print the same strip.
export function seedRand(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(rand = Math.random) {
  return 100000 + Math.floor(rand() * 900000);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(rand = Math.random, codeToAvoid = []) {
  for (let tries = 0; tries < 200; tries += 1) {
    let code = "";
    for (let i = 0; i < 4; i += 1) code += ALPHABET[Math.floor(rand() * ALPHABET.length)];
    if (!codeToAvoid.includes(code)) return code;
  }
  return "ZZZZ";
}

export function inviteLink(location, code, server) {
  const base = location
    ? `${location.origin}${location.pathname}`.replace(/\?$/, "")
    : "";
  const query = new URLSearchParams();
  if (base && base.startsWith("http")) {
    query.set("room", code);
    if (server) query.set("server", server);
    return `${base}?${query.toString()}`;
  }
  query.set("room", code);
  return `?${query.toString()}`;
}
