// Compares ways of searching on half of the labelled questions. The other half stays unseen until the choice is made.
// node tools/compare.mjs MODEL|keywords [dev|test]
import { readFileSync } from "node:fs";
import { createIndex, rank } from "../src/search.js";
const [model = "keywords", half = "dev"] = process.argv.slice(2);
const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const videos = read("videos.json");
const items = ["irs_faq_labels.json", "irs_ita_labels.json"].flatMap((f) => read(f).items)
  .filter((x) => x.answer !== "unclear" && (x.n % 2 === 0) === (half === "dev"));
let embed = null;
if (model !== "keywords") {
  const { pipeline } = await import("@huggingface/transformers");
  const pipe = await pipeline("feature-extraction", model, { dtype: "q8" });
  const ask = /bge/.test(model) ? "Represent this sentence for searching relevant passages: " : /e5/.test(model) ? "query: " : "";
  const doc = /e5/.test(model) ? "passage: " : "";
  embed = async (texts, isQuery) => {
    const out = [];
    for (let i = 0; i < texts.length; i += 64) {
      const t = await pipe(texts.slice(i, i + 64).map((x) => (isQuery ? ask : doc) + x), { pooling: /bge|arctic/.test(model) ? "cls" : "mean", normalize: true });
      out.push(...t.tolist());
    }
    return out;
  };
}
const index = await createIndex(videos, embed);
for (const mix of embed ? [{ title: 0, shared: 0 }, { title: 0.3, shared: 0 }, { title: 0.4, shared: 0.01 }, { title: 0.4, shared: 0.02 }] : [{}]) {
  const rows = [];
  for (const x of items) {
    const r = await rank(index, x.question, embed, mix);
    rows.push({ ...x, top: r[0], place: 1 + r.findIndex((y) => x.videos.includes(y.video.id)) });
  }
  const a = rows.filter((x) => x.answer === "video"), n = rows.filter((x) => x.answer === "none");
  // The best cut-off for saying "no video", chosen on this half only.
  let best = { right: -1 };
  for (const cut of rows.map((x) => x.top.score)) {
    const hit = a.filter((x) => x.place === 1 && x.top.score >= cut).length, quiet = n.filter((x) => x.top.score < cut).length;
    const right = hit / a.length + quiet / n.length;
    if (right > best.right) best = { right, cut, hit, quiet };
  }
  console.log(model, half, JSON.stringify(mix), `first ${a.filter((x) => x.place === 1).length}/${a.length}`, `in three ${a.filter((x) => x.place && x.place <= 3).length}/${a.length}`,
    `| cut ${best.cut.toFixed(3)}: answered right ${best.hit}/${a.length}, said none right ${best.quiet}/${n.length}`);
}
