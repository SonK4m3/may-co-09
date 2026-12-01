// The local player profile: a name, a face for the machine to show, and what
// this browser remembers about the player's matches. No account, no network,
// nothing leaves the machine.
//
// The saved shape is the shape the panel reads, and it must stay small:
//
//   {
//     name: "BẠN",
//     face: 0,
//     createdAt: 0,
//     stats: {
//       "3x3":   { matches: 0, wins: 0, losses: 0, draws: 0, powers: { bomb: 3 } },
//       "10x10": { matches: 0, wins: 0, losses: 0, draws: 0, powers: {} }
//     }
//   }
//
// `powers` counts how many times a power was printed for this player. The keys
// are power ids and stay open: this module never needs the power catalogue, so
// a new power appears in an old profile without a migration.
//
// Everything is pure: the store is injected (memoryStore() from src/store.js in
// tests), and every write returns a new profile instead of mutating one.

import { readJson, writeJson } from "./store.js";

export const PROFILE_KEY = "mayco09.profile";

export const DEFAULT_NAME = "BẠN";

// The boards a profile keeps stats for. This must stay in sync with src/board.js
// (BOARDS.small.id / BOARDS.large.id); it is copied here rather than imported so
// the profile module has no dependency on the board module and an old profile
// never gains a board just because another file shipped first.
export const BOARD_IDS = ["3x3", "10x10"];

// The six faces the machine can wear. The id is stable and the panel draws the
// face from it; the label is the Vietnamese name shown in the picker.
export const FACES = [
  { id: "led", label: "MẮT LED" },
  { id: "dial", label: "MẶT ĐỒNG HỒ" },
  { id: "tape", label: "CUỘN GIẤY" },
  { id: "gear", label: "BÁNH RĂNG" },
  { id: "bulb", label: "BÓNG ĐÈN" },
  { id: "antenna", label: "ĂNG-TEN" },
];

const OUTCOMES = ["win", "loss", "draw"];
const NAME_MAX = 14;
const FACE_MIN = 0;
const FACE_MAX = FACES.length - 1;
// Ids that would poison a plain object if they came out of localStorage.
const UNSAFE_KEYS = ["__proto__", "constructor", "prototype"];

export function statBlock() {
  return { matches: 0, wins: 0, losses: 0, draws: 0, powers: {} };
}

function emptyStats() {
  return Object.fromEntries(BOARD_IDS.map((board) => [board, statBlock()]));
}

export function defaultProfile() {
  return { name: DEFAULT_NAME, face: 0, createdAt: 0, stats: emptyStats() };
}

// A saved count is kept only when it is a positive integer; everything else is
// repaired to zero rather than guessed at.
function count(value) {
  return Number.isInteger(value) && value > 0 ? value : 0;
}

function cleanName(value) {
  if (typeof value !== "string") return DEFAULT_NAME;
  const name = value.trim().slice(0, NAME_MAX).trim();
  return name || DEFAULT_NAME;
}

// Out-of-range faces clamp to the wheel, a face that is not a number falls back
// to the first one, and a fractional index rounds down.
function cleanFace(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const face = Math.trunc(number);
  return Math.min(FACE_MAX, Math.max(FACE_MIN, face));
}

function isPowerId(id) {
  return (
    typeof id === "string" &&
    id.length > 0 &&
    id.length <= 40 &&
    !UNSAFE_KEYS.includes(id)
  );
}

// recordMatch accepts either plain power ids or tape entries ({ power: id }), so
// the panel can hand it what the printer printed without mapping first.
function powerIdOf(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object" && typeof entry.power === "string") {
    return entry.power;
  }
  return null;
}

function cleanPowers(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const entries = [];
  for (const [id, value] of Object.entries(source)) {
    if (!isPowerId(id)) continue;
    const times = count(value);
    if (times > 0) entries.push([id, times]);
  }
  return Object.fromEntries(entries);
}

function cleanBlock(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    matches: count(source.matches),
    wins: count(source.wins),
    losses: count(source.losses),
    draws: count(source.draws),
    powers: cleanPowers(source.powers),
  };
}

// Anything can be in localStorage after a bad write, an old version or a user
// poking it by hand. Whatever comes in, this returns a profile the panel can
// read without a guard.
export function normalizeProfile(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const statsSource =
    source.stats && typeof source.stats === "object" && !Array.isArray(source.stats)
      ? source.stats
      : {};
  const stats = {};
  for (const board of BOARD_IDS) stats[board] = cleanBlock(statsSource[board]);
  return {
    name: cleanName(source.name),
    face: cleanFace(source.face),
    createdAt: count(source.createdAt),
    stats,
  };
}

// The module takes either a raw Web Storage store (getItem/setItem, what
// readJson, writeJson and memoryStore() use) or the small { read, write }
// adapter src/ui.js builds. Both paths end in the same readJson / writeJson
// call, so there is still one parser and one key.
function readSaved(store) {
  if (store && typeof store.getItem === "function") return readJson(store, PROFILE_KEY, {});
  if (store && typeof store.read === "function") return store.read(PROFILE_KEY, {});
  return {};
}

export function loadProfile(store) {
  return normalizeProfile(readSaved(store));
}

export function saveProfile(store, profile) {
  const value = normalizeProfile(profile);
  if (store && typeof store.setItem === "function") return writeJson(store, PROFILE_KEY, value);
  if (store && typeof store.write === "function") return store.write(PROFILE_KEY, value) !== false;
  return false;
}

// One finished match: matches always go up by one, then the outcome and the
// powers that appeared. An unknown board or outcome changes nothing.
export function recordMatch(profile, boardId, outcome, powerIds = []) {
  const base = normalizeProfile(profile);
  if (!BOARD_IDS.includes(boardId) || !OUTCOMES.includes(outcome)) return base;
  const block = base.stats[boardId];
  const powers = { ...block.powers };
  for (const entry of Array.isArray(powerIds) ? powerIds : []) {
    const id = powerIdOf(entry);
    if (!isPowerId(id)) continue;
    powers[id] = count(powers[id]) + 1;
  }
  const next = {
    matches: block.matches + 1,
    wins: block.wins + (outcome === "win" ? 1 : 0),
    losses: block.losses + (outcome === "loss" ? 1 : 0),
    draws: block.draws + (outcome === "draw" ? 1 : 0),
    powers,
  };
  return { ...base, stats: { ...base.stats, [boardId]: next } };
}

export function renameProfile(profile, name) {
  const base = normalizeProfile(profile);
  if (typeof name !== "string") return base;
  return { ...base, name: cleanName(name) };
}

export function setFace(profile, index) {
  const base = normalizeProfile(profile);
  const face = Number(index);
  if (!Number.isFinite(face)) return base;
  return { ...base, face: cleanFace(face) };
}

// Clear the record but keep who is playing: a reset is the same player starting
// their stats over, not a new profile.
export function resetProfile(profile) {
  const base = normalizeProfile(profile);
  return {
    name: base.name,
    face: base.face,
    createdAt: base.createdAt,
    stats: emptyStats(),
  };
}
