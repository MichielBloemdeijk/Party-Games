/** Shapes that stop players and paint. Nothing here knows about the game. */
export interface Solid {
  /** A ramp rises along its own length, from `lo` to `z1`. */
  kind: "box" | "can" | "ramp";
  /** Middle of the footprint, bottom and top. */
  x: number; y: number; z0: number; z1: number;
  /** Size along and across direction `a`. Cans are `w` wide. */
  w: number; d: number; a: number;
  lo: number;
  look: "block" | "accent" | "crate" | "hedge" | "trunk";
}
export interface Hit { t: number; nx: number; ny: number; nz: number }

export const makeSolid = (s: Partial<Solid>): Solid => ({ kind: "box", x: 0, y: 0, z0: 0, z1: 1, w: 1, d: 1, a: 0, lo: 0, look: "block", ...s });

/** Height of the top at the point of the shape closest to (x, y). */
export function topAt(s: Solid, x: number, y: number): number {
  if (s.kind !== "ramp") return s.z1;
  const u = (x - s.x) * Math.cos(s.a) + (y - s.y) * Math.sin(s.a);
  return s.lo + (s.z1 - s.lo) * Math.max(0, Math.min(1, u / s.w + 0.5));
}

/** A circle against the footprint: the way out and how far, or null. */
export function pushOut(s: Solid, x: number, y: number, r: number): { nx: number; ny: number; depth: number } | null {
  const dx = x - s.x, dy = y - s.y;
  if (s.kind === "can") {
    const d = Math.hypot(dx, dy), depth = s.w / 2 + r - d;
    return depth <= 0 ? null : d > 1e-9 ? { nx: dx / d, ny: dy / d, depth } : { nx: 1, ny: 0, depth };
  }
  const c = Math.cos(s.a), n = Math.sin(s.a), U = s.w / 2, V = s.d / 2;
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

/** Where the line from (ox, oy, oz) along (dx, dy, dz) enters the shape, as a share of the line. `pad` makes the shape bigger. */
export function rayHit(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, pad = 0): Hit | null {
  let t0 = 0, t1 = 1, hx = 0, hy = 0, hz = 0;
  const c = Math.cos(s.a), n = Math.sin(s.a), px = ox - s.x, py = oy - s.y;
  // The shape is everything behind all of its flat sides.
  const side = (nx: number, ny: number, nz: number, dist: number): boolean => {
    const speed = nx * dx + ny * dy + nz * dz;
    if (Math.abs(speed) < 1e-12) return dist <= 0;
    const t = -dist / speed;
    if (speed < 0) { if (t > t0) { t0 = t; hx = nx; hy = ny; hz = nz; } } else if (t < t1) t1 = t;
    return t0 <= t1;
  };
  if (!side(0, 0, -1, s.z0 - pad - oz)) return null;
  if (s.kind === "can") {
    if (!side(0, 0, 1, oz - s.z1 - pad)) return null;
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
    const u = px * c + py * n, v = -px * n + py * c, U = s.w / 2 + pad, V = s.d / 2 + pad;
    if (!side(c, n, 0, u - U) || !side(-c, -n, 0, -u - U) || !side(-n, c, 0, v - V) || !side(n, -c, 0, -v - V)) return null;
    if (s.kind === "ramp") {
      const k = (s.z1 - s.lo) / s.w, l = Math.hypot(k, 1);
      if (!side((-k * c) / l, (-k * n) / l, 1 / l, (oz - s.lo - k * (u + s.w / 2)) / l - pad)) return null;
    } else if (!side(0, 0, 1, oz - s.z1 - pad)) return null;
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
