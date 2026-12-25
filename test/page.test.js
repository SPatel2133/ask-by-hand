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

page("each signing state looks different without colour, and lines are easy to see", "refund", async (p) => {
  const look = await p.run(`const you = document.getElementById("you"); you.hidden = false; document.getElementById("panel").hidden = false;
    const styles = ["ready", "signing", "reading"].map((s) => { you.dataset.state = s; const c = getComputedStyle(you); return c.borderTopStyle + c.borderTopWidth; });
    const rgb = (v) => { const e = document.createElement("i"); e.style.color = "var(" + v + ")"; document.body.append(e); const m = getComputedStyle(e).color.match(/\\d+/g).map(Number); e.remove(); return m; };
    return { styles, line: rgb("--line"), night: rgb("--night"), deep: rgb("--deep") }`);
  assert.equal(new Set(look.styles).size, 3, look.styles.join(", "));
  const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const back of ["night", "deep"]) assert.ok(contrast(look.line, look[back]) >= 3, `${contrast(look.line, look[back]).toFixed(2)} on ${back}`);
});

test("when the list of videos doesn't load, the page says so and links to the IRS", { skip: hasChrome ? false : "Chrome was not found" }, () =>
  withPage(async (p) => {
    await p.wait("document.getElementById('wall').textContent.trim()", 5000);
    assert.equal(await p.run("return document.querySelector('#wall a')?.href"), "https://www.irs.gov/newsroom/videos-american-sign-language-asl");
  }, { before: (p) => p.send("Network.setBlockedURLs", { urls: ["*videos.json*", "*i.ytimg.com*"] }) }));

page("what was read is fully on the screen after the wall moves", "Someone called me on my videophone and said they were from the IRS", async (p) => {
  await watchExample(p);
  await new Promise((r) => setTimeout(r, 1200));
  const top = await p.run("return document.getElementById('read-title').getBoundingClientRect().top");
  assert.ok(top >= 4, `the first line starts at ${top}`);
}, { width: 1280, height: 600 });
