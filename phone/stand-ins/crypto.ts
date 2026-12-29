// The part of node:crypto that the rooms use: a hash that answers at once, which the browser itself does not have.
const K = new Uint32Array(64), START = new Uint32Array(8);
{ let n = 0; for (let p = 2; n < 64; p++) { let prime = true; for (let d = 2; d * d <= p; d++) if (p % d === 0) { prime = false; break; } if (!prime) continue; if (n < 8) START[n] = (p ** 0.5 % 1) * 2 ** 32; K[n++] = (Math.cbrt(p) % 1) * 2 ** 32; } }
const turn = (x: number, n: number) => (x >>> n) | (x << (32 - n));
export function sha256(text: string): string {
  const b = new TextEncoder().encode(text), all = new Uint8Array(((b.length + 72) >> 6) << 6), v = new DataView(all.buffer), h = START.slice(), w = new Uint32Array(64);
  all.set(b); all[b.length] = 0x80; v.setUint32(all.length - 4, b.length * 8);
  for (let at = 0; at < all.length; at += 64) {
    for (let i = 0; i < 64; i++) w[i] = i < 16 ? v.getUint32(at + i * 4) : w[i - 16] + (turn(w[i - 15], 7) ^ turn(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (turn(w[i - 2], 17) ^ turn(w[i - 2], 19) ^ (w[i - 2] >>> 10));
    let [a, c, d, e, f, g, i2, j] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (j + (turn(f, 6) ^ turn(f, 11) ^ turn(f, 25)) + ((f & g) ^ (~f & i2)) + K[i] + w[i]) | 0, t2 = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
      j = i2; i2 = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0;
    }
    [a, c, d, e, f, g, i2, j].forEach((x, i) => { h[i] += x; });
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}
export const createHash = (_kind: string) => { let all = ""; const h = { update(t: string) { all += t; return h; }, digest: (_how: string) => sha256(all) }; return h; };
export const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const timingSafeEqual = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
/** Only signs the passes of people who logged in, and that needs a server. */
export const createHmac = (): never => { throw new Error("no logins here"); };
export default { createHash, createHmac, randomBytes, timingSafeEqual };
