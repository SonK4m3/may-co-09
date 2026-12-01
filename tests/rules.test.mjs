// The state machine: a legal board at every moment, a win only from the board,
// turns that alternate unless a skip is held, and a match that always ends.
import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  placeMark,
  rollFor,
  applyPower,
  endTurn,
  playTurn,
  legalMoves,
  winnerOf,
  MAX_TURNS,
  X,
  O,
  EMPTY,
} from "../src/rules.js";

const alwaysMiss = () => 0.99;
const neverRoll = () => 1;

test("a new game is an empty board with X to move", () => {
  const game = createGame();
  assert.equal(game.board.length, 9);
  assert.ok(game.board.every((cell) => cell === EMPTY));
  assert.equal(game.turn, X);
  assert.equal(game.over, false);
  assert.equal(game.winner, null);
  assert.deepEqual(game.tape, []);
});

test("placing a mark fills one cell and does not hand the turn over yet", () => {
  const game = createGame();
  const placed = placeMark(game, 4);
  assert.equal(placed.ok, true);
  assert.equal(placed.state.board[4], X);
  assert.equal(placed.state.turn, X);
  assert.deepEqual(
    placed.state.board.filter((cell) => cell !== EMPTY),
    [X]
  );
});

test("placing is refused on a taken cell, off the board, and after the match", () => {
  const taken = placeMark(createGame(), 0).state;
  assert.equal(placeMark(taken, 0).ok, false);
  assert.equal(placeMark(createGame(), 9).ok, false);
  assert.equal(placeMark(createGame(), -1).ok, false);
  assert.equal(placeMark({ ...createGame(), over: true }, 3).ok, false);
});

test("a roll misses on a high rand and never touches the board", () => {
  const game = placeMark(createGame(), 4).state;
  const rolled = rollFor(game, alwaysMiss);
  assert.equal(rolled.power, null);
  assert.equal(rolled.reason, "miss");
  assert.deepEqual(rolled.state.board, game.board);
  assert.equal(rolled.state.tape.at(-1).kind, "miss");
});

test("a board that already holds a line does not roll at all", () => {
  const game = createGame();
  game.board = [X, X, X, O, O, EMPTY, EMPTY, EMPTY, EMPTY];
  const rolled = rollFor(game, () => 0);
  assert.equal(rolled.power, null);
  assert.equal(rolled.reason, "won");
  assert.equal(rolled.state.tape.at(-1).kind, "winNoRoll");
});

test("the turn passes to the other side after a turn", () => {
  let game = placeMark(createGame(), 4).state;
  game = endTurn(game);
  assert.equal(game.turn, O);
  assert.equal(game.turns, 1);
  game = playTurn(game, 0, neverRoll).state;
  assert.equal(game.turn, X);
  assert.equal(game.board[0], O);
});

test("a win ends the match exactly once, with the line that made it", () => {
  let game = createGame();
  game.board = [X, X, EMPTY, O, O, EMPTY, EMPTY, EMPTY, EMPTY];
  game.turn = X;
  game = placeMark(game, 2).state;
  game = endTurn(game);
  assert.equal(game.over, true);
  assert.equal(game.winner, X);
  assert.deepEqual(game.line, [0, 1, 2]);
  assert.equal(winnerOf(game.board), X);
  // A second end on a finished game may not invent a second ending or count a turn.
  const again = endTurn(game);
  assert.equal(again.over, true);
  assert.equal(again.winner, X);
  assert.equal(again.turns, game.turns);
});

test("a full board with no line is a draw", () => {
  const game = createGame();
  game.board = [X, O, X, X, O, O, O, X, X];
  const ended = endTurn({ ...game, turn: O });
  assert.equal(ended.over, true);
  assert.equal(ended.winner, 0);
  assert.equal(ended.lastEvent.reason, "full");
});

test("a match stops at the paper limit even when powers keep it from filling", () => {
  const game = createGame();
  game.board = [X, O, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
  const ended = endTurn({ ...game, turns: MAX_TURNS - 1 });
  assert.equal(ended.over, true);
  assert.equal(ended.winner, 0);
  assert.equal(ended.lastEvent.reason, "paper");
});

test("freeze makes the other side lose a turn", () => {
  let game = placeMark(createGame(), 4).state;
  game = applyPower(game, "freeze").state;
  assert.equal(game.skip, O);
  game = endTurn(game);
  assert.equal(game.turn, X, "the frozen side does not get the turn");
  assert.equal(game.skip, null);
  assert.equal(game.lastEvent.type, "skip");
});

test("silence cancels the other side's next roll and is spent once", () => {
  let game = placeMark(createGame(), 4).state;
  game = applyPower(game, "silence").state;
  assert.equal(game.silenced, O);
  game = endTurn(game);
  assert.equal(game.turn, O);
  const rolled = rollFor(game, () => 0);
  assert.equal(rolled.power, null);
  assert.equal(rolled.reason, "silenced");
  assert.equal(rolled.state.silenced, null);
});

test("a whole game ends within the paper limit and never leaves an illegal board", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rand = mulberry32(seed);
    let game = createGame();
    let guard = 0;
    while (!game.over && guard < 40) {
      const moves = legalMoves(game);
      assert.ok(moves.length > 0, "a live game always has a legal move");
      const cell = moves[Math.floor(rand() * moves.length)];
      const result = playTurn(game, cell, rand);
      assert.equal(result.ok, true);
      game = result.state;
      const owners = game.board.filter((cell) => cell !== EMPTY);
      assert.ok(owners.length <= 9);
      assert.ok(game.board.every((cell) => [EMPTY, X, O].includes(cell)));
      guard += 1;
    }
    assert.equal(game.over, true, `seed ${seed} ended`);
    assert.ok(game.turns <= MAX_TURNS);
  }
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
test("a classic match never rolls a power", () => {
  const game = placeMark(createGame({ classic: true }), 4).state;
  const rolled = rollFor(game, () => 0); // a rand that would always hit
  assert.equal(rolled.power, null);
  assert.equal(rolled.reason, "classic");
  assert.equal(rolled.state.tape.length, 0);
});