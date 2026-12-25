// Opens one signing session. The API key stays here; the page only gets a secret that works once, for a minute.

import { MODEL } from "../src/model.js";

const EACH = 12;              // sessions for one visitor
const TOGETHER = 60;          // and for everybody, so that a crowd or a trick can't spend all the credit
const HOUR = 60 * 60_000;     // both per hour, and per running copy of this file
const visits = new Map();
let everyone = [];

export function allowed(who, now = Date.now()) {
  everyone = everyone.filter((t) => now - t < HOUR);
  const recent = (visits.get(who) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= EACH || everyone.length >= TOGETHER) return false;
  everyone.push(now);
  visits.set(who, [...recent, now]);
  if (visits.size > 5000) for (const [k, v] of visits) if (now - v.at(-1) >= HOUR) visits.delete(k);
  return true;
}

// Anyone can send a header that names another address. Only one that the host itself sets can be believed, such as
// x-vercel-forwarded-for on Vercel. Its name goes in CLIENT_IP_HEADER.
const visitor = (req) => {
  const name = process.env.CLIENT_IP_HEADER?.toLowerCase();
  return String((name && req.headers[name]) || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
};

export const SESSION = {
  modalities: ["slr"],
  slr: {
    model: MODEL,
    sign_activity_detection: { enabled: true, autotrigger: true },
  },
};

// Live signing stays off until someone turns it on. Sign-Speak's terms ask for its written approval of the page first.
export const isOpen = (env = process.env) => env.SIGNING_OPEN === "1" && Boolean(env.SIGN_SPEAK_API_KEY);

export async function openSession({ who, env = process.env, fetch: get = fetch, allow = allowed }) {
  if (!isOpen(env)) return { status: 503, body: { reason: "not-open" } };
  const key = env.SIGN_SPEAK_API_KEY;
  if (!allow(who)) return { status: 429, body: { reason: "too-many" } };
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
  const { status, body } = await openSession({ who: visitor(req) });
  reply(status, body);
}
