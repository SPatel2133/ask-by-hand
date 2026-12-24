// Streams a camera (or any video) to Sign-Speak and reports what was signed.
// Follows https://docs.sign-speak.com/guides/realtime. Hands stay free: recognition starts when the
// person starts signing and ends when they stop.

const API = "https://api.sign-speak.com";

// on: { ready, waiting(position), signing, reading, partial(text), heard({ text, confidence }), failed(reason) }
export async function listen(stream, on, { session = "/api/session", signal } = {}) {
  const res = await fetch(session, { method: "POST", signal });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).reason ?? "session");
  const { secret, iceServers } = await res.json();
  const headers = { Authorization: `Bearer ${secret}` };

  const pc = new RTCPeerConnection({ iceServers });
  const events = pc.createDataChannel("sign-speak-events");
  let url = null, over = false;

  const close = () => {
    if (over) return;
    over = true;
    if (url) fetch(url, { method: "DELETE", headers, keepalive: true }).catch(() => {});
    pc.close();
  };
  const fail = (reason) => { if (!over) { close(); on.failed?.(reason); } };
  signal?.addEventListener("abort", close, { once: true });

  events.onmessage = ({ data }) => {
    if (over) return;
    const e = JSON.parse(data);
    if (e.type === "session.waiting") on.waiting?.(e.queue_position);
    else if (e.type === "session.admitted") on.ready?.();
    else if (e.type === "sign_activity_detection.activity") e.state === "signing" ? on.signing?.() : on.reading?.();
    else if (e.type === "slr.transcript.delta") on.partial?.(e.text);
    else if (e.type === "slr.transcript.done") on.heard?.({ text: (e.text ?? "").trim(), confidence: e.confidence });
    else if (e.type === "error" && e.fatal) fail(e.error.code);
    else if (e.type === "session.ended") fail(e.reason);
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") fail("network"); };

  // The server expects an audio section before the video, even though only the video is used.
  pc.addTransceiver("audio");
  for (const track of stream.getVideoTracks()) pc.addTrack(track, stream);

  // The offer goes out at once. Network routes found later follow in small updates.
  const found = [];
  const send = () => {
    if (!url || !found.length || over) return;
    const byMid = new Map();
    let last = false;
    for (const c of found.splice(0)) {
      if (!c?.candidate) { last = true; continue; }
      byMid.set(c.sdpMid, [...(byMid.get(c.sdpMid) ?? []), `a=${c.candidate}`]);
    }
    const lines = [];
    for (const [mid, list] of byMid) {
      const kind = pc.getTransceivers().find((t) => t.mid === mid)?.receiver.track.kind ?? "audio";
      lines.push(`m=${kind} 9 UDP/TLS/RTP/SAVPF 0`, `a=mid:${mid}`, ...list);
    }
    if (last) lines.push("a=end-of-candidates");
    fetch(url, { method: "PATCH", headers: { ...headers, "Content-Type": "application/trickle-ice-sdpfrag" }, body: lines.join("\r\n") + "\r\n" }).catch(() => {});
  };
  pc.onicecandidate = ({ candidate }) => { found.push(candidate); send(); };

  await pc.setLocalDescription(await pc.createOffer());
  const answer = await fetch(`${API}/v1/realtime/calls`, { method: "POST", signal, headers: { ...headers, "Content-Type": "application/sdp" }, body: pc.localDescription.sdp });
  if (answer.status !== 201) { close(); throw new Error((await answer.json().catch(() => ({}))).error?.code ?? "call"); }
  url = new URL(answer.headers.get("Location"), API).href;
  await pc.setRemoteDescription({ type: "answer", sdp: await answer.text() });
  send();
  // For when the end isn't noticed, for example because the hands stay up.
  const done = () => { if (events.readyState === "open") events.send(JSON.stringify({ type: "slr.stop", event_id: crypto.randomUUID() })); };
  return { close, done };
}
