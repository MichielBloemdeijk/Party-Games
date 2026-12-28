/** Pointy-top hex tiles, 2 units flat-to-flat. */
export const MAX_RINGS = 12;
export const HEX_SIZE = 2 / Math.sqrt(3);

export interface Tile { q: number; r: number; x: number; y: number; ring: number; neighbors: number[] }

const key = (q: number, r: number) => `${q},${r}`;
const index = new Map<string, number>();
export const TILES: Tile[] = [];

for (let q = -MAX_RINGS; q <= MAX_RINGS; q++) {
  for (let r = -MAX_RINGS; r <= MAX_RINGS; r++) {
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (ring > MAX_RINGS) continue;
    index.set(key(q, r), TILES.length);
    TILES.push({ q, r, ring, x: 2 * (q + r / 2), y: HEX_SIZE * 1.5 * r, neighbors: [] });
  }
}
for (const t of TILES) {
  for (const [dq, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) {
    const n = index.get(key(t.q + dq, t.r + dr));
    if (n !== undefined) t.neighbors.push(n);
  }
}

/** The same as `index`, but as a table, because bots ask this all the time. */
const WIDE = MAX_RINGS * 2 + 1, FLAT = new Int16Array(WIDE * WIDE).fill(-1);
TILES.forEach((t, i) => { FLAT[(t.q + MAX_RINGS) * WIDE + t.r + MAX_RINGS] = i; });

/** Index of the tile under a point, or -1 outside the arena. */
export function tileAt(x: number, y: number): number {
  const r = y / (HEX_SIZE * 1.5);
  const q = x / 2 - r / 2;
  const s = -q - r;
  let rq = Math.round(q), rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  if (Math.abs(rr) > MAX_RINGS) return -1;
  return FLAT[(rq + MAX_RINGS) * WIDE + rr + MAX_RINGS] ?? -1;
}
