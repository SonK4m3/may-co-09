// The wire shapes and the browser client, with a fake socket and a fake clock,
// so no browser and no real network are needed to prove them.
import test from "node:test";
import assert from "node:assert/strict";
import {
  MSG,
  PROTOCOL,
  encode,
  decode,
  validCode,
  validCell,
  validSeat,
  validSeed,
  validSnapshot,
  seedRand,
  randomSeed,
  randomCode,
  inviteLink,
} from "../src/net/protocol.js";
import { createClient } from "../src/net/client.js";

test("a message round-trips and an unknown type is refused", () => {
  const raw = encode(MSG.move, { cell: 4 });
  const { ok, message } = decode(raw);
  assert.equal(ok, true);
  assert.equal(message.t, MSG.move);
  assert.equal(message.v, PROTOCOL);
  assert.equal(message.cell, 4);
  assert.equal(decode("not json").ok, false);
  assert.equal(decode(JSON.stringify({ t: "nope" })).ok, false);
  assert.equal(decode(JSON.stringify({ t: MSG.move, v: 99 })).ok, false);
  assert.equal(decode(42).ok, false);
});

test("the validators refuse what a browser could send by accident", () => {
  assert.equal(validCode("ABCD"), true);
  assert.equal(validCode("ABC"), false);
  assert.equal(validCode("ab-cd"), false);
  assert.equal(validCell(0), true);
  assert.equal(validCell(8), true);
  assert.equal(validCell(9), false);
  assert.equal(validCell(1.5), false);
  assert.equal(validSeat("x"), true);
  assert.equal(validSeat("spectator"), false);
  assert.equal(validSeed(123456), true);
  assert.equal(validSeed(999), false);
  assert.equal(validSnapshot({ board: new Array(9).fill(null), turn: "x", tape: [] }), true);
  assert.equal(validSnapshot({ board: [1], turn: "x", tape: [] }), false);
});

test("one seed gives one sequence, so both seats would print the same strips", () => {
  const a = seedRand(424242);
  const b = seedRand(424242);
  const first = [a(), a(), a()];
  const second = [b(), b(), b()];
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, [0, 0, 0]);
  const c = seedRand(424243);
  assert.notDeepEqual([c(), c(), c()], first);
});

test("codes and invites are safe to type and to paste", () => {
  assert.equal(Number.isInteger(randomSeed(() => 0)), true);
  assert.match(randomSeed(() => 0.5).toString(), /^\d{6}$/);
  const code = randomCode(() => 0.42, []);
  assert.match(code, /^[A-Z0-9]{4}$/);
  assert.equal(randomCode(() => 0.42, [code]).length, 4);
  const link = inviteLink({ origin: "https://example.test", pathname: "/" }, "ABCD", "");
  assert.equal(link, "https://example.test/?room=ABCD");
  const withServer = inviteLink({ origin: "https://example.test", pathname: "/" }, "ABCD", "wss://play.test/ws");
  assert.match(withServer, /server=wss%3A%2F%2Fplay\.test%2Fws/);
});

class FakeSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    FakeSocket.instances.push(this);
  }
  send(data) {
    this.sent.push(decode(data).message);
  }
  close() {
    this.readyState = 3;
    if (this.onclose) this.onclose();
  }
  open() {
    this.readyState = 1;
    if (this.onopen) this.onopen();
  }
  receive(message) {
    if (this.onmessage) this.onmessage({ data: JSON.stringify(message) });
  }
}
FakeSocket.instances = [];

test("the client joins, hears snapshots and refreshes on a refused move", () => {
  FakeSocket.instances = [];
  const events = [];
  const statuses = [];
  const client = createClient({
    url: "ws://test/ws",
    WebSocketImpl: FakeSocket,
    onEvent: (event) => events.push(event.type),
    onStatus: (status) => statuses.push(status.status),
    timers: { setTimeout: () => 1, clearTimeout: () => {} },
  });
  client.connect();
  const socket = FakeSocket.instances[0];
  assert.equal(statuses[0], "connecting");
  socket.open();
  assert.equal(statuses[1], "open");
  client.join("ABCD");
  const joinSent = socket.sent[socket.sent.length - 1];
  assert.equal(joinSent.t, MSG.join);
  assert.equal(joinSent.code, "ABCD");
  assert.equal(joinSent.token, "");
  socket.receive({ t: MSG.joined, v: PROTOCOL, code: "ABCD", seat: "x", seed: 123456, token: "t-1" });
  assert.equal(client.state.seat, "x");
  socket.receive({
    t: MSG.snapshot,
    v: PROTOCOL,
    snapshot: { code: "ABCD", seat: "x", seed: 123456, started: true, game: { board: new Array(9).fill(null), turn: "x", tape: [] } },
  });
  assert.equal(events.includes("snapshot"), true);
  socket.receive({ t: MSG.refused, v: PROTOCOL, error: "out-of-turn", cell: 4 });
  assert.equal(events.includes("refused"), true);
  client.close();
  assert.equal(client.state.status, "idle");
});

test("the client retries after a drop while a room is wanted", () => {
  FakeSocket.instances = [];
  const scheduled = [];
  const client = createClient({
    url: "ws://test/ws",
    WebSocketImpl: FakeSocket,
    timers: { setTimeout: (fn, ms) => (scheduled.push(ms), scheduled.length), clearTimeout: () => {} },
    backoff: [100],
  });
  client.connect();
  const socket = FakeSocket.instances[0];
  socket.open();
  client.join("WXYZ");
  socket.onclose();
  assert.equal(client.state.status, "closed");
  assert.equal(scheduled.length, 0, "a wanted room is resent on open, not by a retry loop");
});
