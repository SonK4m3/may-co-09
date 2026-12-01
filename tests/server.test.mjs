// The real server, started as a child process, with two Node WebSocket clients:
// the host creates, the guest joins, the room starts itself, the same moves
// land on both sides, and an out-of-turn move is refused.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function startServer(t) {
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => {
    try {
      child.kill();
    } catch {
      // An already dead child needs no kill.
    }
  });
  let buffer = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
  });
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const match = buffer.match(/on http:\/\/127\.0\.0\.1:(\d+)/);
    if (match) return { port: Number(match[1]), child };
    await sleep(650);
  }
  throw new Error(`server did not print a port:\n${buffer}`);
}

function client(port, onMessage) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const box = { ws, messages: [], waiters: [] };
  ws.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    box.messages.push(message);
    if (onMessage) onMessage(message);
    box.waiters = box.waiters.filter((waiter) => {
      if (waiter.predicate(message)) {
        waiter.resolve(message);
        return false;
      }
      return true;
    });
  };
  box.waitFor = (predicate, ms = 4000) =>
    new Promise((resolve, reject) => {
      const hit = box.messages.find(predicate);
      if (hit) return resolve(hit);
      const timer = setTimeout(() => reject(new Error("timed out waiting for a message")), ms);
      box.waiters.push({
        predicate,
        resolve: (message) => {
          clearTimeout(timer);
          resolve(message);
        },
      });
    });
  box.send = (message) => ws.send(JSON.stringify(message));
  return box;
}

test("two clients play one room through the real server", async (t) => {
  const { port } = await startServer(t);
  const host = client(port);
  const guest = client(port);
  await Promise.all([once(host.ws, "open"), once(guest.ws, "open")]);

  host.send({ t: "hello", v: 1 });
  host.send({ t: "create", v: 1 });
  await sleep(650);
  const created = host.messages.find((m) => m.t === "created");
  assert.ok(created, "the host gets a room code");
  assert.match(created.code, /^[A-Z0-9]{4}$/);
  assert.equal(created.seat, "x");

  guest.send({ t: "join", v: 1, code: created.code });
  await sleep(700);
  const joined = guest.messages.find((m) => m.t === "joined");
  assert.ok(joined, "the guest gets a seat");
  assert.equal(joined.seat, "o");
  assert.equal(host.messages.filter((m) => m.t === "snapshot" && m.snapshot.started).length, 0, "the room waits for both picks and the start");

  host.send({ t: "pick", v: 1, champion: "shield" });
  guest.send({ t: "pick", v: 1, champion: "tailor" });
  await sleep(700);
  const picked = host.messages.filter((m) => m.t === "snapshot").pop();
  assert.deepEqual(picked.snapshot.picks, { x: "shield", o: "tailor" }, "both seats see both picks before the start");
  assert.equal(picked.snapshot.started, false);

  host.send({ t: "start", v: 1 });
  await sleep(700);
  const startSnap = host.messages.filter((m) => m.t === "snapshot" && m.snapshot.started).pop();
  assert.ok(startSnap, "the host starts with both picks");
  assert.deepEqual(startSnap.snapshot.game.champions, { x: "shield", o: "tailor" }, "the match carries both champions");
  assert.equal(startSnap.snapshot.seats.o, true);

  host.send({ t: "move", v: 1, cell: 4 });
  await sleep(650);
  const hostSnaps = host.messages.filter((m) => m.t === "snapshot");
  const guestSnaps = guest.messages.filter((m) => m.t === "snapshot");
  const lastHost = hostSnaps[hostSnaps.length - 1];
  const lastGuest = guestSnaps[guestSnaps.length - 1];
  assert.deepEqual(lastHost.snapshot.game.board, lastGuest.snapshot.game.board, "both seats see the same board");
  assert.deepEqual(lastHost.snapshot.game.tape, lastGuest.snapshot.game.tape, "both seats see the same tape");
  assert.equal(lastHost.snapshot.game.board[4], 1, "the host mark is on the board");
  assert.equal(lastHost.snapshot.game.turn, lastGuest.snapshot.game.turn);

  const beforeWrong = host.messages.filter((m) => m.t === "snapshot").pop();
  host.send({ t: "move", v: 1, cell: 0 });
  await sleep(650);
  const refused = host.messages.find((m) => m.t === "refused");
  assert.ok(refused, "an out-of-turn move is refused");
  assert.equal(refused.error, "out-of-turn");
  const afterWrong = host.messages.filter((m) => m.t === "snapshot").pop();
  assert.deepEqual(afterWrong.snapshot.game.board, beforeWrong.snapshot.game.board, "a refused move leaves the board alone");

  // The room rolls powers from its seed, so the guest takes any empty cell the
  // snapshot shows rather than a fixed index, and both seats must agree after it.
  const freeCell = lastHost.snapshot.game.board.findIndex((value) => value === 0 || value === null);
  assert.notEqual(freeCell, -1, "the board still has a free cell");
  guest.send({ t: "move", v: 1, cell: freeCell });
  await sleep(650);
  const afterGuest = host.messages.filter((m) => m.t === "snapshot").pop();
  const guestAfter = guest.messages.filter((m) => m.t === "snapshot").pop();
  assert.equal(afterGuest.snapshot.game.board.some((value) => value === 2), true, "the guest mark lands on the board both seats see");
  assert.deepEqual(afterGuest.snapshot.game.board, guestAfter.snapshot.game.board, "the guest's own snapshot agrees");
  assert.equal(afterGuest.snapshot.game.turns > 1, true, "the room counted the turn");

  host.ws.send("not json");
  await sleep(650);
  const error = host.messages.find((m) => m.t === "error");
  assert.ok(error, "a bad frame is answered");
  assert.equal(host.ws.readyState, 1, "a bad frame does not kill the connection");
});
test("a third client is refused and the app is served from the same port", async (t) => {
  const { port } = await startServer(t);
  const app = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(app.status, 200);
  const html = await app.text();
  assert.match(html, /MÁY CỜ/);

  const host = client(port);
  await once(host.ws, "open");
  host.send({ t: "create", v: 1 });
  const created = await host.waitFor((m) => m.t === "created");
  const guest = client(port);
  const third = client(port);
  await Promise.all([once(guest.ws, "open"), once(third.ws, "open")]);
  guest.send({ t: "join", v: 1, code: created.code });
  await guest.waitFor((m) => m.t === "joined");
  third.send({ t: "join", v: 1, code: created.code });
  const refused = await third.waitFor((m) => m.t === "refused");
  assert.equal(refused.error, "room-full");
});
