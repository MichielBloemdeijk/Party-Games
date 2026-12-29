/** How two pages find each other and talk directly. The meeting point only passes on the first few messages. */
export interface Link { send(b: Uint8Array<ArrayBuffer>): void; close(): void; onData: (b: ArrayBuffer) => void; onClose: () => void }
interface Signal { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }

const meetUrl = (code: string, as: string) => `${location.origin.replace(/^http/, "ws")}/meet/${code}?as=${as}`;
/** Without these only phones on the same network find each other. */
const config = (): RTCConfiguration => ({ iceServers: (window as { partyIce?: RTCIceServer[] }).partyIce ?? [] });

function wire(pc: RTCPeerConnection, ch: RTCDataChannel, up: (l: Link) => void): void {
  let over = false;
  const link: Link = { send: (b) => { if (ch.readyState === "open") ch.send(b); }, close: () => end(), onData: () => {}, onClose: () => {} };
  const end = () => { if (over) return; over = true; clearTimeout(lost); ch.close(); pc.close(); link.onClose(); };
  let lost = 0;
  ch.binaryType = "arraybuffer";
  ch.onmessage = (e) => { if (e.data instanceof ArrayBuffer) link.onData(e.data); };
  ch.onclose = end;
  ch.onopen = () => up(link);
  if (ch.readyState === "open") up(link);
  // A short gap often repairs itself.
  pc.onconnectionstatechange = () => { clearTimeout(lost); if (pc.connectionState === "failed" || pc.connectionState === "closed") end(); else if (pc.connectionState === "disconnected") lost = window.setTimeout(end, 4000); };
}
/** Takes messages in order, and keeps addresses that come before the description. */
function talker(pc: RTCPeerConnection, send: (s: Signal) => void): (s: Signal) => void {
  const early: RTCIceCandidateInit[] = [];
  let busy = Promise.resolve();
  pc.onicecandidate = (e) => { if (e.candidate) send({ candidate: e.candidate.toJSON() }); };
  return (s) => { busy = busy.then(async () => {
    if (s.description) {
      await pc.setRemoteDescription(s.description);
      for (const c of early.splice(0)) await pc.addIceCandidate(c);
      if (s.description.type === "offer") { await pc.setLocalDescription(); send({ description: pc.localDescription!.toJSON() }); }
    } else if (s.candidate) { if (pc.remoteDescription) await pc.addIceCandidate(s.candidate); else early.push(s.candidate); }
  }).catch((e) => console.warn("Connecting went wrong", e)); };
}

/** The phone that has the game. Keeps the door open for as long as the page is. */
export function receive(code: string, key: string, joined: (l: Link) => void, state: (open: boolean) => void, taken: () => void, name = ""): void {
  const guests = new Map<number, (s: Signal) => void>();
  let wait = 500;
  const open = () => {
    const ws = new WebSocket(`${meetUrl(code, "host")}&key=${key}&name=${encodeURIComponent(name)}`);
    ws.onopen = () => { wait = 500; state(true); };
    ws.onclose = (e) => { state(false); if (e.code === 4001) return taken(); setTimeout(open, wait); wait = Math.min(10_000, wait * 2); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as { from: number; come?: true; gone?: true; signal?: Signal };
      if (m.gone) { guests.delete(m.from); return; }
      if (m.signal) { guests.get(m.from)?.(m.signal); return; }
      const pc = new RTCPeerConnection(config()), say = (signal: Signal) => { if (ws.readyState === 1) ws.send(JSON.stringify({ to: m.from, signal })); };
      guests.set(m.from, talker(pc, say));
      wire(pc, pc.createDataChannel("party"), joined);
      setTimeout(() => { if (pc.connectionState !== "connected") pc.close(); }, 20_000);
      void pc.setLocalDescription().then(() => say({ description: pc.localDescription!.toJSON() }));
    };
  };
  open();
}

/** A friend: one try to reach the phone that has the game. */
export function reach(code: string): Promise<Link> {
  return new Promise((done, fail) => {
    const ws = new WebSocket(meetUrl(code, "guest")), pc = new RTCPeerConnection(config());
    const timer = setTimeout(() => no("nobody answered"), 12_000);
    const no = (why: string) => { clearTimeout(timer); ws.close(); pc.close(); fail(new Error(why)); };
    const hear = talker(pc, (signal) => { if (ws.readyState === 1) ws.send(JSON.stringify({ signal })); });
    ws.onmessage = (e) => { const m = JSON.parse(e.data as string) as { signal?: Signal; none?: true }; if (m.none) no("nobody hosts with this code"); else if (m.signal) hear(m.signal); };
    ws.onerror = () => no("the meeting point does not answer");
    pc.ondatachannel = (e) => wire(pc, e.channel, (l) => { clearTimeout(timer); ws.close(); done(l); });
  });
}
