// The champion balance measurement: every champion plays every other champion,
// both seats, on seeded matches; each champion's aggregate win rate must sit
// inside the band or the champion is rewritten before ship.
//
//   node tools/champion-balance.mjs
import { createGame, playTurn, legalMoves } from "../src/rules.js";
import { CHAMPIONS } from "../src/champions.js";

const PER_PAIRING = Number(process.env.PER_PAIRING || 25);
const BAND = [0.35, 0.65];

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const table = Object.fromEntries(CHAMPIONS.map((champion) => [champion.id, { wins: 0, losses: 0, draws: 0, matches: 0 }]));
let seed = 20261202;

for (const first of CHAMPIONS) {
  for (const second of CHAMPIONS) {
    if (first.id === second.id) continue;
    for (let match = 0; match < PER_PAIRING; match += 1) {
      seed += 1;
      const rand = seeded(seed);
      let game = createGame({ champions: { x: first.id, o: second.id } });
      let guard = 0;
      while (!game.over && guard < 60) {
        const moves = legalMoves(game);
        game = playTurn(game, moves[Math.floor(rand() * moves.length)], rand).state;
        guard += 1;
      }
      if (!game.over) continue;
      table[first.id].matches += 1;
      table[second.id].matches += 1;
      if (game.winner === 0) {
        table[first.id].draws += 1;
        table[second.id].draws += 1;
      } else if (game.winner === 1) {
        table[first.id].wins += 1;
        table[second.id].losses += 1;
      } else {
        table[first.id].losses += 1;
        table[second.id].wins += 1;
      }
    }
  }
}

const rows = CHAMPIONS.map((champion) => {
  const record = table[champion.id];
  const decided = record.wins + record.losses;
  const rate = decided ? record.wins / decided : null;
  return {
    id: champion.id,
    name: champion.name,
    passive: champion.passive,
    matches: record.matches,
    decided,
    winRate: rate === null ? null : Number(rate.toFixed(3)),
    inBand: rate === null ? null : rate >= BAND[0] && rate <= BAND[1],
  };
});
const flagged = rows.filter((row) => row.inBand === false);
console.log(JSON.stringify({ perPairing: PER_PAIRING, band: BAND, rows, flagged }, null, 2));
if (flagged.length) {
  console.error(`\n${flagged.length} champion(s) outside the band: ${flagged.map((row) => `${row.id} ${row.winRate}`).join(", ")}`);
  process.exit(1);
}
console.error("\nevery champion is inside the band");
