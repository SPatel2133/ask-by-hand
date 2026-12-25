// Prints the three closest videos to a question, in the order the page would show them.
// node tools/ask.mjs "I messed up on my tax return"
import { loadSearch } from "./load.mjs";

const { results } = loadSearch()(process.argv.slice(2).join(" "));
if (!results.length) console.log("I need a few more words to find a video.");
for (const { video } of results.slice(0, 3)) console.log(`${video.title}  https://www.youtube.com/watch?v=${video.id}`);
