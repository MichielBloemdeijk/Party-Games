// Runs before anything else on every page of the phone version. The page thinks that it talks to a server, but
// ?host=CODE has the game itself (in a worker), and ?join=CODE talks to the phone that does.
import { ANSWER, ASK, CLOSE, DATA, GO, KEEP, MINE, OPEN, OPENED, WAIT, json, pack, parse, unpacker, type Packet } from "./frames.ts";
import { reach, receive, type Link } from "./link.ts";
import { pack as packCookies } from "./moving.ts";
import { playerCode, save, saved } from "../core/client/player.ts";
import { useSafe } from "./safe.ts";
import { readBook, writeBook, type Book } from "./book.ts";

const q = new URLSearchParams(location.search), hosting = q.has("host"), joining = q.get("join") ?? "";
const RealSocket = window.WebSocket, realFetch = window.fetch.bind(window);
const OURS = /^\/(play\/|(games|achievements|boards|practised|player|results|loot)$)/;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const random = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => LETTERS[b % 32]).join("");

/** What the page around the games hears: the connection came or went, somebody came in, or the host went to another game.
 * `run` is another one after the host loaded their page again. `wait` is 1 while the host is away, and 2 while the games wait for everybody to come back. `again` says that there are games to go on with. */
export interface LinkNews { up?: boolean; why?: string; guests?: number; go?: string; run?: string; wait?: number; again?: boolean }
/** What a page inside this one uses: a round of another game, or a visit. It has a connection only through us. */
interface Net { up(): Promise<unknown>; send(what: number, id: number, body: Uint8Array): void; next(): number; me: { code: string }; answers: Map<number, (p: Packet) => void>; sockets: Map<number, { take(p: Packet): void; end(code: number, reason: string): void; gone(): boolean }> }
const around = ((): Net | null => { try { return window.parent === window ? null : (window.parent as { partyNet?: Net }).partyNet ?? null; } catch { return null; } })();

// A name with a PIN is kept by a server, and there is none. So nobody is asked to log in: everybody is whoever their own phone says.
save("later", "1");
if (around) useSafe(); else packCookies(playerCode, readBook(playerCode));

if (around || hosting || joining) {
  let link: Link | null = null, trying: Promise<Link> | null = null, last = 0;
  /** For tests: what came in, and the longest silence between two packets in ms. */
  const seen = { packets: 0, bytes: 0, gap: 0, at: 0 };
  (window as { partySeen?: typeof seen }).partySeen = seen;
  (window as { partyBreak?: () => void }).partyBreak = () => link?.close();
  const answers: Net["answers"] = around?.answers ?? new Map(), sockets: Net["sockets"] = around?.sockets ?? new Map();
  const start = hosting ? host : () => reach(joining);
  /** For the page around the games, see shell.ts. It may start to listen later, so it finds what it missed here. */
  const news: LinkNews[] = (window as { partyNews?: LinkNews[] }).partyNews = [];
  const tell = (detail: LinkNews) => { news.push(detail); dispatchEvent(new CustomEvent("party-link", { detail })); };
  /** Whoever hosts has to know what we have already. Our phone keeps it, see book.ts. */
  const me = around?.me ?? { code: "" }, showBook = (by: Net["send"]) => by(MINE, 0, json({ code: playerCode, book: readBook(playerCode) }));
  const upHere = (): Promise<Link> => trying ??= start().then((l) => {
    link = l;
    l.onData = unpacker((p) => { if (p.what === ANSWER) { answers.get(p.id)?.(p); answers.delete(p.id); } else if (p.what === GO) tell(parse<LinkNews>(p.body)); else if (p.what === KEEP) { const { code, news } = parse<{ code: string; news: Partial<Book> }>(p.body); writeBook(code, news); if (code === playerCode) packCookies(code, readBook(code)); } else if (p.what === WAIT) tell({ wait: parse<number>(p.body) }); else { const s = sockets.get(p.id); if (s?.gone()) { sockets.delete(p.id); send(CLOSE, p.id, json({ code: 1001, reason: "" })); } else s?.take(p); } });
    me.code = playerCode; showBook(sendHere); tell({ up: true });
    l.onClose = () => { link = null; trying = null; tell({ up: false, why: "the connection broke" }); for (const s of [...sockets.values()]) s.end(1006, ""); };
    return l;
  }, (e) => { trying = null; tell({ up: false, why: e instanceof Error ? e.message : String(e) }); throw e; });
  const sendHere = (what: number, id: number, body: Uint8Array) => { if (link) for (const part of pack(what, id, body)) link.send(part); };
  const up = around ? around.up : upHere, send = around ? around.send : sendHere, next = around ? around.next : () => ++last;
  (window as { partyNet?: Net }).partyNet = { up, send, next, me, answers, sockets };
  // A page that goes away takes its sockets with it.
  const mine = new Set<Socket>();
  addEventListener("pagehide", (e) => { if (!e.persisted) for (const s of [...mine]) s.leave(); });

  class Socket extends EventTarget {
    static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
    readyState = 0; binaryType = "arraybuffer"; bufferedAmount = 0; protocol = ""; extensions = ""; url: string;
    onopen: ((e: Event) => void) | null = null; onmessage: ((e: MessageEvent) => void) | null = null; onclose: ((e: CloseEvent) => void) | null = null; onerror: ((e: Event) => void) | null = null;
    private id = next();
    constructor(url: string | URL) {
      super();
      this.url = String(url);
      const { pathname, search } = new URL(this.url);
      sockets.set(this.id, this); mine.add(this);
      up().then(() => { if (this.readyState === 0) send(OPEN, this.id, json({ url: pathname + search })); }, (e) => { console.warn("No connection:", e); this.end(1006, ""); });
    }
    gone(): boolean { return window.closed; }
    leave() { if (this.readyState === 3) return; send(CLOSE, this.id, json({ code: 1001, reason: "" })); this.readyState = 3; sockets.delete(this.id); }
    private tell(e: Event) { this.dispatchEvent(e); (this as unknown as Record<string, ((e: Event) => void) | null>)[`on${e.type}`]?.(e); }
    take(p: Packet) {
      if (p.what === OPENED) { this.readyState = 1; this.tell(new Event("open")); }
      else if (p.what === DATA) { const now = performance.now(); if (seen.at) seen.gap = Math.max(seen.gap, now - seen.at); seen.at = now; seen.packets++; seen.bytes += p.body.length; const own = new Uint8Array(p.body.length); own.set(p.body); this.tell(new MessageEvent("message", { data: own.buffer })); }
      else if (p.what === CLOSE) { const { code, reason } = parse<{ code: number; reason: string }>(p.body); this.end(code, reason); }
    }
    end(code: number, reason: string) {
      if (this.readyState === 3) return;
      this.readyState = 3; sockets.delete(this.id); mine.delete(this);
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
    const id = next(), body = init?.body;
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
  // Somebody can become somebody else in the menu.
  if (around) void up().then(() => { if (me.code !== playerCode) { me.code = playerCode; showBook(send); } }, () => {});
  else void up().catch((e) => console.warn("No connection yet:", e));
}

/** This page has the game. A round or a visit inside it is a page of its own, and uses the one around it. */
async function host(): Promise<Link> {
  let code = q.get("host") ?? "";
  if (!/^[A-Z2-9]{6}$/.test(code)) { code = random(6); q.set("host", code); history.replaceState(null, "", `${location.pathname}?${q}${location.hash}`); }
  // Only whoever opened this room first can open it again.
  const kept = `door:${code}`; let key = ""; try { key = localStorage.getItem(kept) ?? ""; } catch { /* private browsing */ }
  if (!key) { key = random(20); try { localStorage.setItem(kept, key); } catch { /* private browsing */ } }
  const worker = new Worker("/phone/host.js", { type: "module" }), links = new Map<number, Link>();
  let n = 0, wait = 0;
  const share = (l: Link, what: number, v: unknown) => { for (const b of pack(what, 0, json(v))) l.send(b); }, say = (detail: LinkNews) => { (window as { partyNews?: LinkNews[] }).partyNews?.push(detail); dispatchEvent(new CustomEvent<LinkNews>("party-link", { detail })); };
  const ends: Link = { send: (b) => worker.postMessage({ from: 0, data: b.buffer }, [b.buffer]), close: () => {}, onData: () => {}, onClose: () => {} };
  await new Promise<void>((ready, fail) => {
    worker.onerror = (e) => { console.error("The game stopped", e.message, e.filename, e.lineno); fail(new Error(e.message)); };
    worker.onmessage = ({ data: m }) => {
      if (m.ready) { if (m.again) say({ again: true }); ready(); }
      else if (m.wait !== undefined) { wait = m.wait; say({ wait }); for (const l of links.values()) share(l, WAIT, wait); }
      else if (m.took !== undefined) ((window as { partyTook?: number[] }).partyTook ??= []).push(m.took);
      else if (m.pace) (window as { partyPace?: unknown }).partyPace = m.pace;
      else if (m.to === 0) ends.onData(m.data);
      else if (m.data) links.get(m.to)?.send(new Uint8Array(m.data));
      else links.get(m.to)?.close();
    };
    worker.postMessage({ start: { address: (window as { partyAddress?: string }).partyAddress ?? location.origin, code } });
  });
  // Everybody goes where the host goes.
  let place = "";
  const run = random(8), go = (l: Link) => share(l, GO, { go: place, run }), count = () => dispatchEvent(new CustomEvent<LinkNews>("party-link", { detail: { guests: links.size } }));
  (window as { partyGo?: (to: string) => void }).partyGo = (to) => { place = to; for (const l of links.values()) go(l); };
  receive(code, key, (l) => {
    const id = ++n;
    links.set(id, l); share(l, WAIT, wait); go(l); count();
    l.onData = (data) => worker.postMessage({ from: id, data }, [data]);
    l.onClose = () => { links.delete(id); count(); worker.postMessage({ from: id, gone: true }); };
  }, () => {}, () => { q.set("host", ""); location.search = String(q); }, saved("name"));
  // A phone stops a page that nobody sees, so the games wait. A computer goes on, and there the host may well look at something else.
  const phone = matchMedia("(pointer: coarse)").matches, look = () => { if (phone) worker.postMessage({ away: document.hidden }); };
  document.addEventListener("visibilitychange", look);
  if (document.hidden) look();
  // While the browser asks if you really want to go, there is time to write everything down.
  for (const e of ["beforeunload", "pagehide"]) addEventListener(e, () => worker.postMessage({ keep: true }));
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
