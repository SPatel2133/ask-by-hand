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
  assert.equal(await p.run("return document.documentElement.scrollWidth <= innerWidth"), true);
}, { width: 390, height: 800 });
