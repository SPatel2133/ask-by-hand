// Tries to pass the third test without doing its job, and looks at the result in stricter ways.
// node tools/cheat-third.mjs        Nothing is sent anywhere. It uses the saved readings.
import { MODEL } from "../src/model.js";
import { loadSearch as loadOld } from "./first-search.mjs";
import { heard, loadSearch, read, videos } from "./load.mjs";

const all = read("third_labels.json").items, items = all.filter((x) => x.video), said = heard(`third-${MODEL}`), n = items.length;
const search = loadSearch(), old = loadOld(), titles = loadSearch(videos.map((v) => ({ ...v, sentences: [v.title], asks: [] })));
const order = (f, text) => f(text).results.filter((r) => !r.video.gone).map((r) => r.video.id);
const places = (f, list = items, text = (x) => said[x.id].heard) => list.map((x) => 1 + order(f, text(x)).indexOf(x.video));
const top = (list, k = 3) => list.filter((p) => p > 0 && p <= k).length;
const now = places(search), before = places(old), plain = places(titles);

console.log("CHEATS: ways to score without understanding the question");
const often = Object.entries(items.reduce((sum, x) => ({ ...sum, [x.video]: (sum[x.video] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
console.log(`always the same three videos, picked after seeing the answers: ${often.slice(0, 3).reduce((sum, [, c]) => sum + c, 0)} of ${n}`);
const asked = (id) => videos.find((v) => v.id === id)?.asks.length;
console.log(`every video has about as many sample questions: ${Math.min(...items.map((x) => asked(x.video)))} to ${Math.max(...items.map((x) => asked(x.video)))}, so none is favoured`);
let wrong = 0;
for (let by = 5; by <= 30; by += 5) wrong += items.filter((x, i) => order(search, said[items[(i + by) % n].id].heard).slice(0, 3).includes(x.video)).length;
console.log(`each question answered with the reading of another one: ${(wrong / 6).toFixed(1)} of ${n} on average`);

// Sample questions were written without seeing a test. If some are nearly the same by chance, take those test questions out.
const SMALL = new Set("the a an is are do does did i my you your we to for of on in it can if when how what will be from at me".split(" "));
const key = (q) => new Set((q.toLowerCase().match(/[a-z0-9-]+/g) ?? []).filter((w) => !SMALL.has(w)).map((w) => w.replace(/s$/, "")));
const samples = videos.flatMap((v) => v.asks ?? []).map(key);
const like = (q) => { const a = key(q); return Math.max(...samples.map((b) => { let both = 0; for (const w of a) both += b.has(w); return both / (a.size + b.size - both || 1); })); };
const near = items.map((x) => like(x.question));
for (const limit of [0.99, 0.75, 0.5]) {
  const keep = near.map((s) => s < limit), left = keep.filter(Boolean).length;
  console.log(`without the ${n - left} questions that share ${limit === 0.99 ? "all" : `${limit * 100}% or more`} of their words with a sample question: ${top(now.filter((_, i) => keep[i]))} of ${left}`);
}

console.log("\nSTRICTER: the same readings, harder rules");
console.log(`right video first: ${top(now, 1)} of ${n} (titles only ${top(plain, 1)}, old search ${top(before, 1)})`);
const groups = Object.values(items.reduce((sum, x, i) => { (sum[x.video] ??= []).push(i); return sum; }, {}));
const share = (list) => groups.map((g) => g.filter((i) => list[i] > 0 && list[i] <= 3).length / g.length);
const mean = (list) => `${Math.round((100 * list.reduce((a, b) => a + b, 0)) / list.length)}%`;
const [a, b, c] = [share(now), share(before), share(plain)];
console.log(`each of the ${groups.length} videos counted once: ${mean(a)} (titles only ${mean(c)}, old search ${mean(b)})`);
const against = (x) => `better for ${a.filter((v, i) => v > x[i]).length} videos and worse for ${a.filter((v, i) => v < x[i]).length}`;
console.log(`  against titles only: ${against(c)}. Against the old search: ${against(b)}`);
const every = all.filter((x) => x.first === x.second && x.first !== "none").map((x) => ({ ...x, video: x.first }));
console.log(`typed, all ${every.length} questions with a video, without the limit of 6 for each: ${top(places(search, every, (x) => x.question))}`);

console.log("\nWORSE: what the change cost");
console.log(`signed questions that the old search got and this one doesn't: ${now.filter((p, i) => p > 3 && before[i] <= 3).length} (the other way round: ${now.filter((p, i) => p <= 3 && before[i] > 3).length})`);
const simple = (q) => q.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
console.log(`readings that are word for word what was signed: ${items.filter((x) => simple(x.question) === simple(said[x.id].heard)).length} of ${n}`);
