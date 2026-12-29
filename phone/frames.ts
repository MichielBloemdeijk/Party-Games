/**
 * What goes over a link between two pages: small packets that carry requests and sockets, as if there were a server.
 * A packet is [what, more, id (4 bytes)] and then its content. Long content goes in parts, because a data channel has a limit.
 */
export const ASK = 1, ANSWER = 2, OPEN = 3, OPENED = 4, DATA = 5, CLOSE = 6, GO = 7, WAIT = 8, MINE = 9, KEEP = 10;
export interface Packet { what: number; id: number; body: Uint8Array<ArrayBuffer> }
const HEAD = 6, PART = 16 * 1024 - HEAD, MAX = 4 * 1024 * 1024;
const text = new TextEncoder(), read = new TextDecoder();
export const json = (v: unknown): Uint8Array<ArrayBuffer> => text.encode(JSON.stringify(v)) as Uint8Array<ArrayBuffer>;
export const parse = <T>(b: Uint8Array): T => JSON.parse(read.decode(b)) as T;

export function* pack(what: number, id: number, body: Uint8Array): Generator<Uint8Array<ArrayBuffer>> {
  let at = 0;
  do {
    const part = body.subarray(at, at + PART), out = new Uint8Array(HEAD + part.length);
    at += PART;
    out[0] = what; out[1] = Number(at < body.length); new DataView(out.buffer).setUint32(2, id); out.set(part, HEAD);
    yield out;
  } while (at < body.length);
}
/** Puts parts together again. Every link needs its own, and its packets have to arrive in order. */
export function unpacker(got: (p: Packet) => void): (raw: ArrayBuffer) => void {
  let parts: Uint8Array<ArrayBuffer>[] = [], size = 0;
  return (raw) => {
    if (raw.byteLength < HEAD) return;
    const b = new Uint8Array(raw), body = b.subarray(HEAD);
    parts.push(body); size += body.length;
    if (size > MAX) { parts = []; size = 0; throw new Error("Too much at once"); }
    if (b[1]) return;
    let all = body;
    if (parts.length > 1) { all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } }
    parts = []; size = 0;
    got({ what: b[0], id: new DataView(raw).getUint32(2), body: all });
  };
}
