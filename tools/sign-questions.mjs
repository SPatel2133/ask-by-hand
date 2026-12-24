// Has the signing avatar ask each labelled question, then lets the recogniser read the clip back.
// This tests the path from signing to video. It says nothing about how well real people are understood.
// node tools/sign-questions.mjs LIMIT_IN_DOLLARS [MODEL] [HOW_MANY]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { RATE, call, finish } from "./sign-speak.mjs";

const [limit, model = "iris.5.glance", many = "1000"] = process.argv.slice(2);
if (!(Number(limit) > 0)) throw new Error("Say how many dollars this run may spend.");
const at = (p) => new URL(`../${p}`, import.meta.url);
const file = at(`data/heard-${model}.json`);
const heard = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
let spent = 0;

const sets = { faq: "irs_faq_labels.json", ita: "irs_ita_labels.json" };
const all = Object.entries(sets).flatMap(([set, f]) =>
  JSON.parse(readFileSync(at(`data/${f}`))).items.map((x) => ({ ...x, id: `${set}-${x.n}` })));
const yes = all.filter((x) => x.answer === "video");
const no = all.filter((x) => x.answer === "none");
// Every question with an answer, and as many without one, in their shuffled order.
const queue = [...yes, ...no.slice(0, yes.length)].filter((x) => !heard[x.id]).slice(0, Number(many));

async function one(x) {
  const job = await call("POST", "/sign/generations", { model: "slg.3.md", input: { text: x.question }, avatar: "default-female" });
  const made = await finish("/sign/generations", job);
  spent += ((made.usage?.input_seconds ?? made.output.duration_sec ?? 0) / 60) * RATE["slg.3.md"];
  // Hand over the clip's own link. It is about 12 MB for five seconds, so fetching it here would be slow and pointless.
  const reading = await call("POST", "/sign/translations", { model, input: { url: made.output.url }, response_format: "json" });
  const read = await finish("/sign/translations", reading);
  spent += ((read.usage?.input_seconds ?? 0) / 60) * RATE[model];
  heard[x.id] = { asked: x.question, heard: read.text, confidence: read.confidence, seconds: read.usage?.input_seconds, clip: made.id };
  writeFileSync(file, JSON.stringify(heard, null, 1) + "\n");
  console.log(`${x.id}  ${x.question.slice(0, 80)}\n   -> ${read.text}`);
}

let failed = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  while (queue.length && spent < Number(limit)) {
    const x = queue.shift();
    await one(x).catch((e) => { failed++; console.error(`FAILED ${x.id}: ${e.message}`); });
  }
}));
console.log(`${Object.keys(heard).length} read back in total, ${failed} failed, ${queue.length} left, about $${spent.toFixed(2)} spent`);
process.exitCode = failed ? 1 : 0;
