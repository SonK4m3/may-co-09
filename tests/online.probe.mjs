// Two browsers, one room: the host creates, the guest opens the invite link,
// the room starts itself, both papers must show the same marks and the same
// strips, and a move out of turn must be refused without touching the board.
import { chromium } from "file:///C:/Users/THINKPAD%20X1/.100x/node_modules/playwright/index.mjs";

const BASE = process.env.ONLINE_BASE || "http://127.0.0.1:61960";
const browser = await chromium.launch();
const errors = [];
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const host = await context.newPage();
host.on("pageerror", (error) => errors.push("host: " + error.message));
host.on("console", (message) => {
  if (message.type() === "error") errors.push("host console: " + message.text());
});
await host.goto(BASE + "/?debug=0.99", { waitUntil: "networkidle" });
await host.waitForTimeout(400);
await host.evaluate(() => document.querySelector("#onlineBtn").click());
await host.waitForTimeout(300);
await host.evaluate(() => document.querySelector("#onlineCreate").click());
await host.waitForFunction(() => document.querySelector("#onlineCode").textContent.trim().length > 3, null, { timeout: 12000 });
// eslint-disable-next-line prefer-const
const linkText = await host.evaluate(() => document.querySelector("#onlineInvite").textContent);
const code = new URL(linkText).searchParams.get("room");

const guest = await context.newPage();
guest.on("pageerror", (error) => errors.push("guest: " + error.message));
guest.on("console", (message) => {
  if (message.type() === "error") errors.push("guest console: " + message.text());
});
await guest.goto(`${BASE}/?room=${code}&debug=0.99`, { waitUntil: "networkidle" });
await guest.waitForTimeout(900);

const readBoard = (page) =>
  page.evaluate(() => ({
    board: [...document.querySelectorAll(".cell")].map((cell) => (cell.querySelector(".mark--x") ? "x" : cell.querySelector(".mark--o") ? "o" : "")),
    tape: document.querySelector("#tape").innerText.replace(/\n+/g, " | ").slice(0, 240),
    status: document.querySelector("#status").textContent,
    marks: [...document.querySelectorAll(".cell")].filter((cell) => cell.classList.contains("is-filled")).length,
  }));

await host.waitForTimeout(600);
const started = await host.evaluate(() => document.querySelector("#onlineStatus").textContent);
const hostMine = await host.evaluate(() => document.body.dataset.seat || null);

// The host is X, so the host moves first.
await host.evaluate(() => document.querySelectorAll(".cell")[4].click());
await host.waitForTimeout(700);
await guest.waitForTimeout(500);
const afterFirst = { host: await readBoard(host), guest: await readBoard(guest) };

// The host tries to move again, out of turn: refused, board unchanged.
await host.evaluate(() => document.querySelectorAll(".cell")[0].click());
await host.waitForTimeout(600);
const afterWrong = { host: await readBoard(host), guest: await readBoard(guest) };
const refused = await host.evaluate(() => document.querySelector("#onlineStatus").textContent);

// The guest answers, so the shared paper grows.
await guest.evaluate(() => document.querySelectorAll(".cell")[0].click());
await guest.waitForTimeout(900);
await host.waitForTimeout(600);
const beforeTape = { host: await readBoard(host), guest: await readBoard(guest) };

// A power turn on both sides: the guest's next move rolls with the shared seed.
const guestSeat = await guest.evaluate(() => document.querySelector("#onlineStatus").textContent);
const hostStatus = await host.evaluate(() => document.querySelector("#onlineStatus").textContent);

console.log(
  JSON.stringify(
    {
      code,
      linkText,
      started,
      hostMine,
      afterFirst,
      afterWrong,
      refused,
      beforeTape,
      guestSeat,
      hostStatus,
      errors,
    },
    null,
    2
  )
);
await host.screenshot({ path: ".100x/shots/online-host.png" });
await guest.screenshot({ path: ".100x/shots/online-guest.png" });
await browser.close();
