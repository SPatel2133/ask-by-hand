// Shrinks the word table (30 MB) to half a byte per number (4 MB) and cuts it into parts the page can fetch.
// Run it again when the videos change, because the part "own" holds the pieces their words use.
// node tools/build-model.mjs FOLDER_OF_potion-base-8M TRAINED.f32      (the second comes from tools/train-words.py)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { BLOCK, SIZE, createMeaning } from "../src/meaning.js";
import { needs, passages } from "../src/search.js";

const [from, trained] = process.argv.slice(2);
const raw = readFileSync(`${from}/model.safetensors`);
const head = Number(raw.readBigUInt64LE(0));
const { embeddings } = JSON.parse(raw.subarray(8, 8 + head));
const [rows, size] = embeddings.shape;
if (size !== SIZE || embeddings.dtype !== "F32") throw new Error(`Expected ${SIZE} numbers per piece, got ${size} ${embeddings.dtype}`);
const start = 8 + head + embeddings.data_offsets[0];
const file = trained ? readFileSync(trained) : raw.subarray(start, start + rows * size * 4);
if (file.length !== rows * size * 4) throw new Error("The trained table has another size than the model.");
const numbers = new Float32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));

const { vocab } = JSON.parse(readFileSync(`${from}/tokenizer.json`)).model;
const pieces = Object.entries(vocab).sort((a, b) => a[1] - b[1]).map(([piece]) => piece);
if (pieces.length !== rows) throw new Error("The vocabulary and the table don't match.");

// Each piece keeps its own scale, because the model stores how much a word matters as the length of its vector.
const scales = new Float32Array(rows), table = new Int8Array(rows * size);
for (let r = 0; r < rows; r++) {
  let top = 0;
  for (let i = 0; i < size; i++) top = Math.max(top, Math.abs(numbers[r * size + i]));
  scales[r] = top / 7;
  for (let i = 0; i < size; i++) table[r * size + i] = top ? Math.round(numbers[r * size + i] / scales[r]) : 0;
}
const at = (f) => new URL(`../data/${f}`, import.meta.url);
function part(name, ids) {
  const out = Buffer.alloc(4 + ids.length * (8 + size / 2));
  out.writeUInt32LE(ids.length, 0);
  ids.forEach((id, i) => {
    out.writeUInt32LE(id, 4 + i * 4);
    out.writeFloatLE(scales[id], 4 + ids.length * 4 + i * 4);
    for (let j = 0; j < size; j += 2) out[4 + ids.length * 8 + (i * size + j) / 2] = (table[id * size + j] + 8) | ((table[id * size + j + 1] + 8) << 4);
  });
  writeFileSync(at(`words/${name}.bin`), out);
}
mkdirSync(at("words"), { recursive: true });
writeFileSync(at("words/pieces.txt"), pieces.join("\n"));
for (let b = 0; b * BLOCK < rows; b++) part(b, Array.from({ length: Math.min(BLOCK, rows - b * BLOCK) }, (_, i) => b * BLOCK + i));

const { pieces: split } = createMeaning(pieces);
const videos = JSON.parse(readFileSync(at("videos.json")));
const texts = videos.flatMap((v) => [v.title, ...(v.asks ?? []), ...passages(v).map((p) => `${v.title}. ${p.text}`)]);
const own = [...new Set(texts.flatMap(needs).flatMap(split))].sort((a, b) => a - b);
part("own", own);
console.log(`${rows} word pieces in ${Math.ceil(rows / BLOCK)} blocks, ${own.length} of them in "own"`);
