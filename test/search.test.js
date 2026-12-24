import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { heard, loadSearch, questions, read, videos } from "../tools/load.mjs";
import { createMeaning } from "../src/meaning.js";
import { plain } from "../src/plain.js";
import { createSearch, passages, words } from "../src/search.js";

const search = loadSearch();

test("every playable video is always in the results, whatever was read", () => {
  const all = videos.filter((v) => v.audience !== "interpreters").length;
  for (const text of ["I got my first kiss.", "refund", "W-2 W-2 W-2", "¿Dónde está mi reembolso?", "🤟 tax", "x".repeat(5000) + " refund"]) {
    const { results } = search(text);
    assert.equal(results.length, all, text.slice(0, 30));
    assert.equal(new Set(results.map((r) => r.video.id)).size, all);
    for (let i = 1; i < all; i++) assert.ok(results[i - 1].score >= results[i].score, "closest first");
    assert.ok(results.every((r) => Number.isFinite(r.score)));
  }
});

test("nothing to go on gives no order at all", () => {
  for (const text of ["", "   ", "?!", "the and of", "🤟"]) assert.deepEqual(search(text).results, []);
});

test("the same words give the same order, in capitals or with odd spaces", () => {
  const order = (t) => search(t).results.map((r) => r.video.id).join();
  assert.equal(order("Where is my refund?"), order("  WHERE   is my REFUND "));
});

test("asking a video's own title brings it to the front", () => {
  const wrong = videos.filter((v) => v.audience !== "interpreters" && !search(v.title).results.slice(0, 3).some((r) => r.video.id === v.id)).map((v) => v.title);
  assert.deepEqual(wrong, []);
});

test("times stay inside the video and only move forward", () => {
  for (const v of videos) {
    const at = passages(v).map((p) => p.at);
    assert.ok(at.every((t, i) => t >= 0 && t < v.seconds && (!i || t >= at[i - 1])), v.id);
  }
});

test("form names survive as one word", () => assert.deepEqual(words("My W-2 and 1040-X"), ["w-2", "1040-x"]));

test("loading only the parts a question needs gives exactly the same order and scores", () => {
  const part = (name) => { const b = readFileSync(new URL(`../data/words/${name}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const pieces = readFileSync(new URL("../data/words/pieces.txt", import.meta.url), "utf8").split("\n");
  const said = [...questions, ...read("fresh_labels.json").items].map((x) => x.question).filter((_, i) => i % 6 === 0)
    .concat(Object.values(heard("fresh-iris.5.gaze")).map((x) => x.heard), "zebra xylophone 🤟 née Zoë", "W-2");
  let fetched = 0;
  for (const text of said) {
    const meaning = createMeaning(pieces); // a new visitor every time
    meaning.add(part("own"));
    const need = meaning.missing(words(plain(text)));
    fetched += need.length;
    need.map(part).forEach(meaning.add);
    assert.deepEqual(createSearch(videos, meaning)(text).results.map((r) => [r.video.id, r.score]), search(text).results.map((r) => [r.video.id, r.score]), text);
  }
  assert.ok(fetched > 0 && fetched / said.length < 4, `${(fetched / said.length).toFixed(1)} extra parts for each question`);
});

test("a damaged part is refused instead of quietly changing the order", () => {
  assert.throws(() => createMeaning(["a", "b"]).add(new ArrayBuffer(10)));
  const meaning = createMeaning(["refund"]);
  assert.throws(() => meaning.vector("refund"), /before its part/);
});

test("a word of more than 100 letters is skipped, as the original model does, so it can't freeze the page", () => {
  const meaning = createMeaning(["a", "##a"]);
  assert.equal(meaning.pieces("a".repeat(100)).length, 100);
  assert.deepEqual(meaning.pieces("a".repeat(101)), []);
  assert.deepEqual(meaning.pieces(`a ${"a".repeat(5000)} a`), [0, 0]);
});
