// The search as it was when the first two tests were scored (git tag search-1), so that their numbers can still be printed.
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url)), into = mkdtempSync(join(tmpdir(), "ask-by-hand-"));
process.on("exit", () => rmSync(into, { recursive: true, force: true }));
try {
  execSync(`git archive --format=tar search-1 src data tools/load.mjs | tar -xf - -C "${into}"`, { cwd: here, shell: "/bin/sh", stdio: ["ignore", "ignore", "pipe"] });
} catch {
  console.error("The first two tests used an older search. It is in this project's git history, so this needs a clone with its tags: git fetch --tags");
  process.exit(1);
}
export const { heard, loadSearch, read, videos } = await import(pathToFileURL(join(into, "tools/load.mjs")));
