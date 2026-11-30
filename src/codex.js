// The notebook of powers met. Kept in this browser only, and only counts what
// the player has actually seen printed on the paper.
//
// Shape: { bomb: 3, steal: 0, ... } over the six powers.

import { POWER_ORDER } from "./powers.js";

const KEY = "mayco09.codex";

function empty() {
  return Object.fromEntries(POWER_ORDER.map((key) => [key, 0]));
}

export function load(store) {
  const seen = store.read(KEY, null);
  const counts = empty();
  if (!seen || typeof seen !== "object") return counts;
  for (const key of POWER_ORDER) {
    const value = Number(seen[key]);
    counts[key] = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }
  return counts;
}

export function record(store, powers) {
  const counts = load(store);
  for (const entry of powers) {
    if (counts[entry.power] === undefined) continue;
    counts[entry.power] += 1;
  }
  store.write(KEY, counts);
  return counts;
}

export function summary(counts) {
  const met = POWER_ORDER.filter((key) => counts[key] > 0).length;
  return { met, total: POWER_ORDER.length };
}

export function reset(store) {
  store.write(KEY, empty());
  return empty();
}

export { KEY as CODEX_KEY };
