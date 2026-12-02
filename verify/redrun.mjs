// Seed one defect per ledger row in a throwaway copy of the project and save the
// failing run. A property that never failed proves nothing.
//
//   node verify/redrun.mjs
//
// Each output lands in verify/red/<id>.txt. Nothing here touches the real source.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = process.cwd();
const redDir = join(root, "verify", "red");
mkdirSync(redDir, { recursive: true });

const defects = [
  {
    id: "board-legal",
    note: "a steal writes the number 7 into a cell instead of the side",
    file: "src/powers.js",
    find: "board[target] = side;",
    replace: "board[target] = 7;",
    args: ["verify/check.mjs"],
    expect: "FAIL  inv:legal-board",
  },
  {
    id: "win-from-board",
    note: "the third turn declares a winner with no line on the board",
    file: "src/rules.js",
    find: "const hit = fullLine(state.board);",
    replace:
      "const hit = fullLine(state.board) ?? (state.turns >= 3 ? { winner: state.turn, line: [] } : null);",
    args: ["verify/check.mjs"],
    expect: "FAIL  inv:win-from-board",
  },
  {
    id: "turn-guards",
    note: "a mark may be placed on a cell that is already taken",
    file: "src/rules.js",
    find: "state.board[cell] === EMPTY",
    replace: "true",
    args: ["verify/check.mjs"],
    expect: "FAIL  guard:turn",
  },
  {
    id: "turn-handover",
    note: "the turn never passes to the other side",
    file: "src/rules.js",
    find: 'return { ...state, turns, turn: next, lastEvent: { type: "turn", side: next } };',
    replace: 'return { ...state, turns, turn: state.turn, lastEvent: { type: "turn", side: next } };',
    args: ["verify/check.mjs"],
    expect: "FAIL  post:turn",
  },
  {
    id: "pure-transitions",
    note: "placing a mark mutates the state it was given",
    file: "src/rules.js",
    find: "const board = state.board.slice();",
    replace: "const board = state.board;",
    args: ["verify/check.mjs"],
    expect: "FAIL  pure",
  },
  {
    id: "machine-strength",
    note: "the hard machine plays the first free cell instead of the winning move",
    file: "src/ai.js",
    find: 'if (level === "hard") return perfectMove(state.board, state.turn);',
    replace: 'if (level === "hard") return legalMoves(state)[0];',
    args: ["--test", "verify/extra.test.mjs"],
    expect: "FAIL  the hard machine does not lose",
  },
  {
    id: "replay-seed",
    note: "the seeded roll ignores its seed, so a match code replays a different game",
    file: "src/seeded.js",
    find: "  let a = seed >>> 0;",
    replace: "  let a = (Math.random() * 4294967296) >>> 0;",
    args: ["--test", "verify/extra.test.mjs"],
    expect: "FAIL  a match code replays",
  },
  {
    id: "mark-count",
    note: "a twin drops two extra marks at once, so one turn changes the board by three",
    file: "src/powers.js",
    find: `    board[target] = side;
    return { ...base, board, target, cells: [{ index: target, action: "add" }], power };`,
    replace: `    board[target] = side;
    board[(target + 1) % 9] = side;
    board[(target + 2) % 9] = side;
    return { ...base, board, target, cells: [{ index: target, action: "add" }], power };`,
    args: ["verify/check.mjs"],
    expect: "FAIL  post:turn",
  },
  {
    id: "tape-order",
    note: "the paper credits the power to the other side",
    file: "src/rules.js",
    find: "      kind: \"power\",\n      power,",
    replace: "      kind: \"power\",\n      side: other(state.turn),\n      power,",
    args: ["--test", "verify/tape.test.mjs"],
    expect: "FAIL  every tape line names the side",
  },
  {
    id: "feel",
    note: "the pips stop clamping, so a meter beyond the threshold draws too many pips",
    file: "src/feel.js",
    find: "  const count = Math.max(0, Math.min(total, raw));",
    replace: "  const count = raw;",
    args: ["--test", "tests/feel.test.mjs"],
    expect: "FAIL  pips clamp the meter",
  },
  {
    id: "mutator-draw",
    note: "the draw always returns the first mutator, so seeds stop varying",
    file: "src/mutators.js",
    find: 'return MUTATOR_IDS[hash % MUTATOR_IDS.length];',
    replace: 'return MUTATOR_IDS[0];',
    args: ["--test", "tests/mutators.test.mjs"],
    expect: "FAIL  different seeds reach more than one mutator",
  },
  {
    id: "desktop-desk",
    note: "the desk loses its two columns, so the board and the tape stack and the layout check fails",
    file: "styles.css",
    find: '    grid-template-areas: "head head" "stage printer" "foot foot";',
    replace: '    grid-template-areas: "head head" "stage stage" "printer printer" "foot foot";',
    args: ["tools/desktop-check.mjs"],
    expect: "FAIL  1024x768:",
  },
  {
    id: "champions",
    note: "a champion loses its own passive, so two champions share one and the table is no longer six distinct passives",
    file: "src/champions.js",
    find: 'passive: "chance",',
    replace: 'passive: "shield",',
    args: ["--test", "tests/champions.test.mjs"],
    expect: "FAIL  six champions",
  },
  {
    id: "board-geometry",
    note: "the big board claims a twelve turn paper limit, so the rules and the module disagree",
    file: "src/board.js",
    find: 'const LARGE = Object.freeze({ id: "10x10", size: 10, win: 4, paperTurns: 40 });',
    replace: 'const LARGE = Object.freeze({ id: "10x10", size: 10, win: 4, paperTurns: 12 });',
    args: ["--test", "tests/board.test.mjs", "tests/board-rules.test.mjs"],
    expect: "FAIL  a 10x10 game starts with a hundred cells",
  },
  {
    id: "powers-catalogue",
    note: "a weight drifts, so the table no longer sums to one hundred",
    file: "src/powers/catalog.js",
    find: 'family: "cast", weight: 10, rule: "Xoá quân đối thủ nguy hiểm nhất."',
    replace: 'family: "cast", weight: 9, rule: "Xoá quân đối thủ nguy hiểm nhất."',
    args: ["--test", "tests/powers-v5.test.mjs"],
    expect: "FAIL  the catalogue has twenty powers",
  },
  {
    id: "profile-record",
    note: "a match is counted twice, so the profile overstates the games",
    file: "src/profile.js",
    find: "    matches: block.matches + 1,",
    replace: "    matches: block.matches + 2,",
    args: ["--test", "tests/profile.test.mjs"],
    expect: "FAIL  recordMatch adds one 3x3 win",
  },
  {
    id: "effects-plan",
    note: "the placement plans nothing, so the chosen cell never presses",
    file: "src/effects.js",
    find: '  return [{ index, kind: "press", delay: 0, ms: reducedMotion ? 0 : PRESS_MS }];',
    replace: "  return [];",
    args: ["--test", "tests/effects.test.mjs"],
    expect: "FAIL  a placement plans one press",
  },
  {
    id: "qr-encoding",
    note: "the QR stops placing its format bits, so the square no longer carries its layout",
    file: "src/net/qr.js",
    find: "  if (i < 6) grid[i][8] = bit;",
    replace: "  if (false) grid[i][8] = bit;",
    args: ["--test", "tests/qr.test.mjs"],
    expect: "FAIL  the format bits are the spec values",
  },
  {
    id: "room-authority",
    note: "the room stops checking whose turn it is, so a guest can move twice",
    file: "server/room.mjs",
    find: '  if (room.game.turn !== (seat === "x" ? X : O)) return { ok: false, error: "out-of-turn" };',
    replace: "  // out-of-turn check removed by the seeded defect",
    args: ["--test", "tests/room.test.mjs"],
    expect: "FAIL  a move out of turn is refused",
  },
  {
    id: "settings-shape",
    note: "settings stop validating, so a saved value with the wrong mode wins over the default",
    file: "src/settings.js",
    find: "    mode: pick(source.mode, MODES, DEFAULTS.mode),",
    replace: "    mode: source.mode ?? DEFAULTS.mode,",
    args: ["--test", "tests/refactor.test.mjs"],
    expect: "FAIL  settings keep the old saved shape",
  },
  {
    id: "wire-messages",
    note: "the decoder accepts an unknown type, so a bad frame is answered as if it were a command",
    file: "src/net/protocol.js",
    find: '  if (!known) return { ok: false, error: "unknown type" };',
    replace: "  // unknown types are accepted by the seeded defect",
    args: ["--test", "tests/net.test.mjs"],
    expect: "FAIL  a message round-trips and an unknown type is refused",
  },
  {
    id: "classic-mode",
    note: "the classic switch is ignored, so a match with it on rolls powers anyway",
    file: "src/rules.js",
    find: "  if (state.classic) {",
    replace: "  if (false && state.classic) {",
    args: ["--test", "verify/classic.test.mjs"],
    expect: "FAIL  a classic match never rolls",
  },
  {
    id: "match-ends",
    note: "no end is ever declared, so a match runs past the paper limit",
    file: "src/rules.js",
    find: "  if (emptyCells(state.board).length === 0) {",
    replace: "  if (false) {",
    args: ["--test", "verify/live.test.mjs"],
    expect: "fail",
  },
];

let missed = 0;
for (const defect of defects) {
  const dir = join(tmpdir(), `mayco-red-${defect.id}`);
  rmSync(dir, { recursive: true, force: true });
  cpSync(root, dir, {
    recursive: true,
    filter: (path) => !/[\\/]\.git([\\/]|$)/.test(path) && !/[\\/]\.100x([\\/]|$)/.test(path),
  });

  const target = join(dir, defect.file);
  const before = readFileSync(target, "utf8");
  // Windows checkouts may hold CRLF; the seeded text is written with LF.
  const normalized = before.replace(/\r\n/g, "\n");
  const find = defect.find.replace(/\r\n/g, "\n");
  const replace = defect.replace.replace(/\r\n/g, "\n");
  if (!normalized.includes(find)) {
    console.log(`MISS ${defect.id}: the seed text is not in ${defect.file}`);
    missed += 1;
    continue;
  }
  writeFileSync(target, normalized.split(find).join(replace), "utf8");

  let output = "";
  let code = 0;
  try {
    output = execFileSync(process.execPath, defect.args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, MAX_STATES: "20000", MAX_DEPTH: "5" },
    });
  } catch (error) {
    code = error.status ?? 1;
    output = `${error.stdout ?? ""}${error.stderr ?? ""}`;
  }

  const hitSoFar = output.includes(defect.expect);
  // The node test runner marks a failing test with a cross, not the word FAIL.
  // Quote those lines with the word so the ledger can read the file, and keep
  // the raw output under them untouched.
  const failed = output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("✖"))
    .map((line) => `FAIL  ${line.replace(/^✖\s*/, "")}`);
  const body = [
    `# seeded defect for ${defect.id}`,
    `# ${defect.note}`,
    `# file: ${defect.file}`,
    `# command: ${process.execPath} ${defect.args.join(" ")}`,
    `# exit: ${code}`,
    `# the FAIL lines below are the runner's ✖ lines quoted, the rest is raw output`,
    "",
    ...failed,
    "",
    output.trim(),
    "",
  ].join("\n");
  const hit = hitSoFar || body.includes(defect.expect);
  writeFileSync(join(redDir, `${defect.id}.txt`), body, "utf8");
  console.log(
    `${hit && code !== 0 ? "red ok  " : "NOT RED "} ${defect.id.padEnd(16)} exit ${code}  ${
      hit ? defect.expect : "no expected FAIL line"
    }`
  );
  rmSync(dir, { recursive: true, force: true });
}

if (missed) {
  console.log(`${missed} seeds missed`);
  process.exit(1);
}
