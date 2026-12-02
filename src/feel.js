// Pure presentation helpers for V9: where the win line runs, how many meter pips
// are filled, and the ghost mark of the side to move. No DOM, no state.

export const GHOST = { 1: "X", 2: "O" };

// A winning line is a list of cell indexes in row-major order. The segment runs
// between the centres of the first and the last cell, in cell units, so the UI
// only has to map 0..size onto the bezel and the cell rectangles.
export function winSegment(line, size) {
  if (!Array.isArray(line) || line.length < 2) return null;
  if (!Number.isInteger(size) || size < 2) return null;
  const first = line[0];
  const last = line[line.length - 1];
  if (!Number.isInteger(first) || !Number.isInteger(last)) return null;
  const fx = first % size;
  const fy = Math.floor(first / size);
  const lx = last % size;
  const ly = Math.floor(last / size);
  return {
    x1: fx + 0.5,
    y1: fy + 0.5,
    x2: lx + 0.5,
    y2: ly + 0.5,
    length: Math.hypot(lx - fx, ly - fy),
    size,
  };
}

// How many pips to fill for one side: the meter is clamped to the threshold a
// mutator may have changed (2 under ẮC QUY NHANH), and the pips never exceed it.
export function pipState(meters, side, threshold) {
  const total = Number.isInteger(threshold) && threshold > 0 ? threshold : 3;
  const raw = meters && Number.isFinite(meters[side]) ? Math.trunc(meters[side]) : 0;
  const count = Math.max(0, Math.min(total, raw));
  return {
    total,
    count,
    filled: Array.from({ length: total }, (_, index) => index < count),
    label: `điện ${count} trên ${total}`,
  };
}

// The ghost is the mark of the side to move, and nothing when the match is over.
export function ghostMark(side, over = false) {
  if (over) return "";
  return GHOST[side] || "";
}
