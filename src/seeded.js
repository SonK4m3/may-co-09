// Match codes: a seed in the URL makes the rolls reproducible, so one link
// replays the same match on another phone. Pure functions, no DOM.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(rand = Math.random) {
  return 100000 + Math.floor(rand() * 900000);
}

// The code in the address bar: six digits for a random match, eight for a day.
export function seedFromSearch(search) {
  const raw = new URLSearchParams(search).get("seed");
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0 || value > 99999999) return null;
  return value;
}

export function todaySeed(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return Number(`${year}${month}${day}`);
}

// A link that replays this match, and a short label for the receipt.
export function linkForSeed(seed, href) {
  const url = new URL(href);
  url.searchParams.set("seed", String(seed));
  url.searchParams.delete("debug");
  return url.href;
}

export function labelForSeed(seed) {
  return String(seed).padStart(6, "0");
}
