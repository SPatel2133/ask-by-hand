// Streams a camera (or any video) to Sign-Speak and reports what was signed.
// Follows https://docs.sign-speak.com/guides/realtime. Hands stay free: recognition starts when the
// person starts signing and ends when they stop.

const API = "https://api.sign-speak.com";

// on: { waiting(position), ready, signing, reading, heard({ text }), failed(reason) }
export async function listen(stream, on, { session = "api/session", signal } = {}) {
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
    let e;
    try { e = JSON.parse(data); } catch { return; }
    switch (e?.type) {
      case "session.waiting": return on.waiting?.(e.queue_position);
      case "session.admitted": return on.ready?.();
      case "sign_activity_detection.activity": return e.state === "signing" ? on.signing?.() : on.reading?.();
      case "slr.transcript.done": return on.heard?.({ text: String(e.text ?? "").trim() });
      case "error": return e.fatal ? fail(e.error?.code ?? "error") : undefined;
      case "session.ended": return fail(e.reason ?? "ended");
    }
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
  if (over) { fetch(url, { method: "DELETE", headers, keepalive: true }).catch(() => {}); throw new Error("closed"); }
  await pc.setRemoteDescription({ type: "answer", sdp: await answer.text() });
  send();
  // For when the end isn't noticed, for example because the hands stay up.
  const done = () => { if (events.readyState === "open") events.send(JSON.stringify({ type: "slr.stop", event_id: crypto.randomUUID() })); };
  return { close, done };
}
