import { listen } from "./src/listen.js";
import { createMeaning } from "./src/meaning.js";
import { plain } from "./src/plain.js";
import { createSearch, words } from "./src/search.js";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const camera = $("camera"), you = $("you");

/* ---------- the wall ---------- */

// Seven topics, held by seven different people. The one in the middle also shows what asking looks like.
const TOPICS = {
  refund: ["Your refund", "LstwbSg2eaY", "When it comes, where it is now, and how not to lose it."],
  file: ["Filing and free help", "bVfRAUYKusg", "How to file, how to fix a mistake, and who helps for free."],
  pay: ["Paying what you owe", "AI-8QWh5WfM", "Every way to pay, and what to do when you can’t."],
  letter: ["Scams, letters and audits", "v2DyeW1-5Dg", "How to tell a real letter from a trick, and how to answer it."],
  family: ["Family, home and school", "TxgNzyfxCzI", "Marriage, children, college, a house, a gift."],
  income: ["Income and jobs", "yU501EkNmTo", "What is taxed, what isn’t, and what changes with a new job."],
  business: ["Business and charity", "_6pU04V9n0M", "Starting, running and closing one, and having employees."],
};
const FRONT = 6; // how many step forward after a question
const draw = (path, box = "0 0 24 24") => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", box);
  svg.setAttribute("aria-hidden", "true");
  svg.append(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  svg.firstChild.setAttribute("d", path);
  return svg;
};
const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const still = matchMedia("(prefers-reduced-motion: reduce)");

// The person, not the slide. The signer's face goes to the same place in every picture, and the captions that are part of
// the picture end up below the edge. All numbers are shares of the frame's height, which is 100 tall and 80 wide.
function face(video, soon) {
  const [x, y, h, end = 0.84] = video.face ?? [0.5, 0.3, 0.2]; // end: where captions begin
  const size = Math.min(1.6, Math.max(1.08 / end, 0.26 / h)) * 100, wide = (size * 16) / 9;
  const left = Math.min(0, Math.max(80 - wide, 40 - x * wide)), top = Math.min(-2.5, Math.max(100 - end * size, 32 - y * size));
  // YouTube's file is 4:3, with a black bar of an eighth above and below the picture.
  const img = make("img", { src: `https://i.ytimg.com/vi/${video.id}/${video.picture ?? "hqdefault"}.jpg`, alt: "", loading: soon ? "eager" : "lazy", width: 480, height: 360 });
  for (const [name, value] of Object.entries({ tall: (size * 4) / 3, wide, left, top: top - size / 6 })) img.style.setProperty(`--${name}`, value.toFixed(2));
  return make("span", { className: "face" }, img);
}

// The same picture again, out of focus, as the light in a panel.
const haze = (video) => make("span", { className: "haze" }, make("img", { src: `https://i.ytimg.com/vi/${video.id}/${video.picture ?? "hqdefault"}.jpg`, alt: "" }));

function tile(video, soon = false) {
  const picture = face(video, soon);
  picture.append(make("span", { className: "time" }, draw("M0 0 10 6 0 12z", "0 0 10 12"), time(video.seconds)));
  const label = [picture, make("b", { textContent: video.title })];
  if (video.dated) label.push(make("small", { textContent: `About ${video.dated}` }));
  if (video.outside) label.push(make("small", { textContent: "Opens YouTube" }));
  const button = video.outside
    ? make("a", { className: "tile", href: `https://www.youtube.com/watch?v=${video.id}`, target: "_blank", rel: "noopener" }, ...label)
    : make("button", { type: "button", className: "tile", onclick: () => play(video) }, ...label);
  button.dataset.id = video.id;
  return button;
}

const every = fetch("data/videos.json").then((r) => { if (!r.ok) throw new Error("videos"); return r.json(); });
const videos = every.then((all) => all.filter((v) => v.topic && !v.gone));

function group(id, title, about, list) {
  const head = make("div", {}, make("div", {}, make("p", { className: "label", textContent: `${list.length} videos` }), make("h2", { textContent: title })), make("p", { className: "lead", textContent: about }));
  return make("section", { className: "group", id }, head, make("div", { className: "tiles" }, ...list.map((v) => tile(v))));
}

async function byTopic() {
  const list = await videos;
  $("topics").replaceChildren(...Object.entries(TOPICS).map(([key, [name, who]]) => {
    const video = list.find((v) => v.id === who);
    const seat = make("a", { className: "seat", href: `#${key}` }, haze(video), make("b", { textContent: name }));
    if (key === "letter") seat.append(make("span", { className: "said", textContent: "“Someone called me on my videophone and said they are from the IRS. Is it a scam?”" }));
    seat.append(face(video, true));
    return seat;
  }));
  $("wall").replaceChildren(...Object.entries(TOPICS).map(([key, [name, , about]]) =>
    group(key, name, about, list.filter((v) => v.topic === key).sort((a, b) => a.place - b.place))));
  $("near").replaceChildren();
  $("near").hidden = $("read").hidden = true;
  $("topics").hidden = $("facts").hidden = $("why").hidden = false;
  $("intro").hidden = !$("panel").hidden;
}

function byDistance(results) {
  $("near").replaceChildren(...results.slice(0, FRONT).map((r) => { const t = tile(r.video, true); t.prepend(haze(r.video)); return t; }));
  $("wall").replaceChildren(group("rest", "Everyone else", "Closest first. Nobody is left out.", results.slice(FRONT).map((r) => r.video)));
  $("near").hidden = false;
  $("topics").hidden = $("intro").hidden = $("facts").hidden = $("why").hidden = true;
}

// People walk from where they were to where they stand now. Browsers that can't do that, and visitors who asked for
// less movement, get the new order at once.
async function walk(ids, change) {
  const mark = () => ids.forEach((id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); if (t) t.style.viewTransitionName = `person-${id}`; });
  if (!document.startViewTransition || still.matches || document.hidden) return change();
  mark();
  const move = document.startViewTransition(async () => { await change(); mark(); });
  move.finished.catch(() => {}).then(() => document.querySelectorAll(".tile").forEach((t) => { t.style.viewTransitionName = ""; }));
  move.ready.catch(() => {});
  await move.updateCallbackDone;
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

// Scrolls only when part of it is out of sight, so the people around your place stay where they are.
const bring = (e) => { const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: "start" }); };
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
  you.hidden = $("who").hidden = state === "asking";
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
  $("intro").hidden = $("read").hidden = true;
  show("asking");
  say(isLive ? "Sign your tax question. The closest videos move to the front." : PROBLEMS["not-open"]);
  bring($("panel"));
  $("status").focus({ preventScroll: true });
}
function close() {
  stop();
  if ($("panel").hidden) return;
  $("panel").hidden = true;
  // Back to what was in the middle before: the greeting, or the last question.
  const asked = !$("near").hidden;
  $("read").hidden = !asked;
  $("intro").hidden = asked;
  $(asked ? "again" : "open").focus({ preventScroll: true });
}

async function ask(a, stream, onReady) {
  const abort = new AbortController();
  a.atEnd(() => abort.abort());
  show("connecting");
  say("Connecting…");
  bring($("panel"));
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

async function arrange(said, typed = false) {
  const a = begin(); // ends the attempt before, so the camera is off from here on
  // A question fits in 80 words. Far more than that would only be a fault, and would take seconds to compare.
  const text = String(said ?? "").trim().split(/\s+/).slice(0, 80).join(" ");
  const nothing = () => { stop(); $("note").textContent = "I need a few more words to find a video."; };
  if (!text) return typed ? nothing() : problem("empty");
  if (!typed) { show("finding"); say("Finding the closest videos…"); }
  a.limit(60, () => { if (typed) { stop(); $("note").textContent = PROBLEMS.search; } else problem("search"); });
  let results;
  try { results = await (await search())(text); } catch {
    if (!a.on()) return;
    if (!typed) return problem("search");
    stop();
    $("note").textContent = PROBLEMS.search;
    return;
  }
  if (!a.on()) return;
  if (typed && !results.length) return nothing();
  await walk(results.slice(0, FRONT).map((r) => r.video.id), async () => {
    close();
    $("text").textContent = text;
    $("read-label").textContent = typed ? "You asked" : "This is what I read";
    $("doubt").hidden = typed;
    $("again").textContent = typed ? "Sign a question" : "Sign again";
    if (results.length) byDistance(results); else await byTopic();
    $("read").hidden = false;
    $("intro").hidden = true;
  });
  if (!history.state?.read) history.pushState({ read: true }, "");
  bring($("read"));
  $("read-title").focus({ preventScroll: true });
  $("news").textContent = `${typed ? "You asked" : "This is what I read"}: ${text}. The closest videos: ${results.slice(0, 3).map((r) => r.video.title).join("; ") || "none"}.`;
}

// The page's own button and the browser's Back button do the same thing.
async function toTopics() {
  await byTopic();
  $("wall").focus({ preventScroll: true });
  $("wall").scrollIntoView({ block: "nearest" });
  $("news").textContent = "All videos, by topic.";
}
addEventListener("popstate", () => { if (!$("near").hidden || !$("read").hidden) toTopics(); });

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
    bring($("panel"));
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
document.querySelectorAll("[data-sign]").forEach((b) => { b.onclick = open; });
// At the top the bar is part of the first screen. Further down it stands on its own.
new IntersectionObserver(([e]) => document.querySelector("header").classList.toggle("top", e.isIntersecting), { rootMargin: "-64px 0px 0px" }).observe($("middle"));
$("demo").onclick = async () => { await open(); withExample(); };
$("type").onsubmit = (e) => { e.preventDefault(); arrange($("ask").value, true); };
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
