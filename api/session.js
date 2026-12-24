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

export async function openSession({ who, key = process.env.SIGN_SPEAK_API_KEY, fetch: get = fetch }) {
  if (!key) return { status: 503, body: { reason: "no-key" } };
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
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("client_secrets", res.status, body.error?.code, body.request_id);
    return { status: res.status === 402 || body.error?.code === "quota_exceeded" ? 503 : 502, body: { reason: res.status === 402 ? "no-credit" : "refused" } };
  }
  return { status: 200, body: { secret: body.client_secret.value, iceServers: body.ice_servers ?? [] } };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
  const who = String(req.headers["x-forwarded-for"] ?? req.socket?.remoteAddress ?? "").split(",")[0].trim();
  const { status, body } = await openSession({ who });
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
}
