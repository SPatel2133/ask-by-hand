// Tries the word-table model on half of the labelled questions, with several ways of scoring.
// node tools/compare-table.mjs [dev|test]
import { readFileSync } from "node:fs";
import { createMeaning } from "../src/meaning.js";
import { passages, words } from "../src/search.js";

const half = process.argv[2] ?? "dev";
const at = (f) => new URL(`../data/${f}`, import.meta.url);
const read = (f) => JSON.parse(readFileSync(at(f)));
const bin = readFileSync(at("words.bin"));
const { vector } = createMeaning(readFileSync(at("words.txt"), "utf8").split("\n"), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
const videos = read("videos.json");
const items = ["irs_faq_labels.json", "irs_ita_labels.json"].flatMap((f) => read(f).items)
  .filter((x) => x.answer !== "unclear" && (x.n % 2 === 0) === (half === "dev"));
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

const docs = videos.map((v) => ({
  title: vector(v.title), parts: passages(v).map((p) => vector(p.text)),
  terms: [...new Set(words(`${v.title} ${v.sentences.join(" ")}`))], head: new Set(words(v.title)),
}));
const cache = new Map();
const wordVector = (w) => cache.get(w) ?? (cache.set(w, vector(w)), cache.get(w));
const df = new Map();
for (const d of docs) for (const w of d.terms) df.set(w, (df.get(w) ?? 0) + 1);
const rare = (w) => Math.log(1 + (docs.length - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));

const near = (a, b) => (a === b ? 1 : Math.max(0, dot(wordVector(a), wordVector(b))));
// How much of the question the video covers, word by word, with rare words counting for more.
function cover(question, d) {
  const q = [...new Set(words(question))];
  let got = 0, all = 0;
  for (const w of q) {
    const body = Math.max(0, ...d.terms.map((t) => near(w, t))), head = Math.max(0, ...[...d.head].map((t) => near(w, t)));
    got += rare(w) * (0.6 * body ** 2 + 0.4 * head ** 2);
    all += rare(w);
  }
  return all ? got / all : 0;
}

// The same, but the words have to sit in one or two neighbouring sentences.
const spots = videos.map((v) => passages(v).map((p) => [...new Set(words(p.text))]));
function close(question, i) {
  const q = [...new Set(words(question))];
  const all = q.reduce((s, w) => s + rare(w), 0);
  return all ? Math.max(...spots[i].map((terms) => q.reduce((s, w) => s + rare(w) * Math.max(0, ...terms.map((t) => near(w, t))) ** 2, 0))) / all : 0;
}
const order = new Map(docs.map((d, i) => [d, i]));

const ways = {
  "cover + close": (q, v, d) => 0.5 * cover(q, d) + 0.5 * close(q, order.get(d)),
  "cover+close+pass": (q, v, d) => 0.4 * cover(q, d) + 0.4 * close(q, order.get(d)) + 0.2 * Math.max(...d.parts.map((p) => dot(v, p))),
  passage: (q, v, d) => Math.max(...d.parts.map((p) => dot(v, p))),
  "passage + title": (q, v, d) => 0.6 * Math.max(...d.parts.map((p) => dot(v, p))) + 0.4 * dot(v, d.title),
  cover: (q, v, d) => cover(q, d),
  "all three": (q, v, d) => 0.35 * Math.max(...d.parts.map((p) => dot(v, p))) + 0.25 * dot(v, d.title) + 0.4 * cover(q, d),
};
for (const [name, score] of Object.entries(ways)) {
  const rows = items.map((x) => {
    const v = vector(x.question);
    const r = docs.map((d, i) => ({ id: videos[i].id, s: score(x.question, v, d) })).sort((a, b) => b.s - a.s);
    return { ...x, top: r[0].s, place: 1 + r.findIndex((y) => x.videos.includes(y.id)) };
  });
  const a = rows.filter((x) => x.answer === "video"), n = rows.filter((x) => x.answer === "none");
  let best = { right: -1 };
  for (const cut of rows.map((x) => x.top)) {
    const hit = a.filter((x) => x.place === 1 && x.top >= cut).length, quiet = n.filter((x) => x.top < cut).length;
    const right = hit / a.length + quiet / n.length;
    if (right > best.right) best = { right, cut, hit, quiet };
  }
  console.log(name.padEnd(16), half, `first ${a.filter((x) => x.place === 1).length}/${a.length}, in three ${a.filter((x) => x.place && x.place <= 3).length}/${a.length}`,
    `| cut ${best.cut.toFixed(3)}: answered right ${best.hit}/${a.length}, said none right ${best.quiet}/${n.length}`);
}
