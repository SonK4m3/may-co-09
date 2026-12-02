// The six mutators of MÁY CỜ 09 V8: one rule per match, drawn from the match
// seed, applied to both sides. Data only; src/rules.js reads `apply` and the
// engine only ever sees numbers it already used.

import { POWER_ORDER } from "./powers/catalog.js";

export const MUTATORS = [
  {
    id: "short-paper",
    name: "GIẤY NGẮN",
    short: "9 lượt giấy",
    rule: "Ván này chỉ có 9 lượt giấy (10x10: 30 lượt).",
    changed: "paper",
    apply: { paperScale: 0.75 },
  },
  {
    id: "long-paper",
    name: "GIẤY DÀI",
    short: "+3 lượt giấy",
    rule: "Ván này thêm 3 lượt giấy (15 lượt, 10x10: 43 lượt).",
    changed: "paper",
    apply: { paperBonus: 3 },
  },
  {
    id: "first-energy",
    name: "ĐIỆN ĐẦU",
    short: "mỗi bên +1 điện",
    rule: "Cả hai bên bắt đầu với 1 điện trong đồng hồ TÍCH LUỸ.",
    changed: "meter",
    apply: { meterStart: 1 },
  },
  {
    id: "fast-bank",
    name: "ẮC QUY NHANH",
    short: "nổ ở 2 điện",
    rule: "Đồng hồ TÍCH LUỸ nổ ở 2 điện thay vì 3.",
    changed: "meter",
    apply: { meterThreshold: 2 },
  },
  {
    id: "blocked-power",
    name: "CẤM MỘT",
    short: "cấm 1 quyền năng",
    rule: "Một quyền năng bị rút khỏi bàn gieo của ván này.",
    changed: "power",
    apply: { blockCount: 1 },
  },
  {
    id: "lucky",
    name: "MAY",
    short: "75% trúng",
    rule: "Cơ hội gieo trúng quyền năng là 75% thay vì 60%.",
    changed: "chance",
    apply: { chance: 0.75 },
  },
];

export const MUTATOR_IDS = MUTATORS.map((mutator) => mutator.id);
export const MUTATOR_BY_ID = Object.fromEntries(MUTATORS.map((mutator) => [mutator.id, mutator]));

export function isMutatorId(id) {
  return typeof id === "string" && MUTATOR_IDS.includes(id);
}

// Unknown ids are treated as "no mutator", so a stale URL cannot crash a match.
export function mutatorById(id) {
  return isMutatorId(id) ? MUTATOR_BY_ID[id] : null;
}

// A tiny integer mix, so consecutive seeds do not walk the table in order.
export function seedHash(seed) {
  let value = Number(seed);
  if (!Number.isFinite(value)) return 0;
  value = Math.abs(Math.trunc(value)) % 4294967296;
  value = (value ^ 0x9e3779b9) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b) >>> 0;
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35) >>> 0;
  return (value ^ (value >>> 16)) >>> 0;
}

// One mutator per match, always the same for a seed.
export function mutatorForSeed(seed) {
  const hash = seedHash(seed);
  return MUTATOR_IDS[hash % MUTATOR_IDS.length];
}

// The blocked power is drawn from the seed too, so both seats and a reload see
// the same table.
export function blockedPowerForSeed(seed, mutatorId) {
  const hash = seedHash(Number(seed) + mutatorId.length * 97);
  return POWER_ORDER[hash % POWER_ORDER.length];
}
