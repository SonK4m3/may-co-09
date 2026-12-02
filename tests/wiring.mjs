// Wiring check: a real browser taps cells, reads the printed tape off the page,
// plays one move from the keyboard, restarts, and fails on any console error.
// It also proves the check can fail, by looking for a selector that is not there.
//
// Needs Playwright, which this project does not install. It looks for it in the
// usual places: PLAYWRIGHT_MODULE, then a sibling install, then ~/.100x.
//
//   node tests/wiring.mjs            (starts its own server)
//   URL=http://127.0.0.1:4180 node tests/wiring.mjs   (uses a running one)

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const TAPE = "#tape .strip";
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
  throw new Error(
    "Playwright not found. Set PLAYWRIGHT_MODULE to a playwright entry point, or run this where 100x is installed."
  );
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const pageErrors = [];
const consoleErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});

try {
  const url = new URL(base);
  url.searchParams.set("debug", "0.99"); // every roll misses, so this run is repeatable
  await page.goto(url.href, { waitUntil: "networkidle" });

  // 1. A tap places a mark and prints a strip naming the cell.
  await page.click("#board .cell:nth-child(7)");
  // A champion strip can print before the power strip now, so wait for the line
  // the check is about rather than for any strip.
  await page.waitForFunction(() => document.querySelector("#tape").innerText.includes("Ô 7"), null, { timeout: 6000 });
  const tape = await page.innerText("#tape");
  check(tape.includes("Ô 7"), `the tape names the cell that was tapped: ${JSON.stringify(tape.split("\n").slice(0, 3))}`);

  // 2. The board shows the mark the game recorded.
  const markAfterTap = await page.getAttribute("#board .cell:nth-child(7)", "class");
  check(markAfterTap.includes("is-filled"), "the tapped cell is marked on the board");

  // 3. Wait until the machine is idle, then play one move from the keyboard.
  await page.waitForFunction(
    () => document.querySelector("#machine").getAttribute("aria-busy") === "false",
    null,
    { timeout: 15000 }
  );
  const emptyIndex = await page.evaluate(() => {
    const cells = [...document.querySelectorAll(".cell")];
    return cells.findIndex((cell) => !cell.classList.contains("is-filled"));
  });
  await page.evaluate((index) => document.querySelectorAll(".cell")[index].focus(), emptyIndex);
  await page.keyboard.press("Enter");
  let keyboardMark = false;
  try {
    await page.waitForFunction(
      (index) => document.querySelectorAll(".cell")[index].classList.contains("is-filled"),
      emptyIndex,
      { timeout: 6000 }
    );
    keyboardMark = true;
  } catch {
    keyboardMark = false;
  }
  check(keyboardMark, `Enter on a focused cell places a mark (cell ${emptyIndex + 1})`);

  // 4. The new-game key empties the board again.
  await page.waitForFunction(
    () => document.querySelector("#machine").getAttribute("aria-busy") === "false" ||
      !document.querySelector("#resultOverlay").hidden,
    null,
    { timeout: 15000 }
  );
  await page.evaluate(() => document.querySelector("#newBtn").click());
  await page.waitForTimeout(400);
  const marksAfterNew = await page.evaluate(
    () => [...document.querySelectorAll(".cell")].filter((cell) => cell.classList.contains("is-filled")).length
  );
  check(marksAfterNew === 0, "the new-game key leaves an empty board");

  // 5. A clean console is part of the wiring.
  check(pageErrors.length === 0, `no page errors (${pageErrors.join("; ") || "none"})`);
  check(consoleErrors.length === 0, `no console errors (${consoleErrors.join("; ") || "none"})`);

  // 6. The check can fail: a selector that is not on the page must time out.
  let failedAsItShould = false;
  try {
    await page.click("#a-selector-that-is-not-there", { timeout: 700 });
  } catch {
    failedAsItShould = true;
  }
  check(failedAsItShould, "a selector that is not there fails, so the other checks can fail too");
} catch (error) {
  fails.push(`the run threw: ${error.message}`);
} finally {
  await browser.close();
  if (server) server.kill();
}

for (const line of notes) console.log(line);
if (fails.length) {
  for (const line of fails) console.log(`FAIL ${line}`);
  console.log(`wiring: ${fails.length} failed`);
  process.exit(1);
}
console.log(`wiring: ${notes.length} checks pass`);
