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

function tile(video, soon = false) {
  const img = make("img", { src: `https://i.ytimg.com/vi/${video.id}/${video.picture ?? "hqdefault"}.jpg`, alt: "", loading: soon ? "eager" : "lazy", width: 480, height: 270 });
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

const every = fetch("data/videos.json").then((r) => { if (!r.ok) throw new Error("videos"); return r.json(); });
const videos = every.then((all) => all.filter((v) => v.topic && !v.gone));

async function byTopic() {
  const list = await videos;
  $("topics").replaceChildren(...Object.entries(TOPICS).map(([key, [name, path]]) => make("a", { href: `#${key}` }, icon(path), name)));
  $("wall").replaceChildren(...Object.entries(TOPICS).map(([key, [name, path]]) => {
    const mine = list.filter((v) => v.topic === key).sort((a, b) => a.place - b.place);
    return make("section", { className: "group", id: key }, make("h2", {}, icon(path), name), make("div", { className: "tiles" }, ...mine.map((v) => tile(v))));
  }));
  $("topics").hidden = false;
  $("read").hidden = true;
}

function byDistance(results) {
  $("wall").replaceChildren(make("section", { className: "group" }, make("h2", { textContent: "Closest to what I read" }), make("div", { className: "tiles" }, ...results.map((r, i) => tile(r.video, i < 8)))));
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
const search = () => searching ??= Promise.all([every, fetch("data/words/pieces.txt").then((r) => { if (!r.ok) throw new Error("word table"); return r.text(); }), part("own")]).then(([all, pieces, own]) => {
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
  slow: "This is taking too long, so the camera is off. Please try again.",
  "nothing-seen": "I saw no signing, so the camera is off. Move back until your hands are in the picture, and try again.",
  empty: "I could not read that. Please try again.",
  search: "The videos could not be put in order. Check your connection and try again.",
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
  // The button that was just pressed may be gone now. Keep the keyboard in the panel.
  if (document.activeElement?.closest("[hidden]")) $("status").focus({ preventScroll: true });
}
// One attempt at a time may use the camera, a session or the wall. Whatever it opens is closed when it ends, and if
// something arrives after the end, such as a camera that was allowed too late, it is closed on arrival.
let attempt = null;
function begin() {
  stop();
  const mine = attempt = { endings: [], timer: 0 };
  const on = () => attempt === mine;
  return {
    on,
    atEnd: (f) => { if (on()) mine.endings.push(f); else f(); },
    limit: (seconds, then) => { clearTimeout(mine.timer); if (on()) mine.timer = setTimeout(() => { if (on()) then(); }, seconds * 1000); },
  };
}
function stop() {
  const old = attempt;
  attempt = null;
  if (!old) return;
  clearTimeout(old.timer);
  old.endings.forEach((f) => f());
}
function problem(reason) {
  stop();
  show("asking");
  say(PROBLEMS[reason] ?? "Something went wrong while reading your signing. Please try again.");
}

async function open() {
  const a = begin();
  await live;
  if (!a.on()) return;
  search().catch(() => {});
  $("panel").hidden = false;
  show("asking");
  say(isLive ? "Sign your tax question. The closest videos move to the front." : PROBLEMS["not-open"]);
  $("panel").scrollIntoView({ block: "start" });
  $("status").focus({ preventScroll: true });
}
function close() {
  stop();
  if ($("panel").hidden) return;
  $("panel").hidden = true;
  $("open").focus({ preventScroll: true });
}

async function ask(a, stream, onReady) {
  const abort = new AbortController();
  a.atEnd(() => abort.abort());
  show("connecting");
  say("Connecting…");
  $("panel").scrollIntoView({ block: "start" });
  a.limit(45, () => problem("slow"));
  let call = null;
  const finish = () => { show("reading"); say("Reading…"); a.limit(25, () => problem("slow")); };
  const done = () => { finish(); call?.done(); };
  try {
    call = await listen(stream, {
      waiting: (n) => { if (a.on()) { say(n ? `Waiting for a free place. You are number ${n}.` : "Waiting for a free place…"); a.limit(180, () => problem("waiting_timeout")); } },
      ready: () => { if (a.on()) { show("ready"); say("Ready. Sign your question."); a.limit(45, () => problem("nothing-seen")); onReady?.(); } },
      signing: () => { if (a.on()) { show("signing"); say("Signing seen. Lower your hands to finish."); a.limit(60, done); } },
      reading: () => { if (a.on() && you.dataset.state === "signing") finish(); },
      heard: ({ text }) => { if (a.on()) arrange(text); },
      failed: (reason) => { if (a.on()) problem(reason); },
    }, { signal: abort.signal });
    $("done").onclick = () => { if (a.on()) done(); };
  } catch (error) {
    if (a.on()) problem(error.message);
  }
}

async function arrange(said) {
  const a = begin(); // ends the attempt before, so the camera is off from here on
  // A question fits in 80 words. Far more than that would only be a fault, and would take seconds to compare.
  const text = String(said ?? "").trim().split(/\s+/).slice(0, 80).join(" ");
  if (!text) return problem("empty");
  show("finding");
  say("Finding the closest videos…");
  a.limit(60, () => problem("search"));
  let results;
  try { results = await (await search())(text); } catch { if (a.on()) problem("search"); return; }
  if (!a.on()) return;
  close();
  $("text").textContent = text;
  if (results.length) byDistance(results); else await byTopic();
  $("read").hidden = false;
  if (!history.state?.read) history.pushState({ read: true }, "");
  $("read").scrollIntoView({ block: "start" });
  $("read-title").focus({ preventScroll: true });
  $("news").textContent = `This is what I read: ${text}. The closest videos: ${results.slice(0, 3).map((r) => r.video.title).join("; ") || "none"}.`;
}

// The page's own button and the browser's Back button do the same thing.
async function toTopics() {
  await byTopic();
  $("wall").focus({ preventScroll: true });
  $("wall").scrollIntoView({ block: "nearest" });
  $("news").textContent = "All videos, by topic.";
}
addEventListener("popstate", () => { if (!$("read").hidden) toTopics(); });

async function withCamera() {
  const a = begin();
  say("Allow the camera in your browser.");
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: 30, facingMode: "user" }, audio: false });
  } catch {
    if (a.on()) problem("camera");
    return;
  }
  a.atEnd(() => { stream.getTracks().forEach((t) => t.stop()); if (camera.srcObject === stream) camera.srcObject = null; });
  if (!a.on()) return;
  camera.removeAttribute("src");
  camera.srcObject = stream;
  camera.className = "mirror";
  $("who").textContent = "You";
  camera.play().catch(() => {});
  ask(a, stream);
}

// The example goes through the same live path as a camera. Only the signer is different, and the label says so.
// Where live signing is off, it replays what happened in a real run.
async function withExample() {
  const a = begin();
  a.atEnd(() => camera.pause());
  camera.srcObject = null;
  camera.className = "";
  camera.src = "media/ask-scam.mp4";
  $("who").textContent = isLive ? "Computer signer, not a person" : "Recording. Computer signer, not a person";
  await new Promise((loaded) => { camera.oncanplay = camera.onerror = loaded; camera.load(); });
  if (!a.on()) return;
  if (!isLive) {
    const run = await fetch("media/example.json").then((r) => r.json()).catch(() => null);
    if (!a.on()) return;
    if (!run) return problem("search");
    const at = (ms, f) => { const t = setTimeout(f, ms); a.atEnd(() => clearTimeout(t)); };
    show("ready");
    say("Recording of a real run.");
    $("panel").scrollIntoView({ block: "start" });
    camera.play().catch(() => {});
    at(run.signing, () => { show("signing"); $("done").hidden = true; say("Signing seen."); });
    at(run.reading, () => { show("reading"); say("Reading…"); });
    at(run.done, () => arrange(run.read));
    return;
  }
  const canvas = make("canvas", { width: camera.videoWidth || 720, height: camera.videoHeight || 512 });
  const pen = canvas.getContext("2d");
  const draw = () => pen.drawImage(camera, 0, 0);
  draw();
  const timer = setInterval(draw, 33);
  const stream = canvas.captureStream(30);
  a.atEnd(() => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); });
  ask(a, stream, () => camera.play().catch(() => {}));
}

$("open").onclick = $("again").onclick = open;
$("close").onclick = close;
$("start").onclick = withCamera;
$("example").onclick = withExample;
$("back").onclick = () => (history.state?.read ? history.back() : toTopics());
document.querySelectorAll("[data-play]").forEach((b) => { b.onclick = async () => play((await videos).find((v) => v.id === b.dataset.play)); });
addEventListener("pagehide", stop);
byTopic().then(() => { if (!navigator.connection?.saveData) search().catch(() => {}); }, () => {
  $("wall").replaceChildren(make("p", {}, "The videos did not load. Reload the page, or see ",
    make("a", { href: "https://www.irs.gov/newsroom/videos-american-sign-language-asl", textContent: "the list on IRS.gov" }), "."));
});
