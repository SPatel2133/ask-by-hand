import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSearch, videos } from "../tools/load.mjs";
import { passages, words } from "../src/search.js";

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
