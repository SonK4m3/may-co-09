import { chromium } from "file:///C:/Users/THINKPAD%20X1/.100x/node_modules/playwright/index.mjs";
const BASE = process.env.ONLINE_BASE || "http://127.0.0.1:4311";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const errors = [];
const host = await context.newPage();
host.on("pageerror", (e) => errors.push("host: " + e.message));
await host.goto(BASE + "/", { waitUntil: "networkidle" });
await host.waitForTimeout(400);
await host.evaluate(() => document.querySelector("#onlineBtn").click());
await host.waitForTimeout(400);
await host.evaluate(() => document.querySelector("#onlineCreate").click());
await host.waitForFunction(() => document.querySelectorAll("#onlineCode span")[0]?.textContent?.length === 1, null, { timeout: 12000 });
const ticket = await host.evaluate(() => ({
  code: [...document.querySelectorAll("#onlineCode span")].map((s) => s.textContent).join(""),
  ticketHidden: document.querySelector("#ticket").hidden,
  qrVisible: !document.querySelector("#qrCanvas").hidden,
  qrPixels: (() => {
    const canvas = document.querySelector("#qrCanvas");
    const ctx = canvas.getContext("2d");
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) dark += 1;
    return { w: canvas.width, h: canvas.height, dark };
  })(),
}));
const link = await host.evaluate(() => document.querySelector("#onlineInvite").textContent);
const guest = await context.newPage();
guest.on("pageerror", (e) => errors.push("guest: " + e.message));
await guest.goto(link, { waitUntil: "networkidle" });
await guest.waitForTimeout(1200);
const read = (page) => page.evaluate(() => ({
  status: document.querySelector("#onlineStatus").textContent,
  seats: document.querySelector("#onlineSeats").hidden ? null : document.querySelector("#onlineSeats").textContent,
  events: document.querySelector("#paperEvents").hidden ? null : document.querySelector("#paperEvents").innerText.replace(/\n+/g, " | "),
  code: [...document.querySelectorAll("#onlineCode span")].map((s) => s.textContent).join(""),
  marks: [...document.querySelectorAll(".cell")].filter((c) => c.classList.contains("is-filled")).length,
  board: [...document.querySelectorAll(".cell")].map((c) => (c.querySelector(".mark--x") ? "x" : c.querySelector(".mark--o") ? "o" : "")),
}));
await guest.waitForTimeout(600);
const joined = { host: await read(host), guest: await read(guest) };
await host.evaluate(() => document.querySelectorAll(".cell")[4].click());
await host.waitForTimeout(900);
await guest.waitForTimeout(400);
const afterMove = { host: await read(host), guest: await read(guest) };
await guest.reload({ waitUntil: "networkidle" });
await guest.waitForTimeout(2200);
const afterReload = { host: await read(host), guest: await read(guest) };
await host.screenshot({ path: ".100x/shots/v4-host.png" });
await guest.screenshot({ path: ".100x/shots/v4-guest.png" });
await host.evaluate(() => document.querySelector("#onlineStatus").textContent);
console.log(JSON.stringify({ ticket, link, afterReload, errors }, null, 2));
// --- play the match out, then CHƠI TIẾP and THOÁT -------------------------
const readReceipt = (page) => page.evaluate(() => ({
  overlay: !document.querySelector("#resultOverlay").hidden,
  buttons: document.querySelector("#onlineActions") && !document.querySelector("#onlineActions").hidden,
  again: document.querySelector("#onlineAgain") ? document.querySelector("#onlineAgain").textContent : null,
  leave: document.querySelector("#onlineLeave") ? document.querySelector("#onlineLeave").textContent : null,
}));
async function cellFor(page) {
  return page.evaluate(() => {
    const cells = [...document.querySelectorAll(".cell")];
    const free = cells.findIndex((c) => !c.classList.contains("is-filled"));
    return free >= 0 ? free : null;
  });
}
for (let step = 0; step < 24; step += 1) {
  const state = await host.evaluate(() => {
    const overlay = !document.querySelector("#resultOverlay").hidden;
    const turnText = document.querySelector("#status").textContent;
    return { overlay, turnText };
  });
  if (state.overlay) break;
  const mineX = (await host.evaluate(() => document.querySelector("#status").textContent)).includes("LƯỢT X");
  const page = mineX ? host : guest;
  const free = await cellFor(page);
  if (free === null) break;
  await page.evaluate((index) => document.querySelectorAll(".cell")[index].click(), free);
  await host.waitForTimeout(1900);
}
await host.waitForTimeout(1500);
const receipt = { host: await readReceipt(host), guest: await readReceipt(guest) };
let voteFlow = null;
if (receipt.host.buttons) {
  await host.evaluate(() => document.querySelector("#onlineAgain").click());
  await host.waitForTimeout(900);
  voteFlow = { afterOne: await readReceipt(host) };
  await guest.evaluate(() => document.querySelector("#onlineAgain").click());
  await host.waitForTimeout(1200);
  voteFlow.afterBoth = {
    host: await readReceipt(host),
    guest: await readReceipt(guest),
    hostMarks: await host.evaluate(() => document.querySelectorAll(".cell.is-filled").length),
    hostStatus: await host.evaluate(() => document.querySelector("#status").textContent),
  };
  await host.evaluate(() => document.querySelector("#onlineLeave").click());
  await guest.waitForTimeout(2200);
  voteFlow.afterLeave = {
    hostMode: await host.evaluate(() => document.querySelector("#status").textContent),
    guestStatus: await guest.evaluate(() => document.querySelector("#onlineStatus").textContent),
    guestSeats: await guest.evaluate(() => document.querySelector("#onlineSeats").textContent),
    guestEvents: await guest.evaluate(() => (document.querySelector("#paperEvents").hidden ? null : document.querySelector("#paperEvents").innerText.replace(/\n+/g, " | "))),
  };
}
console.log(JSON.stringify({ receipt, voteFlow, errors }, null, 2));
await browser.close();
