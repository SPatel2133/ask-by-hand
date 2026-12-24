// Turns text into vectors, so "get money back" sits near "refund".
// The model is a table with one vector per word piece (minishlab/potion-base-8M, MIT licence), shrunk to
// one byte per number. There is nothing to run: a text's vector is the average of its pieces' vectors.
// Works the same in a browser and in Node.

export const SIZE = 256;

export function createMeaning(vocabulary, bytes) {
  const ids = new Map(vocabulary.map((piece, i) => [piece, i]));
  const scales = new Float32Array(bytes.slice(0, vocabulary.length * 4));
  const table = new Int8Array(bytes, vocabulary.length * 4);
  if (table.length !== vocabulary.length * SIZE) throw new Error("The word table and the vocabulary don't match.");

  // WordPiece: the longest known piece first, then the longest known ending, and so on.
  function pieces(text) {
    const out = [];
    const plain = text.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
    for (const word of plain.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []) {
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
      const scale = scales[id];
      for (let i = 0; i < SIZE; i++) sum[i] += table[id * SIZE + i] * scale;
    }
    const length = Math.hypot(...sum) || 1;
    return sum.map((x) => x / length);
  }

  return { vector, pieces };
}
