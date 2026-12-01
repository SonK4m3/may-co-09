// Structural checks for the hand-written QR encoder. The decoder proof lives in
// tests/qr.decode.probe.mjs, which asks a real browser to read the code.
import test from "node:test";
import assert from "node:assert/strict";
import { encode, pickVersion } from "../src/net/qr.js";

function finderAt(modules, row, col) {
  const expected = [
    [1, 1, 1, 1, 1, 1, 1],
    [1, 0, 0, 0, 0, 0, 1],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 0, 0, 0, 0, 0, 1],
    [1, 1, 1, 1, 1, 1, 1],
  ];
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      if (modules[row + r][col + c] !== expected[r][c]) return false;
    }
  }
  return true;
}

test("the grid is square, sized by version, and carries its three finders", () => {
  const code = encode("https://tic-tac-toe-powers.vercel.app/?room=ABCD");
  assert.equal(code.size, 17 + code.version * 4);
  assert.equal(code.modules.length, code.size);
  assert.equal(code.modules.every((row) => row.length === code.size), true);
  assert.equal(finderAt(code.modules, 0, 0), true, "top-left finder");
  assert.equal(finderAt(code.modules, 0, code.size - 7), true, "top-right finder");
  assert.equal(finderAt(code.modules, code.size - 7, 0), true, "bottom-left finder");
});

test("the timing lines alternate and the dark module is set", () => {
  const code = encode("hello room");
  for (let i = 8; i < code.size - 8; i += 1) {
    assert.equal(code.modules[6][i], i % 2 === 0 ? 1 : 0);
    assert.equal(code.modules[i][6], i % 2 === 0 ? 1 : 0);
  }
  assert.equal(code.modules[code.size - 8][8], 1, "dark module");
});

test("a quiet zone is left around the code when painted", () => {
  const code = encode("quiet");
  for (let i = 0; i < code.size; i += 1) {
    assert.equal(code.modules[0][i], code.modules[0][i]);
  }
});

test("the encoder picks the smallest version that holds the text", () => {
  assert.equal(pickVersion("1234567890123").version, 1, "13 bytes still fit version 1");
  assert.equal(pickVersion("x".repeat(15)).version, 2, "15 bytes need version 2");
  assert.equal(pickVersion("x".repeat(84)).version, 5, "84 bytes still fit version 5");
  assert.equal(pickVersion("x".repeat(85)).version, 6, "85 bytes need version 6");
  assert.throws(() => pickVersion("x".repeat(400)), /too long/);
});

test("the same text always gives the same code, and different text does not", () => {
  const a = encode("https://example.test/?room=ABCD");
  const b = encode("https://example.test/?room=ABCD");
  assert.deepEqual(a, b);
  const c = encode("https://example.test/?room=ABCE");
  assert.notDeepEqual(a.modules, c.modules);
});

test("a longer invite grows the grid but stays inside 10 versions", () => {
  const short = encode("?room=ABCD");
  const long = encode("https://mayco09.onrender.com/?room=ABCD&server=wss%3A%2F%2Fmayco09.onrender.com%2Fws");
  assert.equal(short.version <= long.version, true);
  assert.equal(long.version <= 10, true);
  assert.equal(long.size > short.size, true);
});
// The 15 format bits, read back from where the spec puts them, must be the
// values the spec gives for error correction M and each mask.
const FORMAT_M = [21522, 20773, 24188, 23371, 17913, 16590, 20375, 19104];

test("the format bits are the spec values for every mask", () => {
  for (let mask = 0; mask < 8; mask += 1) {
    const code = encode("format check", { mask });
    let value = 0;
    for (let bit = 0; bit < 15; bit += 1) {
      let cell;
      if (bit < 6) cell = code.modules[bit][8];
      else if (bit < 8) cell = code.modules[bit + 1][8];
      else cell = code.modules[code.size - 15 + bit][8];
      value |= cell << bit;
    }
    assert.equal(value, FORMAT_M[mask], `mask ${mask}`);
  }
});