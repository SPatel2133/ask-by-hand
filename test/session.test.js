import assert from "node:assert/strict";
import { test } from "node:test";
import { allowed, isOpen, openSession } from "../api/session.js";

const env = { SIGNING_OPEN: "1", SIGN_SPEAK_API_KEY: "test-key-not-real" };
const answer = (status, body) => async () => new Response(JSON.stringify(body), { status });

test("live signing is off unless it was turned on and there is a key", () => {
  for (const e of [{}, { SIGNING_OPEN: "1" }, { SIGN_SPEAK_API_KEY: "k" }, { ...env, SIGNING_OPEN: "0" }, { ...env, SIGNING_OPEN: "true" }]) assert.equal(isOpen(e), false);
  assert.equal(isOpen(env), true);
});

test("when it is off, nothing is sent to Sign-Speak", async () => {
  let calls = 0;
  const r = await openSession({ who: "off", env: { ...env, SIGNING_OPEN: "0" }, fetch: async () => { calls++; } });
  assert.deepEqual([r.status, r.body.reason, calls], [503, "not-open", 0]);
});

test("the key never reaches the page, whatever the API says", async () => {
  const cases = [answer(200, { client_secret: { value: "one-time" }, ice_servers: [] }), answer(401, { error: { code: "invalid_api_key", message: env.SIGN_SPEAK_API_KEY } }),
    answer(402, { error: { code: "insufficient_credits" } }), answer(500, {}), async () => new Response("<html>", { status: 502 }), async () => { throw new Error(env.SIGN_SPEAK_API_KEY); }];
  const quiet = console.error; console.error = () => {};
  for (const [i, fetch] of cases.entries()) {
    const r = await openSession({ who: `case-${i}`, env, fetch });
    assert.ok(!JSON.stringify(r).includes(env.SIGN_SPEAK_API_KEY));
    assert.equal(r.status === 200, i === 0);
  }
  console.error = quiet;
});

test("one visitor can't use up everybody's credit", () => {
  const now = Date.now();
  for (let i = 0; i < 12; i++) assert.equal(allowed("greedy", now + i), true);
  assert.equal(allowed("greedy", now + 100), false);
  assert.equal(allowed("someone else", now + 100), true);
  assert.equal(allowed("greedy", now + 61 * 60_000), true);
});

test("any reply that isn't a proper session is a clear 'refused', never a crash", async () => {
  const quiet = console.error; console.error = () => {};
  const odd = ["", "null", "[]", "<html>", "{}", '{"client_secret":null}', '{"client_secret":{}}', '{"client_secret":{"value":7}}', '"text"'];
  for (const status of [200, 201, 403, 500]) for (const [i, body] of odd.entries()) {
    const r = await openSession({ who: `odd-${status}-${i}`, env, fetch: async () => new Response(body, { status }) });
    assert.deepEqual([r.status, r.body.reason], [502, "refused"], `${status} ${body}`);
  }
  const r = await openSession({ who: "ice", env, fetch: answer(200, { client_secret: { value: "once" }, ice_servers: null }) });
  assert.deepEqual(r.body, { secret: "once", iceServers: [] });
  console.error = quiet;
});
