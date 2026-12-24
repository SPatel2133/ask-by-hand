// Shrinks the published model (30 MB) to one byte per number (under 8 MB).
// node tools/build-model.mjs FOLDER_WITH_model.safetensors_AND_tokenizer.json
import { readFileSync, writeFileSync } from "node:fs";
import { SIZE } from "../src/meaning.js";

const from = process.argv[2];
const raw = readFileSync(`${from}/model.safetensors`);
const head = Number(raw.readBigUInt64LE(0));
const { embeddings } = JSON.parse(raw.subarray(8, 8 + head));
const [rows, size] = embeddings.shape;
if (size !== SIZE || embeddings.dtype !== "F32") throw new Error(`Expected ${SIZE} numbers per piece, got ${size} ${embeddings.dtype}`);
const start = 8 + head + embeddings.data_offsets[0];
const numbers = new Float32Array(raw.buffer.slice(raw.byteOffset + start, raw.byteOffset + start + rows * size * 4));

const { vocab } = JSON.parse(readFileSync(`${from}/tokenizer.json`)).model;
const pieces = Object.entries(vocab).sort((a, b) => a[1] - b[1]).map(([piece]) => piece);
if (pieces.length !== rows) throw new Error("The vocabulary and the table don't match.");

// Each piece keeps its own scale, because the model stores how much a word matters as the length of its vector.
const scales = new Float32Array(rows), table = new Int8Array(rows * size);
for (let r = 0; r < rows; r++) {
  let top = 0;
  for (let i = 0; i < size; i++) top = Math.max(top, Math.abs(numbers[r * size + i]));
  scales[r] = top / 127;
  for (let i = 0; i < size; i++) table[r * size + i] = top ? Math.round(numbers[r * size + i] / scales[r]) : 0;
}
writeFileSync(new URL("../data/words.bin", import.meta.url), Buffer.concat([Buffer.from(scales.buffer), Buffer.from(table.buffer)]));
writeFileSync(new URL("../data/words.txt", import.meta.url), pieces.join("\n"));
console.log(rows, "word pieces");
