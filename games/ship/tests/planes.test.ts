import * as THREE from "three";
import { beforeAll, expect, it, vi } from "vitest";

// Two surfaces in the same place flicker through each other. This looks for them in a whole ship, without a browser.

type Hull = typeof import("../client/hull.ts");
let hull: Hull, deck: typeof import("../deck.ts"), kit: typeof import("../client/kit.ts");
beforeAll(async () => {
  const any: unknown = new Proxy(() => {}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 1 }) : k === "getContext" ? () => any : k === Symbol.toPrimitive ? () => 1 : any), set: () => true, apply: () => any });
  vi.stubGlobal("Path2D", class { constructor() { return any as object; } });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {} }));
  vi.stubGlobal("document", { createElement: () => any, addEventListener: () => {}, body: any, documentElement: any });
  vi.stubGlobal("location", { search: "", pathname: "/", href: "http://localhost/", hash: "" }); vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} }); vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {} });
  hull = await import("../client/hull.ts"); deck = await import("../deck.ts"); kit = await import("../client/kit.ts");
});

interface Tri { p: THREE.Vector3[]; n: THREE.Vector3; d: number; c: string; at: THREE.Vector3 }
/** Everything that is not see-through, as triangles of at least a square centimetre. */
function triangles(list: THREE.Object3D[]): Tri[] {
  const out: Tri[] = [];
  for (const o of list) { o.updateMatrixWorld(true); o.traverse((q) => {
    const m = q as THREE.Mesh; if (!m.isMesh || (m.material as THREE.Material).transparent || !(m.material as THREE.Material).colorWrite) return;
    const P = m.geometry.attributes.position, K = m.geometry.attributes.color, ix = m.geometry.index, n = ix ? ix.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(P, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld)), c = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), l = c.length();
      // Nobody sees the bottom of what stands on the floor.
      if (l < 2e-4 || (c.y < -l * 0.9 && Math.abs(v[0].y) < 0.02)) continue;
      c.divideScalar(l); out.push({ p: v, n: c, d: c.dot(v[0]), at: v[0].clone().add(v[1]).add(v[2]).divideScalar(3), c: K ? [0, 1, 2].map((k) => Math.round(K.getComponent(ix ? ix.getX(i) : i, k) * 40)).join() : "" });
    }
  }); }
  return out;
}
/** How much of `a` lies inside `b`, when both are laid flat, in square metres. */
function shared(a: Tri, b: Tri): number {
  const u = a.p[1].clone().sub(a.p[0]).normalize(), v = a.n.clone().cross(u), flat = (t: Tri) => t.p.map((q) => [q.dot(u), q.dot(v)] as [number, number]);
  let poly = flat(a); const clip = flat(b);
  for (let i = 0; i < 3 && poly.length; i++) {
    const [x, y] = clip[i], [x2, y2] = clip[(i + 1) % 3], side = (q: [number, number]) => (x2 - x) * (q[1] - y) - (y2 - y) * (q[0] - x), next: [number, number][] = [];
    poly.forEach((q, k) => { const r = poly[(k + 1) % poly.length], s = side(q), t = side(r); if (s >= 0) next.push(q); if ((s > 0 && t < 0) || (s < 0 && t > 0)) { const f = s / (s - t); next.push([q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f]); } });
    poly = next;
  }
  return Math.abs(poly.reduce((s, q, k) => { const r = poly[(k + 1) % poly.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
}
/** Nobody sees two stones of nearly the same grey flicker. */
const alike = (a: string, b: string): boolean => { const p = a.split(",").map(Number), q = b.split(",").map(Number); return p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) < 8; };
/** Pairs that look the same way, closer than `near`, on top of each other and in different colours. */
function clashes(list: Tri[], near: number): string[] {
  const grid = new Map<string, Tri[]>(), S = 0.25, out = new Map<string, number>(), done = new Set<string>();
  list.forEach((t, id) => {
    const lo = t.p.reduce((a, b) => a.clone().min(b)), hi = t.p.reduce((a, b) => a.clone().max(b)), a = [lo.x, lo.y, lo.z].map((v) => Math.floor((v - near) / S)), b = [hi.x, hi.y, hi.z].map((v) => Math.floor((v + near) / S));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) {
      // Only cells that the plane of the triangle goes through.
      if (Math.abs(t.n.x * (x + 0.5) * S + t.n.y * (y + 0.5) * S + t.n.z * (z + 0.5) * S - t.d) > S * 0.88) continue;
      const k = `${x},${y},${z}`, cell = grid.get(k); if (!cell) { grid.set(k, [t]); continue; }
      for (const o of cell) {
        if (alike(o.c, t.c) || o.n.dot(t.n) < 0.9995 || Math.abs(o.n.dot(t.at) - o.d) > near || Math.abs(t.n.dot(o.at) - t.d) > near) continue;
        const oid = (o as Tri & { id?: number }).id!, key = `${oid},${id}`; if (done.has(key)) continue; done.add(key);
        const m = shared(o, t); if (m > 1e-4) { const w = `${o.c} / ${t.c} looks ${[t.n.x, t.n.y, t.n.z].map((v) => v.toFixed(1))}`, w2 = `${w} at ${t.at.toArray().map((v) => v.toFixed(2))}`; const had = [...out.keys()].find((q) => q.startsWith(w)); out.set(had ?? w2, (out.get(had ?? w2) ?? 0) + m); }
      }
      cell.push(t);
    }
    (t as Tri & { id?: number }).id = id;
  });
  return [...out].filter(([, m]) => m > 0.02).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${(v * 1e4).toFixed(0)} cm2: ${k}`);
}

const SHIP = [{ part: "bathtub", x: 0, y: 0 }, { part: "rocket", x: 0, y: -1 }, { part: "plank", x: 0, y: 1 }, { part: "shed", x: -1, y: 0 }, { part: "bridge", x: 0, y: 2 }];
for (const theme of [0, 1, 2, 3, 4, 5]) it(`has no two surfaces in the same place, with look ${theme}`, () => {
  // Without the smallest things, because there are thousands of them.
  kit.fine.k = 0.49;
  const has = (x: number, y: number) => SHIP.some((r) => r.x === x && r.y === y), color = "#4cc9f0", all: THREE.Object3D[] = [];
  for (const r of SHIP) { const s = hull.shell({ ...r, color: 0, look: 0, theme }, has, color, true); s.obj.position.set(r.x * 3, 0, r.y * 3); all.push(s.obj); }
  if (!theme) all.push(...hull.frame(SHIP, deck.postsOf(SHIP, has).map(([x, y]) => [x * 3, y * 3]), color), ...hull.trimmings(SHIP, color).still);
  expect(clashes(triangles(all), 0.002)).toEqual([]);
}, 60_000);
