// The online server: the app's static files and the room socket on one port,
// with no dependency. `PORT=4310 node server.mjs` picks a port.
//
// The socket is hand-rolled on node:http and node:crypto: the upgrade handshake,
// text frames, ping, pong and close, and nothing else. Every move goes through
// `server/room.mjs`, which calls the same rules the offline game uses.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStatic } from "./server/static.mjs";
import {
  createRoom,
  newRoom,
  join,
  leave,
  start,
  applyMove,
  rematch,
  vote,
  snapshot,
  seatOf,
  idle,
  MAX_IDLE_MS,
} from "./server/room.mjs";
import { MSG, encode, decode, validCell, validCode, validBoard, PROTOCOL, randomSeed } from "./src/net/protocol.js";
import { isChampionId } from "./src/champions.js";
import { pick as pickChampion } from "./server/room.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const serveStatic = createStatic(ROOT);
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

const rooms = new Map();
const conns = new Map();
let nextConn = 1;

/* ---------- frames ---------- */

function acceptKey(key) {
  return createHash("sha1").update(key + GUID).digest("base64");
}

function frame(opcode, payload) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  const length = body.length;
  let header;
  if (length < 126) {
    header = Buffer.from([0x80 | opcode, length]);
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  return Buffer.concat([header, body]);
}

function send(conn, type, payload) {
  if (!conn || conn.socket.destroyed) return;
  try {
    conn.socket.write(frame(0x1, encode(type, payload)));
  } catch {
    conn.socket.destroy();
  }
}

function sendRaw(conn, opcode, payload = Buffer.alloc(0)) {
  if (!conn || conn.socket.destroyed) return;
  try {
    conn.socket.write(frame(opcode, payload));
  } catch {
    conn.socket.destroy();
  }
}

// One parse per data event; a partial frame stays in `conn.buffer` for the next
// chunk. Returns the list of complete {opcode, payload} frames.
function takeFrames(conn, chunk) {
  conn.buffer = Buffer.concat([conn.buffer, chunk]);
  const out = [];
  for (;;) {
    const buf = conn.buffer;
    if (buf.length < 2) break;
    const fin = (buf[0] & 0x80) !== 0;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let length = buf[1] & 0x7f;
    let offset = 2;
    if (length === 126) {
      if (buf.length < 4) break;
      length = buf.readUInt16BE(2);
      offset = 4;
    } else if (length === 127) {
      if (buf.length < 10) break;
      length = Number(buf.readBigUInt64BE(2));
      offset = 10;
    }
    if (length > 1024 * 1024) {
      conn.buffer = Buffer.alloc(0);
      conn.socket.destroy();
      return out;
    }
    if (buf.length < offset + (masked ? 4 : 0) + length) break;
    if (!masked) {
      conn.socket.destroy();
      return out;
    }
    const mask = buf.subarray(offset, offset + 4);
    offset += 4;
    const payload = Buffer.alloc(length);
    for (let i = 0; i < length; i += 1) payload[i] = buf[offset + i] ^ mask[i % 4];
    conn.buffer = buf.subarray(offset + length);
    out.push({ opcode, payload, fin });
  }
  return out;
}

/* ---------- rooms ---------- */

function roomFor(code) {
  return rooms.get(code) || null;
}

function ensureRoom(code) {
  if (!roomFor(code)) rooms.set(code, createRoom({ code, seed: randomSeed() }));
  return roomFor(code);
}

function broadcast(room) {
  const seats = [
    ["x", room.seats.x],
    ["o", room.seats.o],
  ];
  for (const [seat, connId] of seats) {
    const conn = conns.get(connId);
    if (!conn) continue;
    const snap = snapshot(room, seat);
    send(conn, MSG.snapshot, { snapshot: snap });
  }
}

function touch(conn) {
  if (conn && conn.room) conn.room.touched = Date.now();
}

function handle(conn, raw) {
  const { ok, message, error } = decode(raw);
  if (!ok) {
    send(conn, MSG.error, { error });
    return;
  }
  touch(conn);
  const type = message.t;

  if (type === MSG.hello) {
    conn.name = typeof message.name === "string" ? message.name.slice(0, 14) : "";
    send(conn, MSG.hello, { proto: PROTOCOL, name: conn.name });
    return;
  }

  if (type === MSG.ping) {
    send(conn, MSG.pong, { at: message.at ?? Date.now() });
    return;
  }

  if (type === MSG.rematch) {
    const room = conn.room;
    if (!room) return send(conn, MSG.refused, { error: "no-room" });
    const seat = seatOf(room, conn.id);
    if (!seat) return send(conn, MSG.refused, { error: "not-a-player" });
    const seed = Number.isInteger(message.seed) ? message.seed : randomSeed();
    rematch(room, seed);
    broadcast(room);
    return;
  }

  if (type === MSG.create) {
    const boardId = validBoard(message.boardId) ? message.boardId : "3x3";
    const room = newRoom({ taken: [...rooms.keys()], boardId });
    rooms.set(room.code, room);
    const result = join(room, conn.id, "", () => randomUUID());
    conn.room = room;
    conn.seat = result.seat;
    send(conn, MSG.created, { code: room.code, boardId: room.boardId, seat: result.seat, seed: room.seed, token: result.token, proto: PROTOCOL });
    broadcast(room);
    return;
  }

  if (type === MSG.join) {
    const code = typeof message.code === "string" ? message.code.toUpperCase() : "";
    if (!validCode(code)) return send(conn, MSG.refused, { error: "bad-code" });
    const room = ensureRoom(code);
    if (message.boardId && validBoard(message.boardId) && message.boardId !== room.boardId) {
      return send(conn, MSG.refused, { error: "wrong-board", code });
    }
    const result = join(room, conn.id, typeof message.token === "string" ? message.token : "", () => randomUUID());
    if (!result.ok) return send(conn, MSG.refused, { error: result.error, code });
    conn.room = room;
    conn.seat = result.seat;
    send(conn, MSG.joined, { code: room.code, boardId: room.boardId, seat: result.seat, seed: room.seed, token: result.token, proto: PROTOCOL });
    // Not the start: both seats pick a champion first, then the host presses
    // BẮT ĐẦU, which is what carries the picks into the game.
    broadcast(room);
    return;
  }

  if (type === MSG.pick) {
    const room = conn.room;
    if (!room) return send(conn, MSG.refused, { error: "no-room" });
    if (!isChampionId(message.champion)) return send(conn, MSG.refused, { error: "bad-champion" });
    const result = pickChampion(room, conn.id, message.champion);
    if (!result.ok) return send(conn, MSG.refused, { error: result.error });
    broadcast(room);
    return;
  }

  if (type === MSG.vote) {
    const room = conn.room;
    if (!room) return send(conn, MSG.refused, { error: "no-room" });
    const result = vote(room, conn.id);
    if (!result.ok) return send(conn, MSG.refused, { error: result.error });
    broadcast(room);
    return;
  }

  if (type === MSG.leave) {
    const room = conn.room;
    if (!room) return send(conn, MSG.refused, { error: "no-room" });
    leave(room, conn.id, true);
    conn.seat = null;
    send(conn, MSG.left, { code: room.code });
    if (!room.seats.x && !room.seats.o) rooms.delete(room.code);
    else broadcast(room);
    return;
  }

  if (type === MSG.move) {
    const room = conn.room;
    if (!room) return send(conn, MSG.refused, { error: "no-room" });
    const cell = message.cell;
    if (!validCell(cell)) return send(conn, MSG.refused, { error: "bad-cell" });
    const result = applyMove(room, conn.id, cell);
    if (!result.ok) return send(conn, MSG.refused, { error: result.error, cell });
    broadcast(room);
    return;
  }

  if (type === MSG.start) {
    const room = conn.room;
    if (!room) return send(conn, MSG.refused, { error: "no-room" });
    const result = start(room);
    if (!result.ok) return send(conn, MSG.refused, { error: result.error });
    broadcast(room);
    return;
  }

  send(conn, MSG.error, { error: "unhandled" });
}

function upgrade(req, socket) {
  const key = req.headers["sec-websocket-key"];
  if (!key || req.headers.upgrade?.toLowerCase() !== "websocket") {
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    return;
  }
  const headers = [
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${acceptKey(key)}`,
    "\r\n",
  ];
  socket.write(headers.join("\r\n"));

  const conn = { id: `c${nextConn++}`, socket, buffer: Buffer.alloc(0), room: null, name: "", alive: true, lastPong: Date.now() };
  conns.set(conn.id, conn);

  socket.on("data", (chunk) => {
    for (const part of takeFrames(conn, chunk)) {
      if (part.opcode === 0x8) {
        socket.destroy();
        return;
      }
      if (part.opcode === 0x9) {
        sendRaw(conn, 0xa, part.payload);
        continue;
      }
      if (part.opcode === 0xa) {
        conn.lastPong = Date.now();
        continue;
      }
      if (part.opcode !== 0x1) continue;
      if (!part.fin) continue;
      try {
        handle(conn, part.payload.toString("utf8"));
      } catch (error) {
        // A bad frame or a bug in one message must not take the whole room down.
        send(conn, MSG.error, { error: "server-error" });
        console.error("handle failed:", error && error.message);
      }
    }
  });
  socket.on("close", () => {
    conns.delete(conn.id);
    if (conn.room) {
      leave(conn.room, conn.id);
      if (!conn.room.seats.x && !conn.room.seats.o) rooms.delete(conn.room.code);
      else broadcast(conn.room);
    }
  });
  socket.on("error", () => socket.destroy());
}

/* ---------- the http side ---------- */

const server = createServer(async (req, res) => {
  const path = (req.url || "/").split("?")[0];
  if (path === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, players: conns.size }));
    return;
  }
  if (path === "/ws") {
    res.writeHead(426, { "content-type": "text/plain; charset=utf-8" });
    res.end("upgrade required");
    return;
  }
  const roomMatch = path.match(/^\/room\/([A-Z0-9]{4})\/?$/);
  if (roomMatch) {
    const room = ensureRoom(roomMatch[1]);
    if (!full(room)) rooms.set(room.code, room);
  }
  const served = await serveStatic(req, res);
  if (!served) {
    try {
      const index = await readFile(resolve(ROOT, "index.html"));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(index);
    } catch {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("not found");
    }
  }
});

function full(room) {
  return Boolean(room.seats.x && room.seats.o);
}

server.on("upgrade", (req, socket) => {
  if ((req.url || "").split("?")[0] !== "/ws") {
    socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
    return;
  }
  upgrade(req, socket);
});

// A proxy in front of the app drops an idle socket, so both ends say something
// every 25 seconds and a socket that has not answered for a minute is closed.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (idle(room, now, MAX_IDLE_MS)) rooms.delete(code);
  }
  for (const conn of conns.values()) {
    if (now - conn.lastPong > 60000) {
      conn.socket.destroy();
      continue;
    }
    sendRaw(conn, 0x9, Buffer.from("hb"));
  }
}, 25 * 1000).unref();

// Render sends SIGTERM on a restart: say goodbye instead of leaving browsers to
// time out, and close the http server so the port frees at once.
function shutdown() {
  for (const conn of conns.values()) {
    try {
      conn.socket.destroy();
    } catch {
      // A dead socket needs no goodbye.
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

// Room messages are commands from a seat; the HTTP routes are read-only.
server.on("listening", () => {
  const { port } = server.address();
  console.log(`MÁY CỜ 09 on http://127.0.0.1:${port}`);
  console.log(`room socket: ws://127.0.0.1:${port}/ws`);
});

const wanted = Number(process.env.PORT || 4173);
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    server.listen(process.env.PORT ? 0 : wanted + 1, process.env.PORT ? undefined : "127.0.0.1");
    return;
  }
  throw error;
});
server.listen(wanted, process.env.PORT ? "0.0.0.0" : "127.0.0.1");
