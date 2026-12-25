// The second test, all in one go: is the right video among the first three?
// node tools/second-test.mjs [--misses]
import { MODEL } from "../src/model.js";
import { heard, loadSearch, read, videos } from "./first-search.mjs";

const search = loadSearch();
const titles = loadSearch(videos.map((v) => ({ ...v, sentences: [v.title], asks: [] })));
const said = heard(`fresh-${MODEL}`);
const items = read("fresh_labels.json").items.filter((x) => x.video);
const place = (find, text, x) => 1 + find(text).results.findIndex((r) => r.video.id === x.video);
const hit = (n) => n > 0 && n <= 3;
const count = (find, text) => items.filter((x) => hit(place(find, text(x), x))).length;

console.log(`signed: ${count(search, (x) => said[x.id].heard)} of ${items.length}`);
console.log(`typed: ${count(search, (x) => x.question)} of ${items.length}`);
console.log(`signed, titles only: ${count(titles, (x) => said[x.id].heard)} of ${items.length}`);
if (process.argv.includes("--misses")) {
  for (const x of items) {
    const n = place(search, said[x.id].heard, x);
    if (!hit(n)) console.log(`\n${x.id}, right video at ${n}\n  asked: ${x.question}\n  read:  ${said[x.id].heard}`);
  }
}
