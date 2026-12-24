import { listen } from "./src/listen.js";
import { createMeaning } from "./src/meaning.js";
import { plain } from "./src/plain.js";
import { createSearch, words } from "./src/search.js";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const camera = $("camera"), you = $("you");

/* ---------- the wall ---------- */

const TOPICS = {
  refund: ["Your refund", "M12 3v12m0 0 5-5m-5 5-5-5M4 20h16"],
  file: ["Filing and free help", "M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3"],
  pay: ["Paying what you owe", "M3 6h18v12H3zM3 10h18M7 15h4"],
  letter: ["Scams, letters and audits", "M3 6h18v12H3zM3 7l9 7 9-7"],
  family: ["Family, home and school", "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6"],
  income: ["Income and jobs", "M4 8h16v11H4zM9 8V5h6v3M4 13h16"],
  business: ["Business and charity", "M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5"],
};
const icon = (path) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.append(Object.assign(document.createElementNS("http://www.w3.org/2000/svg", "path")));
  svg.firstChild.setAttribute("d", path);
  return svg;
};
const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const still = matchMedia("(prefers-reduced-motion: reduce)");

// Resting on a tile flips through frames of the video, so you can see who signs before you open it.
function preview(tile, img, id) {
  let timer = null;
  const first = img.src;
  const stop = () => { clearInterval(timer); timer = null; img.src = first; };
  const start = () => { let n = 0; if (!timer && !still.matches) timer = setInterval(() => { img.src = `https://i.ytimg.com/vi/${id}/hq${(n++ % 3) + 1}.jpg`; }, 700); };
  tile.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") start(); });
  tile.addEventListener("pointerleave", stop);
}

function tile(video) {
  const img = make("img", { src: `https://i.ytimg.com/vi/${video.id}/${video.picture ?? "hqdefault"}.jpg`, alt: "", loading: "lazy", width: 480, height: 270 });
  const label = [img, make("b", { textContent: video.title })];
  if (video.dated) label.push(make("small", { className: "old", textContent: `About ${video.dated}` }));
  label.push(make("small", { textContent: video.outside ? `${time(video.seconds)}, opens YouTube` : time(video.seconds) }));
  const button = video.outside
    ? make("a", { className: "tile", href: `https://www.youtube.com/watch?v=${video.id}`, target: "_blank", rel: "noopener" }, ...label)
    : make("button", { type: "button", className: "tile", onclick: () => play(video) }, ...label);
  button.dataset.id = video.id;
  preview(button, img, video.id);
  return button;
}

const every = fetch("data/videos.json").then((r) => r.json());
const videos = every.then((all) => all.filter((v) => v.topic && !v.gone));

async function byTopic() {
  const list = await videos;
  $("topics").replaceChildren(...Object.entries(TOPICS).map(([key, [name, path]]) => make("a", { href: `#${key}` }, icon(path), name)));
  $("wall").replaceChildren(...Object.entries(TOPICS).map(([key, [name, path]]) => {
    const mine = list.filter((v) => v.topic === key).sort((a, b) => a.place - b.place);
    return make("section", { className: "group", id: key }, make("h2", {}, icon(path), name), make("div", { className: "tiles" }, ...mine.map(tile)));
  }));
  $("topics").hidden = false;
  $("read").hidden = true;
}

function byDistance(results) {
  $("wall").replaceChildren(make("section", { className: "group" }, make("h2", { textContent: "Closest first" }), make("div", { className: "tiles" }, ...results.map((r) => tile(r.video)))));
  $("topics").hidden = true;
}

/* ---------- watching ---------- */

function play(video) {
  const frame = make("iframe", {
    src: `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`,
    title: `IRS video in ASL: ${video.title}`, allow: "autoplay; encrypted-media; fullscreen; picture-in-picture",
    referrerPolicy: "strict-origin-when-cross-origin", allowFullscreen: true,
  });
  $("screen").replaceChildren(frame);
  $("player-title").textContent = video.title;
  $("player-note").hidden = !video.dated;
  $("player-note").textContent = video.dated ? `This video is about ${video.dated}. The rules may have changed. Check IRS.gov.` : "";
  $("player").showModal();
  $("shut").focus(); // or the video would take the keyboard, and Escape wouldn't close it
}
$("player").addEventListener("close", () => $("screen").replaceChildren());
$("shut").onclick = () => $("player").close();
$("player").onclick = (e) => { if (e.target === $("player")) $("player").close(); };

/* ---------- signing ---------- */

// About 0.7 MB. Fetched once the wall stands, so that it is usually there before anyone has finished signing.
const part = (name) => fetch(`data/words/${name}.bin`).then((r) => { if (!r.ok) throw new Error("word table"); return r.arrayBuffer(); });
let searching = null;
const search = () => searching ??= Promise.all([every, fetch("data/words/pieces.txt").then((r) => r.text()), part("own")]).then(([all, pieces, own]) => {
  const meaning = createMeaning(pieces.split("\n"));
  meaning.add(own);
  // Videos that are gone still take part in the ranking and are dropped after it, so the order is the one that was tested.
  const find = createSearch(all, meaning);
  return async (text) => {
    for (const buffer of await Promise.all(meaning.missing(words(plain(text))).map(part))) meaning.add(buffer);
    return find(text).results.filter((r) => !r.video.gone);
  };
}).catch((e) => { searching = null; throw e; });

const say = (text) => { $("status").textContent = text; };
const PROBLEMS = {
  "too-many": "You have signed many questions this hour. Please try again later.",
  "not-open": "Live signing opens here once Sign-Speak approves this page. Until then, you can watch an example.",
  "no-credit": "Live signing has run out for today.",
  waiting_timeout: "The line was too long. Please try again.",
  camera: "This page can’t use your camera. Allow it in your browser, then try again.",
};

// On a public copy, live signing is off until Sign-Speak has approved the page.
const live = fetch("api/session").then((r) => r.json()).then((r) => r.open === true).catch(() => false);
let isLive = false;
live.then((yes) => { isLive = yes; });

function show(state) {
  you.dataset.state = state;
  you.hidden = state === "asking";
  $("consent").hidden = $("start").hidden = state !== "asking" || !isLive;
  $("example").hidden = state !== "asking";
  $("done").hidden = state !== "signing";
}
let session = null; // { end() }
function stop() { session?.end(); session = null; }
function problem(reason) {
  stop();
  show("asking");
  say(PROBLEMS[reason] ?? "Something went wrong while reading your signing. Please try again.");
}

async function open() {
  stop();
  await live;
  search().catch(() => {});
  $("panel").hidden = false;
  show("asking");
  say(isLive ? "Sign your tax question. The closest videos move to the front." : PROBLEMS["not-open"]);
  $("panel").scrollIntoView({ block: "start" });
}
function close() { stop(); $("panel").hidden = true; }

async function ask(stream, { onReady, end }) {
  const abort = new AbortController();
  const mine = session = { end() { abort.abort(); end(); } };
  const current = () => session === mine;
  show("connecting");
  say("Connecting…");
  try {
    const call = await listen(stream, {
      waiting: (n) => { if (current()) say(n ? `Waiting for a free place. You are number ${n}.` : "Waiting for a free place…"); },
      ready: () => { if (current()) { show("ready"); say("Ready. Sign your question."); onReady?.(); } },
      signing: () => { if (current()) { show("signing"); say("Signing seen. Lower your hands when you are done."); } },
      reading: () => { if (current() && you.dataset.state === "signing") { show("reading"); say("Reading…"); } },
      heard: ({ text }) => { if (current()) { stop(); arrange(text); } },
      failed: (reason) => { if (current()) problem(reason); },
    }, { signal: abort.signal });
    $("done").onclick = () => { show("reading"); say("Reading…"); call.done(); };
  } catch (error) {
    if (current()) problem(error.message);
  }
}

async function arrange(text) {
  if (!text) return problem("empty");
  say("Finding the closest videos…");
  let results;
  try { results = await (await search())(text); } catch { return problem("search"); }
  $("text").textContent = text;
  $("read").hidden = false;
  close();
  if (results.length) byDistance(results); else byTopic().then(() => { $("read").hidden = false; });
  $("read").scrollIntoView({ block: "start" });
}

async function withCamera() {
  stop();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: 30, facingMode: "user" }, audio: false });
  } catch {
    return problem("camera");
  }
  camera.removeAttribute("src");
  camera.srcObject = stream;
  camera.className = "mirror";
  $("who").textContent = "You";
  await camera.play().catch(() => {});
  ask(stream, { end: () => stream.getTracks().forEach((t) => t.stop()) });
}

// The example goes through the same live path as a camera. Only the signer is different, and the label says so.
// Where live signing is off, it replays what happened in a real run.
async function withExample() {
  stop();
  camera.srcObject = null;
  camera.className = "";
  camera.src = "media/ask-scam.mp4";
  $("who").textContent = isLive ? "Computer signer, not a person" : "Recording. Computer signer, not a person";
  await new Promise((done, fail) => { camera.oncanplay = done; camera.onerror = fail; camera.load(); }).catch(() => {});
  if (!isLive) {
    const run = await fetch("media/example.json").then((r) => r.json());
    const steps = [];
    session = { end() { steps.forEach(clearTimeout); camera.pause(); } };
    show("ready");
    say("Recording of a real run.");
    camera.play();
    steps.push(setTimeout(() => { show("signing"); $("done").hidden = true; say("Signing seen."); }, run.signing));
    steps.push(setTimeout(() => { show("reading"); say("Reading…"); }, run.reading));
    steps.push(setTimeout(() => { stop(); arrange(run.read); }, run.done));
    return;
  }
  const canvas = make("canvas", { width: camera.videoWidth || 720, height: camera.videoHeight || 512 });
  const pen = canvas.getContext("2d");
  const draw = () => pen.drawImage(camera, 0, 0);
  draw();
  const timer = setInterval(draw, 33);
  const stream = canvas.captureStream(30);
  ask(stream, { onReady: () => camera.play(), end: () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); } });
}

$("open").onclick = $("again").onclick = open;
$("close").onclick = close;
$("start").onclick = withCamera;
$("example").onclick = withExample;
$("back").onclick = byTopic;
document.querySelectorAll("[data-play]").forEach((b) => { b.onclick = async () => play((await videos).find((v) => v.id === b.dataset.play)); });
addEventListener("pagehide", stop);
byTopic().then(() => { if (!navigator.connection?.saveData) search().catch(() => {}); });
