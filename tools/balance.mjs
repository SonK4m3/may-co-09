// The balance measurement the report cites: seeded matches, every power's
// caster win rate, and the band a power has to stay inside to ship.
//
//   node tools/balance.mjs            (2000 matches per board, prints JSON)
//   MATCHES=400 node tools/balance.mjs
//
// A power is "dominant" when the side that rolled it wins much more often than
// half of the matches where it fired. Small samples are reported but not judged.
import { createGame, playTurn, legalMoves } from "../src/rules.js";
import { POWER_ORDER, POWER_CATALOG } from "../src/powers.js";

const MATCHES = Number(process.env.MATCHES || 2000);
const BAND = [0.38, 0.78];
const MIN_EVENTS = 25;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyRecord() {
  return { events: 0, casts: 0, wins: 0, losses: 0, draws: 0 };
}

const byBoard = {};

for (const boardId of ["3x3", "10x10"]) {
  const rand = seeded(boardId === "3x3" ? 20261201 : 20261202);
  const table = Object.fromEntries(POWER_ORDER.map((id) => [id, emptyRecord()]));
  let finished = 0;
  for (let match = 0; match < MATCHES; match += 1) {
    let game = createGame({ boardId });
    let guard = 0;
    while (!game.over && guard < 60) {
      const moves = legalMoves(game);
      game = playTurn(game, moves[Math.floor(rand() * moves.length)], rand).state;
      guard += 1;
    }
    if (!game.over) continue;
    finished += 1;
    for (const entry of game.powers) {
      const record = table[entry.power];
      if (!record) continue;
      record.events += 1;
      if (entry.side !== undefined) record.casts += 1;
      if (game.winner === 0) record.draws += 1;
      else if (game.winner === entry.side) record.wins += 1;
      else record.losses += 1;
    }
  }
  const rows = [];
  for (const power of POWER_CATALOG) {
    const record = table[power.id];
    const decided = record.wins + record.losses;
    const rate = decided ? record.wins / decided : null;
    rows.push({
      id: power.id,
      name: power.name,
      family: power.family,
      weight: power.weight,
      events: record.events,
      decided,
      winRate: rate === null ? null : Number(rate.toFixed(3)),
      judged: decided >= MIN_EVENTS,
      inBand: rate === null || decided < MIN_EVENTS ? null : rate >= BAND[0] && rate <= BAND[1],
    });
  }
  byBoard[boardId] = { matches: finished, band: BAND, minEvents: MIN_EVENTS, rows };
}

const flagged = [];
for (const [boardId, block] of Object.entries(byBoard)) {
  for (const row of block.rows) {
    if (row.judged && row.inBand === false) flagged.push({ boardId, ...row });
  }
}

const output = {
  matchesPerBoard: MATCHES,
  band: BAND,
  flagged,
  boards: byBoard,
};
console.log(JSON.stringify(output, null, 2));
if (flagged.length) {
  console.error(`\n${flagged.length} power(s) outside the band: ${flagged.map((row) => `${row.boardId}/${row.id} ${row.winRate}`).join(", ")}`);
  process.exit(1);
}
console.error("\nevery judged power is inside the band");
