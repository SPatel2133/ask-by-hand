// Live signing with a pretend camera and a pretend Sign-Speak, in the real page. Nothing leaves this computer.
// The rule behind all of it: when the panel is closed, no camera is on, no session is open, and the wall stays put.
import assert from "node:assert/strict";
import { test } from "node:test";
import { hasChrome, withPage } from "../tools/browser.mjs";

// Runs inside the page, before its own code.
const pretend = () => {
  const world = window.world = { tracks: [], calls: [], prompts: [], sessions: 0, hangUps: 0, slowCall: false };
  const stream = () => {
    const canvas = document.createElement("canvas");
    canvas.getContext("2d");
    const s = canvas.captureStream(5);
    world.tracks.push(...s.getTracks());
    return s;
  };
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: () => new Promise((done) => world.prompts.push(() => done(stream()))) } });
  world.allow = () => world.prompts.splice(0).forEach((f) => f());
  world.live = () => ({ cameras: world.tracks.filter((t) => t.readyState === "live").length, calls: world.calls.filter((c) => !c.closed).length });
  window.RTCPeerConnection = class {
    constructor() { this.closed = false; this.connectionState = "new"; world.calls.push(this); }
    createDataChannel() { return this.channel = { readyState: "open", sent: [], send(x) { this.sent.push(JSON.parse(x)); } }; }
    addTransceiver() {} addTrack() {} getTransceivers() { return []; }
    async createOffer() { return {}; } async setLocalDescription() { this.localDescription = { sdp: "v=0" }; } async setRemoteDescription() {}
    close() { this.closed = true; }
  };
  world.event = (e) => world.calls.filter((c) => !c.closed).at(-1)?.channel.onmessage({ data: typeof e === "string" ? e : JSON.stringify(e) });
  const later = window.setTimeout;
  window.setTimeout = (f, ms, ...rest) => later(f, world.hurry && ms >= 10000 ? ms / 40 : ms, ...rest);
  const real = window.fetch;
  window.fetch = async (url, options = {}) => {
    const u = String(url), json = (body, status = 200, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers });
    if (u.endsWith("api/session")) { if (options.method !== "POST") return json({ open: true }); world.sessions++; options.signal?.throwIfAborted(); return json({ secret: "once", iceServers: [] }); }
    if (u.includes("api.sign-speak.com")) {
      if (options.method === "DELETE") { world.hangUps++; return json(null, 204); }
      if (options.method === "PATCH") return json(null, 204);
      if (world.slowCall) await new Promise((r) => setTimeout(r, 400));
      options.signal?.throwIfAborted();
      return new Response("v=0", { status: 201, headers: { Location: "/v1/realtime/calls/one" } });
    }
    if (world.slowWords && u.includes("data/words/")) await new Promise((r) => setTimeout(r, world.slowWords));
    return real(url, options);
  };
};

const live = (name, use, size) => test(name, { skip: hasChrome ? false : "Chrome was not found" }, () => withPage(async (p) => {
  const press = (id) => p.run(`document.getElementById("${id}").click()`);
  const rest = (ms) => new Promise((r) => setTimeout(r, ms));
  const status = () => p.run("return document.getElementById('status').textContent");
  const world = () => p.run("return { ...world.live(), sessions: world.sessions, panel: !document.getElementById('panel').hidden, read: document.getElementById('read').hidden ? null : document.getElementById('text').textContent, topics: !document.getElementById('topics').hidden }");
  const start = async () => { await press("open"); await p.wait("!document.getElementById('start').hidden && !document.getElementById('panel').hidden"); await press("start"); await p.wait("world.prompts.length"); };
  const ready = async () => { await start(); await p.run("world.allow()"); await p.wait("world.calls.length && world.calls.at(-1).channel.onmessage"); await rest(150); await p.run("world.event({ type: 'session.admitted' })"); };
  await p.wait("document.querySelectorAll('.tile').length > 0");
  await use({ p, press, rest, status, world, start, ready });
}, { ...size, before: async (p) => {
  await p.send("Network.setBlockedURLs", { urls: ["*i.ytimg.com*", "*youtube*"] });
  await p.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${pretend})()` });
} }));

const off = { cameras: 0, calls: 0 };
const isOff = ({ cameras, calls }) => assert.deepEqual({ cameras, calls }, off);

live("Close while the browser still asks for the camera: the camera never stays on", async ({ p, press, rest, world, start }) => {
  await start();
  await press("close");
  await p.run("world.allow()");
  await rest(600);
  isOff(await world());
  assert.equal((await world()).sessions, 0);
});

live("pressing twice, or two different buttons, leaves nothing running after Close", async ({ p, press, rest, world, start }) => {
  for (const second of ["start", "example", "open"]) {
    await start();
    await press(second);
    await p.run("world.allow()");
    await rest(700);
    assert.ok((await world()).calls <= 1, `${second}: more than one session at a time`);
    await press("close");
    await rest(200);
    isOff(await world());
  }
});

live("Close while the call is being set up hangs it up", async ({ p, press, rest, world, start }) => {
  await p.run("world.slowCall = true");
  await start();
  await p.run("world.allow()");
  await rest(150);
  await press("close");
  await rest(700);
  isOff(await world());
});

live("an answer that is still being looked up doesn't end the next question", async ({ p, press, rest, status, world, ready }) => {
  await p.run("world.slowWords = 900");
  await ready();
  await p.run("world.event({ type: 'slr.transcript.done', text: 'zebra xylophone quandary' })");
  await press("close");
  await ready();
  await rest(1300);
  assert.equal(await status(), "Ready. Sign your question.");
  assert.deepEqual({ ...(await world()), sessions: 0 }, { cameras: 1, calls: 1, sessions: 0, panel: true, read: null, topics: true });
});

live("odd messages from the other side are ignored or explained, never thrown", async ({ p, rest, world, status, ready }) => {
  await ready();
  for (const e of ["not json", "null", "[]", "{}", { type: "slr.transcript.delta" }, { type: "session.waiting" }]) await p.run(`world.event(${JSON.stringify(e)})`);
  await p.run("world.event({ type: 'error', fatal: true })");
  await rest(100);
  assert.match(await status(), /try again/i);
  isOff(await world());
  await ready();
  await p.run("world.event({ type: 'slr.transcript.done', text: 5 })");
  await rest(600);
  isOff(await world());
});

live("the camera doesn't wait for ever: each step has a time limit and says what happened", async ({ p, press, rest, world, status, start, ready }) => {
  await p.run("world.hurry = true"); // makes the long time limits 40 times shorter
  await start();
  await p.run("world.allow()");
  await p.wait("/try again/i.test(document.getElementById('status').textContent)", 6000);
  isOff(await world());
  await ready();
  await p.wait("/try again/i.test(document.getElementById('status').textContent)", 6000);
  isOff(await world());
  await ready();
  await p.run("world.event({ type: 'sign_activity_detection.activity', state: 'signing' })");
  await press("done");
  assert.equal(await p.run("return world.calls.at(-1).channel.sent.some((x) => x.type === 'slr.stop')"), true);
  await p.wait("/try again/i.test(document.getElementById('status').textContent)", 6000);
  isOff(await world());
  assert.ok((await status()).length > 10);
});
