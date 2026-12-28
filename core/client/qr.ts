/**
 * The address of the game as a square that a phone can read. Only what this needs: letters of one byte each,
 * the middle-low level of repair (M), and up to 106 of them.
 */
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
/** For version 1 to 6: all bytes, bytes for repair in each block, and how many blocks. */
const KINDS = [[26, 10, 1], [44, 16, 1], [70, 26, 1], [100, 18, 2], [134, 24, 2], [172, 16, 4]] as const;

function repair(data: number[], n: number): number[] {
  let poly = [1];
  for (let i = 0; i < n; i++) { const next = new Array<number>(poly.length + 1).fill(0); poly.forEach((c, k) => { next[k] ^= c; if (c) next[k + 1] ^= EXP[LOG[c] + i]; }); poly = next; }
  const rest = [...data, ...new Array<number>(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) poly.forEach((c, k) => { if (c) rest[i + k] ^= EXP[LOG[c] + LOG[f]]; }); }
  return rest.slice(data.length);
}
/** Rows of dark (true) and light squares, or null when the text is too long. */
export function qr(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)], v = KINDS.findIndex(([all, ec, blocks]) => all - ec * blocks >= bytes.length + 2) + 1;
  if (!v) return null;
  const [all, ec, blocks] = KINDS[v - 1], room = all - ec * blocks, size = 17 + v * 4;
  // ---- the text, and what repairs it
  const bits = [0, 1, 0, 0, ...Array.from({ length: 8 }, (_, i) => bytes.length >> (7 - i) & 1), ...bytes.flatMap((b) => Array.from({ length: 8 }, (_, i) => b >> (7 - i) & 1))];
  for (let i = 0; i < 4 && bits.length < room * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a << 1 | b, 0));
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 17 : 236);
  const each = Math.floor(room / blocks), long = room % blocks, parts: number[][] = []; let from = 0;
  for (let i = 0; i < blocks; i++) { const n = each + (i >= blocks - long ? 1 : 0); parts.push(data.slice(from, from + n)); from += n; }
  const fix = parts.map((p) => repair(p, ec)), stream: number[] = [];
  for (let i = 0; i <= each; i++) for (const p of parts) if (i < p.length) stream.push(p[i]);
  for (let i = 0; i < ec; i++) for (const p of fix) stream.push(p[i]);
  // ---- the fixed parts
  const m = Array.from({ length: size }, () => new Array<boolean>(size).fill(false)), set = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const put = (y: number, x: number, on: boolean) => { if (y >= 0 && x >= 0 && y < size && x < size) { m[y][x] = on; set[y][x] = true; } };
  for (const [cy, cx] of [[3, 3], [3, size - 4], [size - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); put(cy + y, cx + x, d !== 2 && d !== 4); }
  if (v > 1) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(size - 7 + y, size - 7 + x, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  for (let i = 8; i < size - 8; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  const form = (mask: number, draw: boolean) => {
    let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const code = (mask << 10 | r) ^ 0x5412, bit = (i: number) => draw && (code >> i & 1) === 1;
    for (let i = 0; i <= 5; i++) put(i, 8, bit(i)); put(7, 8, bit(6)); put(8, 8, bit(7)); put(8, 7, bit(8)); for (let i = 9; i < 15; i++) put(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) put(8, size - 1 - i, bit(i)); for (let i = 8; i < 15; i++) put(size - 15 + i, 8, bit(i)); put(size - 8, 8, true);
  };
  form(0, false);
  // ---- the text goes up and down in columns of two
  let k = 0;
  for (let right = size - 1; right > 0; right -= 2) { if (right === 6) right = 5; for (let i = 0; i < size; i++) { const y = (right + 1 & 2) === 0 ? size - 1 - i : i; for (const x of [right, right - 1]) if (!set[y][x]) { m[y][x] = k < stream.length * 8 && (stream[k >> 3] >> (7 - (k & 7)) & 1) === 1; k++; } } }
  // ---- the mask that makes the calmest picture
  const masks = [(y: number, x: number) => (x + y) % 2, (y: number) => y % 2, (_: number, x: number) => x % 3, (y: number, x: number) => (x + y) % 3, (y: number, x: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (y: number, x: number) => x * y % 2 + x * y % 3, (y: number, x: number) => (x * y % 2 + x * y % 3) % 2, (y: number, x: number) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = (i: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!set[y][x] && masks[i](y, x) === 0) m[y][x] = !m[y][x]; };
  let best = 0, least = Infinity;
  for (let i = 0; i < 8; i++) {
    flip(i); form(i, true); let bad = 0, dark = 0;
    for (const turn of [false, true]) for (let y = 0; y < size; y++) { let run = 0, last = false; for (let x = 0; x < size; x++) { const on = turn ? m[x][y] : m[y][x]; if (!turn && on) dark++; run = x && on === last ? run + 1 : 1; last = on; if (run === 5) bad += 3; else if (run > 5) bad++; } }
    for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) if (m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) bad += 3;
    bad += Math.floor(Math.abs(dark / size / size * 20 - 10)) * 10;
    if (bad < least) { least = bad; best = i; }
    flip(i);
  }
  flip(best); form(best, true);
  return m;
}
/** The same as a drawing. */
export function qrImage(text: string): SVGSVGElement | null {
  const m = qr(text); if (!m) return null;
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), n = m.length + 4;
  s.setAttribute("viewBox", `0 0 ${n} ${n}`); s.setAttribute("class", "qr"); s.setAttribute("shape-rendering", "crispEdges"); s.setAttribute("role", "img"); s.setAttribute("aria-label", "Scan to join");
  s.innerHTML = `<rect width="${n}" height="${n}" rx="1.4" fill="#fff"/><path fill="#1b1240" d="${m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 2} ${y + 2}h1v1h-1z` : ""))).join("")}"/>`;
  return s;
}
