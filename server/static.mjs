// Static files for the app, in one place, used by both `serve.mjs` (offline
// only) and `server.mjs` (the app and the room socket). One route table, one
// set of headers, so the two servers cannot drift.

import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

export const TYPES = {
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

// Returns true when the request was answered. Only GET and HEAD are answered,
// and only under the root, so a caller can add its own routes around it.
export function createStatic(root) {
  const ROOT = resolve(root);

  return async function serveStatic(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    let url;
    try {
      url = decodeURIComponent((req.url || "/").split("?")[0]);
    } catch {
      res.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end("bad url");
      return true;
    }
    const target = join(ROOT, normalize(url === "/" ? "/index.html" : url));
    if (!target.startsWith(ROOT)) {
      res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }).end("forbidden");
      return true;
    }
    try {
      const info = await stat(target);
      if (info.isDirectory()) {
        await send(res, join(target, "index.html"));
        return true;
      }
      await send(res, target);
      return true;
    } catch {
      return false;
    }
  };
}
