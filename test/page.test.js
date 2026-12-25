// These use the real page in Chrome. Without Chrome they are skipped, and say so.
import assert from "node:assert/strict";
import { test } from "node:test";
import { hasChrome, withPage } from "../tools/browser.mjs";

const page = (name, reading, use, size) => test(name, { skip: hasChrome ? false : "Chrome was not found" }, () =>
  withPage(async (p) => {
    await p.wait("document.querySelectorAll('.tile').length > 0");
    await use(p);
    assert.deepEqual(p.errors, []);
  }, { ...size, before: async (p) => { await p.send("Network.setBlockedURLs", { urls: ["*i.ytimg.com*", "*youtube*"] }); await p.recording(reading); } }));

const watchExample = async (p) => {
  await p.run("document.getElementById('open').click()");
  await p.wait("!document.getElementById('example').hidden");
  await p.run("document.getElementById('example').click()");
  await p.wait("!document.getElementById('read').hidden && document.getElementById('panel').hidden");
};

page("a very long word in a reading doesn't make a phone scroll sideways", "TAXABLEPROCEEDSTHESEAREDEATHRULESDISTRIBUTIONSINSURANCELIFERECEIVETORIGHTS", async (p) => {
  await watchExample(p);
  assert.equal(await p.run("return innerWidth"), 390);
  assert.equal(await p.run("return document.documentElement.scrollWidth <= innerWidth"), true);
}, { width: 390, height: 800 });

const focused = (p) => p.run("const e = document.activeElement; return e === document.body ? 'nothing' : e.id || e.className || e.tagName");

page("the keyboard and a screen reader follow the wall when it moves", "I want to pay my taxes in cash", async (p) => {
  await watchExample(p);
  assert.equal(await focused(p), "read-title");
  assert.match(await p.run("return document.getElementById('news').textContent"), /cash.*Pay with cash/s);
  assert.equal(await p.run("return document.getElementById('news').getAttribute('aria-live')"), "polite");
  await p.run("document.getElementById('back').click()");
  await p.wait("!document.getElementById('topics').hidden");
  assert.equal(await focused(p), "wall");
  await p.run("document.getElementById('open').click()");
  await p.wait("!document.getElementById('example').hidden");
  assert.equal(await focused(p), "status");
  await p.run("document.getElementById('close').click()");
  assert.equal(await focused(p), "open");
});

for (const [zoom, width, height] of [["200%", 640, 430], ["400%", 320, 256], ["a small phone", 320, 568]]) {
  page(`at ${zoom}, a signer sees themselves and the status at the same time`, "refund", async (p) => {
    await p.recording("refund", { signing: 50, reading: 5000, done: 6000 });
    await p.run("document.getElementById('open').click()");
    await p.wait("!document.getElementById('example').hidden");
    await p.run("document.getElementById('example').click()");
    await p.wait("document.getElementById('you').dataset.state === 'signing'");
    await new Promise((r) => setTimeout(r, 700));
    const seen = await p.run(`const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }; return { you: box("you"), status: box("status"), high: innerHeight, wide: document.documentElement.scrollWidth <= innerWidth }`);
    for (const id of ["you", "status"]) assert.ok(seen[id][0] >= -2 && seen[id][1] <= seen.high + 2, `${id} is at ${seen[id]} of ${seen.high}`);
    assert.ok(seen.you[1] - seen.you[0] >= 100, "the picture is too small to see your own hands");
    assert.equal(seen.wide, true);
  }, { width, height });
}

page("the browser's Back button returns to the topics", "refund", async (p) => {
  await watchExample(p);
  await p.run("history.back()");
  await p.wait("!document.getElementById('topics').hidden && document.getElementById('read').hidden", 3000);
  assert.equal(await p.run("return document.querySelectorAll('.group').length"), 7);
});

page("each signing state looks different without colour, and every text and edge is easy to see", "refund", async (p) => {
  const look = await p.run(`const you = document.getElementById("you"); you.hidden = false; document.getElementById("panel").hidden = false;
    const styles = ["ready", "signing", "reading"].map((s) => { you.dataset.state = s; const c = getComputedStyle(you); return c.borderTopStyle + c.borderTopWidth; });
    const rgb = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number);
    const field = (e) => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/, 0\\)|transparent/.test(c)) return rgb(c); } };
    const texts = [...document.querySelectorAll("h1, h2, p, b, small, a, button, .time, .count")].filter((e) => e.offsetParent && e.textContent.trim());
    return { styles, texts: texts.map((e) => [e.textContent.trim().slice(0, 30), rgb(getComputedStyle(e).color), field(e)]) }`);
  assert.equal(new Set(look.styles).size, 3, look.styles.join(", "));
  const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  assert.ok(look.texts.length > 80);
  for (const [text, ink, ground] of look.texts) assert.ok(contrast(ink, ground) >= 7, `"${text}" has ${contrast(ink, ground).toFixed(1)}`);
});

page("nothing covers the hands of whoever is signing", "refund", async (p) => {
  await p.recording("refund", { signing: 50, reading: 5000, done: 6000 });
  await p.run("document.getElementById('open').click()");
  await p.wait("!document.getElementById('example').hidden");
  await p.run("document.getElementById('example').click()");
  await p.wait("document.getElementById('you').dataset.state === 'signing'");
  const above = await p.run(`const r = document.getElementById("camera").getBoundingClientRect(); const seen = new Set();
    for (let x = .05; x < 1; x += .1) for (let y = .05; y < 1; y += .1) seen.add(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)?.id); return [...seen]`);
  assert.deepEqual(above, ["camera"]);
}, { width: 390, height: 844 });

test("when the list of videos doesn't load, the page says so and links to the IRS", { skip: hasChrome ? false : "Chrome was not found" }, () =>
  withPage(async (p) => {
    await p.wait("document.getElementById('wall')?.textContent.trim()", 5000);
    assert.equal(await p.run("return document.querySelector('#wall a')?.href"), "https://www.irs.gov/newsroom/videos-american-sign-language-asl");
  }, { before: (p) => p.send("Network.setBlockedURLs", { urls: ["*videos.json*", "*i.ytimg.com*"] }) }));

page("what was read is fully on the screen after the wall moves", "Someone called me on my videophone and said they were from the IRS", async (p) => {
  await watchExample(p);
  await new Promise((r) => setTimeout(r, 1200));
  const top = await p.run("return document.getElementById('read-title').getBoundingClientRect().top");
  assert.ok(top >= 4, `the first line starts at ${top}`);
}, { width: 1280, height: 600 });

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1024, 768], [1280, 600], [1440, 900], [1920, 1080]]) {
  page(`the first screen holds together at ${width}x${height}`, "refund", async (p) => {
    const s = await p.run(`const box = (e) => { const r = e.getBoundingClientRect(); return { name: (e.textContent || e.id).trim().slice(0, 24), l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const faces = [...document.querySelectorAll(".seat")].map((e) => ({ panel: box(e), face: box(e.querySelector(".face")), words: box(e.querySelector("b")) }));
      return { intro: [...document.querySelectorAll("#intro > *")].map(box), faces, wide: document.documentElement.scrollWidth }`);
    assert.equal(s.wide, width);
    assert.ok(await p.run("return document.querySelector('header').offsetHeight") <= 72, "the bar at the top wraps");
    assert.equal(s.faces.length, 7);
    const apart = (a, b) => a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1;
    const boxes = [...s.intro, ...s.faces.map((f) => f.panel)];
    for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(apart(a, b), `${a.name} overlaps ${b.name}`);
    for (const { panel, face, words } of s.faces) {
      assert.ok(face.l >= panel.l && face.r <= panel.r && words.r <= panel.r, `${words.name} sticks out`);
      assert.ok(apart(face, words), `${words.name} covers the picture`);
      assert.ok(Math.min(panel.b, face.b) - face.t >= (face.b - face.t) * 0.6, `${words.name}: too little of the person is in the picture`);
    }
  }, { width, height });
}

page("a typed question brings the same people forward as a signed one", "I can't pay all my taxes. What can I do?", async (p) => {
  const front = () => p.run("return [...document.querySelectorAll('#near .tile')].map((t) => t.dataset.id)");
  await watchExample(p);
  const signed = await front();
  assert.match(await p.run("return document.getElementById('read').textContent"), /This is what I read.*order below is wrong/s);
  await p.run("document.getElementById('back').click()");
  await p.wait("!document.getElementById('topics').hidden && !document.getElementById('intro').hidden");
  await p.run("document.getElementById('ask').value = 'I can\\'t pay all my taxes. What can I do?'; document.getElementById('type').requestSubmit()");
  await p.wait("!document.getElementById('read').hidden");
  assert.deepEqual(await front(), signed);
  assert.equal(signed.length, 6);
  assert.equal(await p.run("return document.querySelectorAll('.tile').length"), 70);
  assert.equal(await p.run("return document.getElementById('doubt').hidden"), true);
});

page("an empty or meaningless typed question changes nothing", "refund", async (p) => {
  for (const text of ["", "   ", "?!", "the and of"]) {
    await p.run(`document.getElementById("ask").value = ${JSON.stringify(text)}; document.getElementById("type").requestSubmit()`);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await p.run("return document.querySelectorAll('.group').length === 7 && !document.getElementById('intro').hidden && !document.getElementById('ask').hidden"), true, text);
  }
});

page("titles of the closest videos all start at the same edge, long or short", "refund", async (p) => {
  await p.run("document.getElementById('ask').value = 'Someone from the IRS called me on my videophone. Is it a scam?'; document.getElementById('type').requestSubmit()");
  await p.wait("!document.getElementById('read').hidden");
  const lefts = await p.run("return [...document.querySelectorAll('#near .tile')].map((t) => { const r = document.createRange(); r.selectNodeContents(t.querySelector('b')); return Math.round(r.getBoundingClientRect().left - t.getBoundingClientRect().left); })");
  assert.equal(lefts.length, 6);
  assert.equal(new Set(lefts).size, 1, `titles start at different places: ${lefts}`);
}, { width: 1920, height: 950 });

for (const width of [390, 768]) page(`the closest videos leave no holes at ${width}`, "refund", async (p) => {
  await p.run("document.getElementById('ask').value = 'I can\\'t pay all my taxes. What can I do?'; document.getElementById('type').requestSubmit()");
  await p.wait("!document.getElementById('read').hidden");
  const rows = await p.run("const rows = {}; for (const t of document.querySelectorAll('#near .tile')) (rows[Math.round(t.getBoundingClientRect().bottom)] ??= []).push(Math.round(t.getBoundingClientRect().top)); return Object.values(rows)");
  assert.equal(rows.flat().length, 6);
  for (const tops of rows) assert.equal(new Set(tops).size, 1, `heights differ in one row: ${tops}`);
}, { width, height: 844 });
