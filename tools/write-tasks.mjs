// Writes tasks.csv from the unseen half: every signed question that has a video, and as many that don't.
// Where the labels accept two videos, only the first one counts, so the score can only come out lower.
import { writeFileSync } from "node:fs";
import { heard, questions, videos } from "./load.mjs";

const title = new Map(videos.map((v) => [v.id, v.title]));
const signed = heard();
const unseen = questions.filter((x) => x.half === "unseen" && signed[x.id]);
const yes = unseen.filter((x) => x.answer === "video");
const no = unseen.filter((x) => x.answer === "none").slice(0, yes.length);
const quote = (s) => `"${s.replaceAll('"', '""')}"`;
const rows = [...yes, ...no].map((x) => [x.id, x.id, quote(x.answer === "video" ? `: ${title.get(x.videos[0])}, from` : "Nobody has signed an answer")].join(","));
writeFileSync(new URL("../tasks.csv", import.meta.url), ["item,input,expect", ...rows].join("\n") + "\n");
console.log(`${yes.length} with a video, ${no.length} without`);
