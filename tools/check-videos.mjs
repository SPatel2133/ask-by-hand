// Asks YouTube whether every video still exists and may be played on other sites.
// Fails when the page would show a dead video, or hides one that came back. Run it before publishing: npm run check
import { videos } from "./load.mjs";

const queue = videos.filter((v) => v.topic);
const wrong = [];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const v = queue.shift();
    const { status } = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${v.id}`)}`, { signal: AbortSignal.timeout(20_000) });
    // 200 plays anywhere, 401 plays only on YouTube, 403 is private, 404 is deleted.
    const now = { 200: "plays", 401: "outside" }[status] ?? "gone";
    const ours = v.gone ? "gone" : v.outside ? "outside" : "plays";
    if (now !== ours) wrong.push(`${v.id} ${v.title}: the page says "${ours}", YouTube says "${now}" (${status})`);
  }
}));
const count = (f) => videos.filter((v) => v.topic && f(v)).length;
console.log(`${count((v) => !v.gone)} videos on the wall, ${count((v) => v.gone)} hidden because they are gone`);
if (wrong.length) { console.error(wrong.join("\n")); process.exitCode = 1; }
