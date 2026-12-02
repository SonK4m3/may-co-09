// The screen. Every rule lives in src/rules.js and src/powers.js; this file
// only plays those steps one at a time so the machine can show what happened.

import {
  createGame,
  placeMark,
  rollFor,
  applyPower,
  endTurn,
  EMPTY,
  X,
  O,
  MAX_TURNS,
} from "./rules.js";
import { chooseMove } from "./ai.js";
import {
  TAPE,
  TURN,
  RESULT,
  POWERS,
  RULES,
  SIDE,
  CODEX,
  SEED,
  DAILY,
  SETTINGS,
  TAPE_CLASSIC,
  cellLabel,
} from "./copy.js";
import { POWER_CHANCE } from "./powers.js";
import { enabled } from "./features.js";
import { mulberry32, randomSeed, seedFromSearch, todaySeed, linkForSeed, labelForSeed } from "./seeded.js";
import * as codex from "./codex.js";
import { POWER_ORDER, FAMILY_LABELS } from "./powers.js";
import { CHAMPIONS, DEFAULT_CHAMPION, championById } from "./champions.js";
import { MUTATORS, mutatorForSeed, mutatorById } from "./mutators.js";
import { winSegment, pipState, ghostMark } from "./feel.js";
import * as profileStore from "./profile.js";
import { PROFILE, BOARD, EFFECT, CHAMPION, MUTATOR } from "./copy.js";
import { ICONS, SIDE_ICONS } from "./icons.js";
import { browserStore, readJson, writeJson, KEYS } from "./store.js";
import { loadSettings, saveSettings as persistSettings, applyTheme, socketUrl } from "./settings.js";
import * as dailyStore from "./daily.js";
import { createAudio } from "./audio.js";
import { createClient } from "./net/client.js";
import { MSG, inviteLink, validCode } from "./net/protocol.js";
import { drawQr } from "./net/qr.js";
import { planPlacement, planResolution, effectClass, planDuration } from "./effects.js";
import { boardOf } from "./board.js";

const $ = (sel) => document.querySelector(sel);
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduced ? Math.min(ms * 0.2, 70) : ms));

/* ---------- dev hook: ?debug=0.2,0.01 feeds the roll a fixed sequence ------- */
function queuedRng(list) {
  let i = 0;
  return () => {
    const value = list[Math.min(i, list.length - 1)] ?? 0.99;
    i += 1;
    return value;
  };
}
const debugList = new URLSearchParams(location.search).get("debug");
const debugRng = debugList
  ? queuedRng(debugList.split(",").map((n) => Number(n)).filter((n) => Number.isFinite(n)))
  : null;

const hasSeed = enabled("seed");
const hasCodex = enabled("codex");
let matchSeed = hasSeed ? seedFromSearch(location.search) ?? randomSeed() : null;
let rollRng = debugRng ?? (hasSeed ? mulberry32(matchSeed) : Math.random);

/* ---------- dom ---------- */
const dom = {
  machine: $("#machine"),
  board: $("#board"),
  bezel: $("#bezel"),
  scan: $("#scan"),
  status: $("#status"),
  laneX: $("#laneX"),
  laneO: $("#laneO"),
  drum: $("#drum"),
  drumItem: $("#drumItem"),
  tape: $("#tape"),
  tapeLive: $("#tapeLive"),
  powerLed: $("#powerLed"),
  tallyWin: $("#tallyWin"),
  tallyLoss: $("#tallyLoss"),
  tallyDraw: $("#tallyDraw"),
  newBtn: $("#newBtn"),
  winline: $("#winline"),
  winlineSeg: $("#winlineSeg"),
  pipsX: $("#pipsX"),
  pipsO: $("#pipsO"),
  mutatorBtn: $("#mutatorBtn"),
  mutatorName: $("#mutatorName"),
  mutatorRule: $("#mutatorRule"),
  mutatorBlock: $("#mutatorBlock"),
  championChip: $("#championChip"),
  championChipName: $("#championChipName"),
  modeSwitch: $("#modeSwitch"),
  levelSwitch: $("#levelSwitch"),
  rulesBtn: $("#rulesBtn"),
  rulesDialog: $("#rulesDialog"),
  rulesIntro: $("#rulesIntro"),
  rulesPowers: $("#rulesPowers"),
  rulesNotes: $("#rulesNotes"),
  rulesClose: $("#rulesClose"),
  sheetNew: $("#sheetNew"),
  tallyReset: $("#tallyReset"),
  overlay: $("#resultOverlay"),
  resultKicker: $("#resultKicker"),
  resultTitle: $("#resultTitle"),
  resultSub: $("#resultSub"),
  resultList: $("#resultList"),
  resultCode: $("#resultCode"),
  resultDaily: $("#resultDaily"),
  copyResultBtn: $("#copyResultBtn"),
  settingsBlock: $("#settingsBlock"),
  profileBlock: $("#profileBlock"),
  onlineBtn: $("#onlineBtn"),
  onlineDialog: $("#onlineDialog"),
  onlineStatus: $("#onlineStatus"),
  onlineCode: $("#onlineCode"),
  onlineSeats: $("#onlineSeats"),
  onlinePicks: $("#onlinePicks"),
  ticket: $("#ticket"),
  qrCanvas: $("#qrCanvas"),
  paperEvents: $("#paperEvents"),
  onlineActions: $("#onlineActions"),
  onlineAgain: $("#onlineAgain"),
  onlineLeave: $("#onlineLeave"),
  onlineInvite: $("#onlineInvite"),
  onlineNote: $("#onlineNote"),
  onlineJoin: $("#onlineJoin"),
  onlineJoinBtn: $("#onlineJoinBtn"),
  onlineCreate: $("#onlineCreate"),
  onlineStart: $("#onlineStart"),
  onlineRematch: $("#onlineRematch"),
  onlineCopy: $("#onlineCopy"),
  onlineServer: $("#onlineServer"),
  onlineClose: $("#onlineClose"),
  copyBtn: $("#copyBtn"),
  todayBtn: $("#todayBtn"),
  codexLine: $("#codexLine"),
  codexReset: $("#codexReset"),
  rematchBtn: $("#rematchBtn"),
  closeResult: $("#closeResult"),
};

/* ---------- persisted bits ---------- */
const raw = browserStore();
const store = {
  read: (key, fallback) => readJson(raw, key, fallback),
  write: (key, value) => writeJson(raw, key, value),
};

let settings = loadSettings(raw);

// The theme is applied before the first paint, so nothing flashes.
applyTheme(document, settings);

let tally = store.read("mayco09.tally", { win: 0, loss: 0, draw: 0 });

/* ---------- sound: two short cues, off until the switch is on ---------- */

const sound = createAudio(() => settings.sound);
const cue = (kind) => sound.cue(kind);



function readDaily() {
  return dailyStore.readDaily(store.read(KEYS.daily, {}));
}

function isDailyMatch() {
  return hasSeed && matchSeed === todaySeed();
}

function streakToday() {
  return dailyStore.streakIfPlayed(readDaily(), todaySeed());
}

// A day counts when a daily match is played to its end, and counts once.
function recordDaily() {
  if (mode === "online") return;
  if (!hasSeed || !isDailyMatch() || !game.over) return;
  const day = todaySeed();
  const outcome = dailyStore.dayOutcome(game.winner, X, O);
  const { daily, changed } = dailyStore.recordDaily(store.read(KEYS.daily, {}), day, outcome);
  if (changed) store.write(KEYS.daily, daily);
}

/* ---------- the room ---------- */

let online = null;
let onlineRoom = null;
let onlineSeat = null;
let onlineSnap = null;
let onlinePickRoom = "";
let onlineAutoTried = false;

let matchMutator = null;
let matchDrawSeed = 0;

// The draw: one mutator per match, from the match seed, kept for the whole match.
function drawMutator(seed) {
  matchDrawSeed = Number.isFinite(seed) ? seed : randomSeed();
  matchMutator = mutatorForSeed(matchDrawSeed);
  return { mutator: matchMutator, seed: matchDrawSeed };
}

function paintMutator() {
  const mutator = game.mutator || (matchMutator ? mutatorById(matchMutator) : null);
  if (!dom.mutatorBtn) return;
  dom.mutatorBtn.hidden = !mutator;
  if (!mutator) return;
  dom.mutatorName.textContent = mutator.name;
  dom.mutatorRule.textContent = mutator.short || mutator.rule;
  dom.mutatorBtn.title = mutator.rule;
  dom.mutatorBtn.classList.toggle("is-on", Boolean(game.mutator));
}

function roomState(snap) {
  const g = snap.game;
  const size = Math.round(Math.sqrt(g.board.length));
  return {
    boardId: snap.boardId || (size === 10 ? "10x10" : "3x3"),
    boardSize: size,
    winLength: size === 10 ? 4 : 3,
    paperLimit: g.paperLimit ?? (size === 10 ? 40 : 12),
    meterThreshold: g.meterThreshold ?? 3,
    powerChance: g.powerChance ?? 0.6,
    blockedPowers: g.blockedPowers ? g.blockedPowers.slice() : [],
    mutator: g.mutator ? { ...g.mutator } : null,
    meters: g.meters ? { ...g.meters } : { [X]: 0, [O]: 0 },
    classic: Boolean(g.classic),
    board: g.board.slice(),
    turn: g.turn,
    lastCell: null,
    over: Boolean(g.over),
    winner: g.winner ?? null,
    line: g.line ? g.line.slice() : null,
    skip: g.skip ?? null,
    silenced: g.silenced ?? null,
    turns: g.turns ?? 0,
    roll: null,
    hint: null,
    tape: g.tape.map((line) => ({ ...line })),
    powers: g.powers.map((line) => ({ ...line })),
    lastEvent: g.lastEvent ?? null,
  };
}

const EVENT_TEXT = {
  joined: "BẠN KIA ĐÃ VÀO",
  returned: "BẠN KIA ĐÃ VÀO LẠI",
  left: "BẠN KIA ĐÃ THOÁT",
  started: "VÁN BẮT ĐẦU",
  voted: "MỘT BÊN MUỐN CHƠI TIẾP",
  restarted: "VÁN MỚI",
};

let lastEventSeq = 0;

function paintEvents(events, mySeat = null) {
  if (!dom.paperEvents) return;
  const shown = (events || [])
    .filter((line) => EVENT_TEXT[line.type])
    // Your own arrivals are not news to you; the other seat's are.
    .filter((line) => !mySeat || !line.seat || line.seat !== mySeat || line.type === "voted")
    .slice(-3);
  dom.paperEvents.hidden = shown.length === 0;
  dom.paperEvents.innerHTML = shown
    .map((line) => `<p class="paper-event">${EVENT_TEXT[line.type]}</p>`)
    .join("");
  const newest = shown.length ? shown[shown.length - 1].seq : 0;
  if (newest > lastEventSeq) {
    lastEventSeq = newest;
    const last = shown[shown.length - 1];
    if (last && (last.type === "joined" || last.type === "returned")) cue("print");
  }
}

function paintTicket(code, link) {
  if (!dom.ticket) return;
  dom.ticket.hidden = !code;
  if (!code) return;
  const boxes = dom.onlineCode.querySelectorAll("span");
  [...code].forEach((ch, i) => {
    if (boxes[i]) boxes[i].textContent = ch;
  });
  if (dom.qrCanvas) {
    dom.qrCanvas.hidden = false;
    try {
      drawQr(dom.qrCanvas, link, { px: 190 });
    } catch {
      dom.qrCanvas.hidden = true;
    }
  }
}

function roomStatusText(snap) {
  if (!snap) return "CHƯA NỐI";
  if (snap.status && snap.status.phase === "dropped") return `PHÒNG ${snap.code} · BẠN KIA MẤT KẾT NỐI · CHỜ VÀO LẠI`;
  if (!snap.started) {
    if (!snap.seats.x || !snap.seats.o) return `PHÒNG ${snap.code} · CHỜ BẠN KIA VÀO`;
    return `PHÒNG ${snap.code} · SẴN SÀNG`;
  }
  if (snap.game.over) {
    if (snap.game.winner === 0) return `PHÒNG ${snap.code} · HÒA`;
    return `PHÒNG ${snap.code} · ${snap.game.winner === X ? "X" : "O"} THẮNG`;
  }
  const mine = `${snap.game.turn === X ? "X" : "O"}`;
  return `PHÒNG ${snap.code} · ĐẾN LƯỢT ${mine}`;
}

function paintOnline() {
  if (!dom.onlineDialog) return;
  const snap = onlineSnap;
  dom.onlineStatus.textContent = roomStatusText(snap);
  const code = onlineRoom || (snap && snap.code) || "";
  const link = code ? inviteLink(location, code, settings.server) : "";
  paintTicket(code, link);
  if (dom.onlineSeats) {
    if (snap && snap.seats) {
      const mine = snap.seat || onlineSeat || "x";
      const mySeat = mine === "x" ? "X" : "O";
      const otherSeat = mine === "x" ? "O" : "X";
      dom.onlineSeats.hidden = false;
      dom.onlineSeats.textContent = `BẠN · ${mySeat}   BẠN KIA · ${otherSeat} ${snap.seats[mine === "x" ? "o" : "x"] ? "(ĐÃ VÀO)" : "(CHƯA VÀO)"}`;
    } else {
      dom.onlineSeats.hidden = true;
    }
  }
  if (dom.onlinePicks) {
    const mine = snap && snap.seat ? snap.seat : onlineSeat || "x";
    const myPick = snap && snap.picks ? snap.picks[mine] : null;
    const rivalPick = snap && snap.picks ? snap.picks[mine === "x" ? "o" : "x"] : null;
    if (snap && snap.picks && !snap.started) {
      dom.onlinePicks.hidden = false;
      dom.onlinePicks.innerHTML =
        `<div class="picks__row"><span class="picks__who">${CHAMPION.you} · ${mine.toUpperCase()}</span><strong class="picks__name">${championById(myPick || settings.championId).name}</strong></div>` +
        `<div class="picks__row"><span class="picks__who">${CHAMPION.rival} · ${(mine === "x" ? "o" : "x").toUpperCase()}</span><strong class="picks__name">${rivalPick ? championById(rivalPick).name : CHAMPION.waiting}</strong></div>` +
        `<div class="champions champions--room">${CHAMPIONS.map(
          (champion) =>
            `<button type="button" class="champion ${champion.id === myPick ? "is-picked" : ""}" data-room-champion="${champion.id}" title="${champion.rule}">${champion.name}</button>`
        ).join("")}</div>`;
      if (myPick !== settings.championId && onlinePickRoom !== snap.code) {
        onlinePickRoom = snap.code;
        withServer((client) => client.pick(settings.championId), { quiet: true });
      }
    } else {
      dom.onlinePicks.hidden = true;
    }
  }
  if (code) {
    dom.onlineInvite.hidden = false;
    dom.onlineInvite.textContent = link;
    if (dom.onlineNote) dom.onlineNote.hidden = !/127\.0\.0\.1|localhost/.test(link);
  } else {
    dom.onlineInvite.hidden = true;
    if (dom.onlineNote) dom.onlineNote.hidden = true;
  }
  const full = Boolean(snap && snap.seats && snap.seats.x && snap.seats.o);
  dom.onlineStart.disabled = !full || Boolean(snap && snap.started && !snap.game.over);
  dom.onlineRematch.disabled = !snap || !snap.game.over;
}

function applyRoom(snap) {
  if (!snap || !snap.game) return;
  onlineSnap = snap;
  onlineRoom = snap.code;
  onlineSeat = snap.seat || onlineSeat;
  epoch += 1;
  busy = false;
  setBusy(false);
  mode = "online";
  game = roomState(snap);
  volumeHush();
  paintBoard();
  syncTapeMutator();
  flushTape();
  paintStatus();
  paintOnline();
  paintEvents(snap.events, snap.seat || onlineSeat);
  if (dom.onlineActions) {
    dom.onlineActions.hidden = mode !== "online";
    if (dom.onlineAgain && snap.status) {
      const mine = snap.seat || onlineSeat;
      const voted = snap.status.votes && mine ? snap.status.votes[mine === "x" ? "x" : "o"] : false;
      dom.onlineAgain.textContent = voted ? "ĐANG CHỜ BẠN KIA" : "CHƠI TIẾP";
      dom.onlineAgain.disabled = Boolean(voted) || !snap.game.over;
    }
    if (dom.onlineLeave) dom.onlineLeave.disabled = false;
  }
  if (game.over) {
    paintResult();
    showResult();
  } else if (!game.over) {
    hideResult();
  }
}

function volumeHush() {
  // Online boards are painted from a snapshot; nothing local should be mid-turn.
  dom.drum.classList.remove("is-hit", "is-miss");
  drumSet(null);
}

function onOnlineStatus({ status, error }) {
  if (!dom.onlineStatus) return;
  if (status === "connecting") dom.onlineStatus.textContent = "ĐANG NỐI…";
  if (status === "open") paintOnline();
  if (status === "closed") dom.onlineStatus.textContent = error === "socket-error" ? "MẤT KẾT NỐI · ĐANG VÀO LẠI…" : "ĐANG VÀO LẠI…";
  if (status === "failed") dom.onlineStatus.textContent = "KHÔNG CÓ MÁY CHỦ — CHƠI OFFLINE";
}

function onOnlineEvent(event) {
  if (event.type === "created" || event.type === "joined") {
    onlineRoom = event.code;
    onlineSeat = event.seat;
    paintOnline();
    return;
  }
  if (event.type === "snapshot") {
    applyRoom(event.snapshot);
    return;
  }
  if (event.type === "refused") {
    if (dom.onlineStatus) dom.onlineStatus.textContent = `TỪ CHỐI · ${event.error}`;
    return;
  }
  if (event.type === "error") {
    if (dom.onlineStatus) dom.onlineStatus.textContent = `LỖI · ${event.error}`;
  }
}

function ensureClient() {
  if (online) return online;
  online = createClient({
    url: socketUrl(settings, location),
    onEvent: onOnlineEvent,
    onStatus: onOnlineStatus,
  });
  return online;
}

// A known static host is answered without a request, so the console stays clean.
const STATIC_HOSTS = /(^|\.)(vercel\.app|netlify\.app|netlify\.com|github\.io|pages\.dev|web\.app|firebaseapp\.com|surge\.sh)$/;

function knownStaticHost() {
  return STATIC_HOSTS.test(location.hostname) && location.protocol === "https:";
}

// A host that is not known to be static gets one question: only a process
// running server.mjs answers it.
let probeCache = { at: 0, ready: false };

async function probeServer() {
  try {
    const answer = await fetch(new URL("healthz", location.href), { cache: "no-store" });
    if (!answer.ok) return false;
    const body = await answer.json();
    return body && body.ok === true;
  } catch {
    return false;
  }
}

// One question per quarter minute: the sheet opens, an action runs, and both
// read the same answer without a second request.
async function serverReady() {
  if (settings.server) return true;
  if (knownStaticHost()) return false;
  if (Date.now() - probeCache.at < 15000) return probeCache.ready;
  const ready = await probeServer();
  probeCache = { at: Date.now(), ready };
  return ready;
}

function offlineStatus() {
  if (dom.onlineStatus) {
    dom.onlineStatus.textContent = "CHƯA CÓ MÁY CHỦ — CHẠY node server.mjs HOẶC NHẬP ĐỊA CHỈ BÊN DƯỚI";
  }
}

// Every room action goes through here, so no action can open a socket on a
// host that cannot answer one.
async function withServer(action) {
  const ready = await serverReady();
  if (!ready) {
    offlineStatus();
    return null;
  }
  const client = ensureClient();
  if (client.state.status !== "open") client.connect();
  action(client);
  return client;
}

async function openOnline() {
  if (!dom.onlineDialog) return;
  paintOnline();
  const ready = await serverReady();
  if (!ready) offlineStatus();
  if (!dom.onlineDialog.open) dom.onlineDialog.showModal();
  const wanted = new URLSearchParams(location.search).get("room");
  if (wanted && validCode(wanted.toUpperCase()) && !onlineAutoTried) {
    onlineAutoTried = true;
    withServer((client) => client.join(wanted.toUpperCase()));
  }
}

/* ---------- state ---------- */
// A dev hook for screenshots: ?board=10x10 opens the big board without a click.
{
  const asked = new URLSearchParams(location.search).get("board");
  if (asked === "10x10" || asked === "3x3") settings.boardId = asked;
}
const bootDraw = drawMutator(hasSeed ? matchSeed : randomSeed());
let game = createGame({
  classic: settings.classic,
  boardId: settings.boardId,
  champions: { x: settings.championId, o: DEFAULT_CHAMPION },
  mutator: bootDraw.mutator,
  seed: bootDraw.seed,
});
let mode = settings.mode;
let level = settings.level;
let busy = false;

function setBusy(value) {
  busy = value;
  dom.machine.setAttribute("aria-busy", String(value));
}
let tapeRendered = 0;
// Every turn carries the epoch it started in, so a restart mid-animation makes
// the rest of that turn give up instead of writing into the new match.
let epoch = 0;
let receiptTimer = null;
const cellsDom = [];

/* ---------- board build ---------- */
// The face is built from the game, so the 10x10 board is the same code with a
// bigger number: no second screen, no second markup.
function buildBoard(size) {
  cellsDom.length = 0;
  dom.board.innerHTML = "";
  dom.board.dataset.size = String(size);
  dom.board.setAttribute("aria-label", size === 10 ? "Bàn cờ mười nhân mười" : "Bàn cờ ba nhân ba");
  for (let i = 0; i < size * size; i += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cell";
    cell.dataset.cell = String(i);
    cell.innerHTML = `<span class="cell__num">${i + 1}</span><span class="cell__mark"></span><span class="cell__ghost" aria-hidden="true"></span>`;
    cell.tabIndex = i === 0 ? 0 : -1;
    cell.addEventListener("click", () => onBoardTap(i));
    dom.board.append(cell);
    cellsDom.push(cell);
  }
}

buildBoard(game.boardSize);

// Keyboard play: Tab lands on the board, arrows walk the grid, Enter or Space
// places. One cell holds the tab stop at a time, so Tab does not walk 100 cells.
dom.board.addEventListener("keydown", (event) => {
  const cells = cellsDom;
  if (!cells.length) return;
  const current = cells.indexOf(document.activeElement);
  if (current < 0) return;
  const size = Math.round(Math.sqrt(cells.length));
  const col = current % size;
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size };
  if (event.key in moves) {
    if (event.key === "ArrowLeft" && col === 0) return;
    if (event.key === "ArrowRight" && col === size - 1) return;
    const next = current + moves[event.key];
    if (next < 0 || next >= cells.length) return;
    event.preventDefault();
    cells.forEach((cell) => { cell.tabIndex = -1; });
    cells[next].tabIndex = 0;
    cells[next].focus();
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    if (!busy && cells[current] && !cells[current].classList.contains("is-filled")) onBoardTap(current);
  }
});

/* ---------- painting ---------- */
function markHtml(value) {
  return value ? SIDE_ICONS[value] : "";
}

function paintBoard({ placed = null } = {}) {
  if (cellsDom.length !== game.board.length) buildBoard(game.boardSize);
  cellsDom.forEach((cell, i) => {
    const value = game.board[i];
    const mark = cell.querySelector(".cell__mark");
    const was = cell.dataset.value ? Number(cell.dataset.value) : EMPTY;
    if (was !== value) {
      mark.innerHTML = markHtml(value);
      cell.dataset.value = String(value);
      cell.classList.toggle("is-filled", value !== EMPTY);
      if (value !== EMPTY && placed === i) {
        cell.classList.add("just-placed", "is-ping");
        setTimeout(() => cell.classList.remove("just-placed"), 320);
        setTimeout(() => cell.classList.remove("is-ping"), 700);
      }
    }
    cell.classList.toggle("is-last", game.lastCell === i && !game.over);
    const ghost = cell.querySelector(".cell__ghost");
    if (ghost) ghost.textContent = value === EMPTY ? ghostMark(game.turn, game.over) : "";
    cell.classList.toggle("cell--o", value === O);
    cell.setAttribute(
      "aria-label",
      `Ô ${i + 1}, ${
        value === EMPTY ? "trống" : value === X ? "quân X" : "quân O"
      }`
    );
    cell.setAttribute("aria-disabled", String(value !== EMPTY || game.over || busy));
  });
  // MẮT THẦN and NHÌN keep one cell lit for the whole turn, so the hint is part
  // of the board paint and not a one-off animation.
  cellsDom.forEach((cell) => cell.classList.toggle("is-hint", game.hint === Number(cell.dataset.cell) && !game.over));
  paintMutator();
  paintChampionChip();
  paintPips();
  paintWinLine();
  paintStatus();
}

function sideWord(side) {
  if (mode === "machine") return side === X ? SIDE[X] : SIDE[O];
  return side === X ? "X" : "O";
}

// The champion chip keeps the chosen passive one look away during the match.
function paintChampionChip() {
  if (!dom.championChip || !dom.championChipName) return;
  const champion = championById(settings.championId);
  dom.championChipName.textContent = champion.name;
  dom.championChip.title = champion.rule;
}

function paintPips() {
  for (const [side, node] of [
    [X, dom.pipsX],
    [O, dom.pipsO],
  ]) {
    if (!node) continue;
    const state = pipState(game.meters, side, game.meterThreshold);
    node.querySelectorAll("i").forEach((dot, index) => {
      dot.hidden = index >= state.total;
      dot.classList.toggle("is-on", state.filled[index] === true);
    });
    node.setAttribute("aria-label", state.label);
  }
}

function hideWinLine() {
  if (!dom.winline) return;
  dom.winline.classList.remove("is-on");
  dom.bezel.classList.remove("is-won");
  if (dom.winlineSeg) {
    dom.winlineSeg.setAttribute("x1", "0");
    dom.winlineSeg.setAttribute("y1", "0");
    dom.winlineSeg.setAttribute("x2", "0");
    dom.winlineSeg.setAttribute("y2", "0");
  }
}

// The line runs between the first and the last winning cell's centres, so a row,
// a column and a diagonal all land on the right cells at any board size.
function paintWinLine() {
  if (!dom.winline || !dom.winlineSeg || !dom.bezel) return;
  if (!game.over || !Array.isArray(game.line) || !cellsDom.length) {
    hideWinLine();
    return;
  }
  const size = Math.round(Math.sqrt(game.board.length));
  const segment = winSegment(game.line, size);
  const first = cellsDom[game.line[0]];
  const last = cellsDom[game.line[game.line.length - 1]];
  if (!segment || !first || !last) {
    hideWinLine();
    return;
  }
  const bezel = dom.bezel.getBoundingClientRect();
  const a = first.getBoundingClientRect();
  const b = last.getBoundingClientRect();
  const x1 = a.left + a.width / 2 - bezel.left;
  const y1 = a.top + a.height / 2 - bezel.top;
  const x2 = b.left + b.width / 2 - bezel.left;
  const y2 = b.top + b.height / 2 - bezel.top;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const ink = getComputedStyle(document.documentElement).getPropertyValue(game.winner === X ? "--led" : "--accent").trim();
  dom.winline.setAttribute("viewBox", `0 0 ${Math.max(1, bezel.width)} ${Math.max(1, bezel.height)}`);
  dom.winlineSeg.setAttribute("x1", String(x1));
  dom.winlineSeg.setAttribute("y1", String(y1));
  dom.winlineSeg.setAttribute("x2", String(x2));
  dom.winlineSeg.setAttribute("y2", String(y2));
  dom.winlineSeg.style.stroke = ink || "currentColor";
  dom.winlineSeg.style.strokeWidth = String(Math.max(3, Math.min(9, bezel.width * 0.012)));
  dom.winlineSeg.style.setProperty("--win-len", String(length));
  dom.winlineSeg.style.strokeDasharray = String(length);
  dom.winlineSeg.style.strokeDashoffset = String(length);
  dom.bezel.classList.add("is-won");
  dom.winline.classList.remove("is-on");
  // restart the draw even when a second match wins on the same line
  void dom.winline.getBoundingClientRect();
  dom.winline.classList.add("is-on");
}

function paintStatus() {
  let text = "";
  let tone = "";
  if (game.over) {
    text = TURN.over;
    tone = "is-over";
  } else if (mode === "machine") {
    text = game.turn === X ? TURN.yours : TURN.theirs;
    tone = game.turn === X ? "is-yours" : "is-theirs";
  } else {
    text = game.turn === X ? TURN.twoPlayerX : TURN.twoPlayerO;
    tone = game.turn === X ? "is-yours" : "is-theirs";
  }
  dom.status.textContent = text;
  dom.status.className = `status ${tone}`;

  const flag = (side) => {
    if (game.skip === side) return "BĂNG";
    if (game.silenced === side) return "CÂM";
    return "";
  };
  [dom.laneX, dom.laneO].forEach((lane, index) => {
    const side = index === 0 ? X : O;
    lane.classList.toggle("is-active", !game.over && game.turn === side);
    const frozen = game.skip === side;
    const muted = game.silenced === side;
    lane.classList.toggle("is-frozen", frozen);
    lane.classList.toggle("is-muted", muted);
    let extra = lane.querySelector(".lane__flag");
    const label = flag(side);
    if (label && !extra) {
      extra = document.createElement("b");
      extra.className = "lane__flag";
      lane.append(extra);
    }
    if (extra) {
      if (label) extra.textContent = label;
      else extra.remove();
    }
  });
}

function paintTally() {
  dom.tallyWin.textContent = String(tally.win);
  dom.tallyLoss.textContent = String(tally.loss);
  dom.tallyDraw.textContent = String(tally.draw);
}

/* ---------- tape ---------- */
function emptyTapeEl() {
  const wrap = document.createElement("div");
  wrap.className = "tape__empty";
  const code = labelForSeed(todaySeed());
  const label = `${DAILY.title} · ${code}`;
  const streakCount = settings.classic ? 0 : streakToday();
  const streak = streakCount > 1 ? `<span class="tape__streak">${DAILY.streak(streakCount)}</span>` : "";
  const daily =
    hasSeed && !settings.classic
      ? `<button type="button" class="tape__today" data-daily="1" title="${SEED.chipTitle}">${label}</button>${streak}`
      : "";
  const emptyTitle = settings.classic ? TAPE_CLASSIC : "CHƯA IN GÌ";
  const emptyLine = settings.classic ? "Không gieo quyền năng. Tic tac toe như cũ." : "Bấm một ô để máy gieo.";
  wrap.innerHTML = `<span class="tape__empty-k">${emptyTitle}</span><span class="tape__empty-l">${emptyLine}</span>${daily}`;
  return wrap;
}

function mutatorStrip(mutator) {
  const first = document.createElement("div");
  first.className = "strip strip--mutator";
  first.dataset.mutator = mutator.id;
  first.innerHTML = `<div class="strip__head"><span class="strip__name">${MUTATOR.label}</span><span class="strip__stamp">LUẬT VÁN</span></div><p class="strip__rule">${mutator.name} — ${mutator.rule}</p>`;
  return first;
}

// The room changes the mutator under the same page, so the first tape line has
// to follow the game, not only the first draw.
function syncTapeMutator() {
  const mutator = game.mutator || (matchMutator ? mutatorById(matchMutator) : null);
  const current = dom.tape.querySelector(".strip--mutator");
  if (!mutator) {
    if (current) current.remove();
    return;
  }
  if (current && current.dataset.mutator === mutator.id) return;
  const first = mutatorStrip(mutator);
  if (current) current.replaceWith(first);
  else dom.tape.prepend(first);
}

function resetTape() {
  dom.tape.innerHTML = "";
  const mutator = game.mutator || (matchMutator ? mutatorById(matchMutator) : null);
  if (mutator) dom.tape.append(mutatorStrip(mutator));
  dom.tape.append(emptyTapeEl());
  dom.tape.classList.add("is-empty");
  tapeRendered = 0;
}

function effectLine(entry) {
  const { power, outcome } = entry;
  if (outcome === "dud") return `${TAPE.dud} — ${TAPE.dudNote}`;
  if (outcome === "none") return `${TAPE.swapNone} — ${TAPE.swapNoneNote}`;
  const label = (index) => (Number.isInteger(index) ? cellLabel(index) : "?");
  const targets = (entry.targets ?? []).filter(Number.isInteger);
  if (targets.length > 1) return `xoá ${targets.map(label).join(" và ")}`;
  if (entry.hint !== null && entry.hint !== undefined && Number.isInteger(entry.hint)) return `gợi ý ${label(entry.hint)}`;
  if (Number.isInteger(entry.from) && Number.isInteger(entry.to)) return `đổi ${label(entry.from)} với ${label(entry.to)}`;
  if (Number.isInteger(entry.target)) {
    if (power === "steal" || power === "lean") return `chiếm ${label(entry.target)}`;
    if (power === "bomb" || power === "shove" || power === "blast") return `xoá quân ở ${label(entry.target)}`;
    return `đặt thêm quân ở ${label(entry.target)}`;
  }
  if (entry.skip) return "đối thủ mất lượt kế tiếp";
  if (entry.silenced) return "đối thủ không gieo được lượt kế";
  if (entry.family === "bank" || entry.banked) {
    const meter = Number.isInteger(entry.meter) ? entry.meter : 0;
    return `nạp ${entry.banked ?? 1} điện${entry.paid ? `, đủ 3: nổ ngay` : ""} · meter ${meter}/3`;
  }
  return "";
}

function stripElement(entry) {
  const meta = document.createElement("div");
  meta.className = "strip__meta";
  const who = sideWord(entry.side ?? game.turn);
  meta.innerHTML = `<span>${who}</span><span>${
    Number.isInteger(entry.cell) ? cellLabel(entry.cell) : ""
  }</span>`;

  const wrap = document.createElement("div");
  wrap.className = "strip";

  if (entry.kind === "champion") {
    const champion = championById(entry.champion || DEFAULT_CHAMPION);
    wrap.classList.add("strip--champion");
    wrap.innerHTML = `
      <div class="strip__head">
        <span class="strip__name">${champion.name}</span>
        <span class="strip__stamp">NỘI TẠI</span>
      </div>
      <p class="strip__effect">→ ${champion.trigger}</p>`;
  } else if (entry.kind === "power") {
    const power = POWERS[entry.power];
    const stamp = entry.outcome === "applied" ? "ĐÃ IN" : entry.outcome === "dud" ? "HỤT" : "KHÔNG ĐỔI";
    wrap.classList.add("strip--power");
    wrap.dataset.power = entry.power;
    wrap.innerHTML = `
      <div class="strip__head">
        ${ICONS[entry.power] || ""}
        <span class="strip__name">${power ? power.name : entry.power}</span>
        <span class="strip__family">${power ? power.familyLabel : ""}</span>
        <span class="strip__stamp">${stamp}</span>
      </div>
      <p class="strip__rule">${power ? power.rule : ""}</p>
      <p class="strip__effect">→ ${effectLine(entry)}</p>`;
  } else {
    const table = {
      miss: [TAPE.miss, TAPE.missNote],
      silenced: [TAPE.silenced, TAPE.silencedNote],
      winNoRoll: [TAPE.winNoRoll, "bàn đã có hàng ba"],
      skip: [TAPE.skip, `${SIDE[entry.side] || ""} ${TAPE.skipNote}`],
      paper: [TAPE.paper, TAPE.paperNote],
      full: [TAPE.full, TAPE.fullNote],
    };
    const [name, note] = table[entry.kind] || ["", ""];
    if (!name) return null;
    wrap.classList.add("strip--miss");
    wrap.innerHTML = `
      <div class="strip__head"><span class="strip__name">${name}</span><span class="strip__note">${note}</span></div>`;
  }

  const box = document.createElement("div");
  box.append(meta, wrap);
  return box;
}

function flushTape() {
  if (game.tape.length < tapeRendered) {
    dom.tape.innerHTML = "";
    tapeRendered = 0;
  }
  if (!game.tape.length) return;
  const empty = dom.tape.querySelector(".tape__empty");
  if (empty) empty.remove();
  dom.tape.classList.remove("is-empty");
  for (let i = tapeRendered; i < game.tape.length; i += 1) {
    const el = stripElement(game.tape[i]);
    if (el) {
      const paper = el.querySelector(".strip") ?? el;
      paper.classList.add("is-tearing");
      setTimeout(() => paper.classList.remove("is-tearing"), 900);
      domePrint();
      dom.tape.insertBefore(el, dom.tape.firstChild);
    }
  }
  tapeRendered = game.tape.length;
  while (dom.tape.children.length > 6) dom.tape.lastElementChild.remove();
  // One announcement per printed line: the hidden live region carries only the
  // newest strip, so a screen reader does not hear the whole paper again.
  const newest = dom.tape.querySelector(".strip__head");
  if (newest && dom.tapeLive) dom.tapeLive.textContent = newest.innerText.replace(/\s+/g, " ").trim();
}

function printTapeOnly() {
  flushTape();
}

function domePrint() {
  cue("print");
}

/* ---------- drum ---------- */
function paintIdleDrum() {
  dom.drumItem.textContent = settings.classic ? TAPE_CLASSIC : "SẴN SÀNG";
}

function drumSet(power) {
  if (!power) {
    paintIdleDrum();
    return;
  }
  dom.drumItem.innerHTML = `${ICONS[power] || ""}<span>${POWERS[power]?.name || power}</span>`;
}

async function spinDrum(finalPower) {
  dom.drum.classList.remove("is-hit", "is-miss");
  dom.drum.classList.add("is-spinning");
  dom.powerLed.classList.add("is-pulsing");
  const dwell = reduced ? 40 : 470;
  let elapsed = 0;
  let delay = 46;
  let i = 0;
  while (elapsed < dwell) {
    drumSet(POWER_ORDER[i % POWER_ORDER.length]);
    await wait(delay);
    elapsed += delay;
    delay = Math.min(Math.round(delay * 1.18), 120);
    i += 1;
  }
  drumSet(finalPower);
  dom.drum.classList.remove("is-spinning");
  dom.drum.classList.add(finalPower ? "is-hit" : "is-miss");
  dom.powerLed.classList.remove("is-pulsing");
  await wait(finalPower ? 140 : 80);
}

/* ---------- scanner and winner line ---------- */
async function scanColumn(index) {
  const bezelRect = dom.bezel.getBoundingClientRect();
  const cellRect = cellsDom[index].getBoundingClientRect();
  dom.scan.style.left = `${cellRect.left - bezelRect.left}px`;
  dom.scan.style.width = `${cellRect.width}px`;
  const bar = dom.scan.firstElementChild;
  bar.style.animation = "none";
  void dom.scan.offsetWidth;
  bar.style.animation = "";
  dom.scan.classList.add("is-on");
  await wait(285);
  dom.scan.classList.remove("is-on");
}

// The winning three cells light up in a chase instead of a drawn line: a
// stroke across the middle covers the marks it is meant to celebrate.
function drawWinLine(line) {
  if (!line) return;
  line.forEach((index, order) => {
    const cell = cellsDom[index];
    cell.style.setProperty("--win-i", String(order));
    cell.classList.add("is-win");
  });
  dom.bezel.classList.add("bezel--won");
}

function clearWinLine() {
  dom.bezel.classList.remove("bezel--won");
  cellsDom.forEach((cell) => {
    cell.classList.remove("is-win");
    cell.style.removeProperty("--win-i");
  });
}

/* ---------- effects ---------- */
async function runEffect(cells, power, side) {
  const ink = side === O ? "var(--accent)" : "var(--led)";
  if (!cells || !cells.length) return;
  const clearing = cells.filter((c) => c.action === "clear");
  if (clearing.length) {
    clearing.forEach((c) => cellsDom[c.index].classList.add("is-clearing"));
    if (power === "bomb") dom.bezel.classList.add("is-shaking");
    await wait(300);
  }
  paintBoard();
  // The acted cells: one beat per cell the power touched, staggered in order.
  const acted = planResolution(cells, { reducedMotion: reduced });
  acted.forEach((step) => {
    const cell = cellsDom[step.index];
    if (!cell) return;
    cell.classList.add(...effectClass("acted", step.action).split(" "));
    setTimeout(() => cell.classList.remove(...effectClass("acted", step.action).split(" ")), step.delay + step.ms + 40);
  });
  cells.forEach((c) => {
    const cell = cellsDom[c.index];
    if (c.action === "hint") {
      cell.classList.add("is-hint");
      setTimeout(() => cell.classList.remove("is-hint"), 2800);
      return;
    }
    cell.style.setProperty("--burst-ink", ink);
    cell.classList.add("is-burst");
    if (c.action === "convert") cell.classList.add("is-converting");
    if (c.action === "add" || c.action === "in") cell.classList.add("is-popping");
  });
  await wait(360);
  cellsDom.forEach((cell) =>
    cell.classList.remove("is-clearing", "is-converting", "is-popping", "is-burst")
  );
  dom.bezel.classList.remove("is-shaking");
}

/* ---------- one turn ---------- */
async function runTurn(index, myEpoch) {
  if (mode === "online") {
    if (online) online.move(index);
    return;
  }
  const stale = () => myEpoch !== undefined && myEpoch !== epoch;
  const placed = placeMark(game, index);
  if (!placed.ok) return;
  game = placed.state;
  paintBoard({ placed: index });
  // The press: the chosen key reads as pressed before anything else happens.
  const press = planPlacement(index, { reducedMotion: reduced });
  if (press[0] && cellsDom[index]) {
    const cell = cellsDom[index];
    cell.classList.add(effectClass("press"));
    setTimeout(() => cell.classList.remove(effectClass("press")), press[0].ms + 20);
  }
  cue("key");
  await wait(120);
  if (stale()) return;
  await scanColumn(index);
  if (stale()) return;

  const rolled = rollFor(game, rollRng);
  game = rolled.state;
  printTapeOnly();

  await spinDrum(rolled.power);
  if (stale()) return;

  if (rolled.power) {
    const applied = applyPower(game, rolled.power);
    game = applied.state;
    printTapeOnly();
    await runEffect(applied.cells, rolled.power, game.turn);
    if (stale()) return;
  }

  if (stale()) return;
  finishTurn();
}

function finishTurn() {
  game = endTurn(game);
  flushTape();
  paintBoard();
  if (game.over) {
    paintStatus();
    if (game.line) drawWinLine(game.line);
    // The winning cells get a beat to glow before the receipt covers them.
    const delay = reduced ? 90 : 1250;
    if (receiptTimer) clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => {
      receiptTimer = null;
      showResult();
    }, delay);
  }
}

/* ---------- turns ---------- */
async function playFromTap(index) {
  if (busy || game.over) return;
  if (game.board[index] !== EMPTY) return;
  if (mode === "machine" && game.turn !== X) return;
  const myEpoch = epoch;
  setBusy(true);
  paintBoard();
  await runTurn(index, myEpoch);
  while (myEpoch === epoch && mode === "machine" && !game.over && game.turn === O) {
    await wait(reduced ? 40 : 380);
    if (myEpoch !== epoch) break;
    const move = chooseMove(game, level, Math.random);
    if (move === null) break;
    await runTurn(move, myEpoch);
  }
  if (myEpoch !== epoch) return;
  setBusy(false);
  paintBoard();
}

function onBoardTap(index) {
  playFromTap(index);
}

/* ---------- result ---------- */
function verdictText() {
  const machineMode = mode === "machine";
  if (game.winner === 0) {
    return game.lastEvent?.reason === "paper" ? RESULT.paper : RESULT.draw;
  }
  if (machineMode) return game.winner === X ? RESULT.win : RESULT.loss;
  return game.winner === X ? RESULT.xWin : RESULT.oWin;
}

function tallyResult() {
  if (mode !== "machine") return;
  if (mode === "online") {
    paintResult();
    return;
  }
  if (game.winner === 0) tally.draw += 1;
  else if (game.winner === X) tally.win += 1;
  else tally.loss += 1;
  store.write("mayco09.tally", tally);
  paintTally();
}

function showResult() {
  recordProfile();
  // A restart can land between the win and this timer firing; the receipt must
  // never describe a match that is no longer on the board.
  if (!game.over) return;
  const powers = game.powers;
  dom.resultKicker.textContent = `KẾT QUẢ · ${game.turns} LƯỢT`;
  dom.resultTitle.textContent = verdictText();
  dom.resultSub.textContent = powers.length
    ? `${powers.length} quyền năng trong ván này`
    : RESULT.noPowers;
  dom.resultList.innerHTML = "";
  for (const entry of powers) {
    const power = POWERS[entry.power];
    if (!power) continue;
    const li = document.createElement("li");
    li.innerHTML = `${ICONS[entry.power] || ""}<span>${power.name}</span><small>${sideWord(
      entry.side
    )}${entry.outcome === "dud" ? " · hụt" : entry.outcome === "none" ? " · không đổi" : ""}</small>`;
    dom.resultList.append(li);
  }

  if (hasSeed) {
    dom.resultCode.hidden = false;
    dom.resultCode.innerHTML = `<b>${SEED.label(labelForSeed(matchSeed))}</b> — ${SEED.hint}`;
    dom.copyBtn.hidden = false;
    dom.todayBtn.hidden = false;
    dom.copyBtn.textContent = SEED.copy;
  }
  recordDaily();
  if (hasSeed) {
    const daily = readDaily();
    const onDaily = mode !== "online" && isDailyMatch();
    dom.resultDaily.hidden = !onDaily;
    if (onDaily) {
      dom.resultDaily.textContent = DAILY.line(
        labelForSeed(todaySeed()),
        daily.lastDay === todaySeed() ? daily.streak : streakToday()
      );
    }
    dom.copyResultBtn.hidden = false;
    dom.copyResultBtn.textContent = DAILY.copy;
  }
  if (hasCodex) {
    if (mode !== "online") codex.record(store, game.powers);
    paintCodex();
  }
  tallyResult();
  dom.overlay.hidden = false;
  dom.rematchBtn.focus();
}

// The notebook of powers met, written into the rules sheet.
function paintCodex() {
  if (!hasCodex) return;
  const counts = codex.load(store);
  const { met, total } = codex.summary(counts);
  dom.codexLine.hidden = false;
  dom.codexReset.hidden = false;
  dom.codexLine.innerHTML = `<b>${CODEX.title}</b> · ${CODEX.met(met, total)}<i>${CODEX.note}</i>`;
  dom.rulesPowers.querySelectorAll("[data-power]").forEach((row) => {
    const slot = row.querySelector(".sheet__seen");
    if (!slot) return;
    const count = counts[row.dataset.power] || 0;
    slot.textContent = count > 0 ? CODEX.seen(count) : CODEX.unseen;
    slot.classList.toggle("is-seen", count > 0);
  });
}

function hideResult() {
  dom.overlay.hidden = true;
}

function applySeedToUrl(seed) {
  if (!hasSeed || debugRng) return;
  const url = new URL(location.href);
  url.searchParams.set("seed", String(seed));
  history.replaceState(null, "", url);
}

function beginMatch(seed) {
  if (hasSeed) {
    matchSeed = seed ?? randomSeed();
    rollRng = debugRng ?? mulberry32(matchSeed);
    applySeedToUrl(matchSeed);
  }
  resetMatch();
}

function newGame() {
  beginMatch(hasSeed ? randomSeed() : null);
}

function resetMatch() {
  epoch += 1;
  profileRecorded = false;
  if (receiptTimer) {
    clearTimeout(receiptTimer);
    receiptTimer = null;
  }
  const draw = drawMutator(hasSeed ? matchSeed : randomSeed());
  game = createGame({
    classic: settings.classic,
    boardId: settings.boardId,
    champions: { x: settings.championId || DEFAULT_CHAMPION, o: DEFAULT_CHAMPION },
    mutator: draw.mutator,
    seed: draw.seed,
  });
  profileRecorded = false;
  setBusy(false);
  hideResult();
  clearWinLine();
  hideWinLine();
  resetTape();
  drumSet(null);
  paintIdleDrum();
  dom.drum.classList.remove("is-hit", "is-miss");
  cellsDom.forEach((cell) => {
    cell.classList.remove("is-filled", "is-last", "just-placed", "is-ping", "cell--o");
    cell.dataset.value = "0";
    cell.querySelector(".cell__mark").innerHTML = "";
  });
  paintBoard();
}

/* ---------- rules sheet ---------- */
function fillRules() {
  dom.rulesIntro.textContent = RULES.intro;
  dom.rulesPowers.innerHTML = "";
  for (const key of POWER_ORDER) {
    const power = POWERS[key];
    const li = document.createElement("li");
    li.dataset.power = key;
    li.innerHTML = `${ICONS[key] || ""}<span class="sheet__pname">${power.name}</span><span class="sheet__prule">${power.rule}</span><span class="sheet__seen"></span>`;
    dom.rulesPowers.append(li);
  }
  dom.rulesNotes.innerHTML = "";
  if (hasSeed) {
    const seedLine = document.createElement("li");
    seedLine.textContent = RULES.seed;
    dom.rulesNotes.append(seedLine);
  }
  paintCodex();
  fillSettings();
  if (dom.mutatorBlock) {
    const current = game.mutator;
    dom.mutatorBlock.hidden = !current;
    if (current) {
      dom.mutatorBlock.innerHTML =
        `<h3>${MUTATOR.current} · ${current.name}</h3><p>${current.rule}</p>` +
        `<p>${MUTATOR.note}</p>` +
        `<ul class="mutator-list">${MUTATORS.map(
          (mutator) =>
            `<li class="${current.id === mutator.id ? "is-now" : ""}"><span>${mutator.name}</span><span>${mutator.short || mutator.rule}</span></li>`
        ).join("")}</ul>`;
    }
  }
  [RULES.odds(game.powerChance ?? POWER_CHANCE), RULES.paper(game.paperLimit ?? MAX_TURNS), `ĐIỆN TÍCH LUỸ: đủ ${game.meterThreshold ?? 3} thì nổ.`, RULES.keys].forEach((line) => {
    const li = document.createElement("li");
    li.textContent = line;
    dom.rulesNotes.append(li);
  });
}

/* ---------- the settings door ---------- */

function segmented(id, options, value) {
  return `<div class="switch" id="${id}" role="group">${options
    .map(
      ([key, label]) =>
        `<button type="button" class="switch__btn" data-value="${key}" aria-pressed="${
          key === value
        }">${label}</button>`
    )
    .join("")}</div>`;
}

// The profile lives in this browser. Six faces, a name, and the numbers the
// machine keeps: they are read on the sheet and written once per finished match.
let playerProfile = profileStore.loadProfile(store);
let profileRecorded = false;

const FACE_SVG = {
  led: '<circle cx="12" cy="12" r="8.4"/><circle cx="9.4" cy="10.4" r="1.5" fill="currentColor"/><circle cx="14.6" cy="10.4" r="1.5" fill="currentColor"/><path d="M8.6 15.2c1 1.3 2.2 1.9 3.4 1.9s2.4-.6 3.4-1.9"/>',
  dial: '<circle cx="12" cy="12" r="8.4"/><path d="M12 5.6v3.2"/><path d="M12 15.2v3.2"/><path d="M5.6 12h3.2"/><path d="M15.2 12h3.2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  tape: '<rect x="4.6" y="7" width="14.8" height="10" rx="2"/><path d="M7.4 11h7.2"/><path d="M7.4 14h5"/>',
  gear: '<circle cx="12" cy="12" r="5.6"/><path d="M12 3.4v3M12 17.6v3M3.4 12h3M17.6 12h3M5.9 5.9l2.1 2.1M16 16l2.1 2.1M18.1 5.9 16 8M8 16l-2.1 2.1"/>',
  bulb: '<circle cx="12" cy="10.4" r="5.4"/><path d="M9.6 17.4h4.8M10.4 19.8h3.2"/>',
  antenna: '<path d="M12 4v10"/><path d="M8 20c0-2.2 1.8-4 4-4s4 1.8 4 4"/><circle cx="12" cy="4" r="1.4" fill="currentColor"/>',
};

function fillProfile() {
  if (!dom.profileBlock) return;
  const stats = playerProfile.stats[settings.boardId] || playerProfile.stats["3x3"];
  const faces = profileStore.FACES.map(
    (face, index) =>
      `<button type="button" class="face" data-face="${index}" aria-pressed="${index === playerProfile.face}" title="${face.label}" aria-label="${face.label}">${FACE_SVG[face.id] || FACE_SVG.led}</button>`
  ).join("");
  const seen = Object.entries(stats.powers)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, count]) => `${POWERS[id] ? POWERS[id].name : id} ×${count}`)
    .join(" · ");
  dom.profileBlock.innerHTML = `
    <div class="setting__label">${PROFILE.title}</div>
    <div class="profile__row">
      <input class="profile__name" id="profileName" value="${playerProfile.name}" maxlength="14" aria-label="${PROFILE.name}" />
    </div>
    <div class="profile__faces">${faces}</div>
    <p class="profile__stats">${PROFILE.stats(stats.wins, stats.losses, stats.draws)} · ${PROFILE.matches(stats.matches)}</p>
    <p class="profile__seen">${PROFILE.seen}: ${seen || PROFILE.none}</p>
  `;
}

function saveProfileNow(next) {
  playerProfile = next;
  profileStore.saveProfile(store, playerProfile);
  fillProfile();
}

// One match, one record: an online match counts for the seat you held, never
// twice, and the profile never touches the machine's other saved keys.
function recordProfile() {
  if (profileRecorded) return;
  profileRecorded = true;
  const boardId = settings.boardId;
  const human = mode === "online" ? (onlineSeat === "o" ? O : X) : X;
  const outcome = game.winner === 0 ? "draw" : game.winner === human ? "win" : "loss";
  const powers = (game.powers || []).map((entry) => entry.power).filter(Boolean);
  saveProfileNow(profileStore.recordMatch(playerProfile, boardId, outcome, powers));
}

function fillSettings() {
  dom.settingsBlock.innerHTML = `
    <div class="setting"><span class="setting__label">${SETTINGS.mode}</span>${segmented(
      "setClassic",
      [
        ["powers", SETTINGS.powers],
        ["classic", SETTINGS.classic],
      ],
      settings.classic ? "classic" : "powers"
    )}</div>
    <div class="setting"><span class="setting__label">${BOARD.label}</span>${segmented(
      "setBoard",
      [
        ["3x3", BOARD.small],
        ["10x10", BOARD.large],
      ],
      settings.boardId || "3x3"
    )}</div>
    <div class="setting"><span class="setting__label">${CHAMPION.label}</span>
      <div class="champions">${CHAMPIONS.map(
        (champion) =>
          `<button type="button" class="champion ${champion.id === settings.championId ? "is-picked" : ""}" data-champion="${champion.id}" aria-pressed="${champion.id === settings.championId}" title="${champion.rule}"><span class="champion__name">${champion.name}</span><span class="champion__rule">${champion.rule}</span></button>`
      ).join("")}</div>
    </div>
    <div class="setting"><span class="setting__label">${SETTINGS.theme}</span>${segmented(
      "setTheme",
      [
        ["night", SETTINGS.night],
        ["day", SETTINGS.day],
      ],
      settings.theme
    )}</div>
    <div class="setting"><span class="setting__label">${SETTINGS.sound}</span>${segmented(
      "setSound",
      [
        ["off", SETTINGS.off],
        ["on", SETTINGS.on],
      ],
      settings.sound ? "on" : "off"
    )}</div>
    <p class="setting__hint">${SETTINGS.classicHint} ${SETTINGS.soundHint} ${BOARD.hint} ${SETTINGS.storage}</p>`;
  fillProfile();
}

/* ---------- settings ---------- */
function paintSwitches() {
  dom.modeSwitch.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
  });
  dom.levelSwitch.querySelectorAll("[data-level]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.level === level));
  });
  dom.levelSwitch.hidden = mode === "two";
}

function saveSettings() {
  persistSettings(raw, { ...settings, mode, level });
}

/* ---------- events ---------- */
dom.modeSwitch.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-mode]");
  if (!btn || busy) return;
  mode = btn.dataset.mode;
  saveSettings();
  paintSwitches();
  newGame();
});

dom.levelSwitch.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-level]");
  if (!btn) return;
  level = btn.dataset.level;
  saveSettings();
  paintSwitches();
});

dom.newBtn.addEventListener("click", () => {
  if (busy) return;
  if (dom.rulesDialog.open) dom.rulesDialog.close();
  newGame();
});

dom.sheetNew.addEventListener("click", () => {
  if (busy) return;
  dom.rulesDialog.close();
  newGame();
});

dom.tallyReset.addEventListener("click", () => {
  tally = { win: 0, loss: 0, draw: 0 };
  store.write("mayco09.tally", tally);
  paintTally();
});

dom.tape.addEventListener("click", (event) => {
  if (!event.target.closest(".tape__today") || !hasSeed) return;
  if (busy) return;
  beginMatch(todaySeed());
});

if (dom.onlineBtn) {
  dom.onlineBtn.addEventListener("click", openOnline);
  dom.onlineClose.addEventListener("click", () => dom.onlineDialog.close());
  dom.onlineCreate.addEventListener("click", () => {
    withServer((client) => client.create(settings.boardId));
  });
  dom.onlineJoinBtn.addEventListener("click", () => {
    const code = (dom.onlineJoin.value || "").trim().toUpperCase();
    if (!validCode(code)) {
      dom.onlineStatus.textContent = "MÃ PHÒNG GỒM 4 KÝ TỰ";
      return;
    }
    withServer((client) => client.join(code));
  });
  dom.onlineStart.addEventListener("click", () => withServer((client) => client.startMatch()));
  if (dom.onlineAgain) dom.onlineAgain.addEventListener("click", () => withServer((client) => client.vote()));
  if (dom.onlineLeave) {
    dom.onlineLeave.addEventListener("click", () => {
      if (online) online.leave();
      hideResult();
      mode = settings.mode === "online" ? "machine" : settings.mode;
      paintStatus();
      newGame();
    });
  }
  dom.onlineRematch.addEventListener("click", () => withServer((client) => client.rematch()));
  dom.onlineCopy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(dom.onlineInvite.textContent || "");
      dom.onlineCopy.textContent = "ĐÃ CHÉP";
      setTimeout(() => {
        dom.onlineCopy.textContent = "CHÉP LỜI MỜI";
      }, 1500);
    } catch {
      dom.onlineCopy.textContent = "KHÔNG CHÉP ĐƯỢC";
    }
  });
  dom.onlineServer.addEventListener("change", () => {
    const value = (dom.onlineServer.value || "").trim();
    settings.server = value;
    saveSettings();
    if (online) {
      online.close();
      online = null;
    }
    serverReady().then((ready) => {
      if (!ready) offlineStatus();
    });
  });
}

if (dom.championChip) {
  dom.championChip.addEventListener("click", () => {
    fillRules();
    dom.rulesDialog.showModal();
  });
}

if (dom.mutatorBtn) {
  dom.mutatorBtn.addEventListener("click", () => {
    fillRules();
    dom.rulesDialog.showModal();
  });
}

dom.rulesBtn.addEventListener("click", () => {
  fillRules();
  dom.rulesDialog.showModal();
});

dom.rulesClose.addEventListener("click", () => dom.rulesDialog.close());

// Escape (and every other close) gives focus back to the button that opened the
// sheet, so a keyboard player is never dropped at the top of the page.
for (const [dialog, opener] of [
  [dom.rulesDialog, dom.rulesBtn],
  [dom.onlineDialog, dom.onlineBtn],
]) {
  if (!dialog) continue;
  dialog.addEventListener("close", () => {
    if (opener && typeof opener.focus === "function") opener.focus();
  });
}

dom.rulesDialog.addEventListener("click", (event) => {
  if (event.target === dom.rulesDialog) dom.rulesDialog.close();
});

if (dom.profileBlock) {
  dom.profileBlock.addEventListener("click", (event) => {
    const face = event.target.closest("[data-face]");
    if (!face) return;
    saveProfileNow(profileStore.setFace(playerProfile, Number(face.dataset.face)));
  });
  dom.profileBlock.addEventListener("change", (event) => {
    if (event.target.id === "profileName") {
      saveProfileNow(profileStore.renameProfile(playerProfile, event.target.value));
    }
  });
}

if (dom.onlinePicks) {
  dom.onlinePicks.addEventListener("click", (event) => {
    const card = event.target.closest("[data-room-champion]");
    if (!card) return;
    settings.championId = card.dataset.roomChampion;
    saveSettings();
    withServer((client) => client.pick(settings.championId), { quiet: true });
  });
}

dom.settingsBlock.addEventListener("click", (event) => {
  const championCard = event.target.closest("[data-champion]");
  if (championCard) {
    settings.championId = championCard.dataset.champion;
    saveSettings();
    fillSettings();
    paintChampionChip();
    if (!onlineRoom && game.turns === 0 && !game.over && game.powers.length === 0) newGame();
    return;
  }
  const btn = event.target.closest("[data-value]");
  if (!btn) return;
  const group = btn.parentElement.id;
  const value = btn.dataset.value;
  if (group === "setClassic") {
    settings.classic = value === "classic";
    saveSettings();
    fillSettings();
    newGame();
    return;
  }
  if (group === "setBoard") {
    settings.boardId = value === "10x10" ? "10x10" : "3x3";
    saveSettings();
    fillSettings();
    newGame();
    return;
  }
  if (group === "setTheme") {
    settings.theme = value === "day" ? "day" : "night";
    applyTheme(document, settings);
    saveSettings();
    fillSettings();
    return;
  }
  if (group === "setSound") {
    settings.sound = value === "on";
    saveSettings();
    fillSettings();
    if (settings.sound) cue("key");
  }
});

dom.copyResultBtn.addEventListener("click", async () => {
  const daily = readDaily();
  const onDaily = mode !== "online" && isDailyMatch();
  const head = onDaily
    ? `MÁY CỜ 09 · ${DAILY.line(labelForSeed(todaySeed()), daily.lastDay === todaySeed() ? daily.streak : streakToday())}`
    : `MÁY CỜ 09 · MÃ VÁN ${labelForSeed(matchSeed)}`;
  const lines = [
    head,
    `${verdictText()} · ${game.turns} lượt · ${game.powers.length} quyền năng`,
    linkForSeed(onDaily ? todaySeed() : matchSeed, location.href),
  ];
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    dom.copyResultBtn.textContent = DAILY.copied;
  } catch {
    dom.copyResultBtn.textContent = DAILY.failed;
  }
  setTimeout(() => {
    dom.copyResultBtn.textContent = DAILY.copy;
  }, 1800);
});

dom.rematchBtn.addEventListener("click", newGame);
dom.closeResult.addEventListener("click", hideResult);

dom.copyBtn.addEventListener("click", async () => {
  if (!hasSeed) return;
  try {
    await navigator.clipboard.writeText(linkForSeed(matchSeed, location.href));
    dom.copyBtn.textContent = SEED.copied;
  } catch {
    dom.copyBtn.textContent = SEED.failed;
  }
  setTimeout(() => {
    dom.copyBtn.textContent = SEED.copy;
  }, 1800);
});

dom.todayBtn.addEventListener("click", () => {
  if (busy || !hasSeed) return;
  beginMatch(todaySeed());
});

dom.codexReset.addEventListener("click", () => {
  if (!hasCodex) return;
  codex.reset(store);
  paintCodex();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !dom.overlay.hidden) {
    event.preventDefault();
    newGame();
  }
  if (event.key.toLowerCase() === "r" && event.altKey) {
    event.preventDefault();
    if (!busy) newGame();
  }
});

window.addEventListener("resize", () => {
  if (game.over && game.line) paintWinLine();
});

/* ---------- boot ---------- */

// A shared link carries the room, so the panel opens itself once.
if (new URLSearchParams(location.search).get("room")) {
  setTimeout(openOnline, 300);
}

setBusy(false);
applySeedToUrl(matchSeed);
paintTally();
paintSwitches();
resetTape();
paintBoard();

// The drum waits with a word, so the machine reads as powered on.
dom.drumItem.textContent = "SẴN SÀNG";

// Power-on: the LED blinks twice, then the machine is awake. Nothing else moves.
if (!reduced) {
  dom.powerLed.classList.add("is-booting");
  setTimeout(() => dom.powerLed.classList.remove("is-booting"), 900);
}
