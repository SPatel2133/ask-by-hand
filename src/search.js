// Puts the videos in order, closest to a question first. Works the same in a browser and in Node.
//
// Two ways of looking, added together. One compares single words, so a form number or a rare word counts. The other
// compares whole sentences by meaning, with a word table trained on what people ask about these videos, so "I messed up my
// tax return" finds the video about correcting one. Neither is as good alone.
import { plain } from "./plain.js";

// Chosen on practice questions, and on questions that an earlier test had already used up.
const MEANING = 0.7;   // how much whole sentences count against single words
const ASKS = 0.5;      // how much the questions a video answers count, against its script
const POOL = 0.05;     // several close sentences count a little more than one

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

// Capitals, commas and question marks change nothing. A reading may have them or not.
export const bare = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}'’-]+/gu, " ").trim();

// Everything that has to be in the word table before a question can be compared.
export const needs = (question) => [bare(question), ...words(plain(question))];

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Brings two kinds of scores to the same scale: how far each video stands out from the rest.
function even(list) {
  const middle = list.reduce((a, b) => a + b, 0) / list.length;
  const spread = Math.sqrt(list.reduce((a, b) => a + (b - middle) ** 2, 0) / list.length) || 1;
  return list.map((x) => (x - middle) / spread);
}

export function createSearch(videos, meaning) {
  const vectors = new Map();
  const vector = (w) => vectors.get(w) ?? (vectors.set(w, meaning.vector(w)), vectors.get(w));
  // Three videos teach interpreters how to sign tax words. They would only confuse someone with a tax question.
  const docs = videos.filter((v) => v.audience !== "interpreters").map((video) => ({
    video,
    title: new Set(words(video.title)),
    script: new Set(words(`${video.title} ${video.sentences.join(" ")}`)),
    asks: (video.asks ?? []).map((q) => new Set(words(plain(q)))).filter((q) => q.size),
    spots: passages(video).map((p) => new Set(words(p.text))),
    sentences: [video.title, ...(video.asks ?? []), ...passages(video).map((p) => `${video.title}. ${p.text}`)].map((s) => meaning.vector(bare(s))),
  }));
  const seen = new Map();
  for (const d of docs) for (const w of new Set([...d.script, ...d.asks.flatMap((q) => [...q])])) seen.set(w, (seen.get(w) ?? 0) + 1);
  // A word that few videos use says more about what is being asked.
  const weight = (w) => { const n = seen.get(w) ?? 0; return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)); };

  return function search(question) {
    const asked = [...new Set(words(plain(question)))];
    const all = asked.reduce((sum, w) => sum + weight(w), 0);
    if (!all) return { results: [] };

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

    const byWords = docs.map(({ title, script, spots, asks }) => {
      const text = (0.6 * share(script) + 0.4 * share(title) + Math.max(...spots.map(share))) / 2;
      // The two sample questions that come closest, so that one odd match doesn't decide.
      const same = asks.map((ask) => { const a = share(ask), b = back(ask); return a + b ? (2 * a * b) / (a + b) : 0; }).sort((a, b) => b - a).slice(0, 2);
      return same.length ? (1 - ASKS) * text + (ASKS * same.reduce((a, b) => a + b)) / same.length : text;
    });
    const whole = meaning.vector(bare(question));
    const byMeaning = docs.map(({ sentences }) => {
      const all = sentences.map((s) => dot(whole, s)), top = Math.max(...all);
      return top + POOL * Math.log(all.reduce((sum, x) => sum + Math.exp((x - top) / POOL), 0));
    });
    const [a, b] = [even(byWords), even(byMeaning)];
    return { results: docs.map(({ video }, i) => ({ video, score: (1 - MEANING) * a[i] + MEANING * b[i] })).sort((x, y) => y.score - x.score) };
  };
}
