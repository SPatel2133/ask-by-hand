// The local server, asked for things nobody should ask for.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("no request can stop the server or read a file the page doesn't use", async () => {
  const server = spawn(process.execPath, ["server.js"], { cwd: root, env: { ...process.env, PORT: "0", SIGNING_OPEN: "0", SIGN_SPEAK_API_KEY: "test-key-not-real" } });
  let ended = false;
  server.on("exit", () => { ended = true; });
  try {
    const port = await new Promise((done) => server.stdout.on("data", (d) => done(Number(/:(\d+)/.exec(d)[1]))));
    // A raw line, because fetch would tidy these up before sending them.
    const ask = (path, headers = "") => new Promise((done) => {
      let all = "";
      const s = connect(port, "127.0.0.1", () => s.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n${headers}\r\n`));
      s.on("data", (d) => { all += d; }).on("close", () => done(all)).on("error", () => done(all));
      s.setTimeout(3000, () => s.destroy());
    });
    const odd = ["/%", "//", "///", "/%00", "/%ff%fe", "/..%2f..%2fetc%2fpasswd", "/../package.json", "/src/../tools/sign-speak.mjs", "/.git/config", "/.env", "/api/session/", "/data/words/..%2f..%2fserver.js",
      "/data/irs_faq_labels.json", "/server.js", "http://", "*", "/?%", `/${"a".repeat(9000)}`, "/%5c..%5cserver.js"];
    for (const path of odd) {
      const reply = await ask(path);
      assert.ok(!ended, `${path.slice(0, 60)} stopped the server`);
      assert.ok(!/test-key-not-real|import \{|\[core\]|root:/.test(reply), `${path.slice(0, 60)} read a private file`);
    }
    assert.match(await ask("/media/ask-scam.mp4", "Range: bytes=999999999-\r\n"), /^HTTP\/1\.1 416/);
    assert.match(await ask("/"), /^HTTP\/1\.1 200[\s\S]*Ask by Hand/);
    assert.match(await ask("/src/search.js"), /^HTTP\/1\.1 200/);
    const plain = await (await fetch(`http://127.0.0.1:${port}/data/videos.json`, { headers: { "Accept-Encoding": "identity" } })).text();
    const packed = await fetch(`http://127.0.0.1:${port}/data/videos.json`, { headers: { "Accept-Encoding": "gzip" } });
    assert.equal(packed.headers.get("content-encoding"), "gzip");
    assert.equal(await packed.text(), plain);
  } finally { server.kill(); }
});
