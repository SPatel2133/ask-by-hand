// Reads the clips that sign-questions.mjs made once more, with another model or a hint about the topic.
// node tools/read-again.mjs LIMIT_IN_DOLLARS MODEL NAME [--hint]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { HINT } from "../src/hint.js";
import { RATE, call, finish } from "./sign-speak.mjs";

const [limit, model, name, flag] = process.argv.slice(2);
if (!(Number(limit) > 0) || !RATE[model] || !name) throw new Error("node tools/read-again.mjs LIMIT_IN_DOLLARS MODEL NAME [--hint]");
const at = (f) => new URL(`../data/heard-${f}.json`, import.meta.url);
const clips = JSON.parse(readFileSync(at("iris.5.glance")));
const heard = existsSync(at(name)) ? JSON.parse(readFileSync(at(name))) : {};
const queue = Object.entries(clips).filter(([id]) => !heard[id]);
let spent = 0, failed = 0;

await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length && spent < Number(limit)) {
    const [id, { asked, clip }] = queue.shift();
    try {
      const { output } = await call("GET", `/sign/generations/${clip}`);
      const body = { model, input: { url: output.url }, response_format: "json", ...(flag === "--hint" && { hint: HINT }) };
      const read = await finish("/sign/translations", await call("POST", "/sign/translations", body));
      spent += ((read.usage?.input_seconds ?? 0) / 60) * RATE[model];
      heard[id] = { asked, heard: read.text, confidence: read.confidence, clip };
      writeFileSync(at(name), JSON.stringify(heard, null, 1) + "\n");
    } catch (error) {
      failed++;
      console.error(`FAILED ${id}: ${error.message}`);
    }
  }
}));
console.log(`${name}: ${Object.keys(heard).length} read, ${failed} failed, ${queue.length} left, about $${spent.toFixed(2)} spent`);
process.exitCode = failed ? 1 : 0;
