// Property checker for the game rules. The engine after ENGINE is the one from
// the 100x skill; everything above it is this project's model.
//
//   node verify/check.mjs
//   MAX_STATES=400000 MAX_DEPTH=7 node verify/check.mjs
//
// What is modelled: placing a mark, resolving any power the roll table could
// legally offer, and handing the turn over. The dice are left out on purpose:
// the model asks "for every power choice, does the board stay legal and does the
// match move the way its rules say it does".
import {
  createGame,
  placeMark,
  applyPower,
  endTurn,
  canPlay,
  other,
  X,
  O,
  EMPTY,
  MAX_TURNS,
} from "../src/rules.js";
import { availablePowers, POWER_ORDER } from "../src/powers.js";

const CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const POWERS = [null, ...POWER_ORDER];

// A light state is plain JSON, because the engine compares states as text.
function toGame(state) {
  return { ...createGame(), ...state, tape: [], powers: [], lastEvent: null };
}

function toLight(game) {
  return {
    board: game.board,
    turn: game.turn,
    skip: game.skip,
    silenced: game.silenced,
    turns: game.turns,
    over: game.over,
    winner: game.winner,
  };
}

function linesOf(board) {
  const LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  return LINES.filter(
    ([a, b, c]) => board[a] !== EMPTY && board[a] === board[b] && board[a] === board[c]
  );
}

// ---- The implementation under test: the project's own pure functions. ----
function playTurn(state, param) {
  let game = toGame(state);
  const placed = placeMark(game, param.cell);
  if (!placed.ok) throw new Error("the placement was refused");
  game = placed.state;
  if (param.power && !availablePowers(game).includes(param.power)) {
    throw new Error("the roll table could not offer that power on this state");
  }
  if (param.power) {
    const applied = applyPower(game, param.power);
    game = applied.state;
  }
  game = endTurn(game);
  return toLight(game);
}

// ---- The model: the properties of the game. ----
const model = {
  name: "board rules of MÁY CỜ 09",
  assumptions: [
    "the dice are left out: the model plays every power the table could legally offer, not the one it would roll",
    "the roll on a board that already holds a line is covered by a sampled test, not by this model",
    "one board at a time, with no concurrent callers",
    "every step that stays possible is eventually taken (strong fairness)",
    "the search is capped at 20000 states and 5 transitions deep, so a pass is bounded, not exhaustive",
  ],
  init: () => toLight(createGame()),
  terminal: (state) => state.over,
  actions: [
    {
      name: "turn",
      // Every cell, with every power the table could offer on that state.
      params: () => CELLS.flatMap((cell) => POWERS.map((power) => ({ cell, power }))),
      // The spec, written without asking the code: the match must run, the cell
      // must be empty, and the roll table must be able to offer that power on the
      // board after the mark lands.
      pre: (state, param) => {
        if (state.over) return false;
        if (!Number.isInteger(param.cell) || param.cell < 0 || param.cell > 8) return false;
        if (state.board[param.cell] !== EMPTY) return false;
        if (!param.power) return true;
        const placed = placeMark(toGame(state), param.cell);
        if (!placed.ok) return false;
        return availablePowers(placed.state).includes(param.power);
      },
      apply: playTurn,
      post: (before, after, param) => {
        if (after.turns !== before.turns + 1) return "a turn must count exactly one turn";
        const marks = (board) => board.filter((cell) => cell === X || cell === O).length;
        const delta = marks(after.board) - marks(before.board);
        if (![-1, 0, 1, 2].includes(delta)) {
          return "a turn adds one mark and a power changes the count by at most two either way; it never leaves the board with " + delta;
        }
        if (!after.over) {
          const owed = other(before.turn);
          const frozeNow = param.power === "freeze";
          if (after.turn !== owed && before.skip !== owed && !frozeNow) {
            return "the turn must pass to the other side unless a skip was held before or a freeze fired now";
          }
        }
        return undefined;
      },
    },
  ],
  invariants: [
    {
      name: "legal-board",
      holds: (state) => {
        if (!Array.isArray(state.board) || state.board.length !== 9) return "the board is not nine cells";
        if (!state.board.every((cell) => cell === EMPTY || cell === X || cell === O)) {
          return "a cell holds something that is not empty, X or O";
        }
        if (![X, O].includes(state.turn)) return "the turn is not one of the two sides";
        if (![null, X, O].includes(state.skip)) return "the skip flag names a side that does not exist";
        if (![null, X, O].includes(state.silenced)) {
          return "the silence flag names a side that does not exist";
        }
        if (!Number.isInteger(state.turns) || state.turns < 0 || state.turns > MAX_TURNS) {
          return "the turn count is outside the paper limit";
        }
        return undefined;
      },
    },
    {
      name: "win-from-board",
      holds: (state) => {
        const lines = linesOf(state.board);
        if (state.over && state.winner !== 0) {
          if (!lines.some((line) => state.board[line[0]] === state.winner)) {
            return "a winner was declared without a full line of that side";
          }
          return undefined;
        }
        if (state.over && state.winner === 0 && lines.length > 0) {
          return "a draw was declared while a full line stands on the board";
        }
        if (!state.over && lines.length > 0) return "a line stands on the board but the match is still running";
        if (!state.over && state.winner !== null) return "a winner exists while the match is running";
        return undefined;
      },
    },
  ],
  // Liveness is not decided on a bounded search, so it lives in the sampled
  // checks of verify/live.test.mjs instead of here.
  liveness: [],
};

// ---- ENGINE. No need to edit below this line. ----


const num = (value, fallback) => (value === undefined ? fallback : Number(value));
const MAX_STATES = num(process.env.MAX_STATES, 20000);
const MAX_DEPTH = num(process.env.MAX_DEPTH, 5);

const canon = (value) => JSON.stringify(value, (key, item) => (item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]]))
  : item));
const say = (value) => { const text = JSON.stringify(value); return text.length > 150 ? `${text.slice(0, 147)}...` : text; };
const labelOf = (action, param) => (param === undefined ? action.name : `${action.name}(${JSON.stringify(param)})`);
const verdict = (value) => (value === true || value === undefined ? null : typeof value === 'string' ? value : 'it is false');

const keys = [];
const states = [];
const depths = [];
const out = [];
const parent = [];
const open = [];
const seen = new Map();
let truncated = false;
let transitions = 0;

const results = new Map(); // check name -> { ok, detail, trace, count }
const register = (name) => { if (!results.has(name)) results.set(name, { ok: true, more: 0, count: 0 }); return results.get(name); };
// The steps to a failure are built only for the first one, because a long run of failures must not cost a path each.
function fail(name, message, at, extra) {
  const entry = register(name);
  if (!entry.ok) { entry.more += 1; return; }
  entry.ok = false;
  entry.message = message;
  entry.labels = at === null ? [] : [...pathTo(at), ...(extra ? [extra] : [])];
  entry.at = at;
}
const pathTo = (index) => { const labels = []; for (let at = index; parent[at]; at = parent[at][0]) labels.unshift(parent[at][1]); return labels; };

function discover(state, from, label) {
  const key = canon(state);
  const known = seen.get(key);
  if (known !== undefined) return known;
  if (states.length >= MAX_STATES) { truncated = true; return -1; }
  const index = states.length;
  seen.set(key, index);
  keys.push(key);
  states.push(state);
  depths.push(from === null ? 0 : depths[from] + 1);
  out.push([]);
  open.push(false);
  parent.push(from === null ? null : [from, label]);
  return index;
}

const initial = model.init();
for (const state of Array.isArray(initial) ? initial : [initial]) discover(state, null, null);
for (const invariant of model.invariants ?? []) register('inv:' + invariant.name);
for (const action of model.actions) { register('guard:' + action.name); register('post:' + action.name); }
register('pure');
register('deadlock');
register('coverage');
const fired = new Set();
const terminal = model.terminal ?? (() => false);

for (let i = 0; i < states.length; i += 1) {
  const state = states[i];
  for (const invariant of model.invariants ?? []) {
    const entry = register('inv:' + invariant.name);
    entry.count += 1;
    const bad = verdict(invariant.holds(state));
    if (bad) fail('inv:' + invariant.name, bad, i);
  }
  if (depths[i] >= MAX_DEPTH) { open[i] = true; truncated = true; continue; }
  let enabledCount = 0;
  for (const action of model.actions) {
    const guard = register('guard:' + action.name);
    for (const param of action.params ? action.params(state) : [undefined]) {
      const label = labelOf(action, param);
      if (action.pre(state, param)) {
        enabledCount += 1;
        let next;
        try {
          next = action.apply(state, param);
        } catch (error) {
          fail('guard:' + action.name, 'the model allows ' + label + ' but the implementation refused it: ' + error.message, i, label);
          continue;
        }
        guard.count += 1;
        if (canon(state) !== keys[i]) {
          fail('pure', label + ' changed the state it was given. Return a new state and leave the old one alone', i, label);
          states[i] = JSON.parse(keys[i]);
        }
        fired.add(action.name);
        const post = register('post:' + action.name);
        post.count += 1;
        const bad = action.post ? verdict(action.post(state, next, param)) : null;
        if (bad) fail('post:' + action.name, bad, i, label);
        const target = discover(next, i, label);
        transitions += 1;
        if (target === -1) open[i] = true;
        else out[i].push([label, target]);
      } else if (action.refuses !== false) {
        let applied = null;
        try {
          applied = action.apply(state, param);
        } catch {
          guard.count += 1;
          continue;
        }
        if (canon(applied) === keys[i]) guard.count += 1;
        else {
          fail('guard:' + action.name, 'the model forbids ' + label + ' but the implementation accepted it and changed the state to ' + say(applied), i, label);
          // What the code really does is reachable too, so the invariants judge it. A step the code accepts and the spec forbids is marked with a !.
          const target = discover(applied, i, '!' + label);
          transitions += 1;
          if (target === -1) open[i] = true;
          else out[i].push(['!' + label, target]);
        }
      }
    }
  }
  if (enabledCount === 0 && !terminal(state)) fail('deadlock', 'no step is possible and the model does not call this a stopping point', i);
}

const exhaustive = !truncated;
const never = model.actions.filter((action) => !fired.has(action.name) && action.optional !== true).map((action) => action.name);
if (never.length && exhaustive) fail('coverage', 'these steps were never possible in any reachable state: ' + never.join(', ') + '. Check the model, or mark one optional', null);

// Liveness. Strong fairness: a run that avoids to forever must end in a closed set of states that all avoid to.
function components(allowed) {
  const index = new Array(states.length).fill(-1);
  const low = new Array(states.length).fill(0);
  const onStack = new Array(states.length).fill(false);
  const comp = new Array(states.length).fill(-1);
  const stack = [];
  const comps = [];
  let counter = 0;
  for (let root = 0; root < states.length; root += 1) {
    if (!allowed(root) || index[root] !== -1) continue;
    index[root] = low[root] = counter; counter += 1;
    stack.push(root);
    onStack[root] = true;
    const work = [[root, 0]];
    while (work.length) {
      const frame = work[work.length - 1];
      const v = frame[0];
      if (frame[1] < out[v].length) {
        const w = out[v][frame[1]][1];
        frame[1] += 1;
        if (!allowed(w)) continue;
        if (index[w] === -1) {
          index[w] = low[w] = counter; counter += 1;
          stack.push(w);
          onStack[w] = true;
          work.push([w, 0]);
        } else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
      } else {
        work.pop();
        if (work.length) { const u = work[work.length - 1][0]; low[u] = Math.min(low[u], low[v]); }
        if (low[v] === index[v]) {
          const members = [];
          let w;
          do { w = stack.pop(); onStack[w] = false; comp[w] = comps.length; members.push(w); } while (w !== v);
          comps.push(members);
        }
      }
    }
  }
  return { comp, comps };
}

const reverse = states.map(() => []);
states.forEach((_, i) => { for (const [, j] of out[i]) if (j >= 0) reverse[j].push(i); });
let fullGraph = null;

function checkLiveness(property) {
  const name = 'live:' + property.name;
  const entry = register(name);
  if (!exhaustive) { entry.ok = false; entry.message = 'not decided. The exploration stopped at a bound, so a state that looks stuck may only be unexplored. Raise MAX_STATES and MAX_DEPTH, or shrink the model'; entry.labels = []; entry.at = null; return; }
  const goal = states.map((state) => Boolean(property.to(state)));
  const starts = states.map((state, i) => !goal[i] && Boolean(property.from(state)));
  const count = states.filter((state) => property.from(state)).length;
  entry.count = count;
  if (count === 0) { entry.ok = false; entry.message = 'vacuous. No reachable state satisfies from, so nothing was checked'; entry.labels = []; entry.at = null; return; }
  const seeds = new Set();
  if ((property.fairness ?? 'strong') === 'strong') {
    fullGraph ??= components(() => true);
    fullGraph.comps.forEach((members, id) => {
      const closed = members.every((v) => out[v].every(([, w]) => fullGraph.comp[w] === id));
      if (closed && members.every((v) => !goal[v])) for (const v of members) seeds.add(v);
    });
  } else {
    const { comps } = components((v) => !goal[v]);
    comps.forEach((members) => {
      const loops = members.length > 1 || out[members[0]].some(([, w]) => w === members[0]);
      if (loops) for (const v of members) seeds.add(v);
    });
    states.forEach((_, v) => { if (!goal[v] && out[v].length === 0) seeds.add(v); });
  }
  // Every state that can reach a seed without passing through to.
  const doomed = new Set(seeds);
  const queue = [...seeds];
  while (queue.length) {
    const v = queue.shift();
    for (const u of reverse[v]) if (!goal[u] && !doomed.has(u)) { doomed.add(u); queue.push(u); }
  }
  const bad = starts.findIndex((isStart, i) => isStart && doomed.has(i));
  if (bad === -1) return;
  // The way from the bad state into the trap, staying away from to.
  const via = new Map([[bad, null]]);
  const walk = [bad];
  let trapped = seeds.has(bad) ? bad : -1;
  for (let at = 0; at < walk.length && trapped === -1; at += 1) {
    for (const [label, w] of out[walk[at]]) {
      if (goal[w] || via.has(w)) continue;
      via.set(w, [walk[at], label]);
      walk.push(w);
      if (seeds.has(w)) { trapped = w; break; }
    }
  }
  const tail = [];
  for (let at = trapped; via.get(at); at = via.get(at)[0]) tail.unshift(via.get(at)[1]);
  entry.ok = false;
  entry.message = 'from ' + say(states[bad]) + ' the run can stay away from to forever. It gets stuck at ' + say(states[trapped]);
  entry.labels = [...pathTo(bad), ...tail];
  entry.at = trapped;
}
for (const property of model.liveness ?? []) checkLiveness(property);

const level = exhaustive ? 'exhaustive' : 'bounded';
const deepest = depths.reduce((most, depth) => Math.max(most, depth), 0);
const describe = (name, entry) => {
  if (!entry.ok) {
    const trace = entry.labels?.length ? ' Steps: ' + entry.labels.join(', ') + '.' : '';
    const more = entry.more ? ' (and ' + entry.more + ' more)' : '';
    return entry.message + more + '.' + trace;
  }
  if (name.startsWith('inv:')) return entry.count + ' states checked, ' + level;
  if (name.startsWith('guard:')) return entry.count + ' enabled and refused cases agree with the implementation, ' + level;
  if (name.startsWith('post:')) return entry.count + ' transitions checked, ' + level;
  if (name === 'pure') return 'no apply changed its input';
  if (name === 'deadlock') return 'every state has a step or is a stopping point, ' + level;
  if (name === 'coverage') return exhaustive ? 'every step was possible somewhere, ' + fired.size + ' of ' + model.actions.length : fired.size + ' of ' + model.actions.length + ' steps reached so far. Not decided on a bounded search';
  if (name.startsWith('live:')) return 'holds from ' + entry.count + ' states under ' + ((model.liveness.find((p) => 'live:' + p.name === name).fairness ?? 'strong')) + ' fairness, exhaustive';
  return 'ok';
};
const checks = [...results].map(([name, entry]) => ({ name, ok: entry.ok, level: name.startsWith('live:') || exhaustive ? level : 'bounded', detail: describe(name, entry) }));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ model: model.name, exhaustive, states: states.length, transitions, depth: deepest, assumptions: model.assumptions ?? [], checks }, null, 2));
} else {
  console.log('Model ' + model.name + '. ' + states.length + ' states, ' + transitions + ' transitions, deepest path ' + deepest + '.');
  console.log(exhaustive
    ? 'Exhaustive. Every reachable state was visited, so a pass is a proof for this model and these bounds.'
    : 'BOUNDED. The exploration stopped at ' + MAX_STATES + ' states or depth ' + MAX_DEPTH + '. A pass means nothing was found in what was visited, not a proof.');
  for (const line of model.assumptions ?? []) console.log('  assumes ' + line);
  for (const check of checks) console.log((check.ok ? 'pass' : 'FAIL') + '  ' + check.name + '. ' + check.detail);
}
process.exitCode = checks.every((check) => check.ok) ? 0 : 1;

