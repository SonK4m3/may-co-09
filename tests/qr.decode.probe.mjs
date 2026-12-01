// The QR proof: a real browser reads what src/net/qr.js writes. The invite that
// the ticket shows is encoded, painted at the ticket size, and decoded by the
// browser's own BarcodeDetector, so a broken matrix fails here.
//
//   node tests/qr.decode.probe.mjs            (needs `node server.mjs` running)
//   ONLINE_BASE=http://127.0.0.1:4310 node tests/qr.decode.probe.mjs
import { chromium } from "file:///C:/Users/THINKPAD%20X1/.100x/node_modules/playwright/index.mjs";

const BASE = process.env.ONLINE_BASE || "http://127.0.0.1:4310";
// The bundled Chromium has no BarcodeDetector, so the real Chrome on this
// machine is asked first, and the probe says so when neither can decode.
let browser;
let via = "chromium";
try {
  browser = await chromium.launch({ channel: "chrome" });
  via = "chrome";
} catch {
  browser = await chromium.launch();
}
const page = await browser.newPage();
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
const result = await page.evaluate(async () => {
  const { encode, drawQr } = await import("/src/net/qr.js");
  const supported = typeof window.BarcodeDetector !== "undefined";
  if (!supported) return { supported: false };
  const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
  const texts = [
    `${location.origin}/?room=ABCD`,
    `${location.origin}/?room=WXYZ&server=wss%3A%2F%2Fmayco09.onrender.com%2Fws`,
    "https://tic-tac-toe-powers.vercel.app/?room=Q7ZT",
  ];
  const rows = [];
  for (const text of texts) {
    const code = encode(text);
    const canvas = document.createElement("canvas");
    const painted = drawQr(canvas, text, { px: 190 });
    document.body.append(canvas);
    const found = await detector.detect(canvas);
    rows.push({
      text,
      version: code.version,
      size: code.size,
      canvas: { w: painted.side, scale: painted.scale },
      decoded: found.map((item) => item.rawValue),
      ok: found.some((item) => item.rawValue === text),
    });
    canvas.remove();
  }
  return { supported: true, rows };
});
await browser.close();
console.log(JSON.stringify({ via, ...result }, null, 2));
const ok = result.supported && result.rows && result.rows.every((row) => row.ok);
process.exit(ok ? 0 : result.supported ? 1 : 3);
