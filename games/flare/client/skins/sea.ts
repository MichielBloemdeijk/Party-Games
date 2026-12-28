import * as THREE from "three";
import { ball, box, cone, ink, part, shape, type Kind } from "../art.ts";
import { SEA } from "./sea-music.ts";
import type { Place, Skin } from "./skin.ts";

type V3 = [number, number, number];
const T = Math.PI * 2, FLAT: V3 = [Math.PI / 2, 0, 0];
const team = ink("#ffffff", 1, true), deepTeam = ink("#8f98ad", 1, true), light = ink("#ffffff", 2, true);
const cream = ink("#f3ead2", 0, true), belly = ink("#d9e4e2", 0, true), dark = ink("#16283a", 0, true), steel = ink("#6c8794", 0, true), glass = ink("#8fe6ee", 0, true), shine = ink("#f4ffff", 0, true);
/** Of a cabin: darker, so that the paint of the empire wins. */
const pane = ink("#1f6e84", 0, true);
const rock = ink("#4b7f8c"), deepRock = ink("#54657a");

const group = (...m: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...m); return g; };
/** Numbers that look random, and are the same every time. */
const dice = (s: number) => () => { const v = Math.sin((s += 1.37) * 127.1) * 43758.5453; return v - Math.floor(v); };

/** A thin ring, and a small round thing: made of as few triangles as they can be. */
const ring = (r: number, w: number, n = 24) => shape(`sea-r${r},${w},${n}`, () => new THREE.TorusGeometry(r, w, n > 26 ? 4 : 3, n));
const bead = (r: number, n = 6) => shape(`sea-s${r},${n}`, () => new THREE.SphereGeometry(r, n, n - 2));
const dome = (r: number, n = 10) => shape(`sea-d${r},${n}`, () => new THREE.SphereGeometry(r, n, 4, 0, T, 0, Math.PI / 2));
/** Half a bead for on a hull, a flat round pane, and a wall without a floor or a roof. */
const stud = (r: number) => shape(`sea-h${r}`, () => new THREE.SphereGeometry(r, 6, 2, 0, T, 0, Math.PI / 2));
const disc = (r: number, n = 9) => shape(`sea-o${r},${n}`, () => new THREE.CircleGeometry(r, n));
const wall = (r: number, h: number, n: number, r2: number) => shape(`sea-w${r},${h},${n},${r2}`, () => new THREE.CylinderGeometry(r2, r, h, n, 1, true));
/** The round end of something: smooth, and open where nobody can see it. */
const knob = (r: number, n = 8) => shape(`sea-k${r},${n}`, () => new THREE.SphereGeometry(r, n, 4, 0, T, 0, Math.PI * 0.74));
/** A round body along z: how thick it is at each place, from the back to the front. */
const hull = (key: string, line: readonly (readonly [z: number, r: number])[], n = 14) => shape(`sea-${key}`, () => new THREE.LatheGeometry(new THREE.SplineCurve(line.map(([z, r]) => new THREE.Vector2(r, z))).getPoints(line.length + 3).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), n).rotateX(Math.PI / 2));
/** A cloth of points: `at` says where the point is that lies u to the side and v along it, both 0..1. */
const cloth = (key: string, nu: number, nv: number, at: (u: number, v: number) => V3) => shape(`sea-${key}`, () => {
  const p: number[] = [], f: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; f.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(f); g.computeVertexNormals(); return g;
});
/** A flat fin with this outline, x to the side and y forward. It lies down; turn it to let it stand. */
const fin = (key: string, line: readonly (readonly [number, number])[], thick = 0.03) => shape(`sea-${key}`, () => {
  const s = new THREE.Shape(new THREE.SplineCurve([...line, line[0]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(line.length * 2));
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateX(Math.PI / 2);
});
/** A branch from one place to another. */
function limb(a: V3, b: V3, r1: number, r2: number, m: THREE.Material, n = 6): THREE.Mesh {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), long = d.length(), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, long, n, 1, true), m);
  mesh.position.copy(p).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return mesh;
}
/** A line of branches that gets thinner. */
const vine = (points: V3[], r1: number, r2: number, m: THREE.Material, n = 5) => points.slice(1).map((p, i) => { const k = points.length - 1; return limb(points[i], p, r1 + ((r2 - r1) * i) / k, r1 + ((r2 - r1) * (i + 1)) / k, m, n); });

/** A window in the side, with a ring around it. */
const porthole = (x: number, y: number, z: number, r: number, lean = 0) => [part(ring(r, r * 0.3, 8), cream, x, y, z, [0, Math.PI / 2, lean]), part(disc(r * 0.95), light, x + Math.sign(x) * r * 0.15, y, z, [0, Math.PI / 2, lean])];
/** A propeller in its ring. */
const screw = (x: number, y: number, z: number, r: number) => [part(ring(r, r * 0.13, 11), cream, x, y, z), part(wall(r * 0.26, r * 0.7, 6, r * 0.05), dark, x, y, z - r * 0.1, [-Math.PI / 2, 0, 0]),
  ...[0, 1, 2].map((i) => part(shape(`sea-b${r}`, () => new THREE.PlaneGeometry(r * 0.42, r * 0.95)), steel, x - Math.sin((i * T) / 3) * r * 0.5, y + Math.cos((i * T) / 3) * r * 0.5, z, [0, 0.5, (i * T) / 3]))];
const scope = (x: number, y: number, z: number, h: number, r = 0.022) => [part(wall(r, h, 6, r), cream, x, y + h / 2, z), part(box(r * 2.6, r * 2.4, r * 5), cream, x, y + h, z + r * 1.2), part(bead(r * 1.3), light, x, y + h, z + r * 4)];
/** A round window to look out of, with ribs and a gleam. */
const bubble = (x: number, y: number, z: number, r: number, n = 24) => [part(ball(r, 2), pane, x, y, z), part(ring(r * 1.01, r * 0.05, n), cream, x, y, z, [0, Math.PI / 2, 0]), part(ring(r * 1.01, r * 0.05, n), cream, x, y, z, [Math.PI / 2, 0, 0]), part(bead(r * 0.3), shine, x - r * 0.42, y + r * 0.72, z + r * 0.38, [0, 0, 0.5], [1, 0.45, 0.8])];
const lamp = (x: number, y: number, z: number, r: number) => [part(wall(r * 0.8, r * 1.8, 8, r * 1.2), cream, x, y, z - r * 0.6, FLAT), part(dome(r, 9), light, x, y, z + r * 0.25, FLAT, [1, 0.6, 1])];

const bud = ink("#b6b6b6", 1, true);
const both = (f: (s: number) => THREE.Object3D[]) => [...f(-1), ...f(1)];

const WIDE = [[-0.86, 0.05], [-0.7, 0.2], [-0.3, 0.33], [0.25, 0.36], [0.7, 0.28], [0.9, 0.13], [0.94, 0]] as const;
function ship(strength: number): THREE.Group {
  if (strength === 1) return group(
    // One seat in a glass ball, and two little floats.
    part(hull("one", [[-0.4, 0.05], [-0.3, 0.15], [-0.1, 0.25], [0.08, 0.27], [0.2, 0.23]]), team), part(ring(0.245, 0.035, 28), cream, 0, 0, 0.17), ...bubble(0, 0.01, 0.23, 0.235),
    part(cone(0.085, 0.09, 10, 0.07), deepTeam, 0, 0.28, -0.04), ...scope(0.02, 0.3, -0.07, 0.13),
    part(fin("tail1", [[0, -0.14], [0.26, -0.18], [0.27, -0.08], [0, 0.12]]), team, 0, 0.02, -0.28, [0, 0, Math.PI / 2]), ...screw(0, 0, -0.42, 0.1),
    ...both((s) => [part(hull("float1", [[-0.24, 0.02], [-0.18, 0.07], [0.05, 0.085], [0.2, 0.05], [0.25, 0]], 10), team, s * 0.39, -0.08, -0.06), part(box(0.2, 0.03, 0.12), cream, s * 0.27, -0.05, -0.06), part(ring(0.083, 0.014, 10), cream, s * 0.39, -0.08, 0.04), ...screw(s * 0.39, -0.08, -0.32, 0.07), ...lamp(s * 0.2, -0.17, 0.28, 0.04), ...porthole(s * 0.262, 0.05, 0, 0.05)]));
  if (strength === 2) return group(
    // Two long hulls, and the bridge between them.
    part(fin("wing2", [[-0.36, 0.2], [0, 0.34], [0.36, 0.2], [0.36, -0.3], [0, -0.2], [-0.36, -0.3]], 0.07), deepTeam, 0, 0.02, 0), part(hull("mid2", [[-0.42, 0.03], [-0.3, 0.12], [0, 0.17], [0.2, 0.15]], 14), cream, 0, 0.08, 0), ...bubble(0, 0.1, 0.22, 0.155, 14), ...scope(0, 0.2, -0.12, 0.26),
    part(ring(0.05, 0.02, 10), light, 0, 0.255, 0, FLAT),
    ...both((s) => [part(hull("side2", [[-0.68, 0.04], [-0.5, 0.13], [-0.1, 0.19], [0.4, 0.18], [0.66, 0.11], [0.77, 0]]), team, s * 0.42, 0, 0), part(ring(0.187, 0.022, 14), cream, s * 0.42, 0, 0.36), part(ring(0.165, 0.02, 14), cream, s * 0.42, 0, -0.34),
      ...lamp(s * 0.42, 0.05, 0.71, 0.05), ...[0.18, 0, -0.18].flatMap((z) => porthole(s * 0.605, 0.03, z, 0.045)), ...[0.16, -0.02, -0.2].map((z) => part(stud(0.04), light, s * 0.42, 0.18, z, [0, 0, 0], [1, 0.4, 1])),
      part(fin("tail2", [[0, -0.1], [0.24, -0.2], [0.26, -0.06], [0, 0.2]]), team, s * 0.42, 0.08, -0.5, [0, 0, Math.PI / 2]), part(fin("tail2", [[0, -0.1], [0.24, -0.2], [0.26, -0.06], [0, 0.2]]), deepTeam, s * 0.5, 0, -0.5, [0, 0, s < 0 ? Math.PI : 0]), ...screw(s * 0.42, 0, -0.71, 0.13)]));
  if (strength === 3) return group(
    // Broad like a turtle, with four tubes in its nose.
    part(hull("wide3", WIDE, 18), team, 0, 0, 0, [0, 0, 0], [1.75, 0.8, 1]), part(hull("belly3", WIDE, 14), belly, 0, -0.05, 0.01, [0, 0, 0], [1.7, 0.74, 0.99]),
    part(ring(0.345, 0.02, 20), cream, 0, 0, 0.42, [0, 0, 0], [1.76, 0.82, 1]), part(ring(0.31, 0.02, 20), cream, 0, 0, -0.4, [0, 0, 0], [1.76, 0.82, 1]),
    // The tower.
    part(cone(0.2, 0.24, 16, 0.16), cream, 0, 0.36, -0.04, [0, 0, 0], [0.85, 1, 1.7]), part(cone(0.17, 0.05, 16, 0.15), team, 0, 0.5, -0.04, [0, 0, 0], [0.85, 1, 1.7]), part(box(0.2, 0.05, 0.03), light, 0, 0.42, 0.24), ...scope(-0.05, 0.5, 0.04, 0.22, 0.026), ...scope(0.06, 0.5, -0.14, 0.32, 0.026), part(box(0.62, 0.035, 0.14), team, 0, 0.42, 0),
    part(fin("tail3", [[0, -0.12], [0.44, -0.26], [0.46, -0.06], [0, 0.34]], 0.05), team, 0, 0.1, -0.7, [0, 0, Math.PI / 2]),
    ...both((s) => [part(hull("side3", [[-0.5, 0.03], [-0.36, 0.11], [0, 0.15], [0.3, 0.12], [0.42, 0]], 12), deepTeam, s * 0.72, -0.05, -0.12), part(ring(0.146, 0.018, 14), cream, s * 0.72, -0.05, 0.06), ...screw(s * 0.72, -0.05, -0.64, 0.12), ...screw(s * 0.26, 0, -0.86, 0.16),
      part(fin("flap3", [[0, 0.22], [0.34, -0.06], [0.36, -0.2], [0, -0.16]], 0.04), team, s * 0.66, 0.02, 0.42, [s < 0 ? Math.PI : 0, s < 0 ? Math.PI : 0, 0]),
      ...[0.17, 0.4].flatMap((x) => [part(wall(0.085, 0.3, 12, 0.085), cream, s * x, 0.02, 0.98 - x * 0.45, FLAT), part(disc(0.084, 12), cream, s * x, 0.02, 1.12 - x * 0.45), part(disc(0.06, 10), dark, s * x, 0.02, 1.13 - x * 0.45)]),
      ...[0.3, 0.1, -0.1, -0.3].map((z) => part(stud(0.05), light, s * 0.4, 0.22, z, [0, 0, s * -0.35], [1, 0.35, 1]))]));
  // A manta as big as a village, with towers on its back.
  const SPAN = 1.25, lift = (s: number) => 0.3 * s * s, front = (s: number) => 1.02 - 1.2 * s ** 1.5, back = (s: number) => -0.95 + 0.62 * s ** 0.7, thick = (s: number) => 0.03 + 0.2 * (1 - s) ** 1.1 + 0.17 * Math.exp(-((s / 0.2) ** 2));
  const wing = (up: number) => (u: number, v: number): V3 => { const s = Math.abs(u * 2 - 1); return [(u * 2 - 1) * SPAN, lift(s) + up * thick(s) * Math.sin(Math.PI * v ** 0.8) ** 0.7, front(s) + (back(s) - front(s)) * v]; };
  const top = (x: number, z: number): V3 => { const s = Math.abs(x) / SPAN, v = Math.min(1, Math.max(0, (front(s) - z) / (front(s) - back(s)))); return [x, lift(s) + thick(s) * Math.sin(Math.PI * v ** 0.8) ** 0.7, z]; };
  const tower = (x: number, z: number, r: number, h: number) => { const [, y] = top(x, z); return [part(wall(r, h, 10, r * 0.85), cream, x, y + h / 2 - 0.04, z), part(ring(r * 0.95, r * 0.14, 10), team, x, y + h - 0.05, z, FLAT), part(dome(r * 0.86, 9), glass, x, y + h - 0.04, z), part(stud(r * 0.25), shine, x - r * 0.35, y + h - 0.04 + r * 0.7, z + r * 0.25), part(wall(r * 0.97, h * 0.16, 10, r * 0.95), light, x, y + h * 0.42, z)]; };
  const horn = cloth("horn", 7, 6, (u, v) => { const k = 0.105 * Math.sqrt(Math.max(0, 1 - v ** 3)) * (1 - 0.35 * v); return [0.25 + 0.1 * Math.sin(v * 2.6) - 0.06 * v * v + Math.cos(u * T) * k, 0.02 - 0.05 * v + Math.sin(u * T) * k, 0.8 + 0.68 * v]; });
  return group(
    part(cloth("manta", 20, 7, wing(1)), team), part(cloth("manta2", 20, 3, wing(-0.7)), belly),
    ...tower(0, 0.1, 0.2, 0.28), ...tower(0, -0.42, 0.14, 0.2), ...both((s) => tower(s * 0.42, -0.2, 0.13, 0.22)), ...scope(0, 0.62, 0.1, 0.24, 0.03),
    // Tail and flukes.
    ...vine([[0, 0.08, -0.8], [0, 0.1, -1.1], [0, 0.14, -1.36]], 0.15, 0.06, team, 10), part(fin("fluke", [[0, 0.1], [0.4, -0.12], [0.5, -0.26], [0.2, -0.18], [0, -0.1], [-0.2, -0.18], [-0.5, -0.26], [-0.4, -0.12]], 0.05), team, 0, 0.15, -1.2),
    part(fin("back4", [[0, -0.14], [0.26, -0.24], [0.3, -0.1], [0, 0.24]], 0.05), deepTeam, 0, 0.18, -0.84, [0, 0, Math.PI / 2]),
    ...both((s) => [
      // The two horns beside its mouth, and lamps for eyes.
      part(horn, team, 0, 0, 0, [0, 0, 0], [s, 1, 1]), ...lamp(s * 0.4, 0.1, 0.78, 0.07),
      // Lights along its wings.
      ...[0.36, 0.56, 0.76, 0.95, 1.12].map((x, i) => { const sx = x / SPAN, [, y, z] = top(x, front(sx) - 0.13 - 0.03 * i); return part(stud(0.05 - i * 0.004), light, s * x, y, z, [0, 0, 0], [1, 0.5, 1]); }),
      ...[0.62, 0.86].map((x) => { const [, y, z] = top(x, back(x / SPAN) + 0.24); return part(stud(0.07), cream, s * x, y - 0.005, z, [0, 0, 0], [1.3, 0.3, 1]); }),
      part(hull("pod4", [[-0.4, 0.05], [-0.25, 0.13], [0.1, 0.16], [0.34, 0.1], [0.42, 0]], 9), cream, s * 0.62, -0.02, -0.46), ...screw(s * 0.62, -0.02, -0.92, 0.17), ...screw(s * 0.24, 0.02, -1, 0.15)]));
}

/** Where the propellers are. */
const SCREWS: Skin["engines"] = [[], [[0, 0, -0.45, 0.06], [-0.39, -0.08, -0.34, 0.04], [0.39, -0.08, -0.34, 0.04]], [[-0.42, 0, -0.74, 0.08], [0.42, 0, -0.74, 0.08]],
  [[-0.26, 0, -0.9, 0.09], [0.26, 0, -0.9, 0.09], [-0.72, -0.05, -0.67, 0.07], [0.72, -0.05, -0.67, 0.07]], [[-0.62, -0.02, -0.96, 0.1], [0.62, -0.02, -0.96, 0.1], [-0.24, 0.02, -1.04, 0.09], [0.24, 0.02, -1.04, 0.09]]];

/** A heap of stone: how wide, how high, and how wild. */
const heap = (key: string, wide: number, high: number, wild: number, n = 13) => cloth(key, n, 4, (u, v) => { const a = (u % 1) * T, k = 1 + wild * (Math.sin(a * 3 + v * 5) * 0.5 + Math.sin(a * 5 + 2 - v * 3) * 0.5), r = wide * k * Math.sin((v * Math.PI) / 2) ** 0.8; return [Math.cos(a) * r, high * (1 - v ** 2.2) * (v ? k : 1) - 0.38, Math.sin(a) * r]; });
/** Small round flowers in the colour of the empire, all around. */
const garden = (r: number, y: number, n: number, size: number) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.3 * Math.sin(i * 5)) / n) * T; return part(bead(size * (0.8 + 0.35 * Math.sin(i * 7) ** 2)), bud, Math.cos(a) * r, y, Math.sin(a) * r, [0, 0, 0], [1, 0.75, 1]); });

// Plum is nobody's colour. The big round tips are for the empire, and grey as long as there is none.
const plum = ink("#a63aa0", 0, true), mauve = ink("#c45bbb", 0, true), tip = ink("#b6b6b6", 1, true);
function reef(): THREE.Group {
  const g = group(part(heap("reef", 0.8, 0.34, 0.12), rock), ...garden(0.74, -0.22, 6, 0.13)), rnd = dice(3);
  const grow = (a: V3, dir: THREE.Vector3, long: number, r: number, left: number) => {
    const b: V3 = [a[0] + dir.x * long, a[1] + dir.y * long, a[2] + dir.z * long];
    g.add(limb(a, b, r, r * 0.8, left > 1 ? plum : mauve, 5), left ? part(bead(r * 0.82, 5), left > 1 ? plum : mauve, ...b) : part(knob(r * 2.05), tip, ...b));
    if (left) for (const s of [-1, 1]) grow(b, dir.clone().applyAxisAngle(new THREE.Vector3(rnd() - 0.5, 1, rnd() - 0.5).normalize(), s * (0.6 + rnd() * 0.3)).add(new THREE.Vector3(0, 0.22, 0)).normalize(), long * 0.8, r * 0.8, left - 1);
  };
  for (let i = 0; i < 5; i++) { const a = (i / 5) * T + 0.3; grow([Math.cos(a) * 0.12, -0.12, Math.sin(a) * 0.12], new THREE.Vector3(Math.cos(a), 0.66 + 0.2 * (i % 2), Math.sin(a)).normalize(), 0.34, 0.095, 2); }
  grow([0, -0.1, 0], new THREE.Vector3(0.1, 1, 0).normalize(), 0.34, 0.1, 2);
  return g;
}

/** A jellyfish seen from above is a round lamp with a flower in it, and a frill around it. Its arms all drift the same way. */
function jelly(x: number, y: number, z: number, r: number, skin: THREE.Material, frill: THREE.Material, seed: number): THREE.Object3D[] {
  const bell = cloth("bell", 18, 4, (u, v) => { const a = u * T, w = v * 1.5; return [Math.cos(a) * Math.sin(w) * 0.9, Math.cos(w) * 0.66, Math.sin(a) * Math.sin(w) * 0.9]; });
  const skirt = cloth("skirt", 40, 2, (u, v) => { const a = u * T, k = 0.86 + v * (0.14 + 0.05 * Math.cos(a * 10)); return [Math.cos(a) * k, 0.1 - 0.3 * v * v + 0.04 * v * Math.cos(a * 10), Math.sin(a) * k]; });
  const petal = cloth("petal", 10, 2, (u, v) => { const a = (u - 0.5) * 4.6, k = 0.1 + v * 0.1; return [Math.cos(a) * k, 0, Math.sin(a) * k]; });
  // Long ribbons, wide where they begin.
  const arm = (i: number) => cloth(`arm${i}`, 2, 9, (u, v) => { const a = (i / 6) * T, w = (u - 0.5) * (0.3 * (1 - v) ** 0.7 + 0.03), sway = Math.sin(v * 7 + i * 1.7) * 0.09; return [Math.cos(a) * 0.55 * (1 - 0.3 * v) + v * 0.75 + w * Math.sin(a) + sway * 0.6, -0.05 - v * 1.0 + 0.1 * Math.abs(u - 0.5) * Math.sin(v * 20), Math.sin(a) * 0.55 * (1 - 0.3 * v) + v * 0.55 - w * Math.cos(a) + sway]; });
  return [part(bell, skin, x, y, z, [0, seed, 0], [r, r, r]), part(skirt, frill, x, y, z, [0, seed, 0], [r, r, r]), part(ring(0.89, 0.04, 24), light, x, y + 0.08 * r, z, FLAT, [r, r, r]),
    ...[0, 1, 2, 3].map((i) => { const a = (i / 4) * T + seed, c = Math.cos(a), s = Math.sin(a), m = part(petal, frill, x + c * 0.29 * r, y + 0.645 * r, z + s * 0.29 * r, [0, 0, 0], [r, r, r]); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(c * 0.27, 1, s * 0.27).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a)); return m; }),
    ...[0, 1, 2, 3, 4, 5].map((i) => part(arm(i), i % 2 ? skin : frill, x, y, z, [0, 0, 0], [r, r, r]))];
}
const pink = ink("#ff6fc4", 0, true), violet = ink("#9a55f2", 0, true), rose = ink("#ffc4ec", 0, true), lilac = ink("#d9b8ff", 0, true);

const shell = ink("#cfe0ec", 0, true), pearl = ink("#fdf6ff", 0, true), mantle = ink("#1f6dff", 0, true), mantle2 = ink("#35d3ff", 0, true);
/** A giant clam: two ribbed shells that stand open, with a blue mantle along the edges and a pearl. */
function clam(): THREE.Group {
  const wave = (a: number) => Math.sin(a * 9), open = 0.72;
  // From the hinge to the edge, and around from the left to the right.
  const half = (k0: number, k1: number, out: number, wild: number) => (u: number, v: number): V3 => {
    const a = 0.12 + u * (Math.PI - 0.24), k = k0 + (k1 - k0) * v, r = k * (1 + 0.05 * wave(a)), deep = Math.sin(k * Math.PI * 0.62) * 0.34 - out + 0.035 * wave(a) * k + wild * wave(a * 2) * v;
    const x = -Math.cos(a) * r * 0.95, up = Math.sin(a) * r * 0.86;
    return [x, up * Math.sin(open) - deep * Math.cos(open) - 0.1, 0.03 + up * Math.cos(open) + deep * Math.sin(open)];
  };
  const g = group(part(heap("bed", 0.72, 0.16, 0.16), rock), ...garden(0.7, -0.27, 8, 0.1));
  for (const turn of [0, Math.PI]) g.add(part(cloth("shell", 36, 5, half(0.02, 1, 0, 0)), shell, 0, 0, 0, [0, turn, 0]), part(cloth("mantle", 36, 3, half(0.45, 0.93, 0.07, 0.02)), mantle, 0, 0, 0, [0, turn, 0]), part(cloth("frill", 36, 1, half(0.78, 0.86, 0.11, 0.02)), mantle2, 0, 0, 0, [0, turn, 0]), part(cloth("edge", 36, 1, half(0.93, 1.0, 0.05, 0.0)), light, 0, 0, 0, [0, turn, 0]));
  g.add(part(ball(0.4, 2), mantle, 0, -0.14, 0, [0, 0, 0], [1.5, 0.5, 0.8]), part(ball(0.23, 3), pearl, 0, 0.16, 0), part(stud(0.06), shine, -0.1, 0.36, 0.05, [0.2, 0, 0.45], [1, 0.4, 1]), part(ring(0.24, 0.035, 20), mantle2, 0, 0.07, 0, FLAT));
  return g;
}

const tube = ink("#d8d2c4", 0, true), plume = ink("#c9184f", 0, true);
const plume2 = ink("#ff5a8a", 0, true);
function worms(): THREE.Group {
  const feather = cloth("feather", 2, 5, (u, v) => { const w = (u - 0.5) * 0.15 * Math.sin(Math.PI * (0.12 + 0.8 * v)); return [0.03 + 0.2 * v ** 1.8, 0.02 + 0.27 * Math.sin(v * 2.1) - 0.03 * Math.abs(u - 0.5), w]; });
  const g = group(part(heap("stone", 0.72, 0.42, 0.24, 9), deepRock), part(ball(0.26, 0), deepRock, 0.5, -0.2, 0.3), part(ball(0.2, 0), deepRock, -0.52, -0.24, -0.3));
  ([[0, 0, 0.62, 0], [0.24, 0.12, 0.42, 0.5], [-0.22, 0.16, 0.46, -0.45], [0.06, -0.26, 0.4, 0.2], [-0.2, -0.16, 0.28, -0.6]] as const).forEach(([x, z, h, lean]) => {
    const b: V3 = [x * 1.7, h, z * 1.7 + lean * 0.05];
    g.add(limb([x, -0.1, z], b, 0.075, 0.09, tube, 10), part(ring(0.09, 0.022, 14), light, ...b, FLAT), part(bead(0.075), plume2, b[0], b[1] + 0.05, b[2], [0, 0, 0], [1, 1.5, 1]),
      // A crown of feathers that bend outward.
      ...Array.from({ length: 9 }, (_, i) => part(feather, i % 2 ? plume : plume2, ...b, [0, (i / 9) * T + x * 9, 0], [1, i % 2 ? 1 : 0.8, 1])));
  });
  return g;
}

const lava = ink("#ff7a2e", 3, true), soot = ink("#4a4757"), crust = ink("#6e5f68"), smoke = ink("#5c5b70", 0, true);
/** A black smoker: chimneys of stone on the floor of the sea, with fire in every crack. */
function smoker(): THREE.Group {
  const rnd = dice(8), wide = (v: number) => 0.2 + 0.62 * v ** 1.7, wild = (a: number, v: number) => 1 + 0.1 * Math.sin(a * 4 + v * 6) + 0.08 * Math.sin(a * 7 - v * 9);
  const g = group(part(cloth("smoker", 18, 8, (u, v) => { const a = (u % 1) * T, r = wide(v) * wild(a, v); return [Math.cos(a) * r, 0.62 - v, Math.sin(a) * r]; }), soot), part(ball(0.19, 2), lava, 0, 0.6, 0, [0, 0, 0], [1, 0.5, 1]), part(ring(0.2, 0.05, 11), crust, 0, 0.62, 0, FLAT));
  // Fire runs down between the stones.
  for (let i = 0; i < 7; i++) {
    let a = (i / 7) * T; const line: V3[] = [], end = 0.65 + rnd() * 0.33;
    for (let k = 0; k <= 8; k++) { const v = 0.03 + (end * k) / 8, r = wide(v) * wild(a, v) + 0.005; line.push([Math.cos(a) * r, 0.62 - v, Math.sin(a) * r]); a += (rnd() - 0.5) * 0.34; }
    g.add(...vine(line, 0.042, 0.016, lava, 3));
  }
  for (const [a, h, r] of [[0.5, 0.4, 0.13], [2.5, 0.3, 0.12], [4.4, 0.36, 0.14]]) {
    const x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55;
    g.add(limb([x, -0.36, z], [x * 1.08, h, z * 1.08], r * 1.5, r, crust, 8), part(bead(r * 0.95), lava, x * 1.08, h, z * 1.08, [0, 0, 0], [1, 0.6, 1]), ...[0, 1, 2, 3, 4].map((k) => part(bead(0.07 + k * 0.022, 7), smoke, x * (1.14 + k * 0.06) + 0.05 * Math.sin(k * 2.4 + a), h + 0.11 + k * 0.08, z * (1.14 + k * 0.06) + 0.05 * Math.cos(k * 2.4 + a))));
  }
  return g;
}

function building(kind: Kind): THREE.Group {
  if (kind === "core") {
    // A village under glass, with pipes to walk through.
    const g = group(part(ring(0.4, 0.028, 32), cream, 0, 0, 0, FLAT), part(ring(0.4, 0.014, 24), light, 0, 0.026, 0, FLAT));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * T, r = i % 2 ? 0.062 : 0.092, x = Math.cos(a) * 0.4, z = Math.sin(a) * 0.4; g.add(part(wall(r * 1.14, 0.06, 9, r * 1.02), team, x, 0, z), part(dome(r, i % 2 ? 8 : 10), i % 2 ? light : glass, x, 0.02, z), part(stud(r * 0.3), shine, x - r * 0.4, 0.015 + r * 0.8, z + r * 0.3, [0, 0, 0], [1, 0.6, 1])); }
    return g;
  }
  if (kind === "mine") {
    // A drill on three legs, with the pearls it found.
    const g = group(part(cone(0.1, 0.07, 12, 0.08), team, 0, 0.08, 0), part(ring(0.1, 0.018, 16), cream, 0, 0.05, 0, FLAT), part(cone(0.02, 0.26, 8, 0.055), steel, 0, -0.06, 0), part(cone(0.05, 0.1, 8, 0.035), cream, 0, 0.16, 0), part(bead(0.045), light, 0, 0.23, 0));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * T, c = Math.cos(a), s = Math.sin(a), d = a + 1; g.add(limb([c * 0.08, 0.06, s * 0.08], [c * 0.17, -0.1, s * 0.17], 0.02, 0.015, cream, 5), part(bead(0.04), team, c * 0.17, -0.1, s * 0.17), part(bead(0.045), pearl, Math.cos(d) * 0.13, -0.09, Math.sin(d) * 0.13)); }
    return g;
  }
  if (kind === "shield") return group(
    // It blows bubbles, and they hold everything out.
    part(cone(0.12, 0.09, 14, 0.1), team, 0, -0.04, 0), part(ring(0.115, 0.016, 18), cream, 0, 0, 0, FLAT), part(cone(0.045, 0.1, 12, 0.095), cream, 0, 0.06, 0), part(ring(0.095, 0.012, 18), light, 0, 0.11, 0, FLAT), part(ball(0.075, 2), glass, 0, 0.16, 0), part(bead(0.045), glass, 0.09, 0.2, 0.03), part(bead(0.035), glass, -0.07, 0.24, -0.03), part(bead(0.02), shine, -0.025, 0.215, 0.03), ...both((s) => [part(bead(0.035), light, s * 0.13, -0.03, 0)]));
  if (kind === "fort") {
    const g = group(part(cone(0.2, 0.08, 8, 0.17), steel, 0, -0.06, 0), part(ball(0.145, 2), team, 0, 0, 0, [0, 0, 0], [1, 0.9, 1]), part(ring(0.15, 0.022, 24), cream, 0, 0, 0, FLAT), part(ring(0.1, 0.014, 20), light, 0, 0.095, 0, FLAT), part(cone(0.04, 0.05, 10, 0.03), cream, 0, 0.14, 0), part(bead(0.035), light, 0, 0.175, 0));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * T, c = Math.cos(a), s = Math.sin(a); g.add(part(bead(0.05), cream, c * 0.13, 0.03, s * 0.13), limb([c * 0.13, 0.03, s * 0.13], [c * 0.25, 0.05, s * 0.25], 0.02, 0.026, dark, 7), part(bead(0.03), team, Math.cos(a + 0.785) * 0.19, -0.02, Math.sin(a + 0.785) * 0.19)); }
    return g;
  }
  const g = group(part(ring(0.19, 0.03, 18), team), part(ring(0.165, 0.014, 24), light), part(shape("sea-swirl", () => new THREE.CircleGeometry(0.12, 20)), light)), rnd = dice(5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * T + rnd() * 0.2, r = 0.25 + rnd() * 0.02, c = Math.cos(a), s = Math.sin(a), z = (rnd() - 0.5) * 0.06; g.add(limb([c * 0.19, s * 0.19, 0], [c * r, s * r, z], 0.022, 0.016, i % 2 ? pink : cream, 5), part(bead(0.024), i % 2 ? rose : team, c * r, s * r, z)); }
  g.rotation.x = -0.5;
  return g;
}

/** Deep sea */
export const sea: Skin = {
  name: "Deep sea",
  ship, engines: SCREWS, flame: 0.6, bubbles: true, water: true,
  place: (k: Place) => k === "sun" ? reef() : k === "giant" ? clam() : k === "dwarf" ? worms() : group(...jelly(-0.24, 0.3, -0.1, 0.66, pink, rose, 1), ...jelly(0.55, 0.22, -0.5, 0.31, violet, lilac, 2), ...jelly(0.12, 0.02, 0.66, 0.3, violet, lilac, 3)),
  hot: smoker, building,
  // Bubbles that went around with the current.
  spot: () => group(part(ball(0.62, 2), glass), part(bead(0.2), shine, -0.22, 0.52, 0.2, [0, 0, 0.4], [1, 0.5, 0.8]), part(ball(0.28, 1), glass, 0.62, 0.3, 0.2), part(ball(0.18, 1), glass, -0.5, 0.5, -0.5)),
  sky: `vec3 sky(vec3 d) {
    vec3 up = normalize(vec3(.3, .8, -.5)), a = normalize(cross(up, vec3(0., 0., 1.))), b = cross(a, up); float y = d.y, near = max(0., dot(d, up));
    vec3 c = mix(vec3(.002, .014, .04), vec3(.006, .07, .125), smoothstep(-.5, .12, y)); c = mix(c, vec3(.014, .17, .22), smoothstep(.0, .7, y));
    c *= .75 + .5 * fbm(d * 2.2 + 3.);
    // Mountains far away, in two rows, and the water between them.
    vec2 w = normalize(d.xz); for (int i = 0; i < 2; i++) { float f = float(i), h = fbm(vec3(w * (2.2 + f * 1.7), f * 9. + 2.)); h = h * h * .62 - .1 - f * .05; c = mix(c, mix(vec3(.006, .06, .10), vec3(.002, .024, .05), f) * (.7 + .6 * smoothstep(-.3, .3, y)), smoothstep(.012, -.004, y - h)); }
    // Shafts of light that all come from one place above.
    vec2 q = vec2(dot(d, a), dot(d, b)); q /= max(.001, length(q)); float ray = noise(vec3(q * 4. + 20., 1.)) * .55 + noise(vec3(q * 11. + 40., 5.)) * .45; ray = pow(smoothstep(.38, .85, ray), 1.5);
    c += vec3(.16, .62, .6) * ray * smoothstep(-.6, .5, dot(d, up)) * smoothstep(-.35, .2, y) * .26 * (.45 + .6 * near);
    // The surface, where the light breaks.
    c += vec3(.3, .85, .78) * (pow(near, 5.) * .16 + pow(near, 28.) * .4); vec2 s = d.xz / max(.12, y); float net = 1. - abs(noise(vec3(s * 9. + 90., 2.) + fbm(vec3(s * 5. + 50., 7.)) * 1.4) * 2. - 1.); c += vec3(.3, .8, .75) * pow(net, 7.) * smoothstep(.45, .9, y) * .11;
    // Little living things that drift by.
    vec3 g = d * 60., i3 = floor(g); float k = hash(i3 + 3.); if (k > .972) c += vec3(.4, .95, .85) * smoothstep(.16, 0., length(fract(g) - .5 - (vec3(hash(i3 + 1.), hash(i3 + 2.), hash(i3 + 5.)) - .5) * .5)) * (.1 + .5 * hash(i3 + 9.));
    return c; }`,
  ground: `vec3 ground(vec2 p, vec2 slope, float r) {
    vec2 f = p + slope * 5.; vec4 a = n4(f * .013 + .2), b = n4(f * .05 + a.rg * .12);
    // Sand with ripples, and dark plains of weed, far below the map.
    float weed = smoothstep(.5, .62, a.g * .7 + b.g * .36), wave = sin(f.x * 1.5 + f.y * 3.4 + a.r * 34. + b.r * 5.);
    vec3 c = mix(vec3(.004, .032, .08), vec3(.005, .058, .09), smoothstep(.3, .72, a.r)) * (.86 + .28 * b.r) * (1. + .13 * wave * (1. - weed)); c = mix(c, vec3(.002, .03, .034) * (.7 + .8 * b.b), weed * .85);
    // The net of light that the waves throw on the floor. It lives in patches, and moves.
    vec2 o = f * .1; vec2 bend = (b.rg - .5) * .16; float n1 = n4(o + bend + vec2(t * .006, t * .003)).b, n2 = n4(o * 1.13 - bend + vec2(.37 - t * .005, t * .004)).b, lit = smoothstep(.32, .7, n4(p * .016 + vec2(t * .0015, 0.)).g);
    c += vec3(.02, .19, .2) * pow(min(n1, n2) * 1.75, 3.) * (.1 + .9 * lit) * .27; c += vec3(.002, .022, .03) * lit;
    // Broad shafts of light that fall past the map.
    c *= .84 + .32 * smoothstep(.3, .75, n4(vec2(dot(p, vec2(.03, .021)) + t * .001, dot(p, vec2(-.004, .006)))).r);
    return c * mix(1.05, .4, smoothstep(.5, 1.9, r)); }`,
  middle: `vec4 middle(vec2 p) {
    float r = length(p), w = 3.4 * log(r + .06) - t * .55, s = sin(w), k = cos(w); vec2 q = mat2(k, s, -s, k) * p; vec4 a = n4(q * .55 + .3), b = n4(q * 1.7 + a.rg * .15);
    // Three arms of foam go down, and it gets darker and darker.
    float an = atan(q.y, q.x), arm = .5 + .5 * cos(an * 3. + a.r * 2.), deep = smoothstep(.12, .85, r), foam = smoothstep(.45, .95, b.b * .75 + arm * .45 + a.g * .15) * smoothstep(.13, .4, r);
    vec3 c = mix(vec3(.0, .004, .012), vec3(.01, .13, .17), deep * deep) * (.6 + .8 * b.r); c += mix(vec3(.02, .3, .36), vec3(.5, .95, .9), foam * deep) * foam * (.18 + .75 * deep);
    c += vec3(.15, .8, .8) * exp(-pow((r - .2) * 16., 2.)) * .22 * (.4 + arm);
    return vec4(c, smoothstep(1., .62, r + (a.g - .5) * .3)); }`,
  light: { all: [0.16, 0.27, 0.34], key: [0.72, 0.9, 0.84] }, close: { seams: false, windows: false },
  music: SEA,
};
