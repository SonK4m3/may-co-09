// The daily challenge and its streak. Pure functions over a small object, so a
// test can move the day and see the streak without a browser.

export const DAYS = "days";

export function emptyDaily() {
  return { lastDay: 0, streak: 0, days: {} };
}

export function readDaily(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const days = source.days && typeof source.days === "object" ? source.days : {};
  return {
    lastDay: Number.isInteger(source.lastDay) ? source.lastDay : 0,
    streak: Number.isInteger(source.streak) ? source.streak : 0,
    days,
  };
}

// What the streak would be if today's match ended now: yesterday's streak plus
// one, or a fresh one after a gap.
export function streakIfPlayed(daily, day) {
  if (daily.lastDay === day) return daily.streak;
  return daily.lastDay === day - 1 ? daily.streak + 1 : 1;
}

export function isToday(daily, day) {
  return daily.lastDay === day;
}

// One day counts once. A replay of the same day changes nothing.
export function recordDaily(raw, day, outcome) {
  const daily = readDaily(raw);
  if (daily.days[day]) return { daily, changed: false };
  const next = {
    lastDay: day,
    streak: daily.lastDay === day - 1 ? daily.streak + 1 : 1,
    days: { ...daily.days, [day]: outcome },
  };
  return { daily: next, changed: true };
}

export function dayOutcome(winner, X, O) {
  if (winner === X) return "win";
  if (winner === O) return "loss";
  return "draw";
}
