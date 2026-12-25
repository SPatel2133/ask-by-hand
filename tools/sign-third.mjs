// The avatar signs the questions of the third test, and the model the page uses reads them. It prints counts only.
// node tools/sign-third.mjs LIMIT_IN_DOLLARS [AVATAR]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MODEL } from "../src/model.js";
import { RATE, call, finish } from "./sign-speak.mjs";

const limit = Number(process.argv[2]), avatar = process.argv[3] ?? "default-female";
if (!(limit > 0)) throw new Error("Say how many dollars this run may spend.");
const at = (f) => new URL(`../data/${f}`, import.meta.url);
const file = at(`heard-third-${avatar === "default-female" ? "" : `${avatar}-`}${MODEL}.json`);
const heard = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
const queue = JSON.parse(readFileSync(at("third_labels.json"))).items.filter((x) => x.video && !heard[x.id]).map((x) => ({ ...x, tries: 0 }));
let spent = 0, failed = 0;

await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length && spent < limit) {
    const x = queue.shift();
    try {
      const made = await finish("/sign/generations", await call("POST", "/sign/generations", { model: "slg.3.md", input: { text: x.question }, avatar }));
      spent += ((made.output.duration_sec ?? 0) / 60) * RATE["slg.3.md"];
      const read = await finish("/sign/translations", await call("POST", "/sign/translations", { model: MODEL, input: { url: made.output.url }, response_format: "json" }));
      spent += ((read.usage?.input_seconds ?? 0) / 60) * RATE[MODEL];
      heard[x.id] = { asked: x.question, heard: read.text, confidence: read.confidence, clip: made.id };
      writeFileSync(file, JSON.stringify(heard, null, 1) + "\n");
    } catch (error) {
      if (++x.tries < 3) queue.push(x);
      else { failed++; console.error(`FAILED three times: ${x.id}, ${error.message.slice(0, 120)}`); }
    }
  }
}));
console.log(`${Object.keys(heard).length} signed and read, ${failed} failed, ${queue.length} left, about $${spent.toFixed(2)} of the free credit`);
