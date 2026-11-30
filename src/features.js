// Feature registry. Every feature outside the moment is one entry here and one
// import line where it is used, so turning it off is editing `on`, and cutting
// it is deleting its module and its line.
//
// Cut hints live in .100x/run.json under "features".

export const FEATURES = {
  seed: {
    on: true,
    cutHint: "set FEATURES.seed.on to false, or delete src/seeded.js and the seed lines in src/ui.js",
    what: "every match has a shareable code, and the same code replays the same rolls",
  },
  codex: {
    on: true,
    cutHint: "set FEATURES.codex.on to false, or delete src/codex.js and the two calls in src/ui.js",
    what: "a notebook of which of the six powers you have met, kept in this browser",
  },
};

export function enabled(name) {
  return Boolean(FEATURES[name] && FEATURES[name].on);
}
