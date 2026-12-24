// Makes the page's example: the avatar signs a question, and the clip ends with the hands back at rest.
// node tools/make-example.mjs "QUESTION" NAME   (needs ffmpeg)
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MODEL } from "../src/model.js";
import { call, finish } from "./sign-speak.mjs";

const [question, name] = process.argv.slice(2);
const made = await finish("/sign/generations", await call("POST", "/sign/generations", { model: "slg.3.md", input: { text: question }, avatar: "default-female" }));
const read = await finish("/sign/translations", await call("POST", "/sign/translations", { model: MODEL, input: { url: made.output.url }, response_format: "json" }));
console.log(`${made.output.duration_sec} s. Read back: ${read.text}`);
if (name) {
  const raw = join(mkdtempSync(join(tmpdir(), "example-")), "raw.mp4");
  writeFileSync(raw, Buffer.from(await (await fetch(made.output.url)).arrayBuffer()));
  const long = made.output.duration_sec;
  // Fade from the last frame back to the first, where the hands are low, and hold it there.
  const rest = `[0:v]fps=30,format=yuv420p,setsar=1,split[a][b];[b]trim=end_frame=1,loop=loop=120:size=1,fps=30,settb=1/30,split[start][end];`
    + `[start]trim=duration=1.2,setpts=PTS-STARTPTS[pre];[a]setpts=PTS-STARTPTS[mid];[pre][mid]concat=n=2:v=1,fps=30,settb=1/30[one];`
    + `[one][end]xfade=transition=fade:duration=0.3:offset=${(1.2 + long - 0.35).toFixed(2)}[out]`;
  const out = new URL(`../media/${name}.mp4`, import.meta.url).pathname;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-filter_complex", rest, "-map", "[out]", "-an", "-c:v", "libx264", "-crf", "25", "-preset", "slow", "-movflags", "+faststart", out]);
  console.log(out);
}
