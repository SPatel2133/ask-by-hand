// Answers one question from the command line, the way the page does.
// node tools/ask.mjs faq-9          uses what the recogniser read from the signed test clip
// node tools/ask.mjs "typed text"   uses the text as it is
import { MODEL } from "../src/model.js";
import { heard, loadSearch } from "./load.mjs";

const input = process.argv[2] ?? "";
const isClip = /^(faq|ita)-\d+$/.test(input);
const clip = isClip ? heard(MODEL)[input] : null;
if (isClip && !clip) {
  console.error(`No reading of ${input}`);
  process.exit(1);
}
const text = clip ? clip.heard ?? "" : input;
const { answer, results: [first] } = loadSearch()(text);
const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

console.log(`Understood: ${text}`);
if (answer === "none") console.log("Nobody has signed an answer to this yet.");
else console.log(`${answer === "sure" ? "Answer" : "Maybe"}: ${first.video.title}, from ${time(first.at)}\nhttps://www.youtube.com/watch?v=${first.video.id}&t=${first.at}`);
