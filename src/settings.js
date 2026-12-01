// The settings of one machine, in one place: defaults, validation, the saved
// shape (which must keep V1 and V2 values), and the one write that applies the
// theme to the document.
//
// The store and the document are injected, so the module is testable in Node.

import { KEYS, readJson, writeJson } from "./store.js";
import { DEFAULT_BOARD, isBoardId } from "./board.js";
import { DEFAULT_CHAMPION, isChampionId } from "./champions.js";

export const DEFAULTS = {
  mode: "machine",
  level: "normal",
  boardId: DEFAULT_BOARD,
  championId: DEFAULT_CHAMPION,
  theme: "night",
  sound: false,
  classic: false,
  server: "",
  name: "",
  announce: true,
};

const MODES = ["machine", "two", "online"];
const LEVELS = ["easy", "normal", "hard"];
const THEMES = ["night", "day"];

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

export function normalize(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    mode: pick(source.mode, MODES, DEFAULTS.mode),
    boardId: isBoardId(source.boardId) ? source.boardId : DEFAULTS.boardId,
    championId: isChampionId(source.championId) ? source.championId : DEFAULTS.championId,
    level: pick(source.level, LEVELS, DEFAULTS.level),
    theme: pick(source.theme, THEMES, DEFAULTS.theme),
    sound: source.sound === true,
    classic: source.classic === true,
    server: typeof source.server === "string" ? source.server.trim() : "",
    name: typeof source.name === "string" ? source.name.slice(0, 14) : "",
    announce: source.announce !== false,
  };
}

export function loadSettings(store) {
  return normalize(readJson(store, KEYS.settings, {}));
}

export function saveSettings(store, settings) {
  return writeJson(store, KEYS.settings, normalize(settings));
}

export function applyTheme(doc, settings) {
  if (doc && doc.documentElement) doc.documentElement.dataset.theme = settings.theme;
}

// A server address from the URL wins once, then lives in settings. An empty
// value means the app is served by the same process as the room socket.
export function serverFromSearch(search) {
  try {
    const value = new URLSearchParams(search || "").get("server");
    if (!value) return null;
    const url = new URL(value);
    return url.protocol === "ws:" || url.protocol === "wss:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function socketUrl(settings, location) {
  if (settings.server) return settings.server;
  if (!location) return "";
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${location.host}/ws`;
}
