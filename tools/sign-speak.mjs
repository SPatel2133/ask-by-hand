// A small client for the parts of the Sign-Speak API used here. The key comes from the environment
// or from ~/.config/sign-speak/env, and is never printed.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

const BASE = "https://api.sign-speak.com/v1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function key() {
  if (process.env.SIGN_SPEAK_API_KEY) return process.env.SIGN_SPEAK_API_KEY;
  try {
    return readFileSync(join(homedir(), ".config/sign-speak/env"), "utf8").match(/^SIGN_SPEAK_API_KEY=(\S+)/m)[1];
  } catch {
    throw new Error("No Sign-Speak API key. Set SIGN_SPEAK_API_KEY.");
  }
}

export async function call(method, path, body) {
  // The same body always gets the same idempotency key, so a retry can't be billed twice.
  const text = body && JSON.stringify(body);
  const headers = { Authorization: `Bearer ${key()}` };
  if (text) {
    headers["Content-Type"] = "application/json";
    headers["Idempotency-Key"] = createHash("sha256").update(path + text).digest("hex");
  }
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body: text, signal: AbortSignal.timeout(60_000) });
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (res.ok) return res.json();
    const detail = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep(1000 * (Number(res.headers.get("retry-after")) || 2 ** attempt));
      continue;
    }
    throw new Error(`${method} ${path}: ${res.status} ${detail.slice(0, 300)}`);
  }
}

export async function finish(path, job, limit = 240_000) {
  const end = Date.now() + limit;
  while (["queued", "in_progress", "processing"].includes(job.status)) {
    if (Date.now() > end) throw new Error(`${path}/${job.id} was still ${job.status} after ${limit / 1000} s`);
    await sleep(1500);
    job = await call("GET", `${path}/${job.id}`);
  }
  if (job.status !== "completed") throw new Error(`${path}/${job.id}: ${job.status} ${JSON.stringify(job.error)}`);
  return job;
}

// Dollars per minute, from https://client.sign-speak.com/portal/pricing on 2026-12-24.
export const RATE = { "slg.3.md": 0.4, "iris.5.glimpse": 0.05, "iris.5.glance": 0.125, "iris.5.view": 0.2, "iris.5.gaze": 0.3 };
