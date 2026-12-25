// Finds the video that answers a question, or says that none does.
// Works the same in a browser and in Node.
import { plain } from "./plain.js";

// Set on half of the first test's questions and then left alone. Only the command-line tools use these two: on the wall,
// every video stays, so there is nothing to cut off.
export const SURE = 0.48;   // from here up, no wrong video came first
export const MAYBE = 0.4;   // from here up, the right video is usually among the first three

// How much the list of questions a video answers counts, against its script.
export const ASKS = 0.5;

const SKIP = new Set(("a an the and or of to in on for with is are am was were be been do does did i my me you your we our it its this that " +
  "if can could may should would will how what when where who which why have has had not no from by at as so us irs gov go hi work thank please " +
  "want need know tell make get got receive received give ask help happen thing something there they them he she his her or and any all also just about because then than").split(" "));

export const words = (text) => (text.toLowerCase().match(/[a-z0-9]+(?:-[0-9a-z]+)?/g) ?? [])
  .filter((w) => !SKIP.has(w)).map((w) => w.replace(/ies$/, "y").replace(/([^s])s$/, "$1"));

// Two sentences at a time, so an answer that runs over a full stop stays together.
export function passages(video) {
  const length = (s) => s.split(" ").length;
  const total = video.sentences.reduce((n, s) => n + length(s), 0);
  let said = 0;
  return video.sentences.map((sentence, i) => {
    // The signing follows the script at a steady pace, so the share of words already said gives the time.
    const at = Math.floor((said / total) * video.seconds);
    said += length(sentence);
    return { at, text: video.sentences.slice(i, i + 2).join(" ") };
  });
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

export function createSearch(videos, meaning) {
  const vectors = new Map();
  const vector = (w) => vectors.get(w) ?? (vectors.set(w, meaning.vector(w)), vectors.get(w));
  // Three videos teach interpreters how to sign tax words. They would only confuse someone with a tax question.
  const docs = videos.filter((v) => v.audience !== "interpreters").map((video) => ({
    video,
    title: new Set(words(video.title)),
    script: new Set(words(`${video.title} ${video.sentences.join(" ")}`)),
    asks: (video.asks ?? []).map((q) => new Set(words(plain(q)))).filter((q) => q.size),
    spots: passages(video).map((p) => ({ ...p, words: new Set(words(p.text)) })),
  }));
  const seen = new Map();
  for (const d of docs) for (const w of d.script) seen.set(w, (seen.get(w) ?? 0) + 1);
  // A word that few videos use says more about what is being asked.
  const weight = (w) => { const n = seen.get(w) ?? 0; return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)); };

  return function search(question) {
    const asked = [...new Set(words(plain(question)))];
    const all = asked.reduce((sum, w) => sum + weight(w), 0);
    if (!all) return { answer: "none", results: [] };

    // How close each script word comes to each asked word: 1 for the same word, less for a related one.
    const close = new Map();
    const near = (w, set) => {
      let best = 0;
      for (const t of set) {
        const pair = `${w} ${t}`;
        let s = close.get(pair);
        if (s === undefined) close.set(pair, s = w === t ? 1 : Math.max(0, dot(vector(w), vector(t))) ** 2);
        if (s > best) best = s;
      }
      return best;
    };
    const share = (set) => asked.reduce((sum, w) => sum + weight(w) * near(w, set), 0) / all;
    // The other way round: how much of a known question was asked. It stops a long question from matching on one word.
    const mine = new Set(asked);
    const back = (set) => { let got = 0, sum = 0; for (const w of set) { got += weight(w) * near(w, mine); sum += weight(w); } return sum ? got / sum : 0; };

    const results = docs.map(({ video, title, script, spots, asks }) => {
      let best = { score: -1 };
      for (const spot of spots) {
        const score = share(spot.words);
        if (score > best.score) best = { score, at: spot.at, passage: spot.text };
      }
      const whole = 0.6 * share(script) + 0.4 * share(title);
      const text = (whole + best.score) / 2;
      let same = 0;
      for (const ask of asks) { const a = share(ask), b = back(ask); if (a + b) same = Math.max(same, (2 * a * b) / (a + b)); }
      return { video, score: asks.length ? (1 - ASKS) * text + ASKS * same : text, at: best.at, passage: best.passage };
    }).sort((a, b) => b.score - a.score);
    const top = results[0].score;
    return { answer: top >= SURE ? "sure" : top >= MAYBE ? "maybe" : "none", results };
  };
}
