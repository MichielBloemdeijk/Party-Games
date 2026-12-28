import * as THREE from "three";
import { ball, box, cone, cyl, fuse, group, mat, mesh, ring } from "./kit.ts";
import type { Build, Live } from "./pieces.ts";

// The shapes of ../shapes.ts. Most of them are parts of a face.
type P = [number, number];
const flat = (at: P[], thick: number) => new THREE.ExtrudeGeometry(new THREE.Shape(at.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
const way = (at: [number, number, number][], r: number, n = 40, close = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at.map((v) => new THREE.Vector3(...v)), close), n, r, 10, close);
const metal = "#8f9bb3", SKIN = "#ffb59a";
const one = (...o: THREE.Object3D[]): THREE.Group => { const g = group(...o); fuse(g); return g; };

export const SHAPE_COLORS: Record<string, string> = { dome: "#bfe6ff", arch: "#f4f1e8", steps: "#c58b52", spring: "#dfe5ee", gear: "#ffd166", star: "#ffd166", heart: "#ff5470", railing: "#f4efe4", ladder: "#c58b52", sail: "#fff4d6", chimney: "#c8553d", snout: SKIN, mouth: "#e2433f", ear: SKIN, hand: SKIN, legs: "#ff9f43", tail: "#ff9cc6" };
export const SHAPE_BUILD: Record<string, (b: Build) => Live | void> = {
  dome: ({ still, c }) => { still.add(mesh(new THREE.SphereGeometry(0.55, 28, 12, 0, 6.3, 0, Math.PI / 2), c, [0, 0.04, 0], [0, 0, 0], [1, 0.9, 1]), mesh(cyl(0.6, 0.6, 0.08, 28), metal, [0, 0.04, 0])); },
  arch: ({ still, c }) => {
    const s = new THREE.Shape([[-0.85, 0], [-0.85, 1.05]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.absarc(0, 1.05, 0.85, Math.PI, 0, true); s.lineTo(0.85, 0); s.lineTo(0.55, 0); s.lineTo(0.55, 1.05); s.absarc(0, 1.05, 0.55, 0, Math.PI, false); s.lineTo(-0.55, 0);
    still.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.14), c));
  },
  steps: ({ still, c }) => { for (const [i, z] of [0.42, 0, -0.42].entries()) still.add(mesh(box(1, 0.2 * (i + 1), 0.42, 0.02), c, [0, 0.1 * (i + 1), z])); },
  bend: ({ still, c }) => { still.add(mesh(way([[0, 0, 0], [0, 0.25, 0], [0, 0.5, 0.12], [0, 0.55, 0.4], [0, 0.55, 0.6]], 0.2, 20), mat(c, { side: THREE.DoubleSide })), mesh(ring(0.2, 0.035, 18), metal, [0, 0.03, 0], [Math.PI / 2, 0, 0]), mesh(ring(0.2, 0.035, 18), metal, [0, 0.55, 0.58])); },
  spring: ({ live, still, c }) => {
    const s = one(mesh(way(Array.from({ length: 49 }, (_, i): [number, number, number] => [Math.sin(i * 0.65) * 0.22, 0.06 + i * 0.0165, Math.cos(i * 0.65) * 0.22]), 0.035, 120), mat(c, { metalness: 0.6, roughness: 0.3 }))), top = one(mesh(cyl(0.27, 0.27, 0.06, 22), metal, [0, 0.03, 0]));
    still.add(mesh(cyl(0.27, 0.27, 0.05, 22), metal, [0, 0.025, 0])); top.position.y = 0.88; live.add(s, top);
    return { tick: (_dt, a) => { const k = 1 + Math.sin(a.t * 3.2) * 0.07 + (a.engines ? Math.sin(a.t * 26) * 0.05 : 0); s.scale.y = k; top.position.y = 0.88 * k; } };
  },
  gear: ({ live, c }) => {
    const g = one(mesh(cyl(0.44, 0.44, 0.14, 28), c, [0, 0.08, 0]), mesh(cyl(0.16, 0.16, 0.18, 18), metal, [0, 0.09, 0]), ...Array.from({ length: 10 }, (_, i) => mesh(box(0.16, 0.14, 0.2, 0.02), c, [Math.sin(i * 0.628) * 0.49, 0.08, Math.cos(i * 0.628) * 0.49], [0, i * 0.628, 0])));
    live.add(g);
    return { tick: (dt, a) => { g.rotation.y += dt * (a.engines ? 4 : 0.5); } };
  },
  star: ({ still, c }) => { still.add(mesh(flat(Array.from({ length: 10 }, (_, i): P => [Math.sin(i * 0.628) * (i % 2 ? 0.24 : 0.52), Math.cos(i * 0.628) * (i % 2 ? 0.24 : 0.52)]), 0.1), c)); },
  heart: ({ still, c }) => { still.add(mesh(flat(Array.from({ length: 30 }, (_, i): P => { const t = (i / 30) * 6.283; return [0.031 * 16 * Math.sin(t) ** 3, 0.031 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 0.05]; }), 0.1), c)); },
  railing: ({ still, c }) => { for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) still.add(mesh(box(0.16, 0.7, 0.05, 0.01), c, [x, 0.35, 0]), mesh(cone(0.113, 0.13, 4), mat(c, { flatShading: true }), [x, 0.765, 0], [0, Math.PI / 4, 0], [1, 1, 0.32])); for (const y of [0.25, 0.55]) still.add(mesh(box(1.5, 0.08, 0.05, 0.01), c, [0, y, -0.05])); },
  ladder: ({ still, c }) => { for (const x of [-0.22, 0.22]) still.add(mesh(box(0.06, 1.9, 0.08, 0.015), c, [x, 0.95, 0])); for (let i = 0; i < 7; i++) still.add(mesh(cyl(0.028, 0.028, 0.44, 8), c, [0, 0.18 + i * 0.26, 0], [0, 0, Math.PI / 2])); },
  sail: ({ still, live, c }) => {
    still.add(mesh(cyl(0.035, 0.05, 2.1, 10), "#a8733f", [0, 1.05, 0]), mesh(cyl(0.025, 0.025, 1.2, 8), "#a8733f", [0, 0.42, 0.55], [Math.PI / 2, 0, 0]));
    const geo = new THREE.PlaneGeometry(1, 1, 6, 6), p = geo.attributes.position, at: [number, number][] = Array.from({ length: p.count }, (_, i) => [p.getX(i) + 0.5, p.getY(i) + 0.5]);
    live.add(mesh(geo, mat(c, { side: THREE.DoubleSide })));
    let wind = 0.12;
    const blow = () => { at.forEach(([u, v], i) => p.setXYZ(i, Math.sin(u * Math.PI) * Math.sin(v * 2.6) * wind, 0.46 + v * 1.55, 0.05 + u * 1.05 * (1 - v))); p.needsUpdate = true; geo.computeVertexNormals(); };
    blow();
    return { tick: (dt, a) => { wind += ((a.engines ? 0.34 : 0.1 + Math.sin(a.t * 0.8) * 0.05) - wind) * Math.min(1, dt * 3); blow(); } };
  },
  screw: ({ still, live, c }) => {
    still.add(mesh(cyl(0.12, 0.16, 0.36, 16), metal, [0, 0.18, 0]));
    const g = one(mesh(cone(0.11, 0.2, 16), "#ff5a4d", [0, 0.12, 0]), ...[0, 1, 2].map((i) => mesh(box(0.2, 0.03, 0.72, 0.01), c, [Math.sin(i * 2.094) * 0.38, 0, Math.cos(i * 2.094) * 0.38], [0.0, i * 2.094, 0.35])));
    g.position.y = 0.42; live.add(g);
    let v = 1;
    return { tick: (dt, a) => { v += ((a.engines ? 22 : 1.2) - v) * Math.min(1, dt * 2); g.rotation.y += dt * v; } };
  },
  chimney: ({ still, live, c }) => {
    for (let i = 0; i < 5; i++) still.add(mesh(box(0.42 + (i % 2) * 0.03, 0.18, 0.42 + (i % 2) * 0.03, 0.015), c, [0, 0.09 + i * 0.18, 0]));
    still.add(mesh(box(0.54, 0.1, 0.54, 0.02), metal, [0, 0.95, 0]), mesh(box(0.34, 0.02, 0.34, 0.01), "#141726", [0, 1.005, 0]));
    const puffs = [0, 1, 2, 3].map(() => { const m = one(mesh(ball(0.16, 10), "#eef2f8")); live.add(m); return m; });
    return { tick: (_dt, a) => puffs.forEach((m, i) => { const k = (a.t * (a.engines ? 0.7 : 0.25) + i / 4) % 1; m.position.set(Math.sin(k * 5 + i) * 0.14, 0.95 + k * 1.3, k * -0.4); m.scale.setScalar(Math.sin(k * Math.PI) * (0.6 + k)); }) };
  },
  snout: ({ still, live, c }) => {
    still.add(mesh(ball(0.3, 22), c, [0, 0.24, 0], [0, 0, 0], [0.9, 1.15, 0.9]), ...[-1, 1].map((s) => mesh(ball(0.15, 16), c, [s * 0.22, 0.1, 0.05])));
    const drop = one(mesh(ball(0.07, 12), mat("#9fe8b0", { roughness: 0.15 }), [0, 0, 0], [0, 0, 0], [0.8, 1.2, 0.8]));
    live.add(drop);
    // Whoever waits long enough sees it sneeze.
    let was = 0;
    return { tick: (_dt, a) => { const t = a.t % 23, k = Math.min(1, t / 21); drop.position.set(0.1, 0.24, 0.22 + k * 0.12); drop.scale.setScalar(t > 21.6 ? 0.001 : 0.3 + k); if (t > 21.6 && was <= 21.6 && a.me()) { a.spray([0.1, 0.4, 0.3], 24, "#bff0ca", { speed: 4, size: 0.06, life: 0.7, up: 2 }); a.note(700, 0.12, "sawtooth", 300); } was = t; } };
  },
  mouth: ({ still, live, c }) => {
    still.add(mesh(ball(0.5, 22), c, [0, 0.02, 0], [0, 0, 0], [1.25, 0.4, 0.62]), mesh(ball(0.42, 20), "#5a1420", [0, 0.09, 0.02], [0, 0, 0], [1.15, 0.36, 0.46]));
    const jaw = (s: number) => one(...[-2, -1, 0, 1, 2].map((i) => mesh(box(0.15, 0.16, 0.1, 0.03), "#ffffff", [i * 0.155, 0.2 - Math.abs(i) * 0.018, s * (0.17 - Math.abs(i) * 0.02)]))), up = jaw(-1), low = jaw(1);
    live.add(up, low);
    return { tick: (_dt, a) => { const k = Math.max(0, Math.sin(a.t * (a.engines ? 9 : 1.4))) * 0.05; up.position.z = -k + 0.03; low.position.z = k - 0.03; } };
  },
  ear: ({ still, live, c }) => {
    const e = one(mesh(ball(0.3, 20), c, [0, 0.38, 0], [0, 0, 0], [0.85, 1.25, 0.35]), mesh(ball(0.2, 16), "#e8806a", [0, 0.4, 0.07], [0, 0, 0], [0.75, 1.2, 0.3]));
    still.add(mesh(cyl(0.1, 0.14, 0.12, 14), c, [0, 0.05, 0])); live.add(e);
    return { tick: (_dt, a) => { const t = a.t % 7; e.rotation.z = t < 0.6 ? Math.sin(t * 32) * 0.12 : 0; } };
  },
  hand: ({ still, live, c }) => {
    still.add(mesh(cyl(0.13, 0.15, 0.14, 16), "#ffffff", [0, 0.07, 0]), mesh(cyl(0.085, 0.1, 0.4, 14), c, [0, 0.3, 0]));
    const h = one(mesh(box(0.34, 0.34, 0.13, 0.06), c, [0, 0.17, 0]), ...[-0.13, -0.045, 0.045, 0.13].map((x, i) => mesh(new THREE.CapsuleGeometry(0.045, 0.2 - Math.abs(i - 1.4) * 0.03, 4, 10), c, [x, 0.43, 0])), mesh(new THREE.CapsuleGeometry(0.05, 0.14, 4, 10), c, [0.23, 0.2, 0], [0, 0, -0.8]));
    h.position.y = 0.48; live.add(h);
    // It greets whoever comes close.
    let k = 0;
    return { tick: (dt, a) => { const me = a.me(); k += ((me && Math.hypot(me.x, me.z) < 2.6 ? 1 : 0.25) - k) * Math.min(1, dt * 4); h.rotation.z = Math.sin(a.t * (3 + k * 6)) * 0.45 * k; } };
  },
  legs: ({ still, c }) => { for (const s of [-1, 1]) still.add(mesh(ball(0.2, 16), "#fff8ec", [s * 0.28, 0.82, 0], [0, 0, 0], [1, 1.1, 1.1]), mesh(cyl(0.045, 0.045, 0.36, 10), c, [s * 0.28, 0.52, -0.05], [-0.3, 0, 0]), mesh(cyl(0.04, 0.045, 0.36, 10), c, [s * 0.28, 0.2, -0.05], [0.3, 0, 0]), ...[-0.5, 0, 0.5, Math.PI].map((t) => mesh(cone(0.05, 0.3, 8), c, [s * 0.28 + Math.sin(t) * 0.13, 0.05, 0.02 + Math.cos(t) * 0.13], [Math.PI / 2, 0, -t]))); },
  tail: ({ live, c }) => {
    const g = one(mesh(way(Array.from({ length: 30 }, (_, i): [number, number, number] => [Math.sin(i * 0.5) * (0.03 + i * 0.005), i * 0.018, Math.cos(i * 0.5) * (0.03 + i * 0.005)]), 0.045, 70), c));
    live.add(g);
    return { tick: (_dt, a) => { g.rotation.y = Math.sin(a.t * 9) * 0.3; g.rotation.z = Math.sin(a.t * 13) * 0.08; } };
  },
};
