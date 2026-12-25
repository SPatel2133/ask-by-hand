// Throws random, odd and hostile readings, and random clicks in any order, at the page in a real browser, and
// thousands more at the search and the session code. The same seed gives the same attack.
// node tools/attack.mjs SEED        exits 1 and prints the input of every failure
import { allowed, openSession } from "../api/session.js";
import { withPage } from "./browser.mjs";
import { loadSearch, questions, videos } from "./load.mjs";

const seed = Number(process.argv[2] ?? 1);
let state = (seed * 2654435761) >>> 0 || 1;
const random = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 2 ** 32; };
const pick = (list) => list[Math.floor(random() * list.length)];
const many = (n, f) => Array.from({ length: n }, f);

const HOSTILE = ["", " ", "\n\t", "<img src=x onerror=\"window.hacked=1\">", "</q><script>window.hacked=1</script>", "javascript:window.hacked=1", "__proto__", "constructor", "toString",
  "\u202egnol", "\u0000", "🤟🏽👨‍👩‍👧", "null", "undefined", "NaN", "W-2", "1040-X", "-".repeat(300), "a".repeat(20000), "refund ".repeat(3000), "ﷺ", "é́́́́", "''\"\"``${window.hacked=1}", "%00%2e%2e/", "¿Cuándo?", "退税", "ß İ ı"];
const vocabulary = videos.flatMap((v) => v.sentences.join(" ").split(" "));
const text = () => pick([
  () => pick(HOSTILE),
  () => many(1 + Math.floor(random() * 25), () => pick(vocabulary)).join(" "),
  () => many(Math.floor(random() * 40), () => String.fromCodePoint(pick([32 + Math.floor(random() * 95), 160 + Math.floor(random() * 3000), 0x1f600 + Math.floor(random() * 80)]))).join(""),
  () => { const q = pick(questions).question.split(" "); q.splice(Math.floor(random() * q.length), 1, pick(vocabulary)); return pick([q.join(" "), q.reverse().join(" "), q.join("").toUpperCase()]); },
])();

const failures = [];
const check = (ok, what, input) => { if (!ok) failures.push(`${what}: ${JSON.stringify(input).slice(0, 300)}`); };

/* The search: always every video, once, closest first, and the same again the second time. */
const search = loadSearch(), size = videos.filter((v) => v.audience !== "interpreters").length;
for (const input of [...HOSTILE, ...many(200, text)]) {
  try {
    const { results } = search(input);
    check(results.length === 0 || (results.length === size && new Set(results.map((r) => r.video.id)).size === size), "a video is missing or doubled", input);
    check(results.every((r, i) => Number.isFinite(r.score) && (!i || results[i - 1].score >= r.score)), "wrong order or score", input);
    // A score says how far a video stands above or below the average, so together they have to cancel out.
    check(Math.abs(results.reduce((sum, r) => sum + r.score, 0)) < 1e-3, "scores do not balance", input);
  } catch (error) { check(false, `the search threw ${error.message}`, input); }
}

/* The session code: whatever the API answers, the key stays inside and the page gets a clear reply. */
const env = { SIGNING_OPEN: "1", SIGN_SPEAK_API_KEY: `not-a-real-key-${seed}` };
const quiet = console.error;
console.error = () => {};
for (let i = 0; i < 1500; i++) {
  const status = pick([200, 200, 201, 400, 401, 402, 403, 429, 500, 503]);
  const body = pick(["", "{}", "null", "[]", "<html>", text(), JSON.stringify({ client_secret: { value: "once" } }), JSON.stringify({ client_secret: null }), JSON.stringify({ client_secret: {} }), JSON.stringify({ error: { message: env.SIGN_SPEAK_API_KEY } })]);
  try {
    const r = await openSession({ who: `v${i}`, allow: () => true, env, fetch: async () => new Response(body, { status }) });
    check(!JSON.stringify(r).includes(env.SIGN_SPEAK_API_KEY), "the key left the server", [status, body]);
    check(r.status === 200 ? typeof r.body.secret === "string" && Array.isArray(r.body.iceServers) : typeof r.body.reason === "string", "an unclear reply", [status, body, r]);
  } catch (error) { check(false, `openSession threw ${error.message}`, [status, body]); }
}
console.error = quiet;
const now = Date.now(), who = `same-visitor-${seed}`;
check(many(200, (_, i) => allowed(who, now + i)).filter(Boolean).length <= 12, "one visitor got more than 12 sessions in an hour", who);

/* The page: random readings, and buttons pressed in any order. Browsing has to survive all of it. */
const total = videos.filter((v) => v.topic && !v.gone).length;
let reading = "";
await withPage(async (page) => {
  await page.wait("document.querySelectorAll('.tile').length > 0");
  const look = () => page.run(`return { tiles: document.querySelectorAll(".tile").length, ids: new Set([...document.querySelectorAll(".tile")].map((t) => t.dataset.id)).size,
    hacked: Boolean(window.hacked), wide: document.documentElement.scrollWidth > innerWidth + 1, read: document.getElementById("read").hidden ? null : document.getElementById("text").textContent, sheet: !document.getElementById("panel").hidden }`);
  for (const input of [...many(4, () => pick(HOSTILE)), ...many(10, text)]) {
    reading = input;
    await page.run("document.getElementById('open').click()");
    await page.wait("!document.getElementById('example').hidden");
    await page.run("document.getElementById('example').click()");
    const done = await page.wait("!document.getElementById('read').hidden && document.getElementById('panel').hidden || /again/i.test(document.getElementById('status').textContent)").then(() => true, () => false);
    check(done, "the page got stuck", input);
    const s = await look();
    check(s.tiles === total && s.ids === total, `the wall has ${s.tiles} tiles`, input);
    check(!s.hacked, "text from a reading ran as code", input);
    check(!s.wide, "the page scrolls sideways", input);
  }
  const buttons = ["open", "close", "example", "again", "back", "done", "shut"];
  for (let round = 0; round < 6; round++) {
    reading = text();
    const presses = many(14, () => pick([...buttons, "tile", "wait"]));
    for (const b of presses) {
      if (b === "wait") await new Promise((r) => setTimeout(r, random() * 400));
      else await page.run(b === "tile" ? "document.querySelectorAll('button.tile')[0]?.click()" : `document.getElementById("${b}").click()`);
    }
    await page.run("document.getElementById('player').close(); document.getElementById('close').click()");
    await new Promise((r) => setTimeout(r, 700));
    const s = await look();
    check(s.tiles === total && s.ids === total, `the wall has ${s.tiles} tiles after these buttons`, presses);
    check(!s.sheet, "the panel came back after it was closed", presses);
  }
  check(!page.errors.length, "errors in the page", page.errors.slice(0, 3));
}, {
  width: 390, height: 800,
  before: async (page) => {
    await page.send("Network.setBlockedURLs", { urls: ["*i.ytimg.com*", "*youtube*"] }); // someone else's site is not part of the attack
    page.on("Fetch.requestPaused", ({ requestId }) => page.send("Fetch.fulfillRequest", {
      requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
      body: Buffer.from(JSON.stringify({ read: reading, signing: 20, reading: 40, done: 60 })).toString("base64"),
    }));
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "*media/example.json*" }] });
  },
});

console.log(`seed ${seed}: ${failures.length} failures`);
if (failures.length) { console.log([...new Set(failures)].slice(0, 20).join("\n")); process.exitCode = 1; }
