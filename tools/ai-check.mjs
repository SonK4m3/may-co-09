// The V9 brain check: seeded hard-vs-normal matches on both boards, the two
// tactical cases the machine must take, and the 400 ms per-move cap on 10x10.
//
//   node tools/ai-check.mjs
import { createGame, playTurn, legalMoves } from "../src/rules.js";
import { chooseMove } from "../src/ai.js";
import { EMPTY, X, O } from "../src/score.js";

const MATCHES = Number(process.env.MATCHES || 24);
const TIME_CAP_MS = 400;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playOne(boardId, xSide, seed) {
  const rand = seeded(seed);
  // classic: the benchmark measures the brain, not a lucky power swing
  let game = createGame({ boardId, classic: true });
  let guard = 0;
  while (!game.over && guard < 60) {
    const level = game.turn === X ? xSide : xSide === "hard" ? "normal" : "hard";
    const cell = chooseMove(game, level, rand);
    const result = playTurn(game, cell, rand);
    if (!result.ok) break;
    game = result.state;
    guard += 1;
  }
  if (!game.over) return "abandoned";
  if (game.winner === 0) return "draw";
  return game.winner === X ? "x" : "o";
}

const results = {};
for (const boardId of ["3x3", "10x10"]) {
  const table = { hardWins: 0, normalWins: 0, draws: 0, abandoned: 0 };
  for (let match = 0; match < MATCHES; match += 1) {
    const seed = 9001 + match * 7;
    // alternate seats so the first-move advantage cancels
    const xSide = match % 2 === 0 ? "hard" : "normal";
    const outcome = playOne(boardId, xSide, seed);
    if (outcome === "abandoned") {
      table.abandoned += 1;
      continue;
    }
    if (outcome === "draw") {
      table.draws += 1;
      continue;
    }
    const winnerSide = outcome === "x" ? xSide : xSide === "hard" ? "normal" : "hard";
    if (winnerSide === "hard") table.hardWins += 1;
    else table.normalWins += 1;
  }
  results[boardId] = table;
}

// tactical: an immediate win and an immediate block on the 10x10
function boardOf(cells) {
  const game = createGame({ boardId: "10x10" });
  const board = game.board.slice();
  for (const [index, value] of Object.entries(cells)) board[Number(index)] = value;
  return { ...game, board };
}

const winState = boardOf({ 10: X, 11: X, 12: X });
const winMove = chooseMove(winState, "hard");
const blockState = boardOf({ 10: O, 11: O, 12: O });
const blockMove = chooseMove(blockState, "hard");

const openState = createGame({ boardId: "10x10" });
const timed = [];
for (let i = 0; i < 10; i += 1) {
  const started = Date.now();
  chooseMove(openState, "hard");
  timed.push(Date.now() - started);
}
const slowest = Math.max(...timed);

const failures = [];
for (const [boardId, table] of Object.entries(results)) {
  if (table.hardWins < table.normalWins) failures.push(`${boardId}: hard ${table.hardWins} < normal ${table.normalWins}`);
  if (table.abandoned > 0) failures.push(`${boardId}: ${table.abandoned} match(es) did not end`);
}
if (winMove !== 13) failures.push(`hard missed the immediate win: ${winMove}`);
if (blockMove !== 13) failures.push(`hard missed the immediate block: ${blockMove}`);
if (slowest > TIME_CAP_MS) failures.push(`10x10 hard took ${slowest} ms, over ${TIME_CAP_MS}`);

const output = { matchesPerBoard: MATCHES, results, tactics: { winMove, blockMove, slowest, cap: TIME_CAP_MS }, failures };
console.log(JSON.stringify(output, null, 2));
if (failures.length) {
  console.error(`\n${failures.length} failure(s): ${failures.join("; ")}`);
  process.exit(1);
}
console.error("\nhard takes its wins, blocks, and does not lose the seeded series to normal");
