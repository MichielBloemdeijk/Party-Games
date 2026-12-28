import * as THREE from "three";
import { ball, box, cone, gem, ink, part, ring, type Kind } from "../art.ts";
import type { Place } from "./skin.ts";

type V = [x: number, y: number, z: number];
type Paint = THREE.Material;
type Add = (...m: THREE.Object3D[]) => void;

// Wood, cloth and metal.
const oak = ink("#a8703f"), pine = ink("#b98a54"), plank = ink("#b98f5c"), dark = ink("#5f3a24"), rope = ink("#8a6a48"), iron = ink("#2f3440"), steel = ink("#6d7686"), gold = ink("#f0c04a"), bone = ink("#efe6d2"), hole = ink("#1d1620"), pane = ink("#ffdf8a");
const canvas = ink("#ead9b4"), tan = ink("#cdb588");
/** Cloth and light in the colour of the empire. Without an owner it is bare canvas. */
const team = ink("#f4ead4", 1), deep = ink("#93866f", 1), lamp = ink("#ffffff", 2);
// Land.
const sand = ink("#e3cb93"), grass = ink("#6fae4e"), moss = ink("#4f8f45"), leaf = ink("#3f9a4c"), leaf2 = ink("#66b850"), cliff = ink("#9a7d62"), rock = ink("#76604f"), under = ink("#4c3f42");
const tealGrass = ink("#4fa58f"), tealMoss = ink("#388579"), blueCliff = ink("#8fa9c6"), blueRock = ink("#5f7ba3"), blueUnder = ink("#3b4c75"), crystal = ink("#7fd4ff"), crystal2 = ink("#bdeaff"), water = ink("#8fd6f5"), foam = ink("#e6f6ff"), wall = ink("#e9e6dd");
const mauveGrass = ink("#a58fc0"), mauveCliff = ink("#8d7a9e"), mauveRock = ink("#665a80"), mauveUnder = ink("#453d60"), pink = ink("#ff9fcb"), pink2 = ink("#ffc4df"), pink3 = ink("#e573ab"), mist = ink("#cbbfe6"), bark = ink("#6b4a4a");
const clay = ink("#7a564e"), clay2 = ink("#63423c"), clayUnder = ink("#40292d"), clayTop = ink("#967062");
const basalt = ink("#4a3f48"), basalt2 = ink("#383039"), basaltUnder = ink("#241f2a"), lava = ink("#ff7a2e", 3);

/** Planks that have been in the wind for years. */
const worn = ink("#8a745c"), tan2 = ink("#9c8769");
const clodTop = ink("#8b8f86");

/** A skin over rows of points. `pick` says which of the strips along it are there, so that each can have its own paint. */
function loft(rows: V[][], round = false, pick: (col: number, row: number) => boolean = () => true): THREE.BufferGeometry {
  const at: number[] = [], n = rows[0].length;
  for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c < (round ? n : n - 1); c++) {
    if (!pick(c, r)) continue;
    const a = rows[r][c], b = rows[r][(c + 1) % n], d = rows[r + 1][c], e = rows[r + 1][(c + 1) % n], same = (p: V, q: V) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];
    if (!same(a, b)) at.push(...a, ...b, ...e);
    if (!same(d, e)) at.push(...a, ...e, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
  return g;
}
const stick = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true), UP = new THREE.Vector3(0, 1, 0);
/** A pole or a rope from one point to another. */
function rod(a: V, b: V, r: number, m: Paint): THREE.Mesh {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), way = q.clone().sub(p), mesh = new THREE.Mesh(stick, m);
  mesh.position.copy(p).add(q).multiplyScalar(0.5); mesh.scale.set(r, way.length(), r); mesh.quaternion.setFromUnitVectors(UP, way.normalize());
  return mesh;
}
const sheet = new THREE.PlaneGeometry(1, 1);
const both = (f: (side: number) => void) => { f(-1); f(1); };
/** The same numbers every time, so that everybody sees the same island. */
const dice = (seed: number) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

/** A flag that waves along `way`, on its pole. */
function flag(add: Add, x: number, y: number, z: number, tall: number, long: number, way: [number, number] = [0, -1], m: Paint = team, mark = long > 0.35): void {
  const high = long * 0.52, rows = [0, 0.33, 0.66, 1].map((u): V[] => { const w = Math.sin(u * 5) * long * 0.09, px = x + way[0] * u * long - way[1] * w, pz = z + way[1] * u * long + way[0] * w, h = high * (1 - u * 0.25); return [[px, y + tall - 0.01, pz], [px, y + tall - 0.01 - h, pz]]; });
  add(rod([x, y, z], [x, y + tall, z], long * 0.035 + 0.004, dark), part(loft(rows), m), part(ball(long * 0.07 + 0.004, 0), gold, x, y + tall, z));
  if (!mark) return;
  // The Jolly Roger, on both sides of the cloth.
  const s = high * 0.3, g = new THREE.Group();
  g.add(part(box(s * 1.35, s * 1.05, 0.03), bone, 0, s * 0.35, 0), part(box(s * 0.8, s * 0.6, 0.03), bone, 0, -s * 0.4, 0), part(box(s * 0.36, s * 0.36, 0.036), hole, -s * 0.32, s * 0.28, 0), part(box(s * 0.36, s * 0.36, 0.036), hole, s * 0.32, s * 0.28, 0));
  // As flat as the middle of the cloth, which leans a little.
  g.position.set(x + (way[0] * 0.495 - way[1] * 0.038) * long, y + tall - high * 0.45, z + (way[1] * 0.495 + way[0] * 0.038) * long); g.rotation.y = -Math.atan2(way[1] * 0.33 - way[0] * 0.104, way[0] * 0.33 + way[1] * 0.104); add(g);
}
/** A skull, lying on its back with its chin towards -z. */
function skull(add: Add, x: number, y: number, z: number, s: number, tip = 0, turn = 0): void {
  const g = new THREE.Group();
  g.add(part(ball(s, 1), bone, 0, 0, s * 0.18, [0, 0, 0], [1, 0.34, 0.86]), part(box(s * 0.95, s * 0.4, s * 0.5), bone, 0, -0.02 * s, -s * 0.72));
  both((k) => g.add(part(cone(s * 0.27, s * 0.12, 6, s * 0.27), hole, k * s * 0.4, s * 0.32, s * 0.04), part(box(s * 0.07, s * 0.1, s * 0.4), hole, k * s * 0.17, s * 0.17, -s * 0.8)));
  g.position.set(x, y, z); g.rotation.set(tip, turn, 0); add(g);
}

/** A balloon, sewn of long strips in two shades, with a net around it, a cap on its nose and fins on its tail. */
function balloon(add: Add, x: number, y: number, z: number, rx: number, ry: number, rz: number, bands = [0.42, -0.36]): void {
  const rows: V[][] = [], n = 12, long = 7;
  for (let i = 0; i <= long; i++) {
    const a = (i / long) * Math.PI, r = Math.sin(a) ** 0.72 * (1 + 0.1 * Math.cos(a)), at = -Math.cos(a) * -rz;
    rows.push(Array.from({ length: n }, (_, k): V => { const b = ((k + 0.5) / n) * Math.PI * 2; return i % long ? [x + Math.cos(b) * rx * r, y + Math.sin(b) * ry * r, z + at] : [x, y, z + at]; }));
  }
  add(part(loft(rows, true, (c) => c % 2 === 0), team), part(loft(rows, true, (c) => c % 2 === 1), deep));
  for (const u of bands) { const k = u ? 0.99 : 1.04; add(part(loft([-0.035, 0.035].map((d) => Array.from({ length: n }, (_, i): V => { const b = ((i + 0.5) / n) * Math.PI * 2; return [x + Math.cos(b) * rx * k, y + Math.sin(b) * ry * k, z + (u + d) * rz]; })), true), rope)); }
  add(part(cone(rx * 0.3, rz * 0.16, 6, rx * 0.04), gold, x, y, z + rz * 0.97, [Math.PI / 2, 0, 0]));
  for (const a of [0.25, 0.75, 1.25, 1.75]) {
    const c = Math.cos(a * Math.PI), s = Math.sin(a * Math.PI), p = (u: number, v: number): V => [x + c * rx * u, y + s * ry * u, z - rz * v];
    add(part(loft([[p(0.62, 0.62), p(0.2, 0.98)], [p(1.02, 0.86), p(0.98, 1.06)]]), canvas));
  }
}

interface Hull { back: number; front: number; wide: number; high: number; deck: number; /** How far bow and stern come up. */ sheer: number }
/** A wooden hull: dark below, a lighter band above, a rail in the colour of the empire, and a deck. */
function hull(add: Add, { back, front, wide, high, deck, sheer }: Hull): (u: number) => { w: number; y: number; z: number } {
  const at = (u: number) => ({ w: wide * (u < 0.45 ? 0.74 + 0.26 * Math.sin((u / 0.45) * Math.PI / 2) : Math.max(0.03, Math.cos(((u - 0.45) / 0.55) * Math.PI / 2) ** 0.7)), y: deck + sheer * (u < 0.4 ? ((0.4 - u) / 0.4) ** 1.6 * 1.1 : ((u - 0.4) / 0.6) ** 2), z: back + (front - back) * u });
  const U = [0, 0.14, 0.32, 0.52, 0.7, 0.85, 1], skins: V[][] = [], rails: V[][][] = [[], []], floor: V[][] = [];
  for (const u of U) {
    const { w, y, z } = at(u), keel = y - high * (u > 0.7 ? 1 - ((u - 0.7) / 0.3) ** 2 * 0.62 : u < 0.2 ? 0.8 + u : 1), h = y - keel, rake = u === 1 ? (front - back) * 0.03 : 0, side = (s: number): V[] => [[s * w, y, z + rake], [s * w * 1.05, y - h * 0.36, z + rake * 0.4], [s * w * 0.74, y - h * 0.76, z]];
    skins.push([...side(-1), [0, keel, z], ...side(1).reverse()]);
    [-1, 1].forEach((s, i) => rails[i].push([[s * w * 0.88, y + high * 0.09, z + rake], [s * (w * 1.07 + 0.006), y + high * 0.09, z + rake], [s * (w * 1.09 + 0.006), y - high * 0.13, z + rake]]));
    floor.push([[-w * 0.94, y - high * 0.06, z], [w * 0.94, y - high * 0.06, z]]);
  }
  add(part(loft(skins, false, (c) => c === 0 || c === 5), oak), part(loft(skins, false, (c) => c > 0 && c < 5), dark), part(loft(floor), plank), ...rails.map((r) => part(loft(r), team)));
  const [a] = skins; add(part(loft([a.slice(0, 4), [a[6], a[5], a[4], a[3]]]), pine));
  return at;
}
/** A propeller at the back, with a cap. */
function propeller(add: Add, x: number, y: number, z: number, r: number, blades = 4, roll = 0.4): void {
  add(part(cone(r * 0.2, r * 0.5, 6, r * 0.08), gold, x, y, z, [-Math.PI / 2, 0, 0]), rod([x, y, z], [x, y, z + r * 1.1], r * 0.09, iron));
  for (let i = 0; i < blades; i++) { const a = roll + (i / blades) * Math.PI * 2; add(part(box(r * 0.3, r * 0.86, r * 0.05), pine, x - Math.sin(a) * r * 0.54, y + Math.cos(a) * r * 0.54, z, [0, 0.5, a])); }
}
const barrel = new THREE.CylinderGeometry(0.68, 1, 1, 6, 1, true);
/** A cannon that looks to the side (-1 or 1), or to the front (0). */
function cannon(add: Add, x: number, y: number, z: number, s: number, side: number): void {
  const turn: V = side ? [0, 0, -side * Math.PI / 2] : [Math.PI / 2, 0, 0], k = (u: number): V => (side ? [x + side * u * s, y, z] : [x, y, z + u * s]);
  add(part(barrel, iron, ...k(0.4), turn, [s * 0.27, s * 1.3, s * 0.27]), part(cone(s * 0.27, s * 0.2, 6, s * 0.27), steel, ...k(1.02), turn));
}
function lantern(add: Add, x: number, y: number, z: number, s: number): void { add(part(box(s, s * 1.25, s), lamp, x, y, z), part(cone(s * 0.9, s * 0.6, 4, 0), dark, x, y + s * 0.9, z, [0, Math.PI / 4, 0])); }
/** A sail like the wing of a bat, on the side of a ship: poles from one point, and cloth between them. */
function wing(add: Add, side: number, from: V, tips: V[]): void {
  const [x, y, z] = from, root: V = [side * x, y, z], line = tips.map((p): V => [side * p[0], p[1], p[2]]), rows: V[][] = [];
  line.forEach((p, i) => {
    const mid = (a: V, b: V, u: number, sag = 0): V => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + sag, a[2] + (b[2] - a[2]) * u];
    rows.push([root, mid(root, p, 0.55), p]);
    if (i + 1 < line.length) { const q = mid(p, line[i + 1], 0.5), e = mid(root, q, 0.88, 0.03 * x); rows.push([root, mid(root, q, 0.52, 0.05 * x + 0.02), e]); }
    add(rod(root, p, 0.011 + 0.004 * tips[0][0], dark));
  });
  add(part(loft(rows, false, (c) => c === 0), canvas), part(loft(rows, false, (c) => c === 1), team));
}
/** A square sail full of wind, hanging from a yard. */
function sail(add: Add, x: number, y: number, z: number, wide: number, high: number, m: Paint, band: Paint = m): void {
  const rows = [0, 0.33, 0.67, 1].map((v): V[] => [-1, -0.5, 0, 0.5, 1].map((u) => [x + u * wide * (0.42 + 0.08 * v), y - v * high, z + 0.3 * high * Math.sin(v * Math.PI * 0.85 + 0.25) * (1 - u * u * 0.55)]));
  add(part(loft(rows, false, (_, r) => r !== 1), m), part(loft(rows, false, (_, r) => r === 1), band), rod([x - wide * 0.52, y + 0.01, z], [x + wide * 0.52, y + 0.01, z], 0.022, dark));
}

/** The engines are propellers, with only a little wind behind them. */
export const PROPELLERS: [number, number, number, number][][] = [[], [[0, -0.27, -0.44, 0.04]], [[-0.34, 0.08, -0.74, 0.05], [0.34, 0.08, -0.74, 0.05]], [[-0.24, -0.36, -0.98, 0.07], [0.24, -0.36, -0.98, 0.07]], [[-0.72, 0.3, -1.38, 0.08], [0.72, 0.3, -1.38, 0.08], [0, -0.5, -1.36, 0.1]]];

export function airship(strength: number): THREE.Group {
  const g = new THREE.Group(), add: Add = (...m) => { g.add(...m); };
  if (strength === 1) {
    // A sloop: one slim balloon, and two sails like the wings of a bat.
    const at = hull(add, { back: -0.36, front: 0.35, wide: 0.105, high: 0.17, deck: -0.22, sheer: 0.07 });
    balloon(add, 0, 0.14, 0.03, 0.18, 0.16, 0.37);
    skull(add, 0, 0.295, 0.1, 0.075, -0.08);
    add(rod([0, -0.17, 0.33], [0, -0.1, 0.49], 0.012, dark), part(loft([[[0, -0.1, 0.48], [0, -0.17, 0.32]], [[0, 0.02, 0.3], [0, -0.15, 0.2]]]), canvas));
    both((s) => { wing(add, s, [0.1, -0.2, 0.1], [[0.36, -0.06, 0.24], [0.485, -0.08, 0.02], [0.4, -0.16, -0.24]]); for (const [u, z] of [[0.2, -0.16], [0.75, 0.24]]) add(rod([s * at(u).w, at(u).y, at(u).z], [s * 0.13, 0.08, z], 0.007, rope)); cannon(add, s * 0.1, -0.265, -0.05, 0.06, s); });
    propeller(add, 0, -0.27, -0.42, 0.11, 3); lantern(add, 0, -0.08, -0.35, 0.035);
    add(part(box(0.012, 0.13, 0.09), team, 0, -0.36, -0.38));
  } else if (strength === 2) {
    // A brig between two balloons.
    const at = hull(add, { back: -0.58, front: 0.6, wide: 0.17, high: 0.3, deck: -0.12, sheer: 0.12 });
    both((s) => {
      balloon(add, s * 0.36, 0.13, 0, 0.19, 0.19, 0.62); propeller(add, s * 0.36, 0.08, -0.7, 0.12, 3, s);
      for (const z of [-0.3, 0.26]) add(rod([0, -0.1, z], [s * 0.36, 0, z], 0.022, pine), rod([s * 0.15, -0.1, z], [s * 0.3, 0.2, z], 0.009, rope));
      for (const z of [-0.2, 0.04]) cannon(add, s * 0.17, -0.2, z, 0.09, s);
      cannon(add, s * 0.075, -0.05, 0.36, 0.08, 0);
    });
    add(rod([0, -0.14, 0.02], [0, 0.5, 0.02], 0.02, dark), rod([0, 0, 0.55], [0, 0.14, 0.79], 0.018, dark), part(loft([[[0, 0.13, 0.76], [0, 0.0, 0.5]], [[0.03, 0.27, 0.42], [0.05, 0.02, 0.28]], [[0, 0.47, 0.03], [0, 0.02, 0.05]]]), canvas));
    sail(add, 0, 0.4, 0, 0.34, 0.34, canvas, team); flag(add, 0, 0.48, 0.02, 0.22, 0.26);
    add(part(box(0.26, 0.15, 0.2), pine, 0, 0.0, -0.48), part(box(0.3, 0.03, 0.25), deep, 0, 0.09, -0.48)); both((s) => add(part(box(0.055, 0.07, 0.01), pane, s * 0.06, 0.01, -0.586)));
    lantern(add, 0, 0.15, -0.55, 0.05); void at;
  } else if (strength === 3) {
    // A broad ship full of cannons, under three balloons.
    hull(add, { back: -0.84, front: 0.86, wide: 0.42, high: 0.5, deck: -0.26, sheer: 0.16 });
    balloon(add, 0, 0.36, 0.44, 0.29, 0.27, 0.54); skull(add, 0, 0.625, 0.5, 0.13, -0.06);
    both((s) => {
      balloon(add, s * 0.44, 0.34, -0.4, 0.27, 0.26, 0.52);
      for (const z of [-0.45, -0.18, 0.09, 0.36]) { cannon(add, s * 0.44, -0.42, z, 0.15, s); add(part(box(0.02, 0.15, 0.15), deep, s * 0.435, -0.42, z)); }
      // A platform with a big gun on each side.
      add(part(box(0.3, 0.05, 0.62), plank, s * 0.62, -0.2, -0.08), part(box(0.04, 0.09, 0.64), team, s * 0.77, -0.17, -0.08), rod([s * 0.44, -0.5, -0.2], [s * 0.74, -0.22, -0.2], 0.02, dark), rod([s * 0.44, -0.5, 0.1], [s * 0.74, -0.22, 0.1], 0.02, dark));
      add(part(cone(0.1, 0.09, 8, 0.08), dark, s * 0.63, -0.13, 0.06)); cannon(add, s * 0.63, -0.06, 0.06, 0.24, 0);
      wing(add, s, [0.76, -0.2, -0.3], [[1.03, -0.12, -0.1], [1.0, -0.14, -0.4], [0.84, -0.18, -0.62]]);
      for (const [x, z, hx, hz] of [[0.44, -0.62, 0.36, -0.66], [0.44, -0.2, 0.4, -0.2]]) add(rod([s * x, 0.12, z], [s * hx, -0.22, hz], 0.013, rope));
      add(rod([s * 0.2, 0.16, 0.28], [s * 0.4, -0.2, 0.2], 0.013, rope), rod([s * 0.16, 0.16, 0.66], [s * 0.2, -0.12, 0.62], 0.013, rope)); propeller(add, s * 0.24, -0.4, -0.95, 0.17, 4, s * 0.3);
      lantern(add, s * 0.26, 0.04, -0.82, 0.06);
    });
    add(part(box(0.6, 0.2, 0.3), pine, 0, -0.1, -0.66), part(box(0.68, 0.04, 0.38), deep, 0, 0.01, -0.66), rod([0, -0.02, 0.8], [0, 0.1, 1.03], 0.026, dark));
    for (const x of [-0.18, 0, 0.18]) add(part(box(0.09, 0.1, 0.01), pane, x, -0.09, -0.815));
    flag(add, 0, 0.0, -0.55, 0.88, 0.4);
  } else {
    // A flying galleon: a castle at the back, three masts of sails, and four balloons at the corners.
    hull(add, { back: -1.12, front: 1.1, wide: 0.4, high: 0.66, deck: -0.24, sheer: 0.24 });
    both((s) => {
      for (const z of [0.56, -0.7]) {
        balloon(add, s * 0.86, 0.34, z, 0.31, 0.3, 0.58, [0]);
        for (const d of [-0.22, 0.22]) add(rod([s * 0.36, -0.2, z + d], [s * 0.82, 0.1, z + d], 0.032, pine));
        add(rod([s * 0.38, -0.42, z], [s * 0.7, 0.02, z], 0.024, dark));
      }
      propeller(add, s * 0.86, 0.3, -1.38, 0.2, 3, s * 0.4);
      for (const z of [-0.56, -0.2, 0.16, 0.52]) { cannon(add, s * 0.41, -0.46, z, 0.15, s); add(part(sheet, deep, s * 0.43, -0.46, z, [0, Math.PI / 2, 0], [0.16, 0.16, 1])); }
      // Two towers of the castle.
      add(part(cone(0.1, 0.56, 8, 0.095), pine, s * 0.29, 0.26, -1.06), part(cone(0.15, 0.24, 8, 0), team, s * 0.29, 0.65, -1.06), part(cone(0.125, 0.05, 8, 0.125), dark, s * 0.29, 0.53, -1.06), part(box(0.05, 0.09, 0.02), pane, s * 0.29, 0.38, -0.96));
      flag(add, s * 0.29, 0.74, -1.06, 0.2, 0.17); lantern(add, s * 0.36, 0.16, -0.72, 0.075); lantern(add, s * 0.12, 0.13, 0.98, 0.06);
      for (const x of [0.09, 0.22]) add(part(sheet, pane, s * x, -0.02, -1.147, [0, 0, 0], [0.09, 0.12, 1]), part(sheet, pane, s * x, 0.24, -1.147, [0, 0, 0], [0.08, 0.1, 1]));
    });
    add(part(box(0.66, 0.26, 0.5), oak, 0, -0.02, -0.89), part(box(0.72, 0.045, 0.56), team, 0, 0.12, -0.89), part(box(0.5, 0.22, 0.34), pine, 0, 0.24, -0.97), part(box(0.58, 0.045, 0.42), team, 0, 0.36, -0.97), part(box(0.1, 0.17, 0.02), dark, 0, -0.03, -0.635));
    add(part(new THREE.TorusGeometry(0.09, 0.016, 4, 10), dark, 0, 0.27, -0.76)); for (const a of [0, 1.05, 2.1]) add(part(box(0.2, 0.014, 0.014), dark, 0, 0.27, -0.76, [0, 0, a]));
    // The masts.
    add(rod([0, -0.3, 0.6], [0, 1.0, 0.6], 0.032, dark), rod([0, -0.3, -0.1], [0, 1.2, -0.1], 0.036, dark), rod([0, 0.02, 1.04], [0, 0.28, 1.47], 0.034, dark));
    sail(add, 0, 0.56, 0.62, 0.8, 0.42, canvas, team); sail(add, 0, 0.93, 0.62, 0.56, 0.32, team);
    sail(add, 0, 0.62, -0.08, 0.86, 0.48, canvas, team); sail(add, 0, 1.08, -0.08, 0.62, 0.4, team);
    add(part(cone(0.07, 0.09, 8, 0.1), oak, 0, 1.13, -0.1), part(loft([[[0, 0.27, 1.44], [0, 0.06, 1.1]], [[0.04, 0.5, 1.0], [0.06, 0.08, 0.86]], [[0, 0.86, 0.62], [0, 0.1, 0.72]]]), tan));
    flag(add, 0, 1.12, -0.1, 0.34, 0.46, [0, -1], team, false);
    // The figurehead, all of gold, and the skull on the big sail.
    add(part(gem(0.1), gold, 0, -0.02, 1.2, [0.5, 0, 0], [0.7, 1, 1.4])); skull(add, 0, 0.9, 0.13, 0.13, Math.PI / 2, Math.PI);
    propeller(add, 0, -0.5, -1.3, 0.24, 4, 0.2);
  }
  return g;
}

interface Land { wide: number; top: number; low: number; seed: number; corners?: number; /** How ragged the rock is. */ rough?: number; x?: number; z?: number; /** Grass, its darker middle, the edge, the rock and what is below. */ paint: [Paint, Paint, Paint, Paint, Paint] }
/** An island in the air: flat on top, and a ragged root of rock below. Gives back where its edge is. */
function island(add: Add, { wide, top, low, seed, corners = 13, rough: jag = 1, x = 0, z = 0, paint }: Land): (angle: number) => number {
  const rnd = dice(seed), edge = Array.from({ length: corners }, () => 0.86 + 0.14 * rnd()), row = (r: number, y: number, rough: number): V[] => edge.map((e, i) => { const a = ((i + (rnd() - 0.5) * rough) / corners) * Math.PI * 2, q = r * wide * (rough ? e * (1 - rough * 0.35 * rnd()) : e); return [x + Math.cos(a) * q, y + (rnd() - 0.5) * rough * 0.16 * jag, z + Math.sin(a) * q]; });
  const tall = top - low, dot: V[] = edge.map(() => [x, top + 0.035 * jag, z]), rim = row(1, top - 0.035 * jag, 0), rows = [dot, row(0.62, top + 0.03 * jag, 0), row(0.94, top, 0), rim, row(0.98, top - tall * 0.16, 0.25), row(0.74, top - tall * 0.42, 0.5), row(0.42, top - tall * 0.72, 0.6), edge.map((): V => [x + 0.04, low, z])];
  add(part(loft(rows.slice(0, 2), true), paint[1]), part(loft(rows.slice(1, 3), true), paint[0]), part(loft(rows.slice(2, 4), true), paint[2]), part(loft(rows.slice(3, 5), true), paint[2]), part(loft(rows.slice(4, 6), true), paint[3]), part(loft(rows.slice(5), true), paint[4]));
  return (a) => { const u = ((a / (Math.PI * 2)) % 1 + 1) % 1 * corners, i = Math.floor(u), f = u - i; return wide * (edge[i] * (1 - f) + edge[(i + 1) % corners] * f); };
}
function palm(add: Add, x: number, y: number, z: number, tall: number, lean: number, turn: number): void {
  const c = Math.cos(turn), s = Math.sin(turn), at = (u: number): V => [x + c * lean * u * u, y + tall * u, z + s * lean * u * u], tip = at(1);
  add(rod(at(0), at(0.5), tall * 0.075, bark), rod(at(0.48), tip, tall * 0.055, bark));
  for (let i = 0; i < 7; i++) {
    const a = turn + (i / 7) * Math.PI * 2, r = 0.12 + tall * 0.46, p = (u: number, h: number, w: number): V => [tip[0] + Math.cos(a) * r * u - Math.sin(a) * w * r, tip[1] + h * tall, tip[2] + Math.sin(a) * r * u + Math.cos(a) * w * r];
    add(part(loft([[p(0, 0, 0), p(0, 0, 0)], [p(0.45, 0.13, -0.17), p(0.45, 0.13, 0.17)], [p(1, -0.12, -0.03), p(1, -0.12, 0.03)]]), i % 2 ? leaf : leaf2));
  }
}
/** A fir of two storeys. */
function pine3(add: Add, x: number, y: number, z: number, s: number): void { add(part(cone(s * 0.2, s * 0.6, 5, s * 0.2), bark, x, y + s * 0.3, z), part(cone(s, s * 1.4, 6, s * 0.25), tealMoss, x, y + s * 1.15, z), part(cone(s * 0.74, s * 1.2, 6, 0), tealGrass, x, y + s * 2, z, [0, 0.5, 0])); }
/** A hut or a house under a pointed roof in the colour of the empire. */
function house(add: Add, x: number, y: number, z: number, s: number, turn: number, walls: Paint = plank): void {
  const h = new THREE.Group();
  h.add(part(box(s, s * 0.72, s * 0.86), walls, 0, s * 0.34, 0), part(box(s * 0.28, s * 0.44, s * 0.06), dark, 0, s * 0.22, s * 0.44), part(box(s * 0.2, s * 0.2, s * 0.04), pane, s * 0.32, s * 0.42, s * 0.44),
    ...[team, deep].map((m, i) => part(loft([[0.62, 0.6], [1.2, 0], [0.62, -0.6]].map(([up, out]) => [-0.66, -0.4, -0.13, 0.13, 0.4, 0.66].map((u): V => [u * s, up * s, out * s])), false, (c) => c % 2 === i), m)));
  both((k) => h.add(part(loft([[[k * 0.5 * s, 0.68 * s, 0.43 * s], [k * 0.5 * s, 0.68 * s, -0.43 * s]], [[k * 0.5 * s, 1.16 * s, 0], [k * 0.5 * s, 1.16 * s, 0]]]), walls)));
  h.position.set(x, y, z); h.rotation.y = turn; add(h);
}

export function isle(kind: Place): THREE.Group {
  const g = new THREE.Group(), add: Add = (...m) => { g.add(...m); };
  if (kind === "sun") {
    // Palms, a beach and a hut.
    island(add, { wide: 0.96, top: 0.08, low: -0.92, seed: 5, paint: [sand, grass, sand, cliff, under] });
    add(part(cone(0.44, 0.08, 9, 0.34), moss, -0.12, 0.14, -0.14));
    house(add, -0.1, 0.16, -0.12, 0.38, 0.5); flag(add, 0.24, 0.1, -0.36, 0.54, 0.5, [0.8, 0.6]);
    palm(add, 0.5, 0.08, 0.2, 0.36, 0.18, 0.6); palm(add, -0.56, 0.08, 0.3, 0.32, 0.16, 2.6); palm(add, -0.4, 0.08, -0.62, 0.35, 0.14, 4.1);
    for (const [x, z, s] of [[0.24, 0.12, 0.08], [-0.42, 0.12, 0.09], [0.1, -0.52, 0.09], [0.36, -0.12, 0.06], [-0.6, -0.2, 0.07]]) add(part(ball(s, 0), leaf, x, 0.11 + s * 0.5, z, [0, x * 9, 0], [1.2, 0.9, 1.2]));
    for (const [x, z, a] of [[0.62, -0.36, 0], [-0.5, 0.56, 1], [0.7, -0.06, 2], [-0.8, -0.1, 0.6]]) add(part(ball(0.045, 0), a % 2 ? rock : cliff, x, 0.08, z, [a, a, 0]));
    // A chest that somebody forgot.
    add(part(box(0.15, 0.08, 0.1), oak, -0.05, 0.13, 0.5, [0, 0.4, 0]), part(box(0.155, 0.03, 0.105), gold, -0.05, 0.18, 0.5, [0, 0.4, 0]), part(box(0.15, 0.07, 0.03), dark, -0.07, 0.22, 0.46, [-0.5, 0.4, 0]));
    // A jetty, with a boat's worth of barrels.
    add(part(box(0.16, 0.03, 0.44), plank, 0.16, 0.08, 0.74), rod([0.1, 0.12, 0.93], [0.1, -0.12, 0.93], 0.022, dark), rod([0.22, 0.12, 0.93], [0.22, -0.12, 0.93], 0.022, dark), part(cone(0.055, 0.1, 7, 0.055), oak, 0.3, 0.15, 0.5), part(cone(0.055, 0.1, 7, 0.055), oak, 0.4, 0.15, 0.56), part(ball(0.09, 0), cliff, -0.24, 0.1, 0.62));
  } else if (kind === "nebula") {
    // Blossom in the mist.
    island(add, { wide: 0.86, top: 0.02, low: -0.95, seed: 21, corners: 11, paint: [mauveGrass, pink2, mauveCliff, mauveRock, mauveUnder] });
    for (const [x, z, s, h] of [[-0.3, -0.24, 0.36, 0.24], [0.38, -0.12, 0.27, 0.2], [-0.12, 0.46, 0.23, 0.16]]) {
      add(rod([x + 0.05, 0.02, z], [x, h * 0.6, z], s * 0.13, bark), rod([x, h * 0.5, z], [x + s * 0.5, h, z + s * 0.2], s * 0.08, bark));
      add(part(ball(s, 1), pink, x, h + 0.06, z, [0, 0, 0], [1, 0.62, 1]), part(ball(s * 0.62, 1), pink2, x - s * 0.3, h + s * 0.36, z - s * 0.1, [0, 1, 0], [1, 0.7, 1]), part(ball(s * 0.6, 1), pink3, x + s * 0.7, h, z + s * 0.35, [0, 2, 0], [1, 0.7, 1]));
    }
    // A gate, as in front of a shrine.
    both((s) => add(rod([0.36 + s * 0.17, 0.02, 0.4 - s * 0.1], [0.36 + s * 0.15, 0.44, 0.4 - s * 0.09], 0.035, team))); add(part(box(0.54, 0.06, 0.09), team, 0.36, 0.45, 0.4, [0, 0.53, 0]), part(box(0.42, 0.04, 0.06), deep, 0.36, 0.34, 0.4, [0, 0.53, 0]));
    for (const [a, y, s] of [[0.2, -0.1, 0.2], [1.25, -0.16, 0.24], [2.2, -0.08, 0.2], [3.2, -0.14, 0.24], [4.2, -0.06, 0.18], [5.2, -0.14, 0.22]]) add(part(ball(s, 1), mist, Math.cos(a) * (0.98 - s), y, Math.sin(a) * (0.98 - s), [0, a, 0], [1, 0.45, 1]));
    // A shrine between the trees.
    house(add, 0.1, 0.02, 0.06, 0.3, 0.5, bone);
    flag(add, -0.56, 0.02, 0.34, 0.54, 0.46, [-0.6, 0.6]);
  } else if (kind === "giant") {
    // Rich: two levels, a lighthouse, a waterfall, crystals and a village.
    island(add, { wide: 0.99, top: 0, low: -0.97, seed: 8, corners: 15, paint: [tealGrass, tealMoss, blueCliff, blueRock, blueUnder] });
    island(add, { wide: 0.54, top: 0.2, low: -0.1, seed: 17, corners: 10, x: -0.22, z: -0.26, paint: [tealGrass, tealMoss, blueCliff, blueCliff, blueRock] });
    // The lighthouse.
    const [x, z] = [-0.42, -0.42];
    [0.16, 0.14, 0.12, 0.1].forEach((r, i) => add(part(cone(r, 0.065, 9, r - 0.018), i % 2 ? wall : team, x, 0.24 + i * 0.065, z)));
    add(part(cone(0.13, 0.03, 9, 0.13), dark, x, 0.48, z), part(cone(0.07, 0.06, 8, 0.07), pane, x, 0.52, z), part(cone(0.13, 0.09, 9, 0), team, x, 0.59, z), part(box(0.07, 0.1, 0.05), dark, x + 0.09, 0.26, z + 0.115, [0, 0.66, 0]));
    // Water: a pool, a fall, a brook and one more fall over the edge.
    const fall = (w: number, line: V[]) => part(loft(line.map(([px, py, pz]): V[] => [[px - w, py, pz + w], [px - w * 0.3, py + 0.012, pz + w * 0.3], [px + w * 0.3, py + 0.012, pz - w * 0.3], [px + w, py, pz - w]]), false, (c) => c !== 1), water);
    const line: V[] = [[-0.06, 0.25, -0.06], [0.14, 0.22, 0.14], [0.2, 0.14, 0.2], [0.24, 0.045, 0.24], [0.42, 0.045, 0.42], [0.63, 0.015, 0.63], [0.69, -0.12, 0.69], [0.7, -0.62, 0.7]];
    add(fall(0.09, line), part(loft(line.map(([px, py, pz]): V[] => [[px - 0.027, py + 0.012, pz + 0.027], [px + 0.027, py + 0.012, pz - 0.027]])), foam), part(ball(0.13, 1), foam, 0.7, -0.64, 0.7, [0, 0, 0], [1, 0.5, 1]), part(ball(0.1, 0), foam, 0.24, 0.05, 0.24, [0, 0, 0], [1, 0.4, 1]));
    for (const [px, pz, s, tilt] of [[0.62, -0.3, 0.17, 0.2], [0.74, -0.14, 0.11, -0.3], [0.5, -0.48, 0.12, 0.4], [-0.72, 0.28, 0.12, 0.3], [-0.6, 0.42, 0.08, -0.2]]) add(part(gem(s), s > 0.11 ? crystal : crystal2, px, s * 1.1, pz, [tilt, px * 5, tilt], [0.62, 1.75, 0.62]));
    house(add, -0.24, 0.02, 0.5, 0.25, 0.4, wall); house(add, 0.1, 0.02, 0.74, 0.2, -0.3, wall); house(add, 0.6, 0.02, 0.2, 0.22, 1.3, wall); house(add, 0.05, 0.22, -0.5, 0.2, 0.9, wall);
    for (const [px, pz, py, s] of [[-0.5, 0.62, 0, 0.12], [0.32, -0.7, 0, 0.15], [-0.6, -0.12, 0.2, 0.1], [0.34, 0.06, 0, 0.1], [0.46, -0.66, 0, 0.11], [-0.08, -0.68, 0.2, 0.08], [-0.78, 0.02, 0, 0.1], [-0.36, 0.78, 0, 0.09]]) pine3(add, px, py, pz, s);
    // Bushes, stones and a path between the houses.
    for (const [px, pz, py, s] of [[0.12, -0.18, 0.2, 0.06], [-0.44, 0.0, 0.2, 0.05], [0.04, 0.4, 0, 0.06], [-0.02, 0.86, 0, 0.05], [0.78, 0.14, 0, 0.06]]) add(part(ball(s, 0), leaf2, px, py + s * 0.6, pz, [0, px * 9, 0], [1.2, 0.9, 1.2]));
    for (const [px, pz, w] of [[-0.2, 0.68, 0.07], [-0.08, 0.6, 0.06], [0.03, 0.56, 0.06], [0.12, 0.5, 0.05]]) add(part(cone(w, 0.02, 6, w * 0.9), sand, px, 0.035, pz));
    flag(add, -0.5, 0.0, 0.66, 0.5, 0.42, [-0.7, 0.5]);
  } else {
    // Bare rock, where somebody has put up a tent.
    island(add, { wide: 0.88, top: -0.02, low: -0.8, seed: 33, corners: 9, paint: [clayTop, clay, clay, clay2, clayUnder] });
    for (const [x, z, r, h, a] of [[-0.42, -0.3, 0.36, 0.42, 0.2], [-0.02, -0.52, 0.26, 0.3, 1], [-0.62, 0.14, 0.2, 0.22, 2]]) add(part(cone(r, h, 5, r * 0.42), clay2, x, h / 2 - 0.06, z, [0.06, a, 0.05]), part(cone(r * 0.45, h * 0.18, 5, r * 0.26), clayTop, x - 0.02, h + 0.01, z, [0.06, a, 0.05]));
    add(part(cone(0.38, 0.38, 6, 0.02), team, 0.26, 0.17, 0.2), part(box(0.12, 0.17, 0.02), hole, 0.31, 0.07, 0.51, [-0.5, 0.2, 0])); flag(add, 0.26, 0.32, 0.2, 0.26, 0.4, [0.8, 0.4]);
    add(part(ball(0.1, 0), clay2, -0.2, 0.02, 0.5), part(ball(0.07, 0), clay, 0.62, 0.0, -0.24), rod([0.45, -0.02, -0.42], [0.5, 0.3, -0.46], 0.03, bark), rod([0.48, 0.18, -0.44], [0.62, 0.34, -0.36], 0.018, bark), rod([0.49, 0.24, -0.45], [0.38, 0.4, -0.5], 0.018, bark));
  }
  return g;
}

/** A volcano on a rock that comes apart: fire in its mouth, down its sides and in the cracks below. */
export function volcano(): THREE.Group {
  const g = new THREE.Group(), add: Add = (...m) => { g.add(...m); }, rnd = dice(3), n = 14;
  const row = (r: number, y: number, rough: number): V[] => Array.from({ length: n }, (_, i) => { const a = ((i + (rnd() - 0.5) * rough) / n) * Math.PI * 2, q = r * (1 - rough * 0.28 * rnd()); return [Math.cos(a) * q, y + (rnd() - 0.5) * rough * 0.12, Math.sin(a) * q]; });
  const rows = [row(0.25, 0.7, 0.2), row(0.33, 0.74, 0.5), row(0.41, 0.5, 0.3), row(0.56, 0.24, 0.35), row(0.76, 0.04, 0.35), row(0.97, -0.04, 0.3), row(0.95, -0.2, 0.3), row(0.7, -0.5, 0.5), row(0.36, -0.78, 0.5), Array.from({ length: n }, (): V => [0, -0.97, 0])];
  add(part(loft(rows.slice(0, 2), true), basalt2), part(loft(rows.slice(1, 4), true), basalt), part(loft(rows.slice(3, 6), true), basalt2), part(loft(rows.slice(5, 7), true), basalt), part(loft(rows.slice(6), true), basaltUnder));
  add(part(ball(0.27, 1), lava, 0, 0.66, 0, [0, 0, 0], [1, 0.45, 1]));
  // Streams run down along the corners of the mountain, and split.
  const out = (p: V, k: number): V => [p[0] * k, p[1] + 0.012, p[2] * k];
  const stream = (cols: number[], from: number, wide: number) => { const line = cols.map((c, i) => out(rows[from + i][((c % n) + n) % n], 1.02)); add(part(loft(line.map((p, i): V[] => { const l = Math.hypot(p[0], p[2]) || 1, w = wide * (i === line.length - 1 ? 0.25 : 1 - 0.1 * i) * (0.8 + 0.5 * rnd()); return [[p[0] - (p[2] / l) * w, p[1], p[2] + (p[0] / l) * w], [p[0] * 1.015, p[1] + 0.012, p[2] * 1.015], [p[0] + (p[2] / l) * w, p[1], p[2] - (p[0] / l) * w]]; })), lava)); };
  stream([1, 1, 2, 2, 2, 2, 2], 1, 0.06); stream([4, 4, 4, 5, 5], 1, 0.045); stream([6, 7, 7, 7, 7, 6, 6], 1, 0.06); stream([9, 9, 10, 10], 1, 0.045); stream([11, 12, 12, 12, 12, 12], 1, 0.055); stream([4, 3, 3, 3], 3, 0.03); stream([10, 9, 9, 9, 9], 3, 0.035); stream([0, 0, 0, 1], 4, 0.03); stream([5, 5, 4], 5, 0.03);
  for (const [a, r, s] of [[0.5, 0.72, 0.1], [2.6, 0.78, 0.12], [3.7, 0.7, 0.09], [5.6, 0.76, 0.11]]) add(part(gem(s), basalt2, Math.cos(a) * r, 0.06, Math.sin(a) * r, [a, a, 0], [1, 1.6, 1]));
  return g;
}

/** A loose stone in the air. */
export function clod(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(cone(0.85, 0.2, 7, 0.78), clodTop, 0, 0.18, 0), part(cone(0.12, 0.85, 7, 0.82), mauveRock, 0, -0.35, 0), part(gem(0.3), mauveCliff, 0.2, 0.4, 0.1, [0.3, 0.4, 0], [1, 1.3, 1]), part(gem(0.18), mauveRock, -0.3, 0.3, 0.2));
  return g;
}

export function post(kind: Kind): THREE.Group {
  const g = new THREE.Group(), add: Add = (...m) => { g.add(...m); }, ground = (r: number, top: Paint) => island(add, { wide: r * 1.06, top: -0.035, low: -0.22, seed: 12, corners: 8, rough: 0.35, paint: [top, top, cliff, rock, under] });
  if (kind === "core") {
    // A ring of jetties around the island, with towers, flags and lanterns.
    const n = 18, R = 0.4, at = (a: number, r: number, y: number): V => [Math.cos(a) * r, y, Math.sin(a) * r];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; add(part(box(0.1, 0.022, 0.118), i % 2 ? worn : tan2, ...at(a, R, 0), [0, -a, 0])); }
    const hoop = (r: number, y: number, h: number, m: Paint) => add(part(loft([0, h].map((d) => Array.from({ length: n }, (_, i): V => at((i + 0.5) / n * Math.PI * 2, r, y + d))), true), m));
    hoop(0.456, -0.022, 0.05, team); hoop(0.35, -0.022, 0.04, team); add(part(loft([0.388, 0.414].map((r) => Array.from({ length: n }, (_, i): V => at((i / n) * Math.PI * 2, r, 0.02))), true), lamp));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4 + 0.125) * Math.PI * 2, [x, , z] = at(a, 0.415, 0);
      add(part(cone(0.05, 0.13, 6, 0.042), pine, x, 0.07, z), part(cone(0.075, 0.1, 6, 0), team, x, 0.185, z), part(cone(0.02, 0.1, 5, 0.05), dark, x, -0.06, z)); flag(add, x, 0.22, z, 0.1, 0.09, [Math.cos(a + 1.5), Math.sin(a + 1.5)]);
      lantern(add, ...at(a + Math.PI / 4, 0.44, 0.05), 0.032);
    }
  } else if (kind === "mine") {
    // A gold mine: a hill with a way in, a cart, and more gold than fits.
    ground(0.17, sand);
    add(part(cone(0.12, 0.16, 6, 0.045), cliff, -0.03, 0.045, -0.03), part(box(0.07, 0.075, 0.03), hole, 0.0, 0.0, 0.07), rod([-0.042, -0.035, 0.085], [-0.042, 0.05, 0.085], 0.011, dark), rod([0.042, -0.035, 0.085], [0.042, 0.05, 0.085], 0.011, dark), part(box(0.115, 0.022, 0.03), team, 0, 0.055, 0.085));
    for (const [x, y, z, s] of [[0.11, -0.005, 0.02, 0.05], [0.1, 0.0, -0.06, 0.04], [0.13, -0.02, 0.07, 0.03], [-0.03, 0.14, -0.03, 0.055]]) add(part(gem(s), gold, x, y, z, [0.3, x * 9, 0.2]));
    flag(add, -0.11, -0.03, 0.05, 0.22, 0.12, [-0.8, 0.5]);
  } else if (kind === "shield") {
    // A windmill that keeps the bad weather out.
    ground(0.15, grass);
    add(part(cone(0.075, 0.17, 8, 0.048), wall, 0, 0.055, 0), part(cone(0.066, 0.07, 8, 0), team, 0, 0.175, 0), part(box(0.03, 0.05, 0.01), dark, 0, 0.0, 0.074), part(ball(0.017, 0), gold, 0, 0.13, 0.082));
    for (let i = 0; i < 4; i++) { const a = 0.4 + (i / 4) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); add(rod([0, 0.13, 0.08], [-s * 0.16, 0.13 + c * 0.16, 0.08], 0.006, dark), part(box(0.05, 0.115, 0.006), i % 2 ? canvas : team, -s * 0.1 + c * 0.027, 0.13 + c * 0.1 + s * 0.027, 0.08, [0, 0.15, a])); }
    lantern(add, 0.09, -0.01, 0.06, 0.028);
  } else if (kind === "fort") {
    // A stone tower with cannons on all sides.
    ground(0.18, sand);
    add(part(cone(0.1, 0.18, 8, 0.082), steel, 0, 0.06, 0), part(cone(0.105, 0.035, 8, 0.108), wall, 0, 0.165, 0), part(cone(0.107, 0.025, 8, 0.107), team, 0, 0.1, 0));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(part(box(0.034, 0.035, 0.034), wall, Math.cos(a) * 0.09, 0.2, Math.sin(a) * 0.09, [0, -a, 0])); }
    for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); add(rod([c * 0.07, 0.045, s * 0.07], [c * 0.17, 0.06, s * 0.17], 0.02, iron), part(cone(0.032, 0.045, 6, 0.032), oak, c * 0.145, -0.01, s * 0.145)); }
    for (const a of [0, 1.57, 3.14, 4.71]) add(part(box(0.018, 0.045, 0.012), hole, Math.sin(a) * 0.089, 0.06, Math.cos(a) * 0.089, [0, a, 0]));
    flag(add, 0, 0.17, 0, 0.17, 0.14, [0.8, 0.5]); lantern(add, 0, 0.2, 0.0, 0.035);
  } else {
    // A wheel of wood with another place in it.
    const wheel = new THREE.Group();
    wheel.add(part(ring(0.18, 0.026, 12), oak), part(ring(0.15, 0.011, 20), lamp, 0, 0, 0.012), part(new THREE.CircleGeometry(0.125, 16), lamp, 0, 0, 0, [0, 0, 0], [0.62, 0.62, 1]));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; wheel.add(part(box(0.055, i % 2 ? 0.035 : 0.05, 0.065), i % 2 ? dark : team, Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0, [0, 0, a])); }
    wheel.rotation.x = -0.5; g.add(wheel);
  }
  return g;
}
