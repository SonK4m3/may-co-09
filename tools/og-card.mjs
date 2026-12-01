// Social share card (1200x630) for MÁY CỜ 09.
//
// One command, one file: `node tools/og-card.mjs` writes `assets/og.png`.
// It screenshots the live app after a single tap (a forced, reproducible roll
// so the tape always prints the same power), then mounts that screenshot on a
// flat hardware panel built in the same colours the app uses.
//
// Playwright is shared with the 100x install, imported by URL on purpose: this
// repo has no package.json dependency for it and the app itself ships no build.

import { chromium } from "file:///C:/Users/THINKPAD%20X1/.100x/node_modules/playwright/index.mjs";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "assets/og.png");
const WIDTH = 1200;
const HEIGHT = 630;

// The live app. `debug=0.1,0` pins the two rolls of the first exchange: the
// player doubles their mark, the machine answers with BOM. Same picture every
// run, on any machine with the fonts below.
const LIVE = "https://tic-tac-toe-powers.vercel.app/?debug=0.1,0";

const FONT_DISPLAY = '"Segoe UI", "Segoe UI Variable Display", Arial, sans-serif';
const FONT_MONO = 'Consolas, "Cascadia Mono", "Courier New", monospace';

const html = (device) => `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    position: relative;
    background: linear-gradient(180deg, #2a2d33 0%, #222428 44%, #1d1f23 100%);
    color: #eceae4;
    font-family: ${FONT_DISPLAY};
    -webkit-font-smoothing: antialiased;
  }

  /* the panel: a hairline frame and four screws, like the machine's own face */
  .frame {
    position: absolute;
    inset: 14px;
    border: 1px solid rgba(255, 255, 255, 0.05);
    border-radius: 12px;
    pointer-events: none;
  }
  .scanlines {
    position: absolute;
    inset: 0;
    background-image: repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.015) 0 1px, transparent 1px 3px);
    pointer-events: none;
  }
  .screw {
    position: absolute;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: radial-gradient(circle at 34% 30%, #5b616a, #26292e 72%);
    box-shadow: 0 1px 1px rgba(0, 0, 0, 0.65);
  }
  .screw::after {
    content: "";
    position: absolute;
    inset: 4px 2px;
    border-radius: 1px;
    background: rgba(0, 0, 0, 0.55);
  }
  .screw--tl { top: 27px; left: 27px; }
  .screw--tr { top: 27px; right: 27px; }
  .screw--bl { bottom: 27px; left: 27px; }
  .screw--br { bottom: 27px; right: 27px; }

  /* left column: the label silk-screened on the panel */
  .copy { position: absolute; left: 84px; top: 94px; width: 640px; }

  .eyebrow {
    display: flex;
    align-items: center;
    gap: 13px;
    font-family: ${FONT_MONO};
    font-size: 16px;
    line-height: 1;
    letter-spacing: 0.3em;
    text-transform: uppercase;
    color: #a0a2a9;
  }
  .led {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #b6f23a;
    box-shadow: 0 0 8px rgba(182, 242, 58, 0.9), 0 0 22px rgba(182, 242, 58, 0.45);
  }

  .title { display: flex; align-items: center; gap: 22px; margin-top: 26px; }
  h1 {
    margin: 0;
    font-size: 122px;
    line-height: 0.9;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .num {
    flex: none;
    font-family: ${FONT_MONO};
    font-size: 42px;
    line-height: 1;
    letter-spacing: 0.06em;
    color: #b6f23a;
    background: #15171a;
    border: 1px solid #3b4047;
    border-radius: 5px;
    padding: 10px 14px 12px;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  }

  /* the one lime lamp under the nameplate */
  .lamp {
    width: 76px;
    height: 3px;
    margin-top: 34px;
    background: #b6f23a;
    box-shadow: 0 0 10px rgba(182, 242, 58, 0.55), 0 0 26px rgba(182, 242, 58, 0.28);
  }

  .lede {
    margin: 30px 0 0;
    max-width: 540px;
    font-size: 38px;
    line-height: 1.35;
    font-weight: 400;
    letter-spacing: 0.002em;
    color: #eceae4;
  }

  /* the address, printed along the bottom edge of the panel */
  .footer {
    position: absolute;
    left: 84px;
    bottom: 52px;
    width: 560px;
  }
  .footer__rule { height: 1px; margin-bottom: 18px; background: #383d44; }
  .url {
    display: flex;
    align-items: center;
    gap: 12px;
    font-family: ${FONT_MONO};
    font-size: 23px;
    line-height: 1;
    letter-spacing: 0.035em;
    color: #eceae4;
  }
  .url .led { width: 8px; height: 8px; }

  /* right column: the machine, photographed on the panel */
  .device {
    position: absolute;
    right: 78px;
    top: 50%;
    width: 284px;
    transform: translateY(-50%) rotate(-1.5deg);
    filter: drop-shadow(0 38px 42px rgba(0, 0, 0, 0.8));
  }
  .device img { display: block; width: 100%; }
</style>
</head>
<body>
  <div class="scanlines"></div>
  <div class="frame"></div>
  <span class="screw screw--tl"></span>
  <span class="screw screw--tr"></span>
  <span class="screw screw--bl"></span>
  <span class="screw screw--br"></span>

  <div class="copy">
    <div class="eyebrow"><span class="led"></span><span>MỘT CÁI MÁY BIẾT IN QUYỀN NĂNG</span></div>
    <div class="title"><h1>MÁY CỜ</h1><span class="num">09</span></div>
    <div class="lamp"></div>
    <p class="lede">Tic tac toe, nhưng mỗi lượt bấm có thể in ra một quyền năng ẩn.</p>
  </div>

  <div class="footer">
    <div class="footer__rule"></div>
    <div class="url"><span class="led"></span><span>tic-tac-toe-powers.vercel.app</span></div>
  </div>

  <div class="device"><img src="${device}" alt="MÁY CỜ 09, bàn cờ và cuộn giấy in quyền năng BOM" /></div>
</body>
</html>`;

async function captureMachine(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await page.goto(LIVE, { waitUntil: "networkidle", timeout: 60_000 });

  // One tap on the middle key. The forced rolls from the URL make the tape
  // print the same power on every run.
  await page.locator(".board .cell").nth(4).click();

  // Wait for the whole exchange to settle: one X and one O on the board, the
  // machine's BOM strip printed on the tape, player's turn, drum at rest.
  await page.waitForFunction(
    () => {
      const status = document.querySelector("#status");
      const drum = document.querySelector("#drum");
      const values = [...document.querySelectorAll(".board .cell")].map(
        (cell) => cell.dataset.value
      );
      const tape = document.querySelector("#tape")?.innerText || "";
      return (
        status?.textContent.trim() === "LƯỢT BẠN" &&
        values.includes("1") &&
        values.includes("2") &&
        drum &&
        !drum.classList.contains("is-spinning") &&
        !document.querySelector(".is-burst, .is-clearing, .is-shaking") &&
        tape.includes("BOM") &&
        tape.includes("ĐÃ IN")
      );
    },
    null,
    { timeout: 20_000 }
  );
  await page.waitForTimeout(700); // let the strip animation and glow settle

  const tape = await page.locator("#tape").innerText();
  if (!tape.includes("BOM") || !tape.includes("ĐÃ IN")) {
    throw new Error(`the tape did not print the expected strip:\n${tape}`);
  }

  const shot = await page.locator("#machine").screenshot();
  await context.close();
  return `data:image/png;base64,${shot.toString("base64")}`;
}

async function renderCard(browser, device) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await page.setContent(html(device), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);

  // Render at 2x, then resample down to exactly 1200x630 in the browser, so
  // thin hairlines and type keep their edges without an image dependency.
  const double = await page.screenshot();
  const png = await page.evaluate(async ({ base64, width, height }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  }, { base64: double.toString("base64"), width: WIDTH, height: HEIGHT });

  await context.close();
  return Buffer.from(png.slice(png.indexOf(",") + 1), "base64");
}

const browser = await chromium.launch();
try {
  const device = await captureMachine(browser);
  const png = await renderCard(browser, device);

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, png);

  const check = readFileSync(OUT);
  const width = check.readUInt32BE(16);
  const height = check.readUInt32BE(20);
  const bytes = statSync(OUT).size;
  if (width !== WIDTH || height !== HEIGHT) {
    throw new Error(`assets/og.png is ${width}x${height}, expected ${WIDTH}x${HEIGHT}`);
  }
  if (bytes > 500 * 1024) {
    throw new Error(`assets/og.png is ${bytes} bytes, over the 500 KB budget`);
  }
  console.log(`wrote assets/og.png — ${width}x${height}, ${(bytes / 1024).toFixed(1)} KB`);
} finally {
  await browser.close();
}
