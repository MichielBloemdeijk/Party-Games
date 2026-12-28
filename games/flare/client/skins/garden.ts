import * as THREE from "three";
import { box, ink, part } from "../art.ts";
import { GARDEN } from "./garden-music.ts";
import type { Place, Skin } from "./skin.ts";

type V = [number, number, number];
type Ink = THREE.MeshStandardMaterial;
const TAU = Math.PI * 2;
/** Everything here is round and soft, so the shapes bring their own light and shade. */
const soft = (color: string, what = 0) => ink(color, what, true);

// In the colour of the empire: bright, a little darker, and light. Paint that is too bright turns white from far away, so the small ones are `rich`.
const rich = soft("#a4a4a4", 1), team = soft("#dcdcdc", 1), deep = soft("#8f8f96", 1), lamp = soft("#fff3c4", 2);
const night = soft("#2b1c2e"), brown = soft("#74432f"), fluff = soft("#fff0cf"), white = soft("#ffffff"), wing = soft("#b4c9e2"), gold = soft("#ffd23f"), cheek = soft("#ff8fa3");
const leaf = soft("#4f9a3c"), moss = soft("#2f6d38"), pad = soft("#2c7a52"), cream = soft("#f6e6c8");

/** A smooth skin over f(u, v), with both from 0 to 1. */
function skin(f: (u: number, v: number) => V, nu: number, nv: number): THREE.BufferGeometry {
  const at: number[] = [], out: number[] = [], index: number[] = [], e = 0.002, a = new THREE.Vector3(), b = new THREE.Vector3(), keep = (x: number) => Math.min(1 - e * 2, Math.max(e * 2, x));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, U = keep(u), W = keep(v);
    at.push(...f(u, v));
    a.set(...f(U + e, W)).sub(b.set(...f(U - e, W))); const c = new THREE.Vector3(...f(U, W + e)).sub(b.set(...f(U, W - e)));
    a.cross(c).normalize(); out.push(a.x, a.y, a.z);
    if (i < nu && j < nv) { const k = i * (nv + 1) + j; index.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(out, 3)); g.setIndex(index);
  return g;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pair = (f: (side: number) => void) => { f(-1); f(1); };
const around = (n: number, f: (angle: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) f(from + (i / n) * TAU, i); };

/** An egg that points at z. `bands` are its stripes from tail to nose: where each one ends (0..1), and its ink. */
function egg(g: THREE.Group, [x, y, z]: V, [rx, ry, rz]: V, bands: [number, Ink][], n = 12, blunt = 1, turn: V = [0, 0, 0]): void {
  let from = 0;
  for (const [to, m] of bands) {
    const a = from; from = to;
    g.add(part(skin((u, v) => { const t = mix(a, to, u) * Math.PI, r = Math.sin(t) ** blunt, w = v * TAU; return [Math.cos(w) * r * rx, Math.sin(w) * r * ry, -Math.cos(t) * rz]; }, Math.max(1, Math.round((to - a) * 8)), n), m, x, y, z, turn));
  }
}
const orb = (g: THREE.Group, at: V, r: number, m: Ink, n = 8) => g.add(part(new THREE.SphereGeometry(r, n, Math.max(4, Math.round(n * 0.7))), m, ...at));
/** A bent stick that gets thinner. */
function stick(points: V[], r0: number, r1: number, m: Ink, nu = 5, n = 5): THREE.Mesh {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), p = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), o = new THREE.Vector3();
  return part(skin((u, v) => {
    c.getPoint(u, p); c.getTangent(u, d); s.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); o.copy(d).cross(s);
    const r = mix(r0, r1, u), a = v * TAU; return [p.x + (s.x * Math.cos(a) + o.x * Math.sin(a)) * r, p.y + (s.y * Math.cos(a) + o.y * Math.sin(a)) * r, p.z + (s.z * Math.cos(a) + o.z * Math.sin(a)) * r];
  }, nu, n), m);
}
/** A wing to one side: how long and wide, how far back it points, and how high its tip is. With a tip in the colour of the empire. */
function flap(g: THREE.Group, side: number, [x, y, z]: V, long: number, wide: number, back: number, up: number, tip = 0.68, vein = lamp, paint = team): void {
  const at = (u: number, v: number): V => { const w = wide * Math.sin(Math.PI * (0.06 + 0.94 * u) ** 1.7) ** 0.55 * (v * 2 - 1); return [side * (u * long * Math.cos(back) - w * Math.sin(back) * -1), up * u * u + 0.03 * (1 - (v * 2 - 1) ** 2), -u * long * Math.sin(back) + w * Math.cos(back)]; };
  g.add(part(skin((u, v) => at(u * tip, v), 5, 2), wing, x * side, y, z), part(skin((u, v) => at(mix(tip, 1, u), v), 4, 2), paint, x * side, y, z));
  // The vein along the front, which gives light.
  g.add(part(skin((u, v) => { const p = at(u * 0.93, 0.62 + v * 0.07); return [p[0], p[1] + 0.018, p[2]]; }, 6, 1), vein, x * side, y, z));
}
/** Two big eyes that look ahead and a bit up, with lids. `back` opens those, and `angry` slants them. */
function eyes(g: THREE.Group, [x, y, z]: V, r: number, lid?: Ink, back = -0.25, angry = 0.4): void {
  pair((s) => {
    orb(g, [s * x, y, z], r, white, 9);
    orb(g, [s * x * 0.94, y + r * 0.26, z + r * 0.52], r * 0.6, night, 7);
    orb(g, [s * x * 0.94 + r * 0.2, y + r * 0.72, z + r * 0.86], r * 0.19, white, 4);
    if (lid) g.add(part(new THREE.SphereGeometry(r * 1.13, 9, 3, 0, TAU, 0, Math.PI * 0.42), lid, s * x, y, z, [back, 0, s * angry]));
  });
}
const smile = (g: THREE.Group, y: number, z: number, w: number, thick: number, m = night) => g.add(stick([[-w, y + w * 0.45, z - w * 0.4], [-w * 0.55, y, z - w * 0.05], [0, y - w * 0.15, z], [w * 0.55, y, z - w * 0.05], [w, y + w * 0.45, z - w * 0.4]], thick, thick, m, 6, 4));

function ship(strength: number): THREE.Group {
  const g = new THREE.Group();
  if (strength === 1) {
    // A small round bee.
    egg(g, [0, 0.06, -0.12], [0.235, 0.21, 0.32], [[0.14, night], [0.36, rich], [0.47, night], [0.7, rich], [0.8, night], [1, rich]], 12, 0.85);
    egg(g, [0, 0.08, 0.14], [0.2, 0.19, 0.12], [[1, soft("#e9c98a")]], 10);
    egg(g, [0, 0.07, 0.31], [0.19, 0.175, 0.165], [[1, rich]], 12);
    g.add(part(new THREE.ConeGeometry(0.03, 0.09, 5), night, 0, 0.06, -0.43, [-Math.PI / 2, 0, 0]));
    eyes(g, [0.09, 0.15, 0.39], 0.082); smile(g, 0.02, 0.485, 0.06, 0.011);
    pair((s) => {
      flap(g, s, [0.08, 0.24, 0.1], 0.43, 0.14, 0.28, 0.12, 0.16, night, rich); flap(g, s, [0.08, 0.22, 0.0], 0.34, 0.1, 0.85, 0.07, 0.16, night, rich);
      g.add(stick([[s * 0.06, 0.22, 0.36], [s * 0.1, 0.31, 0.42], [s * 0.15, 0.32, 0.5]], 0.012, 0.01, night, 3, 4)); orb(g, [s * 0.15, 0.32, 0.5], 0.03, lamp, 6); orb(g, [s * 0.15, 0.05, 0.42], 0.035, cheek, 6);
    });
  } else if (strength === 2) {
    // A dragonfly with two pairs of wings and a long tail.
    for (let i = 0; i < 7; i++) egg(g, [0, 0.07 + 0.015 * Math.sin(i), 0.1 - i * 0.118], [0.092 - i * 0.005, 0.088 - i * 0.005, 0.078], [[1, i % 2 ? night : team]], 8);
    orb(g, [0, 0.08, -0.65], 0.07, lamp, 8);
    egg(g, [0, 0.09, 0.36], [0.185, 0.19, 0.29], [[0.3, team], [0.42, night], [0.62, team], [0.74, night], [1, team]], 12);
    egg(g, [0, 0.1, 0.66], [0.17, 0.15, 0.15], [[1, fluff]], 10);
    // Its eyes are bigger than its head.
    eyes(g, [0.135, 0.17, 0.74], 0.128, team, -1, 0); smile(g, 0.03, 0.83, 0.07, 0.013);
    pair((s) => { flap(g, s, [0.09, 0.25, 0.46], 0.62, 0.115, -0.2, 0.16, 0.6); flap(g, s, [0.09, 0.23, 0.26], 0.6, 0.13, 0.3, 0.06, 0.6); });
  } else if (strength === 3) {
    // A broad stag beetle with a shell like a shield.
    egg(g, [0, 0, -0.36], [0.5, 0.18, 0.56], [[1, night]], 12);
    pair((s) => {
      // Half a shell, with a groove in the middle and a rim of light.
      const shell = (u: number, v: number): V => { const t = mix(0.02, 0.99, u) * Math.PI, w = mix(0.05, 1, v) * 1.72, r = Math.sin(t) ** 0.72; return [s * Math.sin(w) * r * 0.58, 0.03 + Math.cos(w) * r * 0.37, -0.35 - Math.cos(t) * 0.58]; };
      g.add(part(skin(shell, 9, 7), team));
      for (const [u, v, r] of [[0.28, 0.42, 0.085], [0.56, 0.32, 0.1], [0.58, 0.72, 0.085], [0.82, 0.5, 0.06]]) g.add(part(skin((a, b) => { const p = shell(u + Math.cos(a * TAU) * r * 0.85 * b, v + Math.sin(a * TAU) * r * 1.15 * b), k = 1.025; return [p[0] * k, p[1] * k + 0.004, (p[2] + 0.35) * k - 0.35]; }, 8, 1), night));
      g.add(part(skin((u, v) => { const p = shell(u, 0.985 + v * 0.05); return [p[0] * 1.03, p[1], (p[2] + 0.35) * 1.03 - 0.35]; }, 9, 1), lamp));
      flap(g, s, [0.35, 0.1, 0.1], 0.52, 0.17, 0.62, 0.1, 0.62);
      for (const [z, out, back] of [[0.32, 0.62, 0.16], [0.02, 0.68, -0.1], [-0.4, 0.66, -0.26]]) g.add(stick([[s * 0.3, 0, z], [s * (out - 0.1), 0.1, z + back * 0.4], [s * out, -0.05, z + back], [s * (out - 0.03), -0.14, z + back * 1.6]], 0.045, 0.02, night, 5, 5));
      // The pincers, each with a tooth.
      g.add(stick([[s * 0.13, 0.05, 0.62], [s * 0.36, 0.08, 0.75], [s * 0.35, 0.1, 0.93], [s * 0.1, 0.11, 1]], 0.075, 0.018, brown, 8, 7), stick([[s * 0.35, 0.09, 0.82], [s * 0.26, 0.1, 0.85], [s * 0.19, 0.1, 0.84]], 0.045, 0.01, brown, 3, 5));
    });
    egg(g, [0, 0.08, 0.27], [0.47, 0.28, 0.25], [[0.2, night], [0.5, team], [0.66, night], [1, deep]], 14, 0.8);
    egg(g, [0, 0.07, 0.53], [0.3, 0.2, 0.2], [[1, brown]], 12, 0.8);
    eyes(g, [0.17, 0.2, 0.59], 0.105, deep); smile(g, 0.0, 0.74, 0.11, 0.022, cream);
  } else {
    // The king of the garden: a rhinoceros beetle with open wings, a horn, a crown and a moustache.
    egg(g, [0, 0.05, -0.55], [0.44, 0.33, 0.78], [[0.14, night], [0.26, team], [0.36, night], [0.48, team], [0.58, night], [0.7, team], [1, night]], 11, 0.8);
    orb(g, [0, 0.05, -1.3], 0.1, lamp, 7);
    pair((s) => {
      // The shells stand open.
      const shell = (u: number, v: number): V => { const t = mix(0.02, 0.98, u) * Math.PI, w = v * 1.55, r = Math.sin(t) ** 0.7; return [Math.sin(w) * r * 0.5, Math.cos(w) * r * 0.3, -0.72 - Math.cos(t) * -0.72]; };
      const at: V = [s * 0.3, 0.3, 0.12], turn: V = [0.24, s * -0.36, s * 0.34], put = (f: typeof shell, nu: number, nv: number, m: Ink) => g.add(part(skin((u, v) => { const [x, y, z] = f(u, v); return [x * s, y, z]; }, nu, nv), m, ...at, turn));
      put(shell, 8, 4, team);
      put((u, v) => { const p = shell(u, 0.97 + v * 0.09); return [p[0] * 1.02, p[1], p[2]]; }, 8, 1, gold);
      put((u, v) => { const p = shell(mix(0.12, 0.9, u), 0.44 + v * 0.1); return [p[0] * 1.02, p[1] * 1.03 + 0.006, p[2]]; }, 7, 1, lamp);
      flap(g, s, [0.3, 0.26, 0.0], 0.88, 0.27, 0.56, 0.2, 0.7); flap(g, s, [0.26, 0.2, -0.24], 0.95, 0.24, 0.86, 0.02, 0.7);
      for (const [z, out, back] of [[0.66, 0.82, 0.24], [0.26, 0.92, -0.08], [-0.2, 0.86, -0.34]]) g.add(stick([[s * 0.34, 0, z], [s * (out - 0.14), 0.12, z + back * 0.4], [s * out, -0.06, z + back], [s * (out - 0.03), -0.18, z + back * 1.5]], 0.07, 0.028, night, 4, 4));
      // Half of a moustache.
      g.add(stick([[s * 0.02, 0.0, 1.29], [s * 0.16, -0.05, 1.3], [s * 0.33, 0, 1.2], [s * 0.42, 0.12, 1.13]], 0.075, 0.015, white, 5, 5));
    });
    egg(g, [0, 0.12, 0.42], [0.58, 0.42, 0.42], [[0.5, team], [0.62, night], [1, team]], 13, 0.8);
    const tuft = new THREE.OctahedronGeometry(0.045);
    // A collar of white fur, with dark tails in it.
    around(11, (a, i) => { orb(g, [Math.cos(a) * 0.43, 0.1 + Math.sin(a) * 0.32, 0.77], 0.13, white, 5); if (i % 2) g.add(part(tuft, night, Math.cos(a) * 0.5, 0.1 + Math.sin(a) * 0.39, 0.84)); });
    egg(g, [0, 0.08, 0.98], [0.36, 0.29, 0.32], [[1, brown]], 10, 0.85);
    eyes(g, [0.2, 0.25, 1.1], 0.14, team, -0.45, 0.25);
    g.add(stick([[0, 0.18, 1.2], [0, 0.26, 1.46], [0, 0.46, 1.6], [0, 0.7, 1.6]], 0.11, 0.045, brown, 6, 6));
    pair((s) => g.add(stick([[0, 0.64, 1.61], [s * 0.07, 0.72, 1.61], [s * 0.15, 0.82, 1.58]], 0.05, 0.014, brown, 2, 5)));
    // The crown.
    g.add(part(new THREE.CylinderGeometry(0.25, 0.22, 0.13, 12, 1, true), gold, 0, 0.6, 0.48), part(new THREE.SphereGeometry(0.215, 10, 3, 0, TAU, 0, Math.PI / 2), deep, 0, 0.58, 0.48));
    around(7, (a) => { const x = Math.cos(a) * 0.245, z = 0.48 + Math.sin(a) * 0.245; g.add(part(new THREE.ConeGeometry(0.075, 0.2, 4), gold, x, 0.74, z, [0, -a, 0])); orb(g, [x * 1.03, 0.86, 0.48 + (z - 0.48) * 1.03], 0.035, lamp, 4); }, 0.2);
  }
  return g;
}

/** A petal that points away from the middle: from r0 to r1, half as wide as `wide`. It starts at height y0 and ends at y1. `pointed` has a sharp tip. */
interface Petal { r0: number; r1: number; wide: number; y0: number; y1: number; cup?: number; curl?: number; pointed?: boolean; nu?: number }
function petals(g: THREE.Group, n: number, p: Petal, inks: [number, Ink][], from = 0, at: V = [0, 0, 0]): void {
  const { r0, r1, wide, y0, y1, cup = 0.3, curl = 0, pointed, nu = 4 } = p;
  // A round tip needs its points close to the end.
  const f = (u0: number, v: number): V => { const u = pointed ? u0 : mix(u0, Math.sin((u0 * Math.PI) / 2), 0.8), s = v * 2 - 1, w = wide * (pointed ? Math.sin(Math.PI * (0.16 + 0.84 * u) ** 0.95) ** 0.8 : Math.sin(Math.PI * (0.05 + 0.93 * u) ** 1.9) ** 0.55 * 0.94 + 0.06 * (1 - u)); return [s * w, mix(y0, y1, u ** 1.3) + Math.sin(u * Math.PI) * curl + cup * w * s * s, mix(r0, r1, u)]; };
  let u0 = 0;
  for (const [to, m] of inks) { const a = u0; u0 = to; const shape = skin((u, v) => f(mix(a, to, u), v), Math.max(1, Math.round((to - a) * nu)), 2); around(n, (angle) => g.add(part(shape, m, ...at, [0, angle, 0])), from); }
}

function toadstool(g: THREE.Group, [x, z]: [number, number], r: number, h: number, cap: Ink, lean: V, house = false): void {
  const m = new THREE.Group(); m.position.set(x, 0, z); m.rotation.set(...lean);
  m.add(part(new THREE.CylinderGeometry(r * 0.36, r * 0.52, h, 14), cream, 0, h / 2, 0), part(new THREE.CylinderGeometry(r * 0.96, r * 0.4, r * 0.16, house ? 30 : 14), fluff, 0, h, 0));
  const dome = (u: number, v: number): V => { const t = Math.abs(u) * 1.57, a = v * TAU; return [Math.sin(t) ** 0.85 * r * Math.cos(a), h + r * 0.06 + Math.cos(t) * r * 0.6, Math.sin(t) ** 0.85 * r * Math.sin(a)]; };
  m.add(part(skin(dome, house ? 9 : 5, house ? 30 : 16), cap));
  const spot = (t: number, a: number, s: number, m1 = cream) => m.add(part(skin((u, v) => { const p = dome(t + Math.cos(u * TAU) * s * v, a + (Math.sin(u * TAU) * s * v * 0.26) / Math.max(0.25, t)); return [p[0] * 1.02, h + (p[1] - h) * 1.025, p[2] * 1.02]; }, house ? 12 : 7, 1), m1));
  spot(0.12, 0.2, 0.13); around(5, (a) => spot(0.52, a / TAU, 0.12), 0.4); // Somebody lives in the big one: some of its dots are windows, with light when it belongs to an empire.
  around(house ? 8 : 6, (a, i) => spot(0.82, a / TAU, 0.085, house && i % 2 ? lamp : cream), 0.9);
  g.add(m);
}

function place(kind: Place): THREE.Group {
  const g = new THREE.Group(), glow = soft("#5d6148", 2);
  if (kind === "sun") {
    // A sunflower. All of its petals are for the empire, because every bright colour belongs to somebody: only their roots are dark red.
    petals(g, 5, { r0: 0.3, r1: 0.99, wide: 0.2, y0: -0.06, y1: -0.1, cup: 0.3, pointed: true }, [[1, moss]], 0.3);
    petals(g, 14, { r0: 0.34, r1: 1, wide: 0.185, y0: 0.05, y1: 0.03, cup: 0.35, curl: 0.06, pointed: true, nu: 6 }, [[1, soft("#8f9186", 1)]]);
    petals(g, 14, { r0: 0.3, r1: 0.84, wide: 0.15, y0: 0.14, y1: 0.2, cup: 0.5, curl: 0.07, pointed: true, nu: 7 }, [[0.42, soft("#5e2413")], [1, soft("#aeac98", 1)]], TAU / 28);
    g.add(part(new THREE.SphereGeometry(0.43, 28, 6, 0, TAU, 0, Math.PI / 2), soft("#3b2115"), 0, 0.13, 0, [0, 0, 0], [1, 0.42, 1]), part(new THREE.TorusGeometry(0.45, 0.026, 4, 28).rotateX(Math.PI / 2), glow, 0, 0.235, 0));
    const seed = new THREE.ConeGeometry(0.03, 0.035, 5, 1, true), dark = ink("#2f1a18"), light = ink("#e0a63c");
    for (let i = 1; i < 72; i++) { const r = 0.385 * Math.sqrt(i / 72), a = i * 2.39996, y = 0.13 + 0.42 * Math.sqrt(Math.max(0, 0.43 ** 2 - r * r)); g.add(part(seed, r > 0.27 ? light : dark, Math.cos(a) * r, y + 0.008, Math.sin(a) * r, [0, -a, 0])); }
  } else if (kind === "nebula") {
    // A peony: a ball of pink and purple in a wide dish of petals.
    petals(g, 5, { r0: 0.3, r1: 0.98, wide: 0.19, y0: -0.04, y1: -0.08, pointed: true }, [[1, leaf]], 0.5);
    petals(g, 7, { r0: 0.2, r1: 0.98, wide: 0.42, y0: 0.0, y1: 0.12, cup: 0.22, curl: 0.05, nu: 9 }, [[1, soft("#9a8ea2", 1)]]);
    g.add(part(new THREE.TorusGeometry(0.6, 0.03, 4, 28).rotateX(Math.PI / 2), glow, 0, 0.15, 0));
    const pinks = ["#ffa6d6", "#ff5fb4", "#d8359c", "#a02c9c", "#6d2488"].map((c) => soft(c));
    petals(g, 7, { r0: 0.15, r1: 0.62, wide: 0.29, y0: 0.08, y1: 0.33, cup: 0.45, curl: 0.05, nu: 8 }, [[0.66, pinks[2]], [1, pinks[0]]], 0.39);
    petals(g, 6, { r0: 0.12, r1: 0.44, wide: 0.23, y0: 0.12, y1: 0.43, cup: 0.55, curl: -0.05, nu: 8 }, [[0.66, pinks[3]], [1, pinks[1]]], 0.1);
    petals(g, 5, { r0: 0.08, r1: 0.27, wide: 0.17, y0: 0.18, y1: 0.48, cup: 0.7, curl: -0.08 }, [[0.6, pinks[4]], [1, pinks[2]]], 0.6);
    orb(g, [0, 0.2, 0], 0.17, pinks[4], 9); around(6, (a) => orb(g, [Math.cos(a) * 0.07, 0.38, Math.sin(a) * 0.07], 0.04, gold, 5));
  } else if (kind === "giant") {
    // A water lily on its own leaves.
    const slab = (x: number, z: number, r: number, open: number, m: Ink, y: number) => g.add(part(skin((u, v) => { const a = open + 0.22 + v * (TAU - 0.44); return [x + Math.cos(a) * u * r, y + 0.035 * u ** 4, z + Math.sin(a) * u * r]; }, 2, 18), m));
    for (const [a, r] of [[0.4, 0.42], [2.5, 0.45], [4.6, 0.4]]) { const x = Math.cos(a) * (0.99 - r), z = Math.sin(a) * (0.99 - r); slab(x, z, r, a, deep, -0.09); slab(x, z, r * 0.88, a, pad, -0.066); }
    petals(g, 12, { r0: 0.2, r1: 0.99, wide: 0.215, y0: 0, y1: 0.13, cup: 0.7, curl: -0.02, pointed: true, nu: 6 }, [[1, soft("#8a93a6", 1)]]);
    g.add(part(new THREE.TorusGeometry(0.56, 0.024, 4, 28).rotateX(Math.PI / 2), glow, 0, 0.13, 0));
    const blue = ["#2440b8", "#3f6df0", "#7fa8ff", "#c4e0ff", "#f0f8ff"].map((c) => soft(c));
    petals(g, 12, { r0: 0.16, r1: 0.7, wide: 0.155, y0: 0.05, y1: 0.29, cup: 0.7, pointed: true, nu: 6 }, [[0.5, blue[0]], [1, blue[1]]], TAU / 24);
    petals(g, 10, { r0: 0.13, r1: 0.54, wide: 0.13, y0: 0.1, y1: 0.41, cup: 0.7, pointed: true, nu: 5 }, [[0.5, blue[1]], [1, blue[2]]], 0.1);
    petals(g, 8, { r0: 0.1, r1: 0.37, wide: 0.11, y0: 0.14, y1: 0.48, cup: 0.7, pointed: true }, [[0.5, blue[2]], [1, blue[4]]], 0.4);
    orb(g, [0, 0.1, 0], 0.22, blue[0], 9); orb(g, [0, 0.23, 0], 0.13, gold, 10);
    around(10, (a) => g.add(stick([[Math.cos(a) * 0.08, 0.17, Math.sin(a) * 0.08], [Math.cos(a) * 0.14, 0.29, Math.sin(a) * 0.14], [Math.cos(a) * 0.12, 0.37, Math.sin(a) * 0.12]], 0.022, 0.03, gold, 2, 4)));
  } else {
    // Mushrooms with windows, on a rosette of leaves.
    petals(g, 9, { r0: 0.12, r1: 0.99, wide: 0.31, y0: 0.02, y1: 0.05, cup: 0.25, curl: 0.07, pointed: true, nu: 6 }, [[1, soft("#98a690", 1)]]);
    petals(g, 7, { r0: 0.12, r1: 0.66, wide: 0.17, y0: 0.05, y1: 0.11, cup: 0.3, curl: 0.05, pointed: true }, [[1, moss]], TAU / 18);
    g.add(part(new THREE.TorusGeometry(0.62, 0.022, 4, 28).rotateX(Math.PI / 2), glow, 0, 0.12, 0));
    toadstool(g, [0, -0.08], 0.5, 0.27, soft("#a53a2c"), [0, 0, 0.03], true); toadstool(g, [0.47, 0.36], 0.24, 0.17, soft("#8a3a30"), [0.12, 0, -0.16]); toadstool(g, [-0.45, 0.4], 0.2, 0.13, soft("#b0503a"), [0.15, 0, 0.18]);
  }
  return g;
}

/** A pumpkin that glows through its seams, with a face that says what is going to happen, and a fuse. */
function hot(): THREE.Group {
  const g = new THREE.Group(), RIBS = 10, peel = [soft("#d95c0c"), soft("#c44a08")], fire = soft("#ff7a2e", 3);
  const at = (a: number, e: number, k = 1): V => { const rib = Math.abs(Math.sin((a * RIBS) / 2)) ** 0.55, r = (0.8 + 0.13 * rib) * Math.cos(e) ** 0.62 * k; return [Math.sin(a) * r, 0.4 + Math.sin(e) * (0.43 + 0.05 * rib) * k - 0.07 * Math.max(0, Math.sin(e)) ** 8, Math.cos(a) * r]; };
  petals(g, 8, { r0: 0.4, r1: 1, wide: 0.24, y0: -0.03, y1: 0.03, curl: 0.08, pointed: true }, [[1, soft("#6d9a58", 1)]], 0.2);
  for (let i = 0; i < RIBS; i++) {
    const a0 = (i / RIBS) * TAU, w = TAU / RIBS;
    g.add(part(skin((u, v) => at(a0 + w * mix(0.075, 0.925, v), mix(-1.2, 1.55, u)), 8, 4), peel[i % 2]));
// Lower down the seams stay dark, so that the faces are clear.
    const seam = (e0: number, e1: number, m: Ink) => g.add(part(skin((u, v) => at(a0 + w * mix(-0.09, 0.09, v), mix(e0, e1, u), 1.004), Math.ceil((e1 - e0) * 3), 2), m));
    seam(0.8, 1.55, fire); seam(-1.2, 0.8, soft("#7a2606"));
  }
  // Five faces, for the cameras of the films. The first looks straight at you on the map.
  around(5, (a) => {
    const over = (x0: number, x1: number, low: (x: number) => number, high: (x: number) => number, n: number) => g.add(part(skin((u, v) => { const x = mix(x0, x1, u); return at(a + x, mix(low(x), high(x), v), 1.03); }, n, 3), fire));
    const tooth = (x: number, from: number, to: number) => Math.min(1, Math.max(0, Math.min(x - from, to - x) * 40)), lip = (x: number) => -0.12 + x * x * 1.0;
    pair((s) => over(s * 0.07, s * 0.37, (x) => 0.36 + Math.abs(x) * 0.1, (x) => 0.4 + 0.36 * Math.max(0, Math.sin(((Math.abs(x) - 0.07) / 0.3) * Math.PI)) * (1.2 - Math.abs(x)), 6));
    over(-0.49, 0.49, (x) => lip(x) + 0.1 * tooth(Math.abs(x), -1, 0.07), (x) => lip(x) + 0.36 * (1 - (x / 0.49) ** 2) - 0.12 * tooth(Math.abs(x), 0.15, 0.26), 22);
  });
  g.add(stick([[0, 0.76, 0], [0.02, 0.9, 0], [0.08, 0.95, 0.02]], 0.12, 0.07, moss, 3, 7), stick([[0.07, 0.93, 0.02], [0.18, 0.98, 0.05], [0.27, 0.9, 0.0], [0.33, 0.93, -0.06]], 0.022, 0.018, cream, 6, 4));
  orb(g, [0.34, 0.93, -0.07], 0.06, fire, 6);
  return g;
}

/** A small flower for a wreath. */
function daisy(g: THREE.Group, at: V, r: number, heart: Ink, tint: Ink, n = 6): void {
  petals(g, n, { r0: r * 0.15, r1: r, wide: r * 0.42, y0: 0, y1: r * 0.25, cup: 0.3, nu: 2 }, [[1, tint]], at[0] * 9, at);
  g.add(part(new THREE.SphereGeometry(r * 0.36, 6, 3, 0, TAU, 0, Math.PI / 2), heart, at[0], at[1] + r * 0.08, at[2]));
}
function building(kind: "core" | "mine" | "shield" | "fort" | "gate"): THREE.Group {
  const g = new THREE.Group();
  if (kind === "core") {
    // A wreath of flowers, with lights in it.
    g.add(part(new THREE.TorusGeometry(0.4, 0.024, 4, 30).rotateX(Math.PI / 2), moss), part(new THREE.TorusGeometry(0.4, 0.011, 3, 30).rotateX(Math.PI / 2), lamp, 0, 0.032, 0));
    around(8, (a, i) => { daisy(g, [Math.cos(a) * 0.4, 0.035, Math.sin(a) * 0.4], 0.088, lamp, i % 2 ? deep : team); });
    around(8, (a) => g.add(part(new THREE.ConeGeometry(0.03, 0.1, 3), leaf, Math.cos(a) * 0.43, 0.01, Math.sin(a) * 0.43, [0, -a, -1.4])), TAU / 16);
  } else if (kind === "mine") {
    // A pot of honey that runs over.
    const honey = soft("#ffd23a"), pot = (u: number, v: number): V => { const r = 0.088 + 0.055 * Math.sin(Math.PI * (0.12 + u * 0.8)), a = v * TAU; return [Math.cos(a) * r, -0.09 + u * 0.2, Math.sin(a) * r]; };
    const bit = (a: number, b: number, m: Ink, n: number) => g.add(part(skin((u, v) => pot(mix(a, b, u), v), n, 12), m));
    bit(0, 0.36, soft("#c98d5a"), 2); bit(0.36, 0.66, team, 2); bit(0.66, 1, soft("#c98d5a"), 2);
    g.add(part(new THREE.TorusGeometry(0.108, 0.02, 5, 14).rotateX(Math.PI / 2), cream, 0, 0.115, 0), part(new THREE.SphereGeometry(0.1, 12, 4, 0, TAU, 0, Math.PI / 2), honey, 0, 0.11, 0, [0, 0, 0], [1, 0.5, 1]));
    for (const [a, l] of [[0.6, 0.12], [1.5, 0.07], [3.4, 0.1], [5, 0.06]]) g.add(stick([[Math.cos(a) * 0.1, 0.135, Math.sin(a) * 0.1], [Math.cos(a) * 0.138, 0.11, Math.sin(a) * 0.138], [Math.cos(a) * 0.155, 0.11 - l, Math.sin(a) * 0.155]], 0.024, 0.028, honey, 3, 5));
    g.add(stick([[0.02, 0.12, 0], [0.08, 0.25, -0.04], [0.11, 0.31, -0.06]], 0.013, 0.011, brown, 2, 5)); orb(g, [0.112, 0.32, -0.062], 0.03, lamp, 6);
  } else if (kind === "shield") {
    // A parasol made of leaves.
    const N = 8, roof = (u: number, v: number, i: number): V => { const a = ((i + v) / N) * TAU, edge = 1 - 0.13 * Math.sin(v * Math.PI) * u ** 3, r = Math.sin(u * 1.35) * 0.215 * edge; return [Math.cos(a) * r, 0.05 + Math.cos(u * 1.35) * 0.15 + 0.012 * Math.sin(v * Math.PI) * u, Math.sin(a) * r]; };
    for (let i = 0; i < N; i++) g.add(part(skin((u, v) => roof(u, v, i), 4, 3), i % 2 ? white : team));
    g.add(stick([[0, 0.2, 0], [0, 0, 0], [0, -0.13, 0], [0.03, -0.17, 0], [0.065, -0.14, 0]], 0.013, 0.015, brown, 8, 5)); orb(g, [0, 0.225, 0], 0.028, lamp, 6);
    around(N, (a) => orb(g, [Math.cos(a) * 0.212, 0.08, Math.sin(a) * 0.212], 0.014, lamp, 4));
  } else if (kind === "fort") {
    // A thistle that turned into a hedgehog.
    egg(g, [0, 0.02, -0.01], [0.13, 0.12, 0.15], [[1, moss]], 10); egg(g, [0, 0, 0.13], [0.075, 0.07, 0.1], [[1, cream]], 8); orb(g, [0, 0.015, 0.232], 0.022, night, 6);
    pair((s) => { orb(g, [s * 0.04, 0.05, 0.175], 0.018, night, 5); orb(g, [s * 0.07, -0.1, 0.07], 0.026, cream, 5); orb(g, [s * 0.07, -0.1, -0.08], 0.026, cream, 5); });
    const thorn = new THREE.ConeGeometry(0.022, 0.13, 4, 1, true).translate(0, 0.05, 0), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 60; i++) { const y = 1 - (i + 0.5) / 42; if (y < -0.45) break; const a = i * 2.39996, r = Math.sqrt(1 - y * y); way.set(Math.cos(a) * r, y, Math.sin(a) * r); if (way.z > 0.62 && y < 0.6) continue; way.z -= 0.25; way.normalize(); e.setFromQuaternion(q.setFromUnitVectors(up, way)); g.add(part(thorn, i % 3 ? team : soft("#ffffff", 1), Math.cos(a) * r * 0.115, 0.02 + y * 0.105, Math.sin(a) * r * 0.13 - 0.01, [e.x, e.y, e.z])); }
    g.add(part(new THREE.TorusGeometry(0.2, 0.011, 4, 22).rotateX(Math.PI / 2), lamp, 0, -0.06, 0));
  } else {
    // A ring of twigs with light in it.
    const curl = (k: number, off: number, m: Ink) => { const c = (i: number): V => { const a = (i / 10) * TAU, r = 0.185 + 0.02 * Math.cos(a * k + off); return [Math.cos(a) * r, Math.sin(a) * r, 0.022 * Math.sin(a * k + off)]; }; g.add(stick(Array.from({ length: 11 }, (_, i) => c(i)), 0.018, 0.018, m, 24, 4)); };
    curl(4, 0, brown); curl(4, 3.1, soft("#7c5236"));
    g.add(part(new THREE.CircleGeometry(0.15, 18), lamp));
    around(6, (a, i) => { const m = new THREE.Group(); m.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.02); m.rotation.x = 1.3; daisy(m, [0, 0, 0], 0.055, gold, i % 2 ? leaf : team, 5); g.add(m); });
    g.rotation.x = -0.5;
  }
  return g;
}
/** A clover with a drop of dew. */
function spot(): THREE.Group {
  const g = new THREE.Group();
  petals(g, 3, { r0: 0.05, r1: 0.9, wide: 0.42, y0: 0, y1: 0.18, cup: 0.35, nu: 3 }, [[0.55, soft("#8fc77a")], [1, soft("#4c9a55")]]);
  g.add(part(box(0.09, 0.09, 0.8), moss, 0, -0.06, -0.38, [-0.12, 0, 0])); orb(g, [0.1, 0.2, 0.35], 0.13, soft("#e8f8ff"), 6);
  return g;
}

/** Insects between flowers on a summer evening. */
export const garden: Skin = {
  name: "Garden",
  ship, place, hot, building, spot,
  engines: [[], [[0, 0.06, -0.44, 0.05]], [[0, 0.08, -0.66, 0.05]], [[-0.2, 0.02, -0.88, 0.07], [0.2, 0.02, -0.88, 0.07]], [[0, 0.05, -1.33, 0.12]]],
  flame: 0,
  // Dusk: a warm glow low behind hedges and trees out of focus, with a string of lights in front of them.
  sky: `
    float crowns(float a, float n, float low, float high, float soft, float y, float seed) {
      float v = 0.; for (int k = -1; k <= 1; k++) { float i = floor(a * n) + float(k), h = h1(mod(i, n) + seed), c = (i + .3 + .4 * h1(mod(i, n) + seed + 7.)) / n, r = mix(.035, .1, h) * 12. / n; vec2 q = vec2((a - c) * 6.283, y - mix(low, high, h)); q.y *= q.y < 0. ? .3 : .85; v = max(v, smoothstep(r * 1.4 + soft, r * 1.4 - soft, length(q))); }
      return v; }
    vec3 sky(vec3 d) {
      float a = atan(d.z, d.x) / 6.283185 + .5, y = d.y; vec2 way = normalize(d.xz + 1e-5); float west = .5 + .5 * dot(way, normalize(vec2(.5, -.85)));
      vec3 low = mix(vec3(.24, .1, .2), vec3(.95, .42, .2), west * west), mid = mix(vec3(.09, .06, .19), vec3(.42, .14, .24), west), top = vec3(.028, .035, .12);
      vec3 col = mix(mix(low, mid, smoothstep(.02, .34, y)), top, smoothstep(.22, .85, y));
      float cloud = smoothstep(.48, .74, fbm(vec3(d.x * 1.6, d.y * 6.5, d.z * 1.6) + 4.)) * smoothstep(.12, .3, y) * smoothstep(.95, .4, y); col = mix(col, mix(vec3(.3, .13, .26), vec3(1., .46, .32), west), cloud * .42);
      col += vec3(.7, .34, .12) * exp(-length(vec2((1. - west) * 2.4, (y - .07) * 2.2)) * 3.4);
      for (int k = 0; k < 2; k++) { vec3 q = d * (46. + float(k) * 30.), i = floor(q); float h = hash(i + 5. + float(k)); if (h > .985) col += vec3(.8, .8, 1.) * smoothstep(.2, 0., length(fract(q) - .5)) * smoothstep(.35, .75, y) * .7; }
      vec3 haze = mix(vec3(.075, .05, .11), vec3(.3, .13, .13), west * west);
      float far = crowns(a, 26., .05, .17, .035, y, 3.), near = crowns(a, 15., .0, .12, .02, y, 40.);
      far = max(far, smoothstep(.09, .03, y)); float bush = .055 + .06 * fbm(vec3(way * 4., 2.)) + .012 * fbm(vec3(way * 26., 5.)); near = max(near, smoothstep(.02, -.015, y - bush));
      col = mix(col, haze, far * .85); col = mix(col, mix(vec3(.018, .035, .04), vec3(.05, .055, .035), west) * (.7 + .7 * fbm(d * 13.)), near);
      // The lights: discs, because they are out of focus.
      float n = 44., i = floor(a * n), u = fract(a * n) - .5, sag = fract(a * 7.) - .5; float line = .155 + .16 * sag * sag;
      vec2 q = vec2(u * 6.283 / n, y - line); float r = length(q), h = h1(i + 2.); vec3 hue = h < .55 ? vec3(1., .72, .3) : h < .8 ? vec3(1., .42, .5) : vec3(.45, .85, .8);
      col *= 1. - .45 * smoothstep(.0045, .001, abs(y - line - .018));
      col += hue * (smoothstep(.021, .0175, r) * (.55 + .3 * smoothstep(.009, .019, r)) + exp(-r * 38.) * .3);
      // Below the hedge it is lawn, with flowers far away that are out of focus too.
      vec3 lawn = mix(vec3(.012, .036, .026), vec3(.03, .05, .026), west * west) * (.8 + .5 * fbm(vec3(way * 5., y * 26.)));
      for (int k = 0; k < 3; k++) { float K = float(k), m = 34. - K * 9., b = a * m + K * .37, c = mod(floor(b), m), g = h1(c + K * 17.), rr = (.011 + .007 * K) * (.6 + .7 * h1(c + K * 3. + 4.)); vec2 o = vec2((fract(b) - .3 - .4 * h1(c + K * 5. + 1.)) * 6.283 / m, y + .035 + .05 * K + .03 * g);
        lawn += (g < .4 ? vec3(.5, .13, .3) : g < .7 ? vec3(.5, .36, .1) : vec3(.3, .32, .5)) * smoothstep(rr * 1.1, rr * .6, length(o * vec2(1., 1.25))) * (.08 + .3 * h1(c + K + 9.)); }
      return mix(col, lawn, smoothstep(.01, -.02, y)); }`,
  ground: `vec3 ground(vec2 p, vec2 slope, float r) {
      vec4 big = n4(p * .017 + .2), mid = n4(p * .07 + big.rg * .12); vec2 q = p + slope * .5;
      float mow = smoothstep(-.35, .35, sin(p.x * .95 + p.y * .55 + (big.r - .5))), blade = n4(q * .83).b * .55 + n4(q * .27 + .4).b * .45, clover = smoothstep(.52, .7, big.g * .6 + mid.g * .45);
      vec3 col = mix(vec3(.013, .043, .026), vec3(.027, .082, .04), mid.r * .5 + mow * .42) * (.66 + .62 * blade);
      col = mix(col, vec3(.035, .1, .062) * (.6 + .75 * n4(p * .5).b), clover * .55);
      // The last light falls over one side, and it gets blue under the hedges.
      col += vec3(.05, .024, .022) * smoothstep(-.4, 1.4, dot(p, vec2(.5, -.85)) * r / max(1., length(p))) ; col = mix(col, vec3(.016, .032, .036), smoothstep(.8, 1.9, r) * .8);
      // Dew, and here and there the white flower of a clover.
      vec2 g = p * .8, c = floor(g); float h = h1(dot(c, vec2(7.13, 157.31)));
      if (h > .86) { vec2 o = vec2(h1(h * 71.), h1(h * 37.)) * .6 + .2; float e = length(fract(g) - o); col += mix(vec3(.4, .7, .8), vec3(.75, .6, .75), step(.965, h)) * smoothstep(h > .965 ? .075 : .04, h > .965 ? .045 : 0., e) * (h > .965 ? .2 : .2 + .22 * sin(t * 1.3 + h * 90.)); }
      return col; }`,
  // A pond that runs away through a drain, and takes some petals along.
  middle: `vec4 middle(vec2 p) {
      float r = length(p), a = atan(p.y, p.x); vec4 n = n4(p * .5 + t * .004); float shore = .8 + .035 * sin(a * 3. + 1.) + .025 * sin(a * 7.);
      float turn = a + 2.3 * log(r + .05) + t * .55, wave = .5 + .5 * sin(turn * 3. + n.r * 3.5), thin = .5 + .5 * sin(turn * 7. + n.g * 6.), deep = smoothstep(.12, .78, r);
      vec3 col = mix(vec3(.002, .006, .012), vec3(.014, .1, .105), deep); col += (vec3(.3, .16, .24) * pow(wave, 6.) * .28 + vec3(.2, .3, .36) * pow(thin, 9.) * .4) * smoothstep(.2, .45, r) * (.35 + .65 * n.b);
      col += vec3(.24, .4, .44) * smoothstep(.055, .0, abs(shore - .05 - r)) * .35;
      for (int i = 0; i < 7; i++) { float k = float(i), s = fract(t * .028 + k / 7.), far = mix(.74, .17, s * s * .6 + s * .4), b = k * 2.4 - t * .1 - 2.6 * log(far + .05), c = cos(b), e = sin(b); vec2 q = p - vec2(c, e) * far; q = vec2(q.x * c + q.y * e, q.y * c - q.x * e);
        col = mix(col, mix(vec3(.85, .3, .55), vec3(.95, .8, .85), step(.5, h1(k + 2.))) * .75, smoothstep(.034, .026, length(q * vec2(1.7, 1.))) * smoothstep(0., .08, s) * smoothstep(1., .9, s)); }
      // Leaves of lilies near the side, and a rubber duck that has been going round for a while.
      for (int i = 0; i < 5; i++) { float k = float(i), b = k * 1.32 + .4 + .05 * sin(t * .4 + k), w = .075 + .035 * h1(k + 5.); vec2 q = p - vec2(cos(b), sin(b)) * (.66 - .04 * h1(k)); float l = length(q), g = abs(atan(q.y, q.x) - k + 2.); col = mix(col, vec3(.035, .16, .06) * (.7 + .6 * smoothstep(0., w, l)), smoothstep(w, w - .012, l) * smoothstep(.16, .22, g)); }
      { float b = -t * .16; vec2 at = vec2(cos(b), sin(b)) * .44, q = p - at; float c = cos(b + .25 * sin(t * 1.4)), e = sin(b + .25 * sin(t * 1.4)); q = vec2(q.x * e - q.y * c, q.x * c + q.y * e) / 1.25; float body = length((q + vec2(.012, 0.)) / vec2(.085, .062)), tail = length((q + vec2(.092, 0.)) / vec2(.028, .022)), head = length((q - vec2(.05, 0.)) / .042), beak = length((q - vec2(.097, 0.)) / vec2(.024, .02));
        col *= 1. - .6 * smoothstep(1.5, .8, length((q - vec2(.0, .02)) / vec2(.1, .07))); vec3 y1 = vec3(1., .66, .06);
        col = mix(col, vec3(.95, .25, .04), smoothstep(1., .8, beak)); col = mix(col, y1 * .62, smoothstep(1., .92, min(body, tail))); col = mix(col, y1 * .85, smoothstep(.8, .5, body)); col = mix(col, y1 * 1.05, smoothstep(1., .9, head)); col = mix(col, vec3(.02), smoothstep(.009, .006, length(vec2(q.x - .068, abs(q.y) - .022)))); }
      // The drain: a ring of metal with a cross in it.
      float hole = smoothstep(.172, .162, r), rim = smoothstep(.022, .012, abs(r - .175)), bar = smoothstep(.019, .012, min(abs(p.x), abs(p.y))) * hole; float shine = .3 + .7 * pow(.5 + .5 * sin(a * 2. + .9), 3.);
      col = mix(col, vec3(.001), hole); col = mix(col, vec3(.4, .43, .5) * shine, max(rim, bar * .8));
      // Stones around the water.
      float id = floor((a / 6.283185 + .5) * 26.), f = fract((a / 6.283185 + .5) * 26.) - .5, h = h1(id + 1.); vec2 s = vec2(f * r * 6.283 / 26., r - shore - .03 - .02 * h); float stone = length(s / vec2(.098, .066 + .02 * h));
      vec3 rock = mix(vec3(.2, .2, .22), vec3(.34, .29, .27), h) * (.55 + .75 * smoothstep(1., .1, length(s / .09 + vec2(.0, .5)))) * (.75 + .5 * n4(p * 2.).g);
      col = mix(col, vec3(.012, .02, .02), smoothstep(shore - .03, shore + .01, r) * .85); float edge = smoothstep(1., .9, stone), wet = smoothstep(shore + .03, shore, r); col = mix(col, rock, edge); return vec4(col, max(wet, max(edge, .55 * smoothstep(shore + .2, shore + .02, r)))); }`,
  light: { all: [0.3, 0.29, 0.42], key: [1.02, 0.88, 0.73] },
  close: { seams: false, windows: false },
  music: GARDEN,
};
