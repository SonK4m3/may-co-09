// A twenty line static server: no dependency, no build step, so the folder
// runs anywhere Node 24 runs. `PORT=4310 node serve.mjs` picks a port.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

async function send(res, file) {
  const body = await readFile(file);
  res.writeHead(200, {
    "content-type": TYPES[extname(file)] || "application/octet-stream",
    "cache-control": "no-store",
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  const url = decodeURIComponent((req.url || "/").split("?")[0]);
  const target = join(ROOT, normalize(url === "/" ? "/index.html" : url));
  if (!target.startsWith(ROOT)) {
    res.writeHead(403).end("forbidden");
    return;
  }
  try {
    const info = await stat(target);
    if (info.isDirectory()) return send(res, join(target, "index.html"));
    return send(res, target);
  } catch {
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
