// Drives the page in a real, headless Chrome, with nothing to install. Used by page.mjs, speed.mjs and attack.mjs.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const CHROME = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));

export const hasChrome = Boolean(CHROME);

const until = (stream, pattern) => new Promise((done, fail) => {
  let all = "";
  stream.on("data", (d) => { all += d; const m = pattern.exec(all); if (m) done(m); });
  setTimeout(() => fail(new Error(`Nothing matched ${pattern} in: ${all.slice(-300)}`)), 20_000).unref();
});

// Opens the public version of the page (live signing off) and hands over a few verbs to use it with.
export async function withPage(use, { width = 1280, height = 860, before } = {}) {
  if (!CHROME) throw new Error("Chrome was not found. Set CHROME to its path.");
  const home = mkdtempSync(join(tmpdir(), "ask-by-hand-"));
  const server = spawn(process.execPath, ["server.js"], { cwd: root, env: { ...process.env, PORT: "0", SIGNING_OPEN: "0" } });
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${home}`, "--no-first-run", "--mute-audio", `--window-size=${width},${height}`, "about:blank"]);
  let socket;
  try {
    const [[, url], [, debug]] = await Promise.all([until(server.stdout, /(http:\/\/localhost:\d+)/), until(chrome.stderr, /ws:\/\/([\d.]+:\d+)\//)]);
    const target = (await (await fetch(`http://${debug}/json`)).json()).find((t) => t.type === "page");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
    let last = 0;
    const waiting = new Map(), listeners = new Map(), errors = [];
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.fail(new Error(m.error.message)) : w.done(m.result); }
      else {
        if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        listeners.get(m.method)?.(m.params);
      }
    };
    const send = (method, params = {}) => new Promise((done, fail) => { waiting.set(++last, { done, fail }); socket.send(JSON.stringify({ id: last, method, params })); });
    const run = async (code) => {
      const r = await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const wait = async (test, limit = 20_000) => {
      const end = Date.now() + limit;
      while (!(await run(`return Boolean(${test})`))) {
        if (Date.now() > end) throw new Error(`Still waiting after ${limit / 1000} s for: ${test}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    await Promise.all(["Page.enable", "Runtime.enable", "Network.enable"].map((m) => send(m)));
    const page = {
      send, run, wait, errors,
      on: (method, f) => listeners.set(method, f),
      // The example replays a recording. This swaps in another recorded reading, and changes nothing in the page itself.
      recording: async (read, times = { signing: 100, reading: 200, done: 300 }) => {
        page.on("Fetch.requestPaused", ({ requestId }) => send("Fetch.fulfillRequest", {
          requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
          body: Buffer.from(JSON.stringify({ read, ...times })).toString("base64"),
        }));
        await send("Fetch.enable", { patterns: [{ urlPattern: "*media/example.json*" }] });
      },
      picture: async () => Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"),
    };
    // The window can't be narrower than 500 pixels, so the size of the page itself is set.
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await before?.(page);
    await send("Page.navigate", { url });
    return await use(page);
  } finally {
    socket?.close();
    server.kill();
    const closed = new Promise((r) => chrome.on("exit", r));
    chrome.kill();
    await closed;
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
