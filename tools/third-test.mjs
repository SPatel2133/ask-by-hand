// The third and last test, by the rules in THIRD_TEST.md: is the right video among the first three the page shows?
// node tools/third-test.mjs [--misses]
import { MODEL } from "../src/model.js";
import { loadSearch as loadOld } from "./first-search.mjs";
import { heard, loadSearch, read, videos } from "./load.mjs";

const items = read("third_labels.json").items.filter((x) => x.video), said = heard(`third-${MODEL}`);
const signed = (x) => said[x.id]?.heard ?? "", typed = (x) => x.question; // a clip that never worked is a miss
const place = (search, text, x) => 1 + search(text).results.filter((r) => !r.video.gone).findIndex((r) => r.video.id === x.video);
const hits = (search, text) => items.map((x) => { const at = place(search, text(x), x); return at > 0 && at <= 3; });
const count = (list) => list.filter(Boolean).length;

// How often a difference this large appears by luck. Only questions that one got right and the other didn't say anything.
export function luck(a, b) {
  const up = a.filter((x, i) => x && !b[i]).length, all = up + b.filter((x, i) => x && !a[i]).length;
  let sum = 0;
  for (let k = Math.max(up, all - up); k <= all; k++) {
    let ways = 1;
    for (let i = 1; i <= k; i++) ways = (ways * (all - k + i)) / i;
    sum += ways / 2 ** all;
  }
  return Math.min(1, 2 * sum);
}
const say = (p) => (p < 0.0001 ? "p under 0.0001" : `p = ${p.toFixed(4)}`);

const search = loadSearch(), old = loadOld(), titles = loadSearch(videos.map((v) => ({ ...v, sentences: [v.title], asks: [] })));
const n = items.length, now = hits(search, signed), list = hits(titles, signed), before = hits(old, signed), keys = hits(search, typed);
const share = (100 * count(now)) / n, p = luck(now, list);
console.log(`signed: ${count(now)} of ${n} = ${share.toFixed(1)}%`);
console.log(`signed, titles only: ${count(list)} of ${n}, ${say(p)}`);
console.log(`signed, old search: ${count(before)} of ${n}, ${say(luck(now, before))}`);
console.log(`typed: ${count(keys)} of ${n}`);
console.log(`typed, old search: ${count(hits(old, typed))} of ${n}`);
for (const [name, is] of [["Google", (x) => x.source === "GooAQ"], ["forums", (x) => x.source !== "GooAQ"]]) {
  const part = items.map(is);
  console.log(`  ${name}: signed ${count(now.filter((_, i) => part[i]))} of ${count(part)}, typed ${count(keys.filter((_, i) => part[i]))} of ${count(part)}`);
}
console.log(n < 60 ? "TOO SMALL to count" : share >= 77 && p < 0.05 ? "PASSED: at least 77%, and better than titles by more than luck" : "FAILED");
// The check with two other signers. It can only make the claim smaller.
const others = ["default-male", "v2-subject-1"].map((avatar) => {
  const read = heard(`third-${avatar}-${MODEL}`);
  return Object.keys(read).length ? [avatar, count(hits(search, (x) => read[x.id]?.heard ?? "")), count(hits(titles, (x) => read[x.id]?.heard ?? ""))] : null;
}).filter(Boolean);
for (const [avatar, right, plain] of others) console.log(`signed by ${avatar}: ${right} of ${n}, titles only ${plain}`);
if (others.length === 2) console.log(`all three signers: ${count(now) + others.reduce((sum, [, right]) => sum + right, 0)} of ${3 * n}`);
if (others.length === 2) console.log(others.every(([, right]) => right >= 47) ? "HOLDS UP with both other signers" : "DOES NOT HOLD UP with both other signers");
if (process.argv.includes("--misses")) {
  items.forEach((x, i) => {
    if (!now[i]) console.log(`\n${x.id}, right video at ${place(search, signed(x), x)}\n  asked: ${x.question}\n  read:  ${signed(x)}`);
  });
}
