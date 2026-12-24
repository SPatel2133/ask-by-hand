import { listen } from "./src/listen.js";
import { createMeaning } from "./src/meaning.js";
import { createSearch } from "./src/search.js";

const $ = (id) => document.getElementById(id);
const camera = $("camera"), you = $("you");

// Loading starts at once, so it is usually done before anyone has finished reading the first screen.
const videos = fetch("data/videos.json").then((r) => r.json());
const search = Promise.all([
  videos,
  fetch("data/words.txt").then((r) => r.text()),
  fetch("data/words.bin").then((r) => r.arrayBuffer()),
]).then(([list, pieces, table]) => createSearch(list, createMeaning(pieces.split("\n"), table)));
search.catch(() => {}); // reported when it is needed

const say = (text) => { $("status").textContent = text; };
const state = (name) => { you.dataset.state = name; $("done").hidden = name !== "signing"; };
const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const PROBLEMS = {
  "too-many": "You have asked many questions in the last hour. Please try again later, or see all videos.",
  "not-open": "Live signing is not open to the public yet. You can watch an example or see all videos.",
  "no-credit": "Live signing has run out for today. You can still see all videos.",
  waiting_timeout: "The line was too long. Please try again.",
  camera: "The page can’t use your camera. Allow it in your browser, then try again.",
};
const problem = (reason) => {
  stop();
  state("");
  $("consent").hidden = false;
  say(PROBLEMS[reason] ?? "Something went wrong with reading your signing. Please try again, or see all videos.");
};

/* ---------- listening ---------- */

let session = null; // { end() }
function stop() { session?.end(); session = null; }

async function ask(stream, { onReady, end }) {
  const abort = new AbortController();
  const mine = session = { end() { abort.abort(); end(); } };
  const still = () => session === mine;
  $("consent").hidden = true;
  $("understood").hidden = $("choices").hidden = $("person").hidden = true;
  state("");
  say("Connecting…");
  try {
    const call = await listen(stream, {
      waiting: (n) => { if (still()) say(n ? `Waiting for a free place. You are number ${n}.` : "Waiting for a free place…"); },
      ready: () => { if (still()) { state("ready"); say("Ready. Sign your question."); onReady?.(); } },
      signing: () => { if (still()) { state("signing"); say("I see you signing…"); } },
      reading: () => { if (still() && you.dataset.state === "signing") { state("reading"); say("Reading…"); } },
      heard: ({ text }) => { if (still()) { stop(); state(""); offer(text); } },
      failed: (reason) => { if (still()) problem(reason); },
    }, { signal: abort.signal });
    $("done").onclick = () => { state("reading"); say("Reading…"); call.done(); };
  } catch (error) {
    if (still()) problem(error.message);
  }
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
  $("you-name").textContent = "You";
  await camera.play().catch(() => {});
  ask(stream, { end: () => stream.getTracks().forEach((t) => t.stop()) });
}

// The example goes through the same live path as a camera. Only the signer is different, and the label says so.
async function withExample() {
  stop();
  camera.srcObject = null;
  camera.className = "";
  camera.src = "media/ask-refund.mp4";
  $("you-name").textContent = "Example: AI signer, not a person";
  $("consent").hidden = true;
  await new Promise((done, fail) => { camera.oncanplay = done; camera.onerror = fail; camera.load(); }).catch(() => {});
  const canvas = Object.assign(document.createElement("canvas"), { width: camera.videoWidth || 720, height: camera.videoHeight || 512 });
  const pen = canvas.getContext("2d");
  const timer = setInterval(() => pen.drawImage(camera, 0, 0), 33);
  pen.drawImage(camera, 0, 0);
  const stream = canvas.captureStream(30);
  ask(stream, { onReady: () => camera.play(), end: () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); } });
}

/* ---------- choosing ---------- */

const thumb = (v) => `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;

function card(video, at) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: "card" });
  button.setAttribute("aria-pressed", "false");
  const img = Object.assign(document.createElement("img"), { src: thumb(video), alt: "", loading: "lazy" });
  const title = Object.assign(document.createElement("span"), { textContent: video.title });
  const length = Object.assign(document.createElement("small"), { textContent: `${time(video.seconds)} long` });
  button.append(img, title);
  if (video.dated) button.append(Object.assign(document.createElement("small"), { className: "old", textContent: `About ${video.dated}. Rules may have changed.` }));
  button.append(length);
  button.onclick = () => play(video, at);
  button.dataset.id = video.id;
  const item = document.createElement("li");
  item.append(button);
  return item;
}

async function offer(text) {
  if (!text) { $("consent").hidden = false; return say("I didn’t catch that. Please sign it again."); }
  $("text").textContent = text;
  $("understood").hidden = false;
  let find;
  try { find = await search; } catch { return problem("search"); }
  const { results } = find(text);
  if (!results.length) return nothing("I found no tax question in that. Please sign it again.");
  $("cards").replaceChildren(...results.slice(0, 3).map((r) => card(r.video, r.at)));
  $("choices").hidden = false;
  say("These three may help. You choose.");
}

function nothing(text) {
  $("choices").hidden = true;
  $("person").hidden = false;
  say(text);
}

function play(video) {
  const frame = document.createElement("iframe");
  frame.src = `https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&cc_load_policy=1&rel=0`;
  frame.title = `IRS video in ASL: ${video.title}`;
  frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  $("screen").replaceChildren(frame);
  $("them").className = "playing";
  document.querySelectorAll(".card").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.id === video.id)));
  say(`Now playing: ${video.title}`);
  $("them").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ---------- everything else ---------- */

async function library() {
  const list = (await videos).filter((v) => v.audience !== "interpreters");
  const typed = $("filter").value.trim();
  const shown = typed ? (await search)(typed).results.slice(0, 9).map((r) => r.video) : list;
  $("library").replaceChildren(...shown.map((v) => card(v)));
}

$("start").onclick = withCamera;
$("example").onclick = withExample;
$("again").onclick = () => (camera.srcObject || camera.className === "mirror" ? withCamera() : withExample());
$("none").onclick = () => nothing("Sorry. A person can help you.");
$("browse").onclick = () => { $("all").hidden = !$("all").hidden; if (!$("all").hidden) { library(); $("all").scrollIntoView({ behavior: "smooth" }); } };
$("filter").oninput = library;
document.querySelectorAll("[data-play]").forEach((b) => { b.onclick = async () => play((await videos).find((v) => v.id === b.dataset.play)); });
addEventListener("pagehide", stop);
