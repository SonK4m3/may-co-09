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
import { POWER_ORDER } from "./powers.js";
import { ICONS, SIDE_ICONS } from "./icons.js";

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
  copyBtn: $("#copyBtn"),
  todayBtn: $("#todayBtn"),
  codexLine: $("#codexLine"),
  codexReset: $("#codexReset"),
  rematchBtn: $("#rematchBtn"),
  closeResult: $("#closeResult"),
};

/* ---------- persisted bits ---------- */
const store = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* a private window cannot save, and the game still plays */
    }
  },
};

let settings = {
  mode: "machine",
  level: "normal",
  theme: "night",
  sound: false,
  classic: false,
  ...store.read("mayco09.settings", {}),
};
if (!["machine", "two"].includes(settings.mode)) settings.mode = "machine";
if (!["easy", "normal", "hard"].includes(settings.level)) settings.level = "normal";
if (!["night", "day"].includes(settings.theme)) settings.theme = "night";
settings.sound = settings.sound === true;
settings.classic = settings.classic === true;

// The theme is applied before the first paint, so nothing flashes.
document.documentElement.dataset.theme = settings.theme;

let tally = store.read("mayco09.tally", { win: 0, loss: 0, draw: 0 });

/* ---------- sound: two short cues, off until the switch is on ---------- */

let audio = null;

function ensureAudio() {
  if (!settings.sound) return null;
  if (!audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio = new Ctx();
  }
  if (audio.state === "suspended") audio.resume();
  return audio;
}

function cue(kind) {
  const ctx = ensureAudio();
  if (!ctx) return null;
  const at = ctx.currentTime;
  const tone = (freq, length, gain = 0.05, type = "square") => {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    vol.gain.setValueAtTime(gain, at);
    vol.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(vol).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
  };
  if (kind === "key") tone(660, 0.07, 0.05);
  if (kind === "print") {
    tone(1180, 0.05, 0.035);
    setTimeout(() => tone(880, 0.06, 0.03), 70);
  }
  return undefined;
}

/* ---------- the daily challenge and its streak ---------- */

const DAILY_KEY = "mayco09.daily";

function readDaily() {
  const raw = store.read(DAILY_KEY, { lastDay: 0, streak: 0, days: {} });
  return {
    lastDay: Number(raw.lastDay) || 0,
    streak: Number(raw.streak) || 0,
    days: raw.days && typeof raw.days === "object" ? raw.days : {},
  };
}

function isDailyMatch() {
  return hasSeed && matchSeed === todaySeed();
}

function streakToday() {
  const daily = readDaily();
  if (daily.lastDay === todaySeed()) return daily.streak;
  return daily.lastDay === todaySeed() - 1 ? daily.streak + 1 : 1;
}

// A day counts when a daily match is played to its end, and counts once.
function recordDaily() {
  if (!hasSeed || !isDailyMatch() || !game.over) return;
  const daily = readDaily();
  const day = todaySeed();
  if (daily.days[day]) return;
  daily.days[day] = game.winner === X ? "win" : game.winner === O ? "loss" : "draw";
  daily.streak = daily.lastDay === day - 1 ? daily.streak + 1 : 1;
  daily.lastDay = day;
  store.write(DAILY_KEY, daily);
}

/* ---------- state ---------- */
let game = createGame({ classic: settings.classic });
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
for (let i = 0; i < 9; i += 1) {
  const cell = document.createElement("button");
  cell.type = "button";
  cell.className = "cell";
  cell.dataset.cell = String(i);
  cell.innerHTML = `<span class="cell__num">${i + 1}</span><span class="cell__mark"></span>`;
  cell.addEventListener("click", () => onBoardTap(i));
  dom.board.append(cell);
  cellsDom.push(cell);
}

/* ---------- painting ---------- */
function markHtml(value) {
  return value ? SIDE_ICONS[value] : "";
}

function paintBoard({ placed = null } = {}) {
  cellsDom.forEach((cell, i) => {
    const value = game.board[i];
    const mark = cell.querySelector(".cell__mark");
    const was = cell.dataset.value ? Number(cell.dataset.value) : EMPTY;
    if (was !== value) {
      mark.innerHTML = markHtml(value);
      cell.dataset.value = String(value);
      cell.classList.toggle("is-filled", value !== EMPTY);
      if (value !== EMPTY && placed === i) {
        cell.classList.add("just-placed");
        setTimeout(() => cell.classList.remove("just-placed"), 240);
      }
    }
    cell.classList.toggle("is-last", game.lastCell === i && !game.over);
    cell.setAttribute(
      "aria-label",
      `Ô ${i + 1}, ${
        value === EMPTY ? "trống" : value === X ? "quân X" : "quân O"
      }`
    );
    cell.setAttribute("aria-disabled", String(value !== EMPTY || game.over || busy));
  });
  paintStatus();
}

function sideWord(side) {
  if (mode === "machine") return side === X ? SIDE[X] : SIDE[O];
  return side === X ? "X" : "O";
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

function resetTape() {
  dom.tape.innerHTML = "";
  dom.tape.append(emptyTapeEl());
  dom.tape.classList.add("is-empty");
  tapeRendered = 0;
}

function effectLine(entry) {
  const { power, outcome } = entry;
  if (outcome === "dud") return `${TAPE.dud} — ${TAPE.dudNote}`;
  if (outcome === "none") return `${TAPE.swapNone} — ${TAPE.swapNoneNote}`;
  if (power === "bomb") return `xoá quân đối thủ ở ${cellLabel(entry.target)}`;
  if (power === "steal") return `chiếm ${cellLabel(entry.target)}`;
  if (power === "twin") return `đặt thêm quân ở ${cellLabel(entry.target)}`;
  if (power === "freeze") return "đối thủ mất lượt kế tiếp";
  if (power === "silence") return "đối thủ không gieo được lượt kế";
  if (power === "swap") return `đổi ${cellLabel(entry.from)} với ${cellLabel(entry.to)}`;
  if (power === "peek" && Number.isInteger(entry.hint)) return `gợi ý ${cellLabel(entry.hint)}`;
  if (power === "blast") return `xoá ${(entry.targets ?? []).map(cellLabel).join(" và ")}`;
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

  if (entry.kind === "power") {
    const power = POWERS[entry.power];
    const stamp = entry.outcome === "applied" ? "ĐÃ IN" : entry.outcome === "dud" ? "HỤT" : "KHÔNG ĐỔI";
    wrap.classList.add("strip--power");
    wrap.dataset.power = entry.power;
    wrap.innerHTML = `
      <div class="strip__head">
        ${ICONS[entry.power] || ""}
        <span class="strip__name">${power ? power.name : entry.power}</span>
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
  const stale = () => myEpoch !== undefined && myEpoch !== epoch;
  const placed = placeMark(game, index);
  if (!placed.ok) return;
  game = placed.state;
  paintBoard({ placed: index });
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
  if (game.winner === 0) tally.draw += 1;
  else if (game.winner === X) tally.win += 1;
  else tally.loss += 1;
  store.write("mayco09.tally", tally);
  paintTally();
}

function showResult() {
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
    const onDaily = isDailyMatch();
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
    codex.record(store, game.powers);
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
  if (receiptTimer) {
    clearTimeout(receiptTimer);
    receiptTimer = null;
  }
  game = createGame({ classic: settings.classic });
  setBusy(false);
  hideResult();
  clearWinLine();
  resetTape();
  drumSet(null);
  paintIdleDrum();
  dom.drum.classList.remove("is-hit", "is-miss");
  cellsDom.forEach((cell) => {
    cell.classList.remove("is-filled", "is-last", "just-placed");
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
  [RULES.odds(POWER_CHANCE), RULES.paper(MAX_TURNS), RULES.keys].forEach((line) => {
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
    <p class="setting__hint">${SETTINGS.classicHint} ${SETTINGS.soundHint} ${SETTINGS.storage}</p>`;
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
  store.write("mayco09.settings", {
    mode,
    level,
    theme: settings.theme,
    sound: settings.sound,
    classic: settings.classic,
  });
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

dom.rulesBtn.addEventListener("click", () => {
  fillRules();
  dom.rulesDialog.showModal();
});

dom.rulesClose.addEventListener("click", () => dom.rulesDialog.close());

dom.rulesDialog.addEventListener("click", (event) => {
  if (event.target === dom.rulesDialog) dom.rulesDialog.close();
});

dom.settingsBlock.addEventListener("click", (event) => {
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
  if (group === "setTheme") {
    settings.theme = value === "day" ? "day" : "night";
    document.documentElement.dataset.theme = settings.theme;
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
  const onDaily = isDailyMatch();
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

/* ---------- boot ---------- */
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
