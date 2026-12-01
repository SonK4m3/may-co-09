// A QR encoder in plain JavaScript: byte mode, error correction M, versions 1
// to 10 — enough for an invite link. No dependency, no network, no canvas in
// this file: it returns a module grid, and `drawQr` paints one.
//
// The decode probe in `tests/qr.decode.probe.mjs` asks the browser's own
// BarcodeDetector to read what this writes, so a bug shows up as a failed scan
// and not as a pretty square.

const BLOCKS = {
  1: { ec: 10, g1: [1, 16], g2: [0, 0] },
  2: { ec: 16, g1: [1, 28], g2: [0, 0] },
  3: { ec: 26, g1: [1, 44], g2: [0, 0] },
  4: { ec: 18, g1: [2, 32], g2: [0, 0] },
  5: { ec: 24, g1: [2, 43], g2: [0, 0] },
  6: { ec: 16, g1: [4, 27], g2: [0, 0] },
  7: { ec: 18, g1: [4, 31], g2: [0, 0] },
  8: { ec: 22, g1: [2, 38], g2: [2, 39] },
  9: { ec: 22, g1: [3, 36], g2: [2, 37] },
  10: { ec: 26, g1: [4, 43], g2: [1, 44] },
};

const ALIGN = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

const EC_BITS = { L: 1, M: 0, Q: 3, H: 2 };

/* ---------- GF(256) and Reed-Solomon ---------- */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function generatorPoly(n) {
  let poly = [1];
  for (let i = 0; i < n; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = generatorPoly(ecCount);
  const out = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ out[0];
    out.shift();
    out.push(0);
    for (let i = 0; i < ecCount; i += 1) out[i] ^= gfMul(gen[i + 1], factor);
  }
  return out;
}

/* ---------- bits ---------- */

function Bits() {
  const list = [];
  return {
    push(value, length) {
      for (let i = length - 1; i >= 0; i -= 1) list.push((value >>> i) & 1);
    },
    get length() {
      return list.length;
    },
    bytes() {
      const out = [];
      for (let i = 0; i < list.length; i += 8) {
        let byte = 0;
        for (let b = 0; b < 8; b += 1) byte = (byte << 1) | (list[i + b] || 0);
        out.push(byte);
      }
      return out;
    },
  };
}

/* ---------- version choice ---------- */

function layout(version, ecName) {
  if (ecName !== "M") throw new Error("only error correction M is implemented");
  const table = BLOCKS[version];
  const dataCodewords = table.g1[0] * table.g1[1] + table.g2[0] * table.g2[1];
  return { table, dataCodewords };
}

export function pickVersion(text) {
  const bytes = new TextEncoder().encode(String(text));
  for (let version = 1; version <= 10; version += 1) {
    const { dataCodewords } = layout(version, "M");
    const lengthBits = version <= 9 ? 8 : 16;
    const needed = Math.ceil((4 + lengthBits + bytes.length * 8) / 8);
    if (needed <= dataCodewords) return { version, bytes, dataCodewords };
  }
  throw new Error("text too long for this encoder");
}

/* ---------- codewords ---------- */

function dataCodewordsFor(version, text) {
  const { bytes, dataCodewords } = pickVersion(text);
  const bits = Bits();
  bits.push(0b0100, 4);
  bits.push(bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) bits.push(byte, 8);
  const capacityBits = dataCodewords * 8;
  bits.push(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0, 1);
  const words = bits.bytes();
  let pad = 0;
  while (words.length < dataCodewords) {
    words.push(pad % 2 === 0 ? 0xec : 0x11);
    pad += 1;
  }
  return words;
}

function interleave(version, text) {
  const { table, dataCodewords } = layout(version, "M");
  const words = dataCodewordsFor(version, text);
  const blocks = [];
  let offset = 0;
  for (let i = 0; i < table.g1[0]; i += 1) {
    const data = words.slice(offset, offset + table.g1[1]);
    offset += table.g1[1];
    blocks.push({ data, ec: rsEncode(data, table.ec) });
  }
  for (let i = 0; i < table.g2[0]; i += 1) {
    const data = words.slice(offset, offset + table.g2[1]);
    offset += table.g2[1];
    blocks.push({ data, ec: rsEncode(data, table.ec) });
  }
  const out = [];
  const maxData = Math.max(...blocks.map((block) => block.data.length));
  for (let i = 0; i < maxData; i += 1) {
    for (const block of blocks) if (i < block.data.length) out.push(block.data[i]);
  }
  for (let i = 0; i < table.ec; i += 1) {
    for (const block of blocks) out.push(block.ec[i]);
  }
  if (out.length !== dataCodewords + table.ec * (table.g1[0] + table.g2[0])) {
    throw new Error("codeword count mismatch");
  }
  return out;
}

/* ---------- matrix ---------- */

function emptyGrid(size) {
  return Array.from({ length: size }, () => new Array(size).fill(null));
}

function placeFunctionPatterns(grid, version) {
  const size = grid.length;
  const put = (row, col, value) => {
    if (row >= 0 && col >= 0 && row < size && col < size) grid[row][col] = value;
  };
  // finders and their separators
  for (const [r0, c0] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const row = r0 + r;
        const col = c0 + c;
        if (row < 0 || col < 0 || row >= size || col >= size) continue;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const ring = inside && (r === 0 || r === 6 || c === 0 || c === 6);
        const core = inside && r >= 2 && r <= 4 && c >= 2 && c <= 4;
        put(row, col, ring || core ? 1 : 0);
      }
    }
  }
  // timing
  for (let i = 8; i < size - 8; i += 1) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }
  // alignment
  const align = ALIGN[version] || [];
  for (const row of align) {
    for (const col of align) {
      const nearFinder =
        (row === 6 && col === 6) ||
        (row === 6 && col === size - 7) ||
        (row === size - 7 && col === 6);
      if (nearFinder) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const ring = Math.abs(r) === 2 || Math.abs(c) === 2;
          const center = r === 0 && c === 0;
          put(row + r, col + c, ring || center ? 1 : 0);
        }
      }
    }
  }
  // dark module
  put(size - 8, 8, 1);
  // reserve format areas
  for (let i = 0; i < 9; i += 1) {
    if (grid[8][i] === null) grid[8][i] = 0;
    if (grid[i][8] === null) grid[i][8] = 0;
  }
  for (let i = 0; i < 8; i += 1) {
    if (grid[8][size - 1 - i] === null) grid[8][size - 1 - i] = 0;
    if (grid[size - 1 - i][8] === null) grid[size - 1 - i][8] = 0;
  }
  // reserve version info for v>=7
  if (version >= 7) {
    for (let i = 0; i < 6; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        grid[size - 11 + j][i] = 0;
        grid[i][size - 11 + j] = 0;
      }
    }
  }
}

function placeData(grid, version, codewords) {
  const size = grid.length;
  const bits = [];
  for (const word of codewords) {
    for (let i = 7; i >= 0; i -= 1) bits.push((word >>> i) & 1);
  }
  let index = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (grid[row][c] !== null) continue;
        grid[row][c] = index < bits.length ? bits[index] : 0;
        index += 1;
      }
    }
    upward = !upward;
  }
  return index;
}

function maskAt(mask, row, col) {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function isFunctionModule(grid, row, col, version) {
  const size = grid.length;
  const inFinder = (r0, c0) => row >= r0 - 1 && row <= r0 + 7 && col >= c0 - 1 && col <= c0 + 7;
  if (inFinder(0, 0) || inFinder(0, size - 7) || inFinder(size - 7, 0)) return true;
  if (row === 6 || col === 6) return true;
  const align = ALIGN[version] || [];
  for (const r of align) {
    for (const c of align) {
      const nearFinder =
        (r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6);
      if (nearFinder) continue;
      if (Math.abs(row - r) <= 2 && Math.abs(col - c) <= 2) return true;
    }
  }
  if (row === size - 8 && col === 8) return true;
  if (row < 9 && (col < 9 || col >= size - 8)) return true;
  if (version >= 7 && row >= size - 11 && row <= size - 9 && col < 6) return true;
  if (version >= 7 && col >= size - 11 && col <= size - 9 && row < 6) return true;
  return false;
}

function applyMask(grid, version, mask) {
  const size = grid.length;
  const out = grid.map((row) => row.slice());
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (isFunctionModule(grid, row, col, version)) continue;
      if (maskAt(mask, row, col)) out[row][col] ^= 1;
    }
  }
  return out;
}

function penalty(grid) {
  const size = grid.length;
  let score = 0;
  const lines = [];
  for (let i = 0; i < size; i += 1) {
    lines.push(grid[i]);
    lines.push(grid.map((row) => row[i]));
  }
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i < line.length; i += 1) {
      if (line[i] === line[i - 1]) run += 1;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
    for (let i = 0; i <= line.length - 11; i += 1) {
      const window = line.slice(i, i + 11).join("");
      if (window === "10111010000" || window === "00001011101") score += 40;
    }
  }
  for (let row = 0; row < size - 1; row += 1) {
    for (let col = 0; col < size - 1; col += 1) {
      const value = grid[row][col];
      if (value === grid[row][col + 1] && value === grid[row + 1][col] && value === grid[row + 1][col + 1]) {
        score += 3;
      }
    }
  }
  let dark = 0;
  for (const row of grid) for (const value of row) dark += value;
  const total = size * size;
  const percent = (dark * 100) / total;
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

function formatBits(mask) {
  const data = (EC_BITS.M << 3) | mask;
  let value = data << 10;
  // BCH(15,5) with the generator 0x537 (degree 10): cancel from the top down.
  for (let i = 14; i >= 10; i -= 1) {
    if ((value >>> i) & 1) value ^= 0x537 << (i - 10);
  }
  return ((data << 10) | (value & 0x3ff)) ^ 0x5412;
}

function versionBits(version) {
  let value = version << 12;
  // BCH(18,6) with the generator 0x1F25 (degree 12).
  for (let i = 17; i >= 12; i -= 1) {
    if ((value >>> i) & 1) value ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | (value & 0xfff);
}

function placeFormat(grid, version, mask) {
  const size = grid.length;
  const bits = formatBits(mask);
  // The two copies of the 15 format bits, as the spec lays them out: one goes
  // down the column beside the top-left finder, the other runs around the two
  // other finders.
  for (let i = 0; i < 15; i += 1) {
    const bit = (bits >>> i) & 1;
    if (i < 6) grid[i][8] = bit;
    else if (i < 8) grid[i + 1][8] = bit;
    else grid[size - 15 + i][8] = bit;
  }
  for (let i = 0; i < 15; i += 1) {
    const bit = (bits >>> i) & 1;
    if (i < 8) grid[8][size - 1 - i] = bit;
    else if (i < 9) grid[8][15 - i - 1 + 1] = bit;
    else grid[8][15 - i - 1] = bit;
  }
  if (version >= 7) {
    const vbits = versionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const value = (vbits >>> i) & 1;
      const row = Math.floor(i / 3);
      const col = i % 3;
      grid[size - 11 + col][row] = value;
      grid[row][size - 11 + col] = value;
    }
  }
  return grid;
}
export function encode(text, { mask = "auto" } = {}) {
  const { version } = pickVersion(text);
  const size = 17 + version * 4;
  const grid = emptyGrid(size);
  placeFunctionPatterns(grid, version);
  const codewords = interleave(version, text);
  placeData(grid, version, codewords);
  const masks = mask === "auto" ? [0, 1, 2, 3, 4, 5, 6, 7] : [Number(mask)];
  let best = null;
  for (const candidate of masks) {
    const masked = applyMask(grid, version, candidate);
    const scored = placeFormat(masked, version, candidate);
    const score = penalty(scored);
    if (!best || score < best.score) best = { score, mask: candidate, grid: scored };
  }
  return {
    version,
    mask: best.mask,
    size,
    modules: best.grid.map((row) => row.map((value) => (value ? 1 : 0))),
  };
}

// Paint the grid into a canvas: quiet zone of two modules, square modules.
export function drawQr(canvas, text, { px = 190, quiet = 2, dark = "#241f18", light = "#fffbf0" } = {}) {
  const code = encode(text);
  const total = code.size + quiet * 2;
  const scale = Math.max(1, Math.floor(px / total));
  const side = total * scale;
  const dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  canvas.width = Math.round(side * dpr);
  canvas.height = Math.round(side * dpr);
  canvas.style.width = `${side}px`;
  canvas.style.height = `${side}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, side, side);
  ctx.fillStyle = dark;
  for (let row = 0; row < code.size; row += 1) {
    for (let col = 0; col < code.size; col += 1) {
      if (code.modules[row][col]) ctx.fillRect((col + quiet) * scale, (row + quiet) * scale, scale, scale);
    }
  }
  return { ...code, scale, side };
}
