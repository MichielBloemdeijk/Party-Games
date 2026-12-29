// Runs before anything else on every page of the phone version. The page thinks that it talks to a server, but
// ?host=CODE has the game itself (in a worker), and ?join=CODE talks to the phone that does.
import { ANSWER, ASK, CLOSE, DATA, OPEN, OPENED, json, pack, parse, unpacker, type Packet } from "./frames.ts";
import { reach, receive, type Link } from "./link.ts";

const q = new URLSearchParams(location.search), hosting = q.has("host"), joining = q.get("join") ?? "";
const RealSocket = window.WebSocket, realFetch = window.fetch.bind(window);
const OURS = /^\/(play\/|(games|achievements|boards|practised|player|results)$)/;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const random = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => LETTERS[b % 32]).join("");

if (hosting || joining) {
  let link: Link | null = null, trying: Promise<Link> | null = null, last = 0;
  /** For tests: what came in, and the longest silence between two packets in ms. */
  const seen = { packets: 0, bytes: 0, gap: 0, at: 0 };
  (window as { partySeen?: typeof seen }).partySeen = seen;
  const answers = new Map<number, (p: Packet) => void>(), sockets = new Map<number, Socket>();
  const start = hosting ? host : () => reach(joining);
  const up = (): Promise<Link> => trying ??= start().then((l) => {
    link = l;
    l.onData = unpacker((p) => { if (p.what === ANSWER) { answers.get(p.id)?.(p); answers.delete(p.id); } else sockets.get(p.id)?.take(p); });
    l.onClose = () => { link = null; trying = null; for (const s of [...sockets.values()]) s.end(1006, ""); };
    return l;
  }, (e) => { trying = null; throw e; });
  const send = (what: number, id: number, body: Uint8Array) => { if (link) for (const part of pack(what, id, body)) link.send(part); };

  class Socket extends EventTarget {
    static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
    readyState = 0; binaryType = "arraybuffer"; bufferedAmount = 0; protocol = ""; extensions = ""; url: string;
    onopen: ((e: Event) => void) | null = null; onmessage: ((e: MessageEvent) => void) | null = null; onclose: ((e: CloseEvent) => void) | null = null; onerror: ((e: Event) => void) | null = null;
    private id = ++last;
    constructor(url: string | URL) {
      super();
      this.url = String(url);
      const { pathname, search } = new URL(this.url);
      sockets.set(this.id, this);
      up().then(() => { if (this.readyState === 0) send(OPEN, this.id, json({ url: pathname + search })); }, (e) => { console.warn("No connection:", e); this.end(1006, ""); });
    }
    private tell(e: Event) { this.dispatchEvent(e); (this as unknown as Record<string, ((e: Event) => void) | null>)[`on${e.type}`]?.(e); }
    take(p: Packet) {
      if (p.what === OPENED) { this.readyState = 1; this.tell(new Event("open")); }
      else if (p.what === DATA) { const now = performance.now(); if (seen.at) seen.gap = Math.max(seen.gap, now - seen.at); seen.at = now; seen.packets++; seen.bytes += p.body.length; this.tell(new MessageEvent("message", { data: p.body.slice().buffer })); }
      else if (p.what === CLOSE) { const { code, reason } = parse<{ code: number; reason: string }>(p.body); this.end(code, reason); }
    }
    end(code: number, reason: string) {
      if (this.readyState === 3) return;
      this.readyState = 3; sockets.delete(this.id);
      this.tell(new CloseEvent("close", { code, reason, wasClean: code === 1000 }));
    }
    send(d: ArrayBuffer | ArrayBufferView | string) { if (this.readyState === 1) send(DATA, this.id, typeof d === "string" ? new TextEncoder().encode(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d)); }
    close(code = 1005, reason = "") { if (this.readyState >= 2) return; send(CLOSE, this.id, json({ code, reason })); this.readyState = 2; setTimeout(() => this.end(code, reason)); }
  }
  window.WebSocket = new Proxy(RealSocket, { construct: (_t, [url, ...rest]) => (new URL(url, location.href).pathname.startsWith("/play/") ? new Socket(url) : new RealSocket(url, ...rest)) });

  window.fetch = async (to, init) => {
    const url = new URL(to instanceof Request ? to.url : String(to), location.href);
    if (url.origin !== location.origin && !url.pathname.startsWith("/play/") || !OURS.test(url.pathname)) return realFetch(to, init);
    await up();
    const id = ++last, body = init?.body;
    const got = await new Promise<Packet>((done, fail) => {
      const stop = () => { answers.delete(id); fail(init?.signal?.reason ?? new DOMException("Too late", "TimeoutError")); };
      const timer = setTimeout(stop, 15_000);
      init?.signal?.addEventListener("abort", stop, { once: true });
      answers.set(id, (p) => { clearTimeout(timer); done(p); });
      send(ASK, id, json({ url: url.pathname + url.search, method: init?.method ?? "GET", body: typeof body === "string" ? body : "" }));
    });
    const { status, value } = parse<{ status: number; value: unknown }>(got.body);
    return new Response(status === 204 ? null : JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  };
  void up().catch((e) => console.warn("No connection yet:", e));
}

/** This page has the game. A round or a visit inside it is a page of its own, and uses the one around it. */
async function host(): Promise<Link> {
  let code = q.get("host") ?? "";
  if (!/^[A-Z2-9]{6}$/.test(code)) { code = random(6); q.set("host", code); history.replaceState(null, "", `${location.pathname}?${q}${location.hash}`); }
  // Only whoever opened this room first can open it again.
  const kept = `door:${code}`; let key = ""; try { key = localStorage.getItem(kept) ?? ""; } catch { /* private browsing */ }
  if (!key) { key = random(20); try { localStorage.setItem(kept, key); } catch { /* private browsing */ } }
  const worker = new Worker("/phone/host.js", { type: "module" }), links = new Map<number, Link>();
  let n = 0;
  const ends: Link = { send: (b) => worker.postMessage({ from: 0, data: b.buffer }, [b.buffer]), close: () => {}, onData: () => {}, onClose: () => {} };
  await new Promise<void>((ready, fail) => {
    worker.onerror = (e) => { console.error("The game stopped", e.message, e.filename, e.lineno); fail(new Error(e.message)); };
    worker.onmessage = ({ data: m }) => {
      if (m.ready) ready();
      else if (m.pace) (window as { partyPace?: unknown }).partyPace = m.pace;
      else if (m.to === 0) ends.onData(m.data);
      else if (m.data) links.get(m.to)?.send(new Uint8Array(m.data));
      else links.get(m.to)?.close();
    };
    worker.postMessage({ start: { address: (window as { partyAddress?: string }).partyAddress ?? location.origin, code } });
  });
  receive(code, key, (l) => {
    const id = ++n;
    links.set(id, l);
    l.onData = (data) => worker.postMessage({ from: id, data }, [data]);
    l.onClose = () => { links.delete(id); worker.postMessage({ from: id, gone: true }); };
  }, () => {}, () => { q.set("host", ""); location.search = String(q); });
  stayAwake();
  return ends;
}
/** The game stops when the screen goes off. Works on https and on localhost only. */
function stayAwake(): void {
  const ask = () => { if (!document.hidden) navigator.wakeLock?.request("screen").catch(() => {}); };
  ask();
  document.addEventListener("visibilitychange", ask);
  document.addEventListener("pointerdown", ask, { once: true });
}
