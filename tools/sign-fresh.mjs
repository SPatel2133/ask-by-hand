// Signs the fresh questions with the avatar and reads them back with the model the page uses, without a hint.
// Prints counts only, so the questions stay unread until they are scored.
// node tools/sign-fresh.mjs LIMIT_IN_DOLLARS
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MODEL } from "../src/model.js";
import { RATE, call, finish } from "./sign-speak.mjs";

const limit = Number(process.argv[2]);
if (!(limit > 0)) throw new Error("Say how many dollars this run may spend.");
const at = (f) => new URL(`../data/${f}`, import.meta.url);
const file = at(`heard-fresh-${MODEL}.json`);
const heard = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
const queue = JSON.parse(readFileSync(at("fresh_labels.json"))).items.filter((x) => x.video && !heard[x.id]);
let spent = 0, failed = 0;

await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length && spent < limit) {
    const x = queue.shift();
    try {
      const made = await finish("/sign/generations", await call("POST", "/sign/generations", { model: "slg.3.md", input: { text: x.question }, avatar: "default-female" }));
      spent += ((made.output.duration_sec ?? 0) / 60) * RATE["slg.3.md"];
      const read = await finish("/sign/translations", await call("POST", "/sign/translations", { model: MODEL, input: { url: made.output.url }, response_format: "json" }));
      spent += ((read.usage?.input_seconds ?? 0) / 60) * RATE[MODEL];
      heard[x.id] = { asked: x.question, heard: read.text, confidence: read.confidence, clip: made.id };
      writeFileSync(file, JSON.stringify(heard, null, 1) + "\n");
    } catch (error) {
      failed++;
      console.error(`FAILED ${x.id}: ${error.message.slice(0, 200)}`);
    }
  }
}));
console.log(`${Object.keys(heard).length} signed and read, ${failed} failed, ${queue.length} left, about $${spent.toFixed(2)} spent`);
process.exitCode = failed ? 1 : 0;
