// Loads the search in Node with the same files the page uses.
import { existsSync, readFileSync } from "node:fs";
import { createMeaning } from "../src/meaning.js";
import { createSearch } from "../src/search.js";

const at = (f) => new URL(`../data/${f}`, import.meta.url);
export const read = (f) => JSON.parse(readFileSync(at(f), "utf8"));
export const videos = read("videos.json");

export function loadSearch(list = videos) {
  const bin = readFileSync(at("words.bin"));
  const pieces = readFileSync(at("words.txt"), "utf8").split("\n");
  return createSearch(list, createMeaning(pieces, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)));
}

export const questions = Object.entries({ faq: "irs_faq_labels.json", ita: "irs_ita_labels.json" })
  .flatMap(([set, f]) => read(f).items.map((x) => ({ ...x, id: `${set}-${x.n}`, half: x.n % 2 ? "unseen" : "tuning" })));

// What the recogniser read from the signed version of each question.
export const heard = (model = "iris.5.glance") => (existsSync(at(`heard-${model}.json`)) ? read(`heard-${model}.json`) : {});
