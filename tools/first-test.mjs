// The first test: play the right video, or rightly say that there is none. The page no longer works this way.
// Only one video counts as right for each question, chosen before the test. node tools/first-test.mjs [--misses]
import { readFileSync } from "node:fs";
import { MODEL } from "../src/model.js";
import { heard, loadSearch, videos } from "./first-search.mjs";

const search = loadSearch(), said = heard(MODEL);
const title = new Map(videos.map((v) => [v.title, v.id]));
const rows = readFileSync(new URL("../data/first_test.csv", import.meta.url), "utf8").trim().split("\n").slice(1).map((line) => {
  const [, id, expect] = /^[^,]+,([^,]+),"(.*)"$/.exec(line);
  const wanted = expect.startsWith(": ") ? expect.slice(2, -", from".length) : null;
  const { answer, results: [first] } = search(said[id].heard);
  return { id, wanted, read: said[id].heard, got: answer === "none" ? null : first.video.title };
});
const with_ = rows.filter((x) => x.wanted), without = rows.filter((x) => !x.wanted), ok = (x) => x.got === x.wanted;
if (with_.some((x) => !title.has(x.wanted))) throw new Error("A title in first_test.csv is not in videos.json");
console.log(`right: ${rows.filter(ok).length} of ${rows.length}`);
console.log(`with a video, played it: ${with_.filter(ok).length} of ${with_.length}`);
console.log(`without one, said so: ${without.filter(ok).length} of ${without.length}`);
if (process.argv.includes("--misses")) for (const x of rows.filter((x) => !ok(x))) console.log(`\n${x.id}\n  read:   ${x.read}\n  wanted: ${x.wanted ?? "nobody answers this"}\n  got:    ${x.got ?? "nobody answers this"}`);
