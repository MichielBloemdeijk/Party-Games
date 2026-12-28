import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { ART } from "../art.ts";
import { C, H } from "../parts.ts";
import { cellOf, COLS, ROWS } from "./art.ts";
import { frond, leaf, letters, shine, swinging } from "./deco.ts";
import { of } from "./hull.ts";
import { ball, box, cone, cyl, fuse, glow, group, mesh, ring } from "./kit.ts";
import type { Live } from "./pieces.ts";
import { stickerInk } from "./stickers.ts";

// What a theme adds to a room. Nobody can move it, it comes and goes with the theme.

type P3 = [number, number, number];
type Has = (dx: number, dy: number) => boolean;
type Decor = (still: THREE.Group, live: THREE.Group, has: Has, rnd: () => number) => Live | void;
const S = C / 2, BRASS = "#d8a54a", TAU = Math.PI * 2;
/** The walls that are there: a group for each, that looks into the room from the middle of the wall at the floor. */
function walls(to: THREE.Object3D, has: Has, make: (g: THREE.Group, n: number) => void): void {
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], n) => { if (has(dx, dy)) return; const g = group(); g.position.set(dx * (S - 0.07), 0, dy * (S - 0.07)); g.rotation.y = Math.atan2(-dx, -dy); make(g, n); to.add(g); });
}
/** The corners between two walls. */
const corners = (has: Has): [number, number][] => ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as [number, number][]).filter(([x, y]) => !has(x, 0) && !has(0, y));
const pipe = (pts: P3[], r: number, m: THREE.Material, n = pts.length * 7) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.12), n, r, 9), m);
const picture = (name: string, size: number, at: P3) => { const n = ART.indexOf(name), g = new THREE.PlaneGeometry(size, size), uv = g.attributes.uv, x = cellOf(n) % COLS, y = Math.floor(cellOf(n) / COLS); for (let k = 0; k < 4; k++) uv.setXY(k, (x + uv.getX(k)) / COLS, 1 - (y + 1 - uv.getY(k)) / ROWS); const m = new THREE.Mesh(g, stickerInk()); m.position.set(...at); m.renderOrder = 1; return m; };

export const THEME_DECOR: Record<number, Decor> = {
  // A diner: neon under the ceiling, a red bar with chrome, records on the wall.
  1: (still, live, has) => {
    const pink = new THREE.MeshBasicMaterial({ color: "#ff5fa2" }), mint = new THREE.MeshBasicMaterial({ color: "#6fffe0" }), all: THREE.Mesh[] = [];
    walls(live, has, (g, n) => {
      for (const [y, m] of [[2.5, pink], [2.42, mint]] as const) { const q = mesh(new THREE.CapsuleGeometry(0.014, C - 0.7, 3, 6), m, [0, y, 0.05], [0, 0, Math.PI / 2]); g.add(q); all.push(q); }
      if (n % 2 === 0) { const t = group(...letters(n ? "OPEN" : "EAT", 0.19, 0.011).map((q) => mesh(q, glow("#ffffff")))); fuse(t); for (const q of t.children as THREE.Mesh[]) q.material = n ? mint : pink; t.position.set(n ? 0.95 : -0.95, 2.1, 0.06); g.add(t); if (!software) g.add(shine(n ? "#6fffe0" : "#ff5fa2", 1.1, [n ? 0.95 : -0.95, 2.1, 0.1], 0.3)); }
    });
    walls(still, has, (g, n) => {
      // Chrome lines around the room, and gold records.
      for (const y of [0.98, 1.03, 1.08]) g.add(mesh(cyl(0.012, 0.012, C - 0.2, 8), of("#dfe6ee", "metal"), [0, y, 0.02], [0, 0, Math.PI / 2]));
      for (const x of n % 2 ? [-1.02, 1.02] : [1.06 * (n ? -1 : 1)]) g.add(mesh(cyl(0.16, 0.16, 0.012, 30), of("#17141f", "china"), [x, 1.72, 0.03], [Math.PI / 2, 0, 0]), mesh(cyl(0.055, 0.055, 0.018, 20), of(n % 2 ? "#ffc94d" : "#ff5a5f", "card"), [x, 1.72, 0.03], [Math.PI / 2, 0, 0]), mesh(ring(0.11, 0.003, 30), of("#3a3548", "china"), [x, 1.72, 0.038]), mesh(ring(0.135, 0.003, 30), of("#3a3548", "china"), [x, 1.72, 0.038]));
    });
    for (const [x, y] of corners(has).slice(0, 2)) for (const [dx, dy] of [[0, 0], [-0.5, 0]]) { const a = (x * (S - 0.42)) + dx * x, b = y * (S - 0.4) + dy; still.add(mesh(cyl(0.19, 0.19, 0.09, 24), of("#e8423f", "china"), [a, 0.62, b]), mesh(ring(0.19, 0.016, 26), of("#dfe6ee", "metal"), [a, 0.59, b], [Math.PI / 2, 0, 0]), mesh(cyl(0.035, 0.035, 0.56, 12), of("#dfe6ee", "metal"), [a, 0.3, b]), mesh(cyl(0.12, 0.16, 0.03, 20), of("#dfe6ee", "metal"), [a, 0.02, b])); }
    const p = pink.color.clone(), q = mint.color.clone();
    return { tick: (_dt, a) => { const buzz = Math.sin(a.t * 0.37) > 0.985 && Math.sin(a.t * 80) > 0 ? 0.4 : 1; pink.color.copy(p).multiplyScalar(1.5 * buzz); mint.color.copy(q).multiplyScalar(1.15 + 0.1 * Math.sin(a.t * 2)); } };
  },
  // A submarine: pipes, valves that turn, a gauge that is never quiet, water that drips.
  2: (still, live, has) => {
    const copper = of("#c8743a", "metal"), brass = of(BRASS, "metal"), red = of("#d9423a", "painted"), wheels: THREE.Group[] = [], needles: THREE.Mesh[] = [];
    walls(still, has, (g, n) => {
      for (const [y, r, m] of [[2.46, 0.06, copper], [2.3, 0.035, brass]] as const) { g.add(mesh(cyl(r, r, C - 0.1, 12), m, [0, y, 0.1], [0, 0, Math.PI / 2])); for (const x of [-1, 0, 1]) g.add(mesh(cyl(r * 1.5, r * 1.5, 0.05, 12), m === copper ? brass : copper, [x * 1.1, y, 0.1], [0, 0, Math.PI / 2])); }
      const s = n % 2 ? 1 : -1; g.add(pipe([[s * 1.12, 2.46, 0.1], [s * 1.12, 2.2, 0.1], [s * 1.12, 1.2, 0.08], [s * 1.12, 0.2, 0.08], [s * 1.12, 0, 0.08]], 0.045, copper), pipe([[s * 0.98, 2.3, 0.1], [s * 0.98, 1.1, 0.07], [s * 0.98, 0.72, 0.07], [s * 1.12, 0.62, 0.08]], 0.028, brass));
      g.add(mesh(cyl(0.13, 0.13, 0.05, 24), brass, [-s * 1.08, 1.5, 0.05], [Math.PI / 2, 0, 0]), mesh(new THREE.CircleGeometry(0.108, 24), of("#fff6e0", "card"), [-s * 1.08, 1.5, 0.0785]), ...Array.from({ length: 9 }, (_, i) => { const a = -2.1 + i * 0.525; return mesh(box(0.007, 0.022, 0.004, 0), of(i > 6 ? "#e2433f" : "#22202e", "plain"), [-s * 1.08 + Math.sin(a) * 0.088, 1.5 + Math.cos(a) * 0.088, 0.08], [0, 0, -a]); }));
    });
    walls(live, has, (g, n) => {
      const s = n % 2 ? 1 : -1, w = group(mesh(ring(0.13, 0.018, 22), red), ...[0, 1].map((i) => mesh(cyl(0.012, 0.012, 0.25, 8), red, [0, 0, 0], [0, 0, i * 1.57])), mesh(cyl(0.03, 0.03, 0.07, 10), brass, [0, 0, -0.03], [Math.PI / 2, 0, 0])); fuse(w); w.position.set(s * 1.12, 1.24, 0.2); g.add(w); wheels.push(w);
      const q = mesh(box(0.009, 0.09, 0.005, 0).translate(0, 0.035, 0), of("#e2433f", "plain"), [-s * 1.08, 1.5, 0.084]); needles.push(q); g.add(q);
    });
    const lamp = corners(has).slice(0, 2).map(([x, y]) => { still.add(mesh(cyl(0.09, 0.11, 0.05, 16), brass, [x * (S - 0.3), H - 0.04, y * (S - 0.3)])); const m = mesh(new THREE.SphereGeometry(0.075, 14, 10), glow("#ff4a3a", 1.4), [x * (S - 0.3), H - 0.1, y * (S - 0.3)]); live.add(m, shine("#ff4a3a", 0.7, [x * (S - 0.3), H - 0.12, y * (S - 0.3)], 0.35)); return m; });
    let drip = 1;
    return { tick: (dt, a) => { wheels.forEach((w, i) => { w.rotation.z = Math.sin(a.t * 0.4 + i * 2) * 1.6; }); needles.forEach((n, i) => { n.rotation.z = 0.4 - Math.sin(a.t * 0.7 + i) * 1.1 - Math.sin(a.t * 9 + i) * 0.06; }); lamp.forEach((l, i) => l.scale.setScalar(0.9 + 0.14 * Math.sin(a.t * 2 + i))); if ((drip -= dt) < 0) { drip = 1.6 + Math.random() * 2; a.spray([(Math.random() - 0.5) * 2, 2.4, -1.3], 1, "#8fdcff", { speed: 0.02, up: -0.2, size: 0.045, life: 0.7, gravity: 8 }); } } };
  },
  // A castle: beams, torches, banners and shields.
  3: (still, live, has) => {
    const oak = of("#6b4526", "wood"), iron = of("#33353f", "metal"), fires: THREE.Mesh[] = [];
    for (const x of [-0.95, 0.95]) still.add(mesh(box(0.17, 0.17, C - 0.12, 0.025), oak, [x, H - 0.09, 0]));
    for (const [x, y] of corners(has)) { still.add(mesh(box(0.17, H - 0.1, 0.17, 0.025), oak, [x * (S - 0.15), H / 2, y * (S - 0.15)]), mesh(box(0.13, 0.7, 0.13, 0.02), oak, [x * (S - 0.38), H - 0.36, y * (S - 0.15)], [0, 0, x * 0.78])); }
    walls(still, has, (g, n) => {
      for (const s of n % 2 ? [-1, 1] : [n ? 1 : -1]) g.add(mesh(box(0.07, 0.22, 0.03, 0.01), iron, [s * 1.0, 1.62, 0.02]), mesh(cyl(0.045, 0.026, 0.32, 10), oak, [s * 1.0, 1.72, 0.12], [0.4, 0, 0]), mesh(cyl(0.07, 0.05, 0.07, 12), iron, [s * 1.0, 1.88, 0.185], [0.4, 0, 0]));
      if (n % 2 === 0) { const s = n ? -1 : 1, d = new THREE.Shape(); d.moveTo(0, 0.24); d.quadraticCurveTo(0.12, 0.18, 0.2, 0.2); d.quadraticCurveTo(0.22, -0.1, 0, -0.26); d.quadraticCurveTo(-0.22, -0.1, -0.2, 0.2); d.quadraticCurveTo(-0.12, 0.18, 0, 0.24);
        for (const q of [-1, 1]) g.add(mesh(box(0.035, 0.72, 0.012, 0.004), of("#cfd6e2", "metal"), [s * 1.02, 1.72, 0.03], [0, 0, q * 0.75]), mesh(box(0.14, 0.025, 0.02, 0), of(BRASS, "metal"), [s * 1.02 + q * 0.19, 1.52, 0.034], [0, 0, q * 0.75]));
        g.add(mesh(new THREE.ExtrudeGeometry(d, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), of("#b8323f", "painted"), [s * 1.02, 1.72, 0.045]), mesh(ball(0.05, 14), of(BRASS, "metal"), [s * 1.02, 1.73, 0.085], [0, 0, 0], [1, 1, 0.5]), mesh(box(0.03, 0.42, 0.014, 0), of(BRASS, "metal"), [s * 1.02, 1.72, 0.085]), mesh(box(0.36, 0.03, 0.012, 0), of(BRASS, "metal"), [s * 1.02, 1.76, 0.0835])); }
    });
    walls(live, has, (g, n) => {
      for (const s of n % 2 ? [-1, 1] : [n ? 1 : -1]) for (const [c, r, h] of [["#ff7a1a", 0.075, 0.27], ["#ffd166", 0.045, 0.17]] as const) { const f = mesh(cone(r, h, 9).translate(0, h / 2, 0), glow(c, 1.8), [s * 1.0, 1.9, 0.2 + (c === "#ffd166" ? 0.012 : 0)]); g.add(f); fires.push(f); if (c === "#ffd166") g.add(shine("#ff9a45", 1.3, [s * 1.0, 2.02, 0.26], 0.4)); }
    });
    return { tick: (_dt, a) => { fires.forEach((f, i) => { f.scale.set(1, 0.88 + Math.sin(a.t * (10 + i) + i * 2) * 0.15 + Math.sin(a.t * 26 + i) * 0.07, 1); f.rotation.z = Math.sin(a.t * 6 + i) * 0.09; }); } };
  },
  // A disco: light in all the edges, spots that wander over the walls, and speakers that thump.
  4: (_still, live, has) => {
    const cols = ["#ff5fa2", "#4cc9f0", "#ffd166", "#80ed99", "#c77dff"], strips: THREE.MeshBasicMaterial[] = [], cones2: THREE.Group[] = [];
    walls(live, has, (g, n) => { const m = new THREE.MeshBasicMaterial({ color: cols[n] }); strips.push(m); for (const y of [0.05, 2.56]) g.add(mesh(new THREE.CapsuleGeometry(0.02, C - 0.4, 3, 6), m, [0, y, 0.04], [0, 0, Math.PI / 2])); for (const s of [-1, 1]) g.add(mesh(new THREE.CapsuleGeometry(0.014, 2.2, 3, 6), m, [s * (S - 0.16), 1.3, 0.06])); });
    for (const [x, y] of corners(has).slice(0, 2)) { const b = group(mesh(box(0.5, 1.05, 0.4, 0.03), of("#262238", "cloth"), [0, 0.521, 0]), ...[[0.33, 0.18], [0.78, 0.13]].flatMap(([h, r]) => [mesh(ring(r, 0.02, 26), of("#cfd6e2", "metal"), [0, h, 0.2]), mesh(new THREE.SphereGeometry(r * 0.95, 20, 10, 0, TAU, 0, 1.1), of("#3a3450", "rubber"), [0, h, 0.12], [Math.PI / 2, 0, 0], [1, 0.6, 1]), mesh(ball(r * 0.3, 12), of("#ff5fa2", "china"), [0, h, 0.19], [0, 0, 0], [1, 1, 0.5])])); fuse(b); b.position.set(x * (S - 0.36), 0, y * (S - 0.36)); b.rotation.y = Math.atan2(-x, -y); live.add(b); cones2.push(b); }
    const ballM = group(mesh(new THREE.IcosahedronGeometry(0.17, 3), new THREE.MeshStandardMaterial({ color: "#eef2ff", metalness: 0.9, roughness: 0.15, flatShading: true, emissive: "#8a7fd0", emissiveIntensity: 0.35 })), mesh(cyl(0.006, 0.006, 0.2, 5), of("#cfd6e2", "metal"), [0, 0.26, 0])); ballM.position.set(0, H - 0.4, 0); live.add(ballM);
    // Spots of light on the walls, the floor and the ceiling.
    const n = software ? 0 : 46, dot = new THREE.CircleGeometry(0.075, 12), spots = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), Math.max(1, n)), o = new THREE.Object3D(), dirs = Array.from({ length: n }, (_, i) => { const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.399; return [a, y] as const; }), col = new THREE.Color();
    spots.count = n; spots.raycast = () => {}; spots.frustumCulled = false; dirs.forEach((_, i) => spots.setColorAt(i, col.set(cols[i % 5]))); live.add(spots);
    return { tick: (_dt, a) => {
      const beat = Math.max(0, Math.sin(a.t * 6.6)) ** 4; ballM.rotation.y = a.t * 0.5;
      strips.forEach((m, i) => { const k = a.t * 0.5 + i * 0.4, j = Math.floor(k) % 5; m.color.set(cols[j]).lerp(col.set(cols[(j + 1) % 5]), k % 1).multiplyScalar(1.1 + beat * 0.7); });
      cones2.forEach((b) => b.scale.set(1 + beat * 0.02, 1 - beat * 0.02, 1 + beat * 0.02));
      const top = H - 0.4, R = S - 0.1;
      dirs.forEach(([q, y], i) => { const an = q + a.t * 0.22, r = Math.sqrt(1 - y * y), dx = Math.cos(an) * r, dz = Math.sin(an) * r, k = Math.min(R / Math.abs(dx || 1e-4), R / Math.abs(dz || 1e-4), y > 0 ? (0.38) / y : (top - 0.012) / -y); const x = dx * k, z = dz * k; if ((Math.abs(x) > R - 0.02 && has(Math.sign(x), 0)) || (Math.abs(z) > R - 0.02 && has(0, Math.sign(z)))) o.scale.setScalar(0); else o.scale.setScalar(0.7 + k * 0.4); o.position.set(x, top + y * k, z); o.lookAt(Math.abs(x) > R - 0.02 ? 0 : x, Math.abs(x) > R - 0.02 || Math.abs(z) > R - 0.02 ? o.position.y : 1, Math.abs(z) > R - 0.02 ? 0 : z); o.updateMatrix(); spots.setMatrixAt(i, o.matrix); });
      spots.instanceMatrix.needsUpdate = true;
    } };
  },
  // A jungle: leaves out of every corner, vines from the ceiling, fireflies, and somebody who watches.
  5: (still, live, has, rnd) => {
    const green = ["#3f9a52", "#4fb562", "#2f8248", "#66c46a"], sways: { g: THREE.Object3D; f: number; k: number; x: number; z: number }[] = [], swings: ((dt: number, a: Parameters<NonNullable<Live["tick"]>>[1]) => void)[] = [];
    for (const [x, y] of corners(has)) {
      const bush = group(); for (let i = 0; i < 7; i++) { const f = frond(0.75 + (i % 3) * 0.22, i % 2 ? 0.42 : 0.2, leaf(green[i % 4]), i % 2 === 1, 0.8), g = group(f); f.rotation.x = 0.25 + (i % 3) * 0.28; g.rotation.y = Math.atan2(-x, -y) + (i - 3) * 0.38; bush.add(g); } fuse(bush); bush.position.set(x * (S - 0.16), 0.02, y * (S - 0.16)); live.add(bush); sways.push({ g: bush, f: 0.7, k: 0.03, x: 0, z: 0 });
      still.add(mesh(new THREE.DodecahedronGeometry(0.19, 0), of("#7d8a78", "stone"), [x * (S - 0.42), 0.07, y * (S - 0.22)], [0.4, x + y, 0.2]), mesh(new THREE.DodecahedronGeometry(0.11, 0), of("#93a08a", "stone"), [x * (S - 0.22), 0.05, y * (S - 0.5)], [1, x, 0.2]));
    }
    walls(live, has, (g, n) => {
      const row = group(); for (let i = 0; i < 11; i++) { const f = frond(0.5 + rnd() * 0.3, i % 3 ? 0.17 : 0.3, leaf(green[(i + n) % 4]), i % 3 === 0, 0.9); const q = group(f); f.rotation.x = 2.3 + rnd() * 0.5; q.position.set(-1.3 + i * 0.26, 2.62, 0.02); q.rotation.y = (rnd() - 0.5) * 0.9; row.add(q); }
      fuse(row); g.add(row); sways.push({ g: row, f: 0.5, k: 0.02, x: 0, z: 0 });
      for (const s of [-1, 1]) if (rnd() > 0.35) { const v = group(), l = 0.8 + rnd() * 0.9; v.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.03, -l * 0.4, 0.02], [-0.03, -l * 0.75, 0], [0.02, -l, 0.03]].map((p) => new THREE.Vector3(...(p as P3)))), 12, 0.011, 5), of("#4a7a3a", "cloth"))); for (let k = 0; k * 0.13 < l; k++) v.add(mesh(new THREE.SphereGeometry(0.05, 6, 5).scale(1, 0.3, 1.4), leaf(green[k % 4]), [(k % 2 ? 1 : -1) * 0.045, -k * 0.13 - 0.06, 0.02], [0.7, k * 2, 0.3])); if (rnd() > 0.4) for (let k = 0; k < 5; k++) v.add(mesh(ball(0.03, 8), of(n % 2 ? "#ff7fb0" : "#ffd23f", "felt"), [Math.sin(k * 1.257) * 0.04, -l, Math.cos(k * 1.257) * 0.04])); fuse(v); v.position.set(s * (0.9 + rnd() * 0.3), 2.6, 0.16); g.add(v); swings.push(swinging(v, 0.8)); }
      if (n === 0) g.add(picture("Frog", 0.4, [-1.08, 1.5, 0.06]));
    });
    const n = software ? 5 : 14, flies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 5), glow("#e8ff8a", 2), n), o = new THREE.Object3D(); flies.raycast = () => {}; flies.frustumCulled = false; live.add(flies);
    return { tick: (dt, a) => { sways.forEach((s, i) => { s.g.rotation.x = Math.sin(a.t * s.f + i) * s.k; s.g.rotation.z = Math.cos(a.t * s.f * 0.8 + i * 2) * s.k; }); for (const s of swings) s(dt, a); for (let i = 0; i < n; i++) { const t = a.t * 0.22 + i * 7.3; o.position.set(Math.sin(t * 1.3 + i) * 1.25, 1.2 + Math.sin(t * 2.1 + i * 2) * 0.8, Math.cos(t * 1.1 + i * 3) * 1.25); o.scale.setScalar(Math.max(0.05, Math.sin(a.t * 1.8 + i * 1.7) * 0.5 + 0.6)); o.updateMatrix(); flies.setMatrixAt(i, o.matrix); } flies.instanceMatrix.needsUpdate = true; } };
  },
};
