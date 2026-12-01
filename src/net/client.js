// The browser's side of a room: connect, rejoin after a drop, join, vote, leave,
// and hand messages to a view that renders them. The socket, the clock and the
// storage are injected, so a test drives it with fakes and no browser.
//
// A seat is remembered by a token per room: after a drop the client says the
// same token and the server gives the same seat back.

import { MSG, decode, encode } from "./protocol.js";

const TOKENS_KEY = "mayco09.rooms";

export function createClient({
  url,
  WebSocketImpl = null,
  onEvent = () => {},
  onStatus = () => {},
  timers = null,
  backoff = [700, 1400, 2800, 5600, 9000],
  storage = null,
}) {
  const Impl = WebSocketImpl || (typeof WebSocket !== "undefined" ? WebSocket : null);
  const clock = timers || {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
  };
  const store = storage || defaultStorage();

  const state = {
    status: "idle", // idle | connecting | open | closed | failed
    room: null,
    boardId: "3x3",
    seat: null,
    token: "",
    snapshot: null,
    error: null,
    attempts: 0,
    joined: false,
    name: "",
  };
  let socket = null;
  let retry = null;
  let want = null; // {type:"create"} | {type:"join", code}

  function tokens() {
    try {
      const raw = store.getItem(TOKENS_KEY);
      const map = raw ? JSON.parse(raw) : {};
      return map && typeof map === "object" ? map : {};
    } catch {
      return {};
    }
  }

  function rememberToken(code, token) {
    if (!code || !token) return;
    const map = tokens();
    map[code] = token;
    try {
      store.setItem(TOKENS_KEY, JSON.stringify(map));
    } catch {
      // A browser that cannot store still plays; only the auto-rejoin is lost.
    }
  }

  function knownToken(code) {
    return tokens()[code] || "";
  }

  function emit(type, payload) {
    try {
      onEvent({ type, ...payload });
    } catch {
      // A view that throws must not take the socket down with it.
    }
  }

  function setStatus(next, error = null) {
    state.status = next;
    state.error = error;
    try {
      onStatus({ status: next, error, state });
    } catch {
      // see emit
    }
  }

  function rawSend(type, payload) {
    if (!socket || socket.readyState !== 1) return false;
    try {
      socket.send(encode(type, payload));
      return true;
    } catch {
      return false;
    }
  }

  function sendJoin() {
    if (!state.room) return false;
    const token = state.token || knownToken(state.room);
    return rawSend(MSG.join, { code: state.room, token });
  }

  function scheduleRejoin() {
    if (!Impl || state.attempts >= backoff.length + 1) {
      setStatus("failed", "no-server");
      return;
    }
    const wait = backoff[Math.min(state.attempts, backoff.length - 1)];
    state.attempts += 1;
    retry = clock.setTimeout(() => {
      retry = null;
      open();
    }, wait);
  }

  function open() {
    if (!Impl || !url) {
      setStatus("failed", "no-socket");
      return;
    }
    setStatus("connecting");
    try {
      socket = new Impl(url);
    } catch {
      setStatus("failed", "bad-url");
      return;
    }
    socket.onopen = () => {
      state.attempts = 0;
      setStatus("open");
      rawSend(MSG.hello, { name: state.name });
      if (want && want.type === "create") {
        const ask = want.boardId;
        want = null;
        rawSend(MSG.create, ask ? { boardId: ask } : {});
      } else if (want && want.type === "join") {
        const code = want.code;
        want = null;
        rawSend(MSG.join, { code, token: knownToken(code) });
      } else if (state.joined) {
        sendJoin();
      }
    };
    socket.onmessage = (event) => {
      const { ok, message } = decode(typeof event.data === "string" ? event.data : "");
      if (!ok) {
        emit("error", { error: message?.error || "bad-frame" });
        return;
      }
      const type = message.t;
      if (type === MSG.created || type === MSG.joined) {
        state.room = message.code;
        state.boardId = message.boardId || "3x3";
        state.seat = message.seat;
        setTimeout(flushPick, 0);
        state.token = typeof message.token === "string" ? message.token : "";
        state.joined = true;
        rememberToken(message.code, state.token);
        emit(type, { code: message.code, seat: message.seat, seed: message.seed, token: state.token });
        return;
      }
      if (type === MSG.snapshot) {
        state.snapshot = message.snapshot;
        if (message.snapshot && message.snapshot.code === state.room) state.joined = true;
        emit("snapshot", { snapshot: message.snapshot });
        return;
      }
      if (type === MSG.refused) {
        emit("refused", { error: message.error, cell: message.cell });
        return;
      }
      if (type === MSG.left) {
        state.joined = false;
        state.seat = null;
        state.snapshot = null;
        emit("left", { code: message.code });
        return;
      }
      if (type === MSG.error) {
        emit("error", { error: message.error });
        return;
      }
      emit(type, message);
    };
    socket.onclose = () => {
      socket = null;
      if (state.status === "idle") return;
      setStatus("closed");
      if (state.joined || want) {
        emit("lost", { room: state.room });
        scheduleRejoin();
      }
    };
    socket.onerror = () => setStatus("closed", "socket-error");
  }

  function connect() {
    state.attempts = 0;
    open();
  }

  function create(boardId) {
    want = { type: "create", boardId };
    if (state.status === "open") {
      want = null;
      rawSend(MSG.create, boardId ? { boardId } : {});
      return;
    }
    if (state.status !== "connecting") open();
  }

  function join(code) {
    if (!code) return;
    state.room = code;
    state.token = knownToken(code);
    want = { type: "join", code };
    if (state.status === "open") {
      want = null;
      rawSend(MSG.join, { code, token: state.token });
      return;
    }
    if (state.status !== "connecting") open();
  }

  function move(cell) {
    return rawSend(MSG.move, { cell });
  }

  let pendingPick = null;

  function pick(champion) {
    if (state.status === "open" && state.joined) return rawSend(MSG.pick, { champion });
    pendingPick = champion;
    return false;
  }

  function flushPick() {
    if (pendingPick && state.status === "open" && state.joined) {
      rawSend(MSG.pick, { champion: pendingPick });
      pendingPick = null;
    }
  }

  function startMatch() {
    return rawSend(MSG.start, {});
  }

  function vote() {
    return rawSend(MSG.vote, {});
  }

  function rematch(seed) {
    return rawSend(MSG.rematch, seed ? { seed } : {});
  }

  function leave() {
    if (state.joined) rawSend(MSG.leave, {});
    leaveLocal();
  }

  function leaveLocal() {
    state.joined = false;
    state.seat = null;
    state.snapshot = null;
    state.room = null;
    setStatus("idle");
  }

  function close() {
    if (retry) {
      clock.clearTimeout(retry);
      retry = null;
    }
    if (socket) {
      try {
        socket.close(1000, "bye");
      } catch {
        // The close frame is best effort; the state is what matters.
      }
      socket = null;
    }
    state.status = "idle";
    state.joined = false;
    state.seat = null;
    state.snapshot = null;
    state.room = null;
  }

  return {
    state,
    connect,
    create,
    join,
    move,
    startMatch,
    vote,
    rematch,
    pick,
    leave,
    close,
    get socket() {
      return socket;
    },
  };
}

// sessionStorage, not localStorage: two tabs of one browser are two players,
// and a reload keeps this tab the same player.
function defaultStorage() {
  try {
    window.sessionStorage.setItem("__mayco09_probe__", "1");
    window.sessionStorage.removeItem("__mayco09_probe__");
    return window.sessionStorage;
  } catch {
    const data = {};
    return {
      getItem: (key) => (key in data ? data[key] : null),
      setItem: (key, value) => {
        data[key] = String(value);
      },
    };
  }
}
