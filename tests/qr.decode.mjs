// An independent read of what src/net/qr.js writes: jsQR (a separate decoder,
// not code from this repo) turns the painted modules back into text.
//
// It is a test-time tool, never a project dependency: when jsQR is missing the
// probe says so and exits 3 instead of pretending.
//
//   npm install --prefix %TEMP%\qrcheck jsqr@1.4.0 --no-save
//   node tests/qr.decode.mjs
import { createRequire } from "node:module";
import { encode } from "../src/net/qr.js";

const require = createRequire(import.meta.url);
let jsQR;
try {
  jsQR = require(process.env.QRCHECK_DIR ? `${process.env.QRCHECK_DIR}/node_modules/jsqr` : "jsqr");
} catch {
  try {
    jsQR = require(`${process.env.TEMP || "/tmp"}/qrcheck/node_modules/jsqr`);
  } catch {
    console.log(JSON.stringify({ ok: false, skipped: "jsqr not installed" }));
    process.exit(3);
  }
}

// Paint modules into the RGBA buffer jsQR expects: 6 px a module, 4 quiet modules.
function bitmap(code, scale = 6, quiet = 4) {
  const side = (code.size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const row = Math.floor(y / scale) - quiet;
      const col = Math.floor(x / scale) - quiet;
      const dark =
        row >= 0 && col >= 0 && row < code.size && col < code.size ? code.modules[row][col] === 1 : false;
      const at = (y * side + x) * 4;
      data[at] = dark ? 0 : 255;
      data[at + 1] = dark ? 0 : 255;
      data[at + 2] = dark ? 0 : 255;
      data[at + 3] = 255;
    }
  }
  return { data, side };
}

const texts = [
  "http://127.0.0.1:4311/?room=ABCD",
  "http://127.0.0.1:4311/?room=WXYZ&server=wss%3A%2F%2Fmayco09.onrender.com%2Fws",
  "https://tic-tac-toe-powers.vercel.app/?room=Q7ZT",
];

const rows = [];
for (const text of texts) {
  const code = encode(text);
  const { data, side } = bitmap(code);
  const read = jsQR(data, side, side);
  rows.push({
    text,
    version: code.version,
    size: code.size,
    pixels: `${side}x${side}`,
    decoded: read ? read.data : null,
    ok: Boolean(read && read.data === text),
  });
}

const ok = rows.every((row) => row.ok);
console.log(JSON.stringify({ ok, decoder: "jsQR", rows }, null, 2));
process.exit(ok ? 0 : 1);
