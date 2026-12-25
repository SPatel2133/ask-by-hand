// Serves the page and opens sessions. Run: npm start, then open http://localhost:4173
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import session from "./api/session.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const saved = join(homedir(), ".config/sign-speak/env");
if (!process.env.SIGN_SPEAK_API_KEY && existsSync(saved)) {
  process.env.SIGN_SPEAK_API_KEY = readFileSync(saved, "utf8").match(/^SIGN_SPEAK_API_KEY=(\S+)/m)?.[1];
}

// This server only answers this computer, so signing is on by default here. SIGNING_OPEN=0 shows the public version.
process.env.SIGNING_OPEN ??= "1";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".bin": "application/octet-stream", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
// Only what the page needs. Nothing else in the folder can be read from outside.
const PUBLIC = /^(index\.html|style\.css|app\.js|src\/[\w-]+\.js|data\/(videos\.json|words\/[\w-]+\.(bin|txt))|media\/[\w-]+\.(mp4|png|svg|json|woff2))$/;

const server = createServer(async (req, res) => {
  let file;
  try {
    const path = req.url.split("?")[0];
    if (path === "/api/session") return await session(req, res);
    file = posix.normalize(path === "/" ? "index.html" : decodeURIComponent(path.slice(1)));
  } catch {
    return res.headersSent ? res.end() : res.writeHead(400).end("Bad request");
  }
  if (!PUBLIC.test(file)) return res.writeHead(404).end("Not found");
  try {
    let body = await readFile(join(root, file));
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    if (range) {
      const from = Number(range[1]), to = Math.min(Number(range[2] || body.length - 1), body.length - 1);
      if (from > to) return res.writeHead(416, { "Content-Range": `bytes */${body.length}` }).end();
      return res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${from}-${to}/${body.length}`, "Content-Length": to - from + 1, "Accept-Ranges": "bytes" }).end(body.subarray(from, to + 1));
    }
    const small = /^text|json|svg/.test(type) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "") ? { "Content-Encoding": "gzip", Vary: "Accept-Encoding" } : {};
    if (small.Vary) body = gzipSync(body);
    res.writeHead(200, { ...small, "Content-Type": type, "Content-Length": body.length, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, "127.0.0.1", () => console.log(`http://localhost:${server.address().port}`));
