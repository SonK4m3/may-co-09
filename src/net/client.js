// The browser's side of a room: connect, retry, join, and hand messages to a
// view that renders them. The socket and the clock are injected, so a test can
// drive it with a fake socket and no browser.

import { MSG, decode, encode } from "./protocol.js";

export function createClient({ url, WebSocketImpl = null, onEvent = () => {}, onStatus = () => {}, timers = null, backoff = [800, 1600, 3200, 6400, 12000] }) {
  const Impl = WebSocketImpl || (typeof WebSocket !== "undefined" ? WebSocket : null);
  const clock = timers || {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
  };
  const state = {
    status: "idle", // idle | connecting | open | closed | failed
    room: null,
    seat: null,
    snapshot: null,
    error: null,
    attempts: 0,
    name: "",
  };
  let socket = null;
  let retry = null;
  let wanted = { create: false, join: null };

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

  function schedule() {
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
      if (wanted.create) {
        wanted.create = false;
        rawSend(MSG.create, {});
      } else if (wanted.join) {
        const code = wanted.join;
        wanted.join = null;
        rawSend(MSG.join, { code });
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
        state.seat = message.seat;
        emit(type, { code: message.code, seat: message.seat, seed: message.seed });
        return;
      }
      if (type === MSG.snapshot) {
        state.snapshot = message.snapshot;
        emit("snapshot", { snapshot: message.snapshot });
        return;
      }
      if (type === MSG.refused) {
        emit("refused", { error: message.error, cell: message.cell });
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
      if (state.status === "closed") return;
      setStatus("closed");
      if (!wanted.create && !wanted.join && state.attempts > 0) schedule();
    };
    socket.onerror = () => {
      setStatus("closed", "socket-error");
    };
  }

  function connect() {
    state.attempts = 0;
    open();
  }

  function join(code) {
    state.room = code;
    wanted.join = code;
    if (state.status === "open") {
      wanted.join = null;
      rawSend(MSG.join, { code });
      return;
    }
    if (state.status !== "connecting") open();
  }

  function create() {
    wanted.create = true;
    if (state.status === "open") {
      wanted.create = false;
      rawSend(MSG.create, {});
      return;
    }
    if (state.status !== "connecting") open();
  }

  function move(cell) {
    return rawSend(MSG.move, { cell });
  }

  function startMatch() {
    return rawSend(MSG.start, {});
  }

  function rematch(seed) {
    return rawSend(MSG.rematch, seed ? { seed } : {});
  }

  function leave() {
    if (socket) {
      try {
        socket.close(1000, "bye");
      } catch {
        // The close frame is best effort; the state is what matters.
      }
      socket = null;
    }
    state.room = null;
    state.seat = null;
    state.snapshot = null;
    wanted = { create: false, join: null };
    setStatus("idle");
  }

  function close() {
    if (retry) {
      clock.clearTimeout(retry);
      retry = null;
    }
    leave();
  }

  return {
    state,
    connect,
    create,
    join,
    move,
    startMatch,
    rematch,
    leave,
    close,
    get socket() {
      return socket;
    },
  };
}
