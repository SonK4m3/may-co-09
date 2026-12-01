// The two effect beats around one turn, as data: the press where the player
// placed, then the acted cells the power touched. The UI paints what this
// returns, so a test can prove the plan without a browser.

export const PRESS_MS = 240;
export const ACTED_MS = 380;
export const STAGGER_MS = 60;
export const HOLD_MS = 900;

// What a placement looks like: the chosen cell presses down once.
export function planPlacement(index, { reducedMotion = false } = {}) {
  if (!Number.isInteger(index) || index < 0) return [];
  return [{ index, kind: "press", delay: 0, ms: reducedMotion ? 0 : PRESS_MS }];
}

// What a power looks like: every cell it touched gets one acted beat, staggered
// so a blast of two reads as two hits and not as one flash.
export function planResolution(cells, { reducedMotion = false } = {}) {
  if (!Array.isArray(cells) || cells.length === 0) return [];
  const step = reducedMotion ? 0 : ACTED_MS + STAGGER_MS;
  return cells
    .filter((cell) => cell && Number.isInteger(cell.index))
    .map((cell, order) => ({
      index: cell.index,
      kind: "acted",
      action: cell.action || "add",
      delay: reducedMotion ? 0 : PRESS_MS + order * (STAGGER_MS + 40),
      ms: reducedMotion ? 0 : ACTED_MS,
    }));
}

// The class a painted cell gets, kept in one place so the stylesheet and the UI
// cannot disagree about a name.
export function effectClass(kind, action) {
  if (kind === "press") return "is-pressed";
  const safe = typeof action === "string" && /^[a-z]+$/.test(action) ? action : "add";
  return `is-acted is-acted--${safe}`;
}

// The total time a plan needs before the board answers, so the turn keeps its
// beat on every device and with reduced motion.
export function planDuration(plan) {
  if (!plan || plan.length === 0) return 0;
  return plan.reduce((end, step) => Math.max(end, step.delay + step.ms), 0);
}
