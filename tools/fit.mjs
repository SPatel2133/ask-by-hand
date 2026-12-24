// Picks the cut-off for "nobody answers this", using the tuning half only, typed and signed together.
// node tools/fit.mjs [MODEL]
import { heard, loadSearch, questions } from "./load.mjs";

const search = loadSearch(), read = heard(process.argv[2]);
const rows = questions.filter((x) => x.half === "tuning" && x.answer !== "unclear")
  .flatMap((x) => [x.question, read[x.id]?.heard].filter(Boolean).map((text) => {
    const { results: [top] } = search(text);
    return { yes: x.answer === "video", score: top?.score ?? 0, right: x.videos.includes(top?.video.id) };
  }));
const yes = rows.filter((x) => x.yes), no = rows.filter((x) => !x.yes);
console.log(`${yes.length} with an answer, ${no.length} without`);
for (let cut = 0.2; cut < 0.62; cut += 0.02) {
  const shown = yes.filter((x) => x.right && x.score >= cut).length / yes.length;
  const wrong = yes.filter((x) => !x.right && x.score >= cut).length / yes.length;
  const quiet = no.filter((x) => x.score < cut).length / no.length;
  console.log(cut.toFixed(2), `right video shown ${(100 * shown).toFixed(0)}%, wrong video shown ${(100 * wrong).toFixed(0)}%, rightly said nobody ${(100 * quiet).toFixed(0)}%, the gate's measure ${(100 * (yes.filter((x) => x.right && x.score >= cut).length + no.filter((x) => x.score < cut).length) / rows.length).toFixed(0)}%, even mix ${(50 * (shown + quiet)).toFixed(0)}%`);
}
