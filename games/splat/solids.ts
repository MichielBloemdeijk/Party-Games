/** Shapes that stop players and paint. Nothing here knows about the game. */
export interface Solid {
  /** A ramp rises along its own length, from `lo` to `z1`. */
  kind: "box" | "can" | "ramp";
  /** Middle of the footprint, bottom and top. */
  x: number; y: number; z0: number; z1: number;
  /** Size along and across direction `a`. Cans are `w` wide. */
  w: number; d: number; a: number;
  lo: number;
  /** Worked out by `makeSolid`: the cosine and sine of `a`, and a circle around the footprint. */
  readonly c: number; readonly n: number; readonly far: number;
  look: "block" | "accent" | "crate" | "hedge" | "trunk";
}
export interface Hit { t: number; nx: number; ny: number; nz: number }

/** The only way to make one. Written out, because players are made of these and a match makes millions. */
export function makeSolid(s: Partial<Omit<Solid, "c" | "n" | "far">>): Solid {
  const { kind = "box", x = 0, y = 0, z0 = 0, z1 = 1, w = 1, d = 1, a = 0, lo = 0, look = "block" } = s;
  return { kind, x, y, z0, z1, w, d, a, lo, look, c: Math.cos(a), n: Math.sin(a), far: (kind === "can" ? w / 2 : Math.hypot(w, d) / 2) + 1e-6 };
}

/** Height of the top at the point of the shape closest to (x, y). */
export function topAt(s: Solid, x: number, y: number): number {
  if (s.kind !== "ramp") return s.z1;
  const u = (x - s.x) * s.c + (y - s.y) * s.n;
  return s.lo + (s.z1 - s.lo) * Math.max(0, Math.min(1, u / s.w + 0.5));
}

/** A circle against the footprint: the way out and how far, or null. */
export function pushOut(s: Solid, x: number, y: number, r: number): { nx: number; ny: number; depth: number } | null {
  const dx = x - s.x, dy = y - s.y, most = s.far + r;
  if (dx * dx + dy * dy > most * most) return null;
  if (s.kind === "can") {
    const d = Math.hypot(dx, dy), depth = s.w / 2 + r - d;
    return depth <= 0 ? null : d > 1e-9 ? { nx: dx / d, ny: dy / d, depth } : { nx: 1, ny: 0, depth };
  }
  const { c, n } = s, U = s.w / 2, V = s.d / 2;
  const u = dx * c + dy * n, v = -dx * n + dy * c;
  if (Math.abs(u) >= U + r || Math.abs(v) >= V + r) return null;
  let nu = u - Math.max(-U, Math.min(U, u)), nv = v - Math.max(-V, Math.min(V, v)), depth: number;
  const d = Math.hypot(nu, nv);
  if (d >= r && d > 0) return null;
  if (d > 1e-9) { nu /= d; nv /= d; depth = r - d; }
  else {
    // The centre is inside: leave through the nearest side.
    const eu = U - Math.abs(u), ev = V - Math.abs(v);
    if (eu < ev) { nu = u >= 0 ? 1 : -1; nv = 0; depth = r + eu; } else { nu = 0; nv = v >= 0 ? 1 : -1; depth = r + ev; }
  }
  return { nx: nu * c - nv * n, ny: nu * n + nv * c, depth };
}

// The part of a line that is inside a shape so far, and the side where it came in. Out here, because making
// a function inside rayHit for every line took almost half of the server's time.
let t0 = 0, t1 = 1, hx = 0, hy = 0, hz = 0;
/** The shape is everything behind all of its flat sides. `speed` is how fast the line goes through this one. */
function side(speed: number, nx: number, ny: number, nz: number, dist: number): boolean {
  if (Math.abs(speed) < 1e-12) return dist <= 0;
  const t = -dist / speed;
  if (speed < 0) { if (t > t0) { t0 = t; hx = nx; hy = ny; hz = nz; } } else if (t < t1) t1 = t;
  return t0 <= t1;
}

/** Does a line from (px, py) along (dx, dy) stay further than this from the middle? Most do, and this is quick to see. */
export function passes(px: number, py: number, dx: number, dy: number, far: number): boolean {
  const len = dx * dx + dy * dy, k = len > 0 ? Math.max(0, Math.min(1, -(px * dx + py * dy) / len)) : 0, x = px + dx * k, y = py + dy * k;
  return x * x + y * y > far * far;
}

/** Where the line from (ox, oy, oz) along (dx, dy, dz) enters the shape, as a share of the line. `pad` makes the shape bigger. */
export function rayHit(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, pad = 0): Hit | null {
  const px = ox - s.x, py = oy - s.y;
  // The corner of a box with a border sticks out a bit more than the border is wide.
  if (passes(px, py, dx, dy, s.far + pad * 1.5)) return null;
  t0 = hx = hy = hz = 0;
  t1 = 1;
  if (!side(-dz, 0, 0, -1, s.z0 - pad - oz)) return null;
  if (s.kind === "can") {
    if (!side(dz, 0, 0, 1, oz - s.z1 - pad)) return null;
    const R = s.w / 2 + pad, A = dx * dx + dy * dy, B = px * dx + py * dy, C = px * px + py * py - R * R;
    if (A < 1e-12) { if (C > 0) return null; }
    else {
      const D = B * B - A * C;
      if (D <= 0) return null;
      const q = Math.sqrt(D), a = (-B - q) / A;
      t1 = Math.min(t1, (-B + q) / A);
      if (a > t0) { t0 = a; hx = (px + dx * a) / R; hy = (py + dy * a) / R; hz = 0; }
      if (t0 > t1) return null;
    }
  } else {
    const { c, n } = s, along = c * dx + n * dy, across = -n * dx + c * dy, u = px * c + py * n, v = -px * n + py * c, U = s.w / 2 + pad, V = s.d / 2 + pad;
    if (!side(along, c, n, 0, u - U) || !side(-along, -c, -n, 0, -u - U) || !side(across, -n, c, 0, v - V) || !side(-across, n, -c, 0, -v - V)) return null;
    if (s.kind === "ramp") {
      const k = (s.z1 - s.lo) / s.w, l = Math.hypot(k, 1);
      if (!side((-k * c * dx) / l + (-k * n * dy) / l + dz / l, (-k * c) / l, (-k * n) / l, 1 / l, (oz - s.lo - k * (u + s.w / 2)) / l - pad)) return null;
    } else if (!side(dz, 0, 0, 1, oz - s.z1 - pad)) return null;
  }
  // Started inside.
  if (!hx && !hy && !hz) return { t: 0, nx: 0, ny: 0, nz: 1 };
  return { t: t0, nx: hx, ny: hy, nz: hz };
}

/** The first shape on a line, or the ground. */
export function castRay<S extends Solid>(solids: Iterable<S>, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, pad = 0): (Hit & { solid: S | null }) | null {
  let best: (Hit & { solid: S | null }) | null = null;
  if (oz + dz < pad && dz < 0) best = { t: Math.max(0, (pad - oz) / dz), nx: 0, ny: 0, nz: 1, solid: null };
  for (const s of solids) {
    const hit = rayHit(s, ox, oy, oz, dx, dy, dz, pad);
    if (hit && hit.t < (best?.t ?? 2)) best = { ...hit, solid: s };
  }
  return best;
}
