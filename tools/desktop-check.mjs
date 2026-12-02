// V7 desktop check: a real browser at four desk widths, plus a keyboard turn.
// The checks are the ones the V7 asks name: no horizontal overflow, the board
// and the tape side by side, the path above the fold, hover, focus, keyboard and
// Escape returning focus.
//
//   node tools/desktop-check.mjs
//   URL=http://127.0.0.1:4180 node tools/desktop-check.mjs   (uses a running one)
//
// Needs Playwright the same way tests/wiring.mjs loads it: PLAYWRIGHT_MODULE,
// then ~/.100x. It starts its own server through serve.mjs when URL is unset.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const fails = [];
const notes = [];
const check = (ok, message) => {
  if (ok) notes.push(`ok   ${message}`);
  else fails.push(message);
};

async function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    join(homedir(), ".100x", "node_modules", "playwright", "index.mjs"),
  ].filter(Boolean);
  try {
    return await import("playwright");
  } catch {
    /* not installed in the project, which is the point */
  }
  for (const path of candidates) {
    try {
      return await import(pathToFileURL(path).href);
    } catch {
      /* try the next one */
    }
  }
  throw new Error("Playwright not found. Set PLAYWRIGHT_MODULE or run where 100x is installed.");
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return false;
}

const { chromium } = await loadPlaywright();

let server = null;
let base = process.env.URL;
if (!base) {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["serve.mjs"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });
  if (!(await waitForServer(base))) {
    console.error(`the local server did not answer on ${base}`);
    process.exit(1);
  }
}

const browser = await chromium.launch();

try {
  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage({ viewport });
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const url = new URL(base);
    url.searchParams.set("debug", "0.99");
    await page.goto(url.href, { waitUntil: "networkidle" });
    await page.waitForFunction(
      () => document.querySelector("#machine") && document.querySelector("#machine").getAttribute("aria-busy") === "false",
      null,
      { timeout: 15000 }
    );
    const label = `${viewport.width}x${viewport.height}`;
    const metrics = await page.evaluate(() => {
      const rect = (selector) => {
        const node = document.querySelector(selector);
        if (!node) return null;
        const box = node.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
      };
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        board: rect("#board"),
        tape: rect("#tape"),
        machine: rect("#machine"),
      };
    });

    check(metrics.scrollWidth <= metrics.innerWidth + 1, `${label}: no horizontal overflow (${metrics.scrollWidth} <= ${metrics.innerWidth})`);
    check(metrics.scrollHeight <= metrics.innerHeight + 1, `${label}: the main path is above the fold (${metrics.scrollHeight} <= ${metrics.innerHeight})`);
    const sideBySide = metrics.tape.left >= metrics.board.right - 6 && metrics.tape.top < metrics.board.bottom && metrics.tape.bottom > metrics.board.top;
    check(sideBySide, `${label}: board and tape sit side by side`);
    check(metrics.board.width >= 300, `${label}: the board is at least 300 px (${Math.round(metrics.board.width)})`);
    check(metrics.board.bottom <= metrics.innerHeight, `${label}: the board bottom is on screen`);

    // Hover answers the mouse on a cell.
    const hover = await page.evaluate(() => {
      const cell = document.querySelector(".cell:not(.is-filled)");
      const resting = getComputedStyle(cell).borderColor;
      return { resting, cell: Boolean(cell) };
    });
    const firstEmpty = await page.$(".cell:not(.is-filled)");
    if (firstEmpty) {
      await firstEmpty.hover();
      await page.waitForTimeout(80);
      const hovered = await page.evaluate((resting) => {
        const cell = document.querySelector(".cell:not(.is-filled)");
        return getComputedStyle(cell).borderColor !== resting;
      }, hover.resting);
      check(hover.cell && hovered, `${label}: a cell answers the mouse with a hover state`);
    }

    // Tab reaches the board, the focus ring is visible, arrows move, Enter places.
    let reached = false;
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains("cell"));
      if (reached) break;
    }
    check(reached, `${label}: Tab reaches the board`);
    const focusStyle = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { width: parseFloat(style.outlineWidth), style: style.outlineStyle, index: [...document.querySelectorAll(".cell")].indexOf(document.activeElement) };
    });
    check(focusStyle.width >= 2 && focusStyle.style !== "none", `${label}: the focus ring is visible (${focusStyle.width}px ${focusStyle.style})`);

    await page.keyboard.press("ArrowRight");
    const moved = await page.evaluate(() => [...document.querySelectorAll(".cell")].indexOf(document.activeElement));
    check(moved === focusStyle.index + 1, `${label}: the arrow key moves the focus (${focusStyle.index} -> ${moved})`);

    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
    const afterKey = await page.evaluate(() => ({
      marks: document.querySelectorAll(".cell.is-filled").length,
      strips: document.querySelectorAll("#tape .strip").length,
      foc: [...document.querySelectorAll(".cell")].indexOf(document.activeElement),
    }));
    check(afterKey.marks > 0 || afterKey.strips > 0, `${label}: Enter places a mark (marks ${afterKey.marks}, strips ${afterKey.strips})`);

    // Escape closes the sheet and gives focus back to the button that opened it.
    await page.click("#rulesBtn");
    await page.waitForTimeout(200);
    const opened = await page.evaluate(() => document.querySelector("#rulesDialog").open);
    check(opened, `${label}: the rules sheet opens from its button`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    const closed = await page.evaluate(() => ({
      open: document.querySelector("#rulesDialog").open,
      focus: document.activeElement ? document.activeElement.id : "",
    }));
    check(!closed.open && closed.focus === "rulesBtn", `${label}: Escape closes the sheet and returns focus to LUẬT (${closed.focus || "none"})`);

    check(pageErrors.length === 0, `${label}: no page errors (${pageErrors.slice(0, 2).join("; ")})`);
    await page.close();
  }
} finally {
  await browser.close();
  if (server) server.kill();
}

for (const line of notes) console.log(line);
for (const fail of fails) console.error(`FAIL ${fail}`);
console.log(`desktop: ${notes.length} checks pass, ${fails.length} fail`);
process.exit(fails.length ? 1 : 0);
