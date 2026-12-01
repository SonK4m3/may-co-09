// A twenty line static server: no dependency, no build step, so the folder
// runs anywhere Node 24 runs. `PORT=4310 node serve.mjs` picks a port.
//
// The file sending lives in server/static.mjs, so this server and the room
// server in server.mjs answer static files the same way.
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStatic } from "./server/static.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const serveStatic = createStatic(ROOT);

const server = createServer(async (req, res) => {
  const served = await serveStatic(req, res);
  if (!served) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  }
});

const wanted = Number(process.env.PORT || 4173);
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    server.listen(wanted + 1 > 4199 ? wanted - 20 : wanted + 1);
    return;
  }
  throw error;
});
server.on("listening", () => {
  const { port } = server.address();
  console.log(`MÁY CỜ 09 on http://127.0.0.1:${port}`);
});
server.listen(wanted, "127.0.0.1");
