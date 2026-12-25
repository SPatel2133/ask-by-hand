// Uses the page in a real browser the way a visitor does: open the panel, watch the example, look at the wall.
// node tools/page.mjs new-34 [PICTURE.png]     what was read from the signed clip of that question (second test, or third-12)
// node tools/page.mjs "any text" [PICTURE.png]  the same, as if that text had been read
import { writeFileSync } from "node:fs";
import { MODEL } from "../src/model.js";
import { withPage } from "./browser.mjs";
import { heard } from "./load.mjs";

const [input = "", picture] = process.argv.slice(2);
const text = heard(`fresh-${MODEL}`)[input]?.heard ?? heard(`third-${MODEL}`)[input]?.heard ?? input;

const seen = await withPage(async (page) => {
  await page.wait("document.querySelectorAll('.tile').length > 0");
  await page.run("document.getElementById('open').click()");
  await page.wait("!document.getElementById('example').hidden && !document.getElementById('panel').hidden");
  await page.run("document.getElementById('example').click()");
  await page.wait("!document.getElementById('read').hidden || /try again/i.test(document.getElementById('status').textContent)", 40_000);
  await page.wait("[...document.querySelectorAll('.tile img')].slice(0, 4).every((i) => i.complete)").catch(() => {});
  if (picture) writeFileSync(picture, await page.picture());
  const found = await page.run(`return {
    read: document.getElementById("read").hidden ? null : document.getElementById("text").textContent,
    status: document.getElementById("status").textContent,
    tiles: [...document.querySelectorAll(".tile")].map((t) => "[" + t.dataset.id + "] " + t.querySelector("b").textContent),
  }`);
  return { ...found, errors: page.errors };
}, { before: (page) => page.recording(text) });

if (seen.errors.length) { console.error(seen.errors.join("\n")); process.exitCode = 1; }
console.log(seen.read === null ? `The page said: ${seen.status}` : `This is what I read: ${seen.read}`);
console.log(`${seen.tiles.length} videos on the wall. First three:\n${seen.tiles.slice(0, 3).join("\n")}`);
