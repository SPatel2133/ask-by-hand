// Prints the three videos the page would offer for a question.
// node tools/top3.mjs new-7            what the recogniser read from the signed clip of that question
// node tools/top3.mjs new-7 --titles   the rival: the same search, but it only sees the video titles,
//                                      which is all that IRS.gov shows someone looking for an ASL video
import { MODEL } from "../src/model.js";
import { heard, loadSearch, videos } from "./load.mjs";

const [id, flag] = process.argv.slice(2);
const clip = heard(`fresh-${MODEL}`)[id];
if (!clip) {
  console.error(`No reading of ${id}`);
  process.exit(1);
}
const only = flag === "--titles" ? videos.map((v) => ({ ...v, sentences: [v.title], asks: [] })) : videos;
console.log(`Understood: ${clip.heard}`);
for (const { video } of loadSearch(only)(clip.heard).results.slice(0, 3)) console.log(`[${video.id}] ${video.title}`);
