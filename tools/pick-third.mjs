// Keeps the questions of the third test that both helpers gave to the same video, by the rules in THIRD_TEST.md.
// node tools/pick-third.mjs QUESTIONS.json LABELS_A.json LABELS_B.json       It prints counts only.
import { readFileSync, writeFileSync } from "node:fs";

const [questions, first, second] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, "utf8")));
const MOST = 6, SIZE = 100, taken = new Map();
let size = 0;
const items = questions.map((q) => {
  const [a, b] = [first[q.id], second[q.id]];
  if (!a || !b) throw new Error(`${q.id} has no label`);
  const agreed = a === b && a !== "none";
  const use = agreed && size < SIZE && (taken.get(a) ?? 0) < MOST;
  if (use) { size++; taken.set(a, (taken.get(a) ?? 0) + 1); }
  return { ...q, first: a, second: b, video: use ? a : null };
});
writeFileSync(new URL("../data/third_labels.json", import.meta.url), JSON.stringify({
  how: "Drawn by tools/collect-third.py from GooAQ (Apache 2.0) and Stack Exchange (CC BY-SA), word for word. Two helpers labelled them separately from the video scripts, without seeing the search or each other. The rules are in THIRD_TEST.md.",
  items }, null, 1) + "\n");
const same = items.filter((x) => x.first === x.second);
console.log(`${items.length} questions. The helpers agreed on ${same.length}, and on a video for ${same.filter((x) => x.first !== "none").length}.`);
const test = items.filter((x) => x.video), google = test.filter((x) => x.source === "GooAQ").length;
console.log(`${size} are in the test, for ${taken.size} different videos: ${google} from Google and ${size - google} from forums.`);
