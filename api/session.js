// Opens one signing session. The API key stays here; the page only gets a secret that works once, for a minute.

import { DRAFT, MODEL } from "../src/model.js";

const LIMIT = 12;             // sessions per visitor
const WINDOW = 60 * 60_000;   // per hour
const visits = new Map();

export function allowed(who, now = Date.now()) {
  const recent = (visits.get(who) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return false;
  visits.set(who, [...recent, now]);
  if (visits.size > 5000) for (const [k, v] of visits) if (now - v.at(-1) >= WINDOW) visits.delete(k);
  return true;
}

export const SESSION = {
  modalities: ["slr"],
  slr: {
    model: MODEL,
    interim: { model: DRAFT },
    sign_activity_detection: { enabled: true, autotrigger: true },
  },
};

// Live signing stays off until someone turns it on. Sign-Speak's terms ask for its written approval of the page first.
export const isOpen = (env = process.env) => env.SIGNING_OPEN === "1" && Boolean(env.SIGN_SPEAK_API_KEY);

export async function openSession({ who, env = process.env, fetch: get = fetch }) {
  if (!isOpen(env)) return { status: 503, body: { reason: "not-open" } };
  const key = env.SIGN_SPEAK_API_KEY;
  if (!allowed(who)) return { status: 429, body: { reason: "too-many" } };
  let res;
  try {
    res = await get("https://api.sign-speak.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Sign-Speak-Beta": "sign-activity-detection" },
      body: JSON.stringify({ expires_after_seconds: 60, session: SESSION }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { status: 502, body: { reason: "unreachable" } };
  }
  const body = await res.json().catch(() => null);
  const secret = body?.client_secret?.value;
  if (res.ok && typeof secret === "string" && secret) {
    return { status: 200, body: { secret, iceServers: Array.isArray(body.ice_servers) ? body.ice_servers : [] } };
  }
  console.error("client_secrets", res.status, body?.error?.code, body?.request_id);
  if (res.status === 402 || body?.error?.code === "quota_exceeded") return { status: 503, body: { reason: "no-credit" } };
  return { status: 502, body: { reason: "refused" } };
}

export default async function handler(req, res) {
  const reply = (status, body) => res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
  if (req.method === "GET") return reply(200, { open: isOpen() });
  if (req.method !== "POST") return res.writeHead(405, { Allow: "GET, POST" }).end();
  const who = String(req.headers["x-forwarded-for"] ?? req.socket?.remoteAddress ?? "").split(",")[0].trim();
  const { status, body } = await openSession({ who });
  reply(status, body);
}
