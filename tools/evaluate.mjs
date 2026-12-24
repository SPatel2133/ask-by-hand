// Scores the search on the IRS's own questions, typed and signed.
// node tools/evaluate.mjs [tuning|unseen] [MODEL] [--misses]
import { heard, loadSearch, questions } from "./load.mjs";

const args = process.argv.slice(2);
const misses = args.includes("--misses");
const [half = "tuning", model = "iris.5.glance"] = args.filter((a) => !a.startsWith("--"));
const search = loadSearch(), read = heard(model);

for (const [name, text] of [["typed", (x) => x.question], ["signed", (x) => read[x.id]?.heard]]) {
  const rows = questions.filter((x) => x.half === half && x.answer !== "unclear" && text(x) !== undefined).map((x) => {
    const r = search(text(x));
    return { ...x, text: text(x), r, place: 1 + r.results.findIndex((y) => x.videos.includes(y.video.id)) };
  });
  const yes = rows.filter((x) => x.answer === "video"), no = rows.filter((x) => x.answer === "none");
  const count = (list, f) => `${list.filter(f).length}/${list.length}`;
  console.log(`${half}, ${name}: right video first ${count(yes, (x) => x.place === 1)}, and shown as the answer ${count(yes, (x) => x.place === 1 && x.r.answered)},`,
    `in the first three ${count(yes, (x) => x.place && x.place <= 3)}; rightly said nobody answers it ${count(no, (x) => !x.r.answered)}`);
  if (misses) {
    for (const x of rows) {
      const top = x.r.results[0];
      const fine = x.answer === "video" ? x.place === 1 && x.r.answered : !x.r.answered;
      if (!fine) console.log(`   ${x.id} [${x.answer}, right one at ${x.place || "-"}] ${x.text.slice(0, 110)} => ${top?.score.toFixed(2)} ${top?.video.title}`);
    }
  }
}
