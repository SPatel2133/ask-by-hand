// Turns text into vectors, so "get money back" sits near "refund".
// The model is a table with one vector per word piece (minishlab/potion-base-8M, MIT licence), shrunk to
// one byte per number. There is nothing to run: a text's vector is the average of its pieces' vectors.
// Works the same in a browser and in Node.
//
// The whole table is 8 MB, and one question needs very little of it. So it comes in parts: "own" holds the pieces that
// the videos use, and the numbered blocks hold everything, to be fetched only when a question has a rare piece in it.

export const SIZE = 256;
export const BLOCK = 231; // pieces per block, about 60 KB

export function createMeaning(vocabulary) {
  const ids = new Map(vocabulary.map((piece, i) => [piece, i]));
  const scales = new Float32Array(vocabulary.length);
  const table = new Int8Array(vocabulary.length * SIZE);
  const have = new Uint8Array(vocabulary.length);

  // A part is: how many pieces, which ones, their scales, their numbers.
  function add(buffer) {
    const [count] = new Uint32Array(buffer, 0, 1);
    if (buffer.byteLength !== 4 + count * (8 + SIZE)) throw new Error("This part of the word table is damaged.");
    const which = new Uint32Array(buffer, 4, count), scale = new Float32Array(buffer, 4 + count * 4, count), rows = new Int8Array(buffer, 4 + count * 8);
    which.forEach((id, i) => {
      scales[id] = scale[i];
      table.set(rows.subarray(i * SIZE, (i + 1) * SIZE), id * SIZE);
      have[id] = 1;
    });
  }
  // The blocks that still have to be fetched before these words can be compared.
  const missing = (words) => [...new Set(words.flatMap(pieces).filter((id) => !have[id]).map((id) => Math.floor(id / BLOCK)))];

  // WordPiece: the longest known piece first, then the longest known ending, and so on.
  function pieces(text) {
    const out = [];
    const plain = text.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
    for (const word of plain.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []) {
      if (word.length > 100) continue; // the original model skips these too, and splitting one would take minutes
      const found = [];
      for (let start = 0; start < word.length;) {
        let end = word.length;
        while (end > start && !ids.has((start ? "##" : "") + word.slice(start, end))) end--;
        if (end === start) { found.length = 0; break; }
        found.push(ids.get((start ? "##" : "") + word.slice(start, end)));
        start = end;
      }
      out.push(...found);
    }
    return out;
  }

  function vector(text) {
    const sum = new Float32Array(SIZE);
    for (const id of pieces(text)) {
      if (!have[id]) throw new Error("A word was compared before its part of the table was loaded.");
      const scale = scales[id];
      for (let i = 0; i < SIZE; i++) sum[i] += table[id * SIZE + i] * scale;
    }
    const length = Math.hypot(...sum) || 1;
    return sum.map((x) => x / length);
  }

  return { vector, pieces, add, missing };
}
