import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { INK, disc, path, star, picture, type C2 } from "./art.ts";
import { ART } from "../art.ts";
import { dress } from "./craft.ts";
import { of } from "./hull.ts";
import { ball, box, clear, cone, cyl, fuse, glow, group, mesh, random, ring } from "./kit.ts";
import type { Around, Build, Live } from "./pieces.ts";
import { rustle } from "./sounds.ts";

// Everything to make a room nice with, see ../deco.ts. All of it hangs, swings, blinks or bends a little when you walk by.

type P3 = [number, number, number];
const TAU = Math.PI * 2;
/** Turns something that is drawn upright, looking to +z, onto the wall that it hangs on. */
const wall = (...o: THREE.Object3D[]): THREE.Group => { const g = group(...o); g.quaternion.set(0, Math.SQRT1_2, Math.SQRT1_2, 0); return g; };
const WOOD = "#a06a3a", BRASS = "#d8a54a";
export const rope = (pts: P3[], r: number, m: THREE.Material, n = 24, round = 5) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, round), m);
/** Moves like something on a string: it swings when you come by, and slowly stops. */
function swinging(o: THREE.Object3D, soft = 1): (dt: number, a: Around) => void {
  let x = Math.random() * 0.06, z = 0, vx = 0, vz = 0; const was = new THREE.Vector3(9, 9, 9), base = o.rotation.clone(), phase = Math.random() * 9;
  return (dt, a) => {
    const me = a.me(), s = Math.min(0.04, dt);
    if (me) { const d = Math.hypot(me.x, me.z), push = d < 1.5 && was.x < 9 ? (1.5 - d) * 2.6 * soft : 0; vx += (me.z - was.z) * push; vz -= (me.x - was.x) * push; was.copy(me); } else was.set(9, 9, 9);
    vx += (-x * 22 - vx * 1.1 + Math.sin(a.t * 1.3 + phase) * 0.14) * s; vz += (-z * 22 - vz * 1.1 + Math.cos(a.t * 0.9 + phase) * 0.14 + (a.engines ? Math.sin(a.t * 37) * 0.7 : 0)) * s; x += vx * s; z += vz * s;
    o.rotation.set(base.x + Math.max(-0.8, Math.min(0.8, x)), base.y, base.z + Math.max(-0.8, Math.min(0.8, z)));
  };
}
/** Squashes and stretches after a push, like a cushion. */
function squashy(o: THREE.Object3D): { hit(k?: number): void; tick(dt: number): void } {
  let s = 0, v = 0;
  return { hit: (k = 1) => { v -= 5 * k; }, tick: (dt) => { const q = Math.min(0.03, dt); v += (-s * 190 - v * 7) * q; s += v * q; o.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5); } };
}
/** A soft round light around a lamp, that always looks at you. */
let halo: THREE.Texture | null = null;
function shine(color: string, size: number, at: P3, k = 0.5): THREE.Sprite {
  if (!halo) { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "#fff"); r.addColorStop(0.25, "#ffffff88"); r.addColorStop(1, "#fff0"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); halo = new THREE.CanvasTexture(c); halo.userData.keep = true; }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, opacity: software ? k * 0.5 : k, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.position.set(...at); s.scale.setScalar(size); s.raycast = () => {}; return s;
}

// ---------------------------------------------------------------- neon letters

/** Letters of one glass tube, on a grid of 2 by 3. L is straight and C is round. */
const TUBE: Record<string, string> = {
  A: "L0,0 1,3 2,0;L.35,1 1.65,1", B: "L0,0 0,3;C0,3 1.5,2.9 1.6,2.2 1.4,1.6 0,1.6;C0,1.6 1.7,1.5 2,.8 1.6,.05 0,0", C: "C1.9,2.5 1.2,3 .3,2.6 0,1.5 .3,.4 1.2,0 1.9,.5", D: "L0,0 0,3;C0,3 1.4,2.8 2,1.5 1.4,.2 0,0", E: "L1.8,3 0,3 0,0 1.8,0;L0,1.55 1.4,1.55", F: "L1.8,3 0,3 0,0;L0,1.55 1.4,1.55",
  G: "C1.9,2.5 1.2,3 .3,2.6 0,1.5 .3,.4 1.2,0 1.9,.6;L1.9,.4 1.9,1.4 1.1,1.4", H: "L0,0 0,3;L2,0 2,3;L0,1.5 2,1.5", I: "L.6,0 .6,3", J: "C1.6,3 1.6,.9 1.1,.05 .4,.1 .1,.8", K: "L0,0 0,3;L1.8,3 0,1.4 1.9,0", L: "L0,3 0,0 1.7,0", M: "L0,0 .2,3 1.1,1 2,3 2.2,0", N: "L0,0 0,3 1.9,0 1.9,3", O: "C1,3 .2,2.5 0,1.5 .2,.5 1,0 1.8,.5 2,1.5 1.8,2.5 1,3",
  P: "L0,0 0,3;C0,3 1.6,2.9 1.9,2.2 1.6,1.45 0,1.35", Q: "C1,3 .2,2.5 0,1.5 .2,.5 1,0 1.8,.5 2,1.5 1.8,2.5 1,3;L1.2,.8 2.1,-.2", R: "L0,0 0,3;C0,3 1.6,2.9 1.9,2.2 1.6,1.5 0,1.4;L.9,1.4 2,0", S: "C1.8,2.5 1.1,3 .2,2.6 .3,1.8 1.6,1.3 1.8,.5 .9,0 .1,.5", T: "L0,3 2,3;L1,3 1,0", U: "C0,3 0,1 .3,.2 1,0 1.7,.2 2,1 2,3", V: "L0,3 1,0 2,3", W: "L0,3 .6,0 1.3,2 2,0 2.6,3", X: "L0,3 2,0;L2,3 0,0", Y: "L0,3 1,1.5 2,3;L1,1.5 1,0", Z: "L0,3 1.9,3 0,0 2,0",
  0: "C1,3 .2,2.5 0,1.5 .2,.5 1,0 1.8,.5 2,1.5 1.8,2.5 1,3", 1: "L.2,2.3 1,3 1,0", 2: "C.1,2.3 .5,2.95 1.4,2.9 1.8,2.2 1.2,1.2 0,0;L0,0 1.9,0", 3: "C.1,2.6 .9,3 1.7,2.6 1.6,1.8 .8,1.6;C.8,1.6 1.8,1.4 1.9,.6 1.1,0 .1,.4", 4: "L1.4,0 1.4,3 0,.9 2,.9", 5: "L1.7,3 .3,3 .2,1.7;C.2,1.7 1.3,1.9 1.8,1.1 1.4,.2 .1,.2", 6: "C1.6,2.9 .5,2.3 0,1 .5,.1 1.4,.1 1.8,.9 1.3,1.7 .2,1.3", 7: "L0,3 1.9,3 .7,0", 8: "C1,1.6 .2,2.2 .5,2.9 1.4,2.9 1.7,2.2 1,1.6 .1,.9 .5,.05 1.5,.05 1.9,.9 1,1.6", 9: "C1.8,1.8 .8,1.2 .1,2 .6,2.95 1.5,2.9 1.9,2 1.5,.7 .5,0",
  "!": "L.4,3 .4,1;L.4,.25 .4,0", "?": "C.1,2.4 .7,3 1.6,2.7 1.5,1.9 .9,1.4 .9,.9;L.9,.25 .9,0", ".": "L.3,.2 .3,0", ",": "L.4,.3 .1,-.4", "-": "L.2,1.5 1.4,1.5", "'": "L.3,3 .3,2.3", "&": "C1.9,0 .5,1.9 .6,2.8 1.2,2.8 1.2,2.1 .1,.9 .5,0 1.3,.2 1.8,1.2", ":": "L.3,2.1 .3,1.9;L.3,.6 .3,.4", "+": "L0,1.5 1.6,1.5;L.8,2.3 .8,.7", "#": "L.5,0 .8,3;L1.3,0 1.6,3;L0,1 1.9,1;L.2,2 2.1,2",
};
const wide = (l: string) => { const n = TUBE[l]?.match(/[\d.]+(?=,)/g); return n ? Math.max(...n.map(Number)) : 0.9; };
/** A word as one glass tube, in the middle around 0, `h` high. */
function letters(word: string, h: number, r: number): THREE.BufferGeometry[] {
  const list = [...word.toUpperCase()].map((l) => ({ l, w: wide(l) })), k = h / 3, all = list.reduce((n, q) => n + q.w + 0.8, -0.8), out: THREE.BufferGeometry[] = [];
  let x = -all / 2;
  for (const { l, w } of list) {
    for (const part of (TUBE[l] ?? "").split(";").filter(Boolean)) {
      const pts = part.slice(1).split(" ").map((q) => { const [a, b] = q.split(",").map(Number); return new THREE.Vector3((x + a) * k, (b - 1.5) * k, 0); });
      if (part[0] === "C") out.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, pts[0].distanceTo(pts[pts.length - 1]) < 0.01), pts.length * 4, r, 6));
      else for (let i = 0; i + 1 < pts.length; i++) out.push(new THREE.CapsuleGeometry(r, pts[i].distanceTo(pts[i + 1]), 3, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pts[i + 1].clone().sub(pts[i]).normalize())).translate((pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2, 0));
    }
    x += w + 0.8;
  }
  return out;
}

// ---------------------------------------------------------------- posters

const prints = new Map<string, THREE.Material>();
function print(key: string, draw: (c: C2) => void, w = 256, h = 356): THREE.Material {
  let m = prints.get(key);
  if (!m) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!; draw(g);
    // Folded once and carried around for a while.
    g.globalAlpha = 0.1; g.fillStyle = "#fff"; g.fillRect(0, h / 2 - 1.5, w, 2); g.fillStyle = "#000"; g.fillRect(0, h / 2 + 0.5, w, 2); g.fillRect(w / 2, 0, 1.5, h); g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.keep = true;
    m = dress(solid({ map: t, roughness: 0.75 })); m.userData.keep = true; prints.set(key, m);
  }
  return m;
}
const title = (c: C2, text: string, y: number, size: number, color: string) => { c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `900 ${size}px system-ui, sans-serif`; while (c.measureText(text).width > 232) c.font = `900 ${--size}px system-ui, sans-serif`; c.fillText(text, 128, y); };
const art = (c: C2, name: string, x: number, y: number, s: number) => c.drawImage(picture(ART.indexOf(name)), x - s / 2, y - s / 2, s, s);
const POSTERS: Record<string, (c: C2) => void> = {
  poster: (c) => { const g = c.createLinearGradient(0, 0, 0, 356); g.addColorStop(0, "#1d2f6b"); g.addColorStop(0.55, "#e0607a"); g.addColorStop(1, "#ffb35c"); c.fillStyle = g; c.fillRect(0, 0, 256, 356); disc(c, 128, 196, 92, "#ffe2a0"); disc(c, 128, 196, 74, "#fff3cf"); for (let i = 0; i < 26; i++) star(c, (i * 71) % 250, (i * 43) % 130, 2 + (i % 3), "#fff"); path(c, "M0 270c50-40 90-14 128-30s90-10 128 20v96H0z", "#5a2f6b"); path(c, "M0 306c60-30 110-4 150-18s80 0 106 14v54H0z", "#2f1c4a"); art(c, "Toy rocket", 128, 176, 178); title(c, "GO UP", 38, 62, "#fff6dc"); title(c, "it is nice there", 332, 24, "#ffd9a0"); },
  poster2: (c) => { c.fillStyle = "#f3e3bd"; c.fillRect(0, 0, 256, 356); c.strokeStyle = "#8a5a33"; c.lineWidth = 5; c.strokeRect(12, 12, 232, 332); title(c, "WANTED", 46, 50, "#5a3420"); c.fillStyle = "#d9c190"; c.fillRect(38, 78, 180, 164); art(c, "Sheep", 128, 160, 190); title(c, "FOR BAAD FLYING", 266, 24, "#5a3420"); title(c, "5 000 HAY", 306, 40, "#c0392b"); },
  poster3: (c) => { c.fillStyle = "#7fd8e8"; c.fillRect(0, 0, 256, 356); disc(c, 196, 74, 38, "#fff3b0"); path(c, "M0 210c60-14 190-14 256 0v146H0z", "#2a9fc4"); path(c, "M0 236c60-12 190-12 256 0v120H0z", "#1f86ad"); path(c, "M30 292c0-60 190-64 200 0 0 26-200 26-200 0z", "#ffe0a0"); path(c, "M118 286c8-70 4-96-6-130l16-4c12 40 14 80 8 134z", "#8a5a33"); for (let i = 0; i < 6; i++) { c.save(); c.translate(118, 152); c.rotate(i * 1.05 - 0.3); path(c, "M0 0c24-26 60-24 80 4-30-10-54-4-80-4z", i % 2 ? "#2f9e5a" : "#45bd6c"); c.restore(); } title(c, "MOON BEACH", 34, 38, "#fff"); title(c, "NO WATER. NO AIR. NO REFUNDS.", 336, 16, "#fff"); art(c, "Rubber duck", 192, 262, 70); },
};
const framed = (id: string): THREE.Group => {
  const w = 0.62, h = 0.86, tack = of("#ff5a5f", "china");
  const g = group(mesh(new THREE.PlaneGeometry(w, h, 6, 8), print(id, POSTERS[id]), [0, 0, 0.014]), mesh(box(w + 0.01, h + 0.01, 0.006), of("#f3ead6", "card"), [0, 0, 0.006]));
  // Paper that has been rolled up: the corners stand out a little.
  const p = (g.children[0] as THREE.Mesh).geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2; p.setZ(i, Math.max(0, x * -y - 0.35) * 0.09 + Math.max(0, x * y - 0.6) * 0.04); }
  (g.children[0] as THREE.Mesh).geometry.computeVertexNormals();
  for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add(mesh(ball(0.017, 8), tack, [x * (w / 2 - 0.04), y * (h / 2 - 0.04), 0.026]));
  return g;
};

// ---------------------------------------------------------------- soft things

/** A soft shape with a seam around it, and buttons for eyes. */
const eyes = (g: THREE.Group, x: number, y: number, z: number, r = 0.022) => { for (const s of [-1, 1]) g.add(mesh(ball(r, 10), of("#241c2c", "china"), [s * x, y, z]), mesh(ball(r * 0.34, 6), of("#ffffff", "china"), [s * x - r * 0.3, y + r * 0.4, z + r * 0.85])); };
const stitch = (g: THREE.Group, pts: P3[], color: string) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.round(c.getLength() / 0.035); for (let i = 0; i < n; i++) { const a = c.getPointAt((i + 0.2) / n), b = c.getPointAt((i + 0.75) / n), q = mesh(new THREE.CapsuleGeometry(0.0045, a.distanceTo(b), 2, 4), of(color, "cloth"), a.clone().add(b).multiplyScalar(0.5).toArray() as P3); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); g.add(q); } };
/** A flat rug with a thick edge. */
function mat2(shape: THREE.Shape, h: number, m: THREE.Material): THREE.Mesh { return mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 28 }), m, [0, h + 0.012, 0], [Math.PI / 2, 0, 0]); }
const round = (r: number) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, TAU); return s; };
/** A big leaf with cuts in it, that bends down at its end. */
function frond(len: number, wideness: number, m: THREE.Material, cuts: boolean, bend = 0.6): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1, 1, 8, 9), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5, w = wideness * Math.sin(Math.min(1, v * 1.08 + 0.05) * Math.PI) ** 0.7 * (1 - v * 0.25), cut = cuts && Math.abs(u) > 0.45 && Math.round(v * 9) % 2 ? 0.62 : 1;
    p.setXYZ(i, u * w * 0.5 * cut, v * len * Math.cos(v * bend) + Math.abs(u) * 0.03, -v * v * len * bend * 0.6 - Math.abs(u) * w * 0.12);
  }
  g.computeVertexNormals();
  const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q;
}
const LEAF = new Map<string, THREE.MeshStandardMaterial>();
const leaf = (c: string) => { let m = LEAF.get(c); if (!m) { m = of(c, "cloth").clone() as THREE.MeshStandardMaterial; m.side = THREE.DoubleSide; m.userData = { fab: of(c, "cloth").userData.fab, keep: true }; dress(m); LEAF.set(c, m); } return m; };
export { frond, leaf, letters, shine, swinging, wall };
const GREEN = ["#3f9a52", "#4fb562", "#2f8248", "#66c46a"], BRIGHT = ["#ff5a5f", "#ffc94d", "#4fc3f7", "#7ed957", "#ff8fc7", "#a78bfa"];
const sag = (x: number, w: number, d: number) => -d * (1 - (2 * x / w) ** 2);

export const DECO_BUILD: Record<string, (b: Build) => Live | void> = {
  fairy: ({ still, live, piece }) => {
    const w = 2.4, cable = of("#2f5a45", "rubber"), g = group(), lit: THREE.MeshBasicMaterial[] = [], cols = ["#ffd38a", "#ff9fb8", "#9fe0ff", "#b9f5a0"];
    const at = (x: number): P3 => [x, sag(x, w, 0.3) + Math.sin(x * 9) * 0.012, 0.03 + Math.cos(x * 5) * 0.012];
    g.add(rope(Array.from({ length: 13 }, (_, i) => at(-w / 2 + (i * w) / 12)), 0.009, cable, 40), ...[-1, 1].map((s) => mesh(ball(0.022, 8), of(BRASS, "metal"), [(s * w) / 2, 0, 0.02])));
    const sets: THREE.Group[] = cols.map(() => group());
    for (let i = 0; i < 16; i++) { const x = -w / 2 + ((i + 0.5) * w) / 16, [a, y, z] = at(x); g.add(mesh(cyl(0.013, 0.016, 0.03, 7), of("#2b3145", "rubber"), [a, y - 0.018, z])); sets[i % 4].add(mesh(new THREE.SphereGeometry(0.026, 8, 8).scale(1, 1.35, 1), glow(cols[i % 4], 1.9), [a, y - 0.06, z])); if (!software) sets[i % 4].add(shine(cols[i % 4], 0.3, [a, y - 0.06, z + 0.03], 0.3)); }
    still.add(wall(g));
    const w2 = wall(...sets); live.add(w2);
    for (const s of sets) { const m = (s.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial; for (const q of s.children) if ((q as THREE.Mesh).isMesh) (q as THREE.Mesh).material = m; lit.push(m); }
    const base = lit.map((m) => m.color.clone());
    return { tick: (_dt, a) => { sets.forEach((s, i) => { const k = !piece.on ? 0.12 : 0.62 + 0.38 * Math.sin(a.t * 1.7 + i * 1.57); lit[i].color.copy(base[i]).multiplyScalar(0.35 + k * 0.85); for (const q of s.children) if (!(q as THREE.Mesh).isMesh) q.visible = piece.on; }); }, react: (_n, v, a) => a.note(v % 2 ? 500 : 800, 0.06, "square") };
  },
  bunting: ({ live, c }) => {
    const w = 2.4, n = 11, g = group(rope(Array.from({ length: 13 }, (_, i) => { const x = -w / 2 + (i * w) / 12; return [x, sag(x, w, 0.26), 0.025] as P3; }), 0.008, of("#f4ead2", "cloth"), 36)), flags: THREE.Mesh[] = [];
    fuse(g);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n, q = new THREE.BufferGeometry(), r = 0.098, p: number[] = [], rows = 4;
      for (let k = 0; k < rows; k++) { const a = k / rows, b = (k + 1) / rows, ra = r * (1 - a), rb = r * (1 - b), ya = -a * 0.25, yb = -b * 0.25; p.push(-ra, ya, 0, -rb, yb, 0, ra, ya, 0, ra, ya, 0, -rb, yb, 0, rb, yb, 0); }
      q.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); q.computeVertexNormals();
      const f = mesh(q, leaf(i % 3 === 1 ? "#fff3da" : i % 3 ? c : BRIGHT[(i * 5) % 6]), [x, sag(x, w, 0.26), 0.028]); f.rotation.z = (x / w) * -0.8; flags.push(f);
    }
    const all = group(g, ...flags), hang = wall(all); live.add(hang);
    let push = 0; const was = new THREE.Vector3();
    return { tick: (dt, a) => { const me = a.me(); if (me) { const d = Math.hypot(me.x, me.y, me.z); push = Math.max(push * Math.exp(-dt * 1.2), d < 2 ? Math.min(1, was.distanceTo(me) * 14) : 0); was.copy(me); } flags.forEach((f, i) => { f.rotation.x = 0.12 + Math.sin(a.t * 2.1 + i * 0.7) * (0.07 + push * 0.5); }); } };
  },
  neon: ({ live, c, piece }) => {
    const word = (piece as { text?: string }).text || "HOME", color = c, h = word.length > 9 ? 0.17 : word.length > 5 ? 0.22 : 0.3, parts = letters(word, h, h * 0.055);
    let w = 0; for (const p of parts) { p.computeBoundingBox(); w = Math.max(w, p.boundingBox!.max.x, -p.boundingBox!.min.x); }
    const tubes = group(...parts.map((p) => mesh(p, glow("#ffffff", 1)))), size = w * 2 + 0.3;
    fuse(tubes); tubes.position.z = 0.075;
    const lamp = new THREE.MeshBasicMaterial({ color }), hot = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.45).multiplyScalar(1.7), cold = new THREE.Color(color).multiplyScalar(0.22);
    for (const m of tubes.children as THREE.Mesh[]) m.material = lamp;
    const s = new THREE.Shape(), q = h + 0.2, r = q / 2; s.moveTo(-size / 2 + r, -q / 2); s.lineTo(size / 2 - r, -q / 2); s.absarc(size / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2); s.lineTo(-size / 2 + r, q / 2); s.absarc(-size / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5);
    const back = group(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 12 }), of("#232a44", "painted"), [0, 0, 0.02]));
    for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) back.add(mesh(cyl(0.013, 0.013, 0.05, 8), of("#cfd6e2", "metal"), [x * (size / 2 - r * 0.8), (y * q) / 3.2, 0.03], [Math.PI / 2, 0, 0]));
    back.add(rope([[size / 2 - r, -q / 2, 0.03], [size / 2 - r + 0.05, -q / 2 - 0.12, 0.02], [size / 2 - r - 0.02, -q / 2 - 0.28, 0.02]], 0.007, of("#1a1c26", "rubber"), 12));
    fuse(back);
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.9, q * 3.4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tint: { value: new THREE.Color(color) }, k: { value: 0.5 } }, vertexShader: "varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 v; uniform vec3 tint; uniform float k; void main() { float d = length(vec2(max(0., abs(v.x) - .45) / .55, v.y)); gl_FragColor = vec4(tint * k * pow(max(0., 1. - d), 2.), 1.); }" }));
    wash.position.z = 0.05; wash.renderOrder = 4; wash.raycast = () => {}; wash.visible = !software;
    live.add(wall(back, tubes, wash));
    let dead = 0;
    return { tick: (dt, a) => { if ((dead -= dt) < -9 && Math.random() < dt * 0.4) dead = 0.22; const bad = dead > 0 && Math.sin(a.t * 90) > 0, k = !piece.on ? 0 : bad ? 0.35 : 1; lamp.color.lerpColors(cold, hot, k); (wash.material as THREE.ShaderMaterial).uniforms.k.value = 0.55 * k; }, react: (_n, v, a) => { dead = 0.4; a.note(v % 2 ? 110 : 120, 0.3, "sawtooth", 118); } };
  },
  poster: ({ still }) => { still.add(wall(framed("poster"))); }, poster2: ({ still }) => { still.add(wall(framed("poster2"))); }, poster3: ({ still }) => { still.add(wall(framed("poster3"))); },
  clock: ({ still, live, c }) => {
    const g = group(mesh(cyl(0.25, 0.27, 0.05, 36), of(c, "painted"), [0, 0, 0.03], [Math.PI / 2, 0, 0]), mesh(ring(0.25, 0.022, 40), of(BRASS, "metal"), [0, 0, 0.055]), mesh(new THREE.CircleGeometry(0.235, 36), of("#fff8e8", "card"), [0, 0, 0.057]));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.add(mesh(box(i % 3 ? 0.008 : 0.016, i % 3 ? 0.026 : 0.044, 0.006, 0), of(INK, "plain"), [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.061], [0, 0, -a])); }
    still.add(wall(g));
    const hand = (w: number, h: number, col: string, z: number) => { const m = mesh(box(w, h, 0.006, 0).translate(0, h * 0.4, 0), of(col, "plain"), [0, 0, z]); m.castShadow = false; return m; }, H = hand(0.02, 0.12, INK, 0.066), M = hand(0.014, 0.18, INK, 0.072), S = hand(0.006, 0.2, "#e2433f", 0.078);
    live.add(wall(H, M, S, mesh(ball(0.015, 8), of("#e2433f", "china"), [0, 0, 0.08])));
    return { tick: () => { const d = new Date(), s = d.getSeconds(), f = d.getMilliseconds() / 1000; H.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) * (TAU / 12); M.rotation.z = -(d.getMinutes() + s / 60) * (TAU / 60); S.rotation.z = -(s - 1 + Math.min(1, f / 0.05) + (f < 0.3 ? Math.sin(f * 60) * 0.22 * (1 - f / 0.3) : 0)) * (TAU / 60); } };
  },
  shelf: ({ still, c }) => {
    const g = group(mesh(box(1, 0.035, 0.2, 0.012), of(WOOD, "wood"), [0, 0, 0.1]), ...[-1, 1].map((s) => mesh(box(0.03, 0.12, 0.15, 0.012), of(BRASS, "metal"), [s * 0.4, -0.075, 0.08]))), r = random(7);
    let x = -0.46;
    for (let i = 0; i < 11; i++) { const w = 0.03 + r() * 0.028, h = 0.2 + r() * 0.1, tip = i === 10 ? 0.3 : 0; if (x + w > 0.16) break; g.add(mesh(box(w, h, 0.15, 0.006), of(i % 4 === 2 ? c : BRIGHT[i % 6], "cloth"), [x + w / 2 + tip * 0.1, 0.018 + h / 2, 0.095], [0, 0, tip]), mesh(box(w + 0.002, 0.012, 0.152, 0), of("#ffe6a8", "metal"), [x + w / 2, 0.03 + h * 0.75, 0.095])); x += w + 0.003; }
    g.add(mesh(cyl(0.055, 0.045, 0.08, 14), of("#e07a4a", "china"), [0.24, 0.058, 0.1]), ...[0, 1, 2, 3, 4].map((i) => mesh(cone(0.02, 0.12, 6), of(GREEN[i % 4], "cloth"), [0.24 + Math.sin(i * 1.3) * 0.025, 0.14, 0.1 + Math.cos(i * 1.3) * 0.025], [Math.cos(i * 1.3) * 0.4, 0, -Math.sin(i * 1.3) * 0.4])));
    g.add(mesh(ball(0.055, 18), of("#f0b04a", "painted"), [0.4, 0.1, 0.1]), mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 28), of("#ffe0a0", "metal"), [0.4, 0.1, 0.1], [1.2, 0.25, 0]), mesh(cyl(0.03, 0.045, 0.03, 12), of("#3a4260", "metal"), [0.4, 0.033, 0.1]));
    still.add(wall(g));
  },
  torch: ({ still, live }) => {
    still.add(wall(mesh(box(0.09, 0.2, 0.03, 0.01), of("#3a3d4c", "metal"), [0, -0.05, 0.015]), mesh(cyl(0.05, 0.03, 0.34, 10), of("#6b4425", "wood"), [0, 0.02, 0.12], [0.42, 0, 0]), mesh(cyl(0.075, 0.055, 0.07, 12), of("#3a3d4c", "metal"), [0, 0.18, 0.19], [0.42, 0, 0])));
    const f = [["#ff7a1a", 0.085, 0.27], ["#ffc04a", 0.06, 0.19], ["#fff3c4", 0.035, 0.11]].map(([c, r, h], i) => mesh(cone(Number(r), Number(h), 9).translate(0, Number(h) / 2, 0), clear(new THREE.Color(String(c)).multiplyScalar(1.7), i ? 0.95 : 0.7), [0, 0.2, 0.2 + i * 0.002]));
    live.add(wall(...f, shine("#ff9a45", 1.3, [0, 0.3, 0.24], 0.42)));
    return { tick: (_dt, a) => { f.forEach((m, i) => { m.scale.set(1, 0.85 + Math.sin(a.t * (11 + i * 4) + i) * 0.14 + Math.sin(a.t * 27 + i * 2) * 0.07, 1); m.rotation.z = Math.sin(a.t * (6 + i * 2)) * 0.1; }); if (Math.random() < 0.03) a.spray([0, 0.24, 0.32], 1, "#ffb74a", { speed: 0.25, up: 0.7, size: 0.025, life: 0.8, gravity: -0.6 }); } };
  },
  banner: ({ live, c }) => {
    const g = new THREE.PlaneGeometry(0.62, 1.15, 8, 12), p = g.attributes.position as THREE.BufferAttribute, rest = (p.array as Float32Array).slice();
    // A point at the bottom.
    for (let i = 0; i < p.count; i++) if (rest[i * 3 + 1] < -0.45) rest[i * 3 + 1] += Math.abs(rest[i * 3]) * 0.42 - 0.06;
    const f = new THREE.Mesh(g, leaf(c)); f.castShadow = f.receiveShadow = true; f.position.set(0, -0.6, 0.05);
    const mark = new THREE.Mesh(g, dress(new THREE.MeshStandardMaterial({ map: crest(), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }))); mark.position.copy(f.position);
    const rod = group(mesh(cyl(0.018, 0.018, 0.78, 10), of(WOOD, "wood"), [0, 0, 0.05], [0, 0, Math.PI / 2]), ...[-1, 1].map((s) => mesh(ball(0.032, 10), of(BRASS, "metal"), [s * 0.39, 0, 0.05]))); fuse(rod);
    live.add(wall(rod, f, mark));
    return { tick: (_dt, a) => { for (let i = 0; i < p.count; i++) { const y = rest[i * 3 + 1], k = 0.575 - y; p.setXYZ(i, rest[i * 3], y, Math.sin(rest[i * 3] * 9 + a.t * 1.6 + y * 2) * 0.018 * k + 0.012 * Math.sin(rest[i * 3] * 20)); } p.needsUpdate = true; g.computeVertexNormals(); } };
  },
  lantern: ({ live, c }) => {
    const paper = of(c, "cloth").clone() as THREE.MeshStandardMaterial; paper.emissive.set(c); paper.emissiveIntensity = 0.75; dress(paper);
    const pts = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return new THREE.Vector2(0.03 + Math.sin(a) * 0.23 + (i % 2 ? 0.008 : 0), -Math.cos(a) * 0.19); });
    const g = group(mesh(cyl(0.006, 0.006, 0.5, 5), of("#2b2438", "rubber"), [0, 0.25, 0]), mesh(new THREE.LatheGeometry(pts, 26), paper, [0, 0.68, 0]), ...[0.5, 0.86].map((y) => mesh(cyl(0.05, 0.05, 0.02, 14), of("#3a2a2a", "wood"), [0, y, 0])), ...[0, 1, 2, 3].map((i) => mesh(cyl(0.004, 0.003, 0.14, 4), of("#ff5a5f", "cloth"), [Math.sin(i * 1.57) * 0.012, 0.95, Math.cos(i * 1.57) * 0.012])), shine(c, 1.1, [0, 0.68, 0], 0.22));
    live.add(g); return { tick: swinging(g, 1.4) };
  },
  planets: ({ live }) => {
    const g = group(mesh(cyl(0.006, 0.006, 0.34, 5), of("#2b2438", "rubber"), [0, 0.17, 0])), arms = group(); arms.position.y = 0.34;
    const list: [number, number, number, string, number][] = [[0.1, 0, 0.3, "#ffd23f", 0], [0.055, 0.34, 0.24, "#e86a4a", 0.6], [0.07, 0.46, 0.42, "#4fa8e8", 2.4], [0.085, 0.4, 0.2, "#e8c07a", 4.1], [0.045, 0.28, 0.5, "#b48af0", 5.2]];
    for (const [r, d, y, col, a] of list) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (d) arms.add(mesh(cyl(0.007, 0.007, d, 6), of(BRASS, "metal"), [x / 2, 0, z / 2], [0, -a, Math.PI / 2])); arms.add(mesh(cyl(0.0025, 0.0025, y, 4), of("#e8e2d0", "cloth"), [x, y / 2, z]), mesh(ball(r, 20), of(col, "felt"), [x, y + r, z])); if (col === "#e8c07a") arms.add(mesh(new THREE.TorusGeometry(r * 1.55, 0.012, 5, 30), of("#fff0cc", "card"), [x, y + r, z], [1.25, 0.2, 0])); }
    fuse(arms); g.add(arms); live.add(g); const sway = swinging(g);
    return { tick: (dt, a) => { sway(dt, a); arms.rotation.y += dt * 0.25; } };
  },
  hanger: ({ live, c }) => {
    const pot = group(mesh(cyl(0.17, 0.11, 0.17, 18), of(c, "china"), [0, 0.6, 0], [Math.PI, 0, 0]), mesh(cyl(0.155, 0.155, 0.02, 18), of("#4a3020", "felt"), [0, 0.525, 0]), ...[0, 1, 2].map((i) => rope([[0, 0, 0], [Math.sin(i * 2.1) * 0.1, 0.3, Math.cos(i * 2.1) * 0.1], [Math.sin(i * 2.1) * 0.165, 0.53, Math.cos(i * 2.1) * 0.165], [Math.sin(i * 2.1) * 0.1, 0.7, Math.cos(i * 2.1) * 0.1], [0, 0.73, 0]], 0.006, of("#efe3c6", "cloth"), 18)));
    fuse(pot);
    const vines: THREE.Group[] = [];
    for (let i = 0; i < 9; i++) { const a = i * 0.7, v = group(), n = 4 + (i % 3) * 2; for (let k = 0; k < n; k++) { const l = mesh(new THREE.SphereGeometry(0.036, 6, 5).scale(1, 0.35, 1.25), leaf(GREEN[(i + k) % 4]), [Math.sin(a) * (0.05 + Math.min(k, 2) * 0.05), 0.01 + k * 0.07, Math.cos(a) * (0.05 + Math.min(k, 2) * 0.05)], [0.5, a + k * 2, 0.3]); v.add(l); } fuse(v); v.position.set(Math.sin(a) * 0.1, 0.5, Math.cos(a) * 0.1); vines.push(v); }
    const g = group(pot, ...vines); live.add(g); const sway = swinging(g, 1.2);
    return { tick: (dt, a) => { sway(dt, a); vines.forEach((v, i) => { v.rotation.x = Math.sin(a.t * 0.9 + i) * 0.06 - g.rotation.x * 0.8; v.rotation.z = Math.cos(a.t * 0.8 + i * 2) * 0.06 - g.rotation.z * 0.8; }); } };
  },
  rug: ({ still, c }) => { still.add(mat2(round(0.95), 0.016, of(c, "shag")), mat2(round(0.7), 0.026, of("#fff1dc", "shag")), mat2(round(0.46), 0.036, of(c, "shag"))); },
  rugstar: ({ still, c }) => {
    const s = (r: number) => { const q = new THREE.Shape(), n = 40; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, k = r * (0.76 + 0.24 * Math.cos(a * 5)); if (i) q.lineTo(Math.sin(a) * k, Math.cos(a) * k); else q.moveTo(Math.sin(a) * k, Math.cos(a) * k); } return q; };
    still.add(mat2(s(1), 0.016, of("#fff1dc", "shag")), mat2(s(0.84), 0.027, of(c, "shag"))); eyes(still, 0.12, 0.05, 0.02, 0.05);
  },
  runner: ({ still, c }) => {
    const col = [c, "#fff1dc", "#ff9f5a", "#fff1dc", "#4fa8b8", "#fff1dc", c];
    col.forEach((k, i) => still.add(mesh(box(0.86, 0.022, 0.3, 0.01), of(k, "cloth"), [0, 0.012, -0.9 + i * 0.3])));
    for (const s of [-1, 1]) for (let i = 0; i < 14; i++) still.add(mesh(cyl(0.007, 0.004, 0.11, 4), of("#fff1dc", "cloth"), [-0.4 + i * 0.0615, 0.01, s * 1.1], [Math.PI / 2, 0, ((i * 7) % 5 - 2) * 0.08]));
  },
  teddy: ({ live, c }) => {
    const f = of(c, "shag"), l = of("#ffe6c4", "felt"), g = group(mesh(ball(0.19, 20), f, [0, 0.2, 0], [0, 0, 0], [1, 1.1, 0.9]), mesh(ball(0.125, 16), l, [0, 0.2, 0.088], [0, 0, 0], [1, 1.1, 0.7]), mesh(ball(0.16, 20), f, [0, 0.5, 0.02], [0, 0, 0], [1.08, 0.95, 0.95]), mesh(ball(0.075, 14), l, [0, 0.465, 0.15], [0, 0, 0], [1.1, 0.8, 0.8]), mesh(ball(0.024, 10), of("#3a2430", "china"), [0, 0.49, 0.208], [0, 0, 0], [1.3, 0.9, 0.7]));
    for (const s of [-1, 1]) g.add(mesh(ball(0.06, 12), f, [s * 0.125, 0.63, 0]), mesh(ball(0.036, 10), l, [s * 0.125, 0.63, 0.036]), mesh(ball(0.072, 12), f, [s * 0.2, 0.27, 0.06], [0.5, 0, s * 0.9], [0.85, 1.55, 0.85]), mesh(ball(0.085, 12), f, [s * 0.13, 0.075, 0.16], [0, s * 0.3, 0], [0.9, 0.9, 1.5]), mesh(new THREE.CircleGeometry(0.05, 14), l, [s * 0.165, 0.08, 0.288], [0, s * 0.3, 0]));
    eyes(g, 0.062, 0.535, 0.155); stitch(g, [[0, 0.445, 0.213], [0, 0.42, 0.205], [-0.03, 0.405, 0.195]], "#5a3440"); stitch(g, [[0, 0.33, 0.165], [0, 0.2, 0.178], [0, 0.08, 0.155]], "#c98a5a");
    g.add(mesh(ring(0.115, 0.028, 22), of("#ff5a5f", "cloth"), [0, 0.365, 0.02], [Math.PI / 2, 0, 0]), ...[-1, 1].map((s) => mesh(cone(0.045, 0.1, 10), of("#ff5a5f", "cloth"), [s * 0.055, 0.35, 0.14], [0, 0, s * 1.45])));
    fuse(g); live.add(g); const q = squashy(g);
    return { tick: (dt, a) => { q.tick(dt); g.rotation.z = Math.sin(a.t * 1.1) * 0.015; }, react: (_n, v, a) => { q.hit(1.3); a.note(520 + (v % 3) * 90, 0.12, "sine", 300); a.spray([0, 0.75, 0.1], 5, "#ff8fb0", { speed: 0.6, up: 1.2, size: 0.05, life: 0.8, gravity: -0.4 }); } };
  },
  octo: ({ live, c }) => {
    const f = of(c, "felt"), g = group(mesh(ball(0.21, 22), f, [0, 0.29, 0], [0, 0, 0], [1, 1.08, 0.98])), legs: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39, x = Math.cos(a), z = Math.sin(a), m = rope([[x * 0.1, 0.17, z * 0.1], [x * 0.2, 0.07, z * 0.2], [x * 0.3, 0.04, z * 0.3], [x * 0.38, 0.09, z * 0.38]], 0.045, f, 12, 8); g.add(m, mesh(ball(0.045, 10), f, [x * 0.38, 0.09, z * 0.38])); for (let k = 0; k < 2; k++) g.add(mesh(cyl(0.018, 0.018, 0.01, 8), of("#ffe3ee", "felt"), [x * (0.36 + k * 0.03), 0.075 + k * 0.03, z * (0.36 + k * 0.03)], [0, 0, 0])); legs.push(m); }
    eyes(g, 0.075, 0.33, 0.195, 0.03); stitch(g, [[-0.045, 0.255, 0.2], [0, 0.237, 0.207], [0.045, 0.255, 0.2]], "#3a2430"); for (const s of [-1, 1]) g.add(mesh(ball(0.026, 8), of("#ff9ab8", "felt"), [s * 0.125, 0.275, 0.165], [0, s * 0.6, 0], [1, 0.6, 0.4]));
    fuse(g); live.add(g); const q = squashy(g);
    return { tick: (dt) => q.tick(dt), react: (_n, _v, a) => { q.hit(1.8); a.note(900, 0.09, "sine", 1700); setTimeout(() => a.note(1500, 0.14, "sine", 800), 90); } };
  },
  cushion: ({ live, c }) => {
    const s = new THREE.SphereGeometry(1, 24, 16), p = s.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.max(Math.abs(x), Math.abs(z)) || 1, l = Math.hypot(x, z) || 1, q = (l / k) ** 0.75; p.setXYZ(i, x * q * 0.29, y * 0.1 * (1 - 0.35 * (Math.abs(x * z)) * 4 * 0.25) + 0.1, z * q * 0.29); } s.computeVertexNormals();
    const g = group(mesh(s, of(c, "cloth")), mesh(ball(0.022, 10), of("#fff1dc", "china"), [0, 0.195, 0], [0, 0, 0], [1, 0.5, 1]));
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(cone(0.024, 0.09, 8), of("#ffd166", "cloth"), [x * 0.27, 0.08, z * 0.27], [z * 1.2, 0, -x * 1.2]));
    fuse(g); live.add(g); const q = squashy(g); let near = false;
    return { tick: (dt, a) => { q.tick(dt); const me = a.me(), n = !!me && Math.hypot(me.x, me.z) < 0.45; if (n && !near) q.hit(1.4); near = n; } };
  },
  monstera: ({ still, live, c }) => {
    still.add(mesh(cyl(0.21, 0.15, 0.32, 20), of(c, "china"), [0, 0.16, 0]), mesh(ring(0.21, 0.02, 24), of(c, "china"), [0, 0.32, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.19, 0.19, 0.02, 18), of("#4a3020", "felt"), [0, 0.31, 0]));
    const leaves: THREE.Group[] = [];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, up = 0.42 + (i % 4) * 0.17, out = 0.16 + (i % 3) * 0.07, g = group(rope([[0, 0, 0], [0, up * 0.6, out * 0.3], [0, up, out]], 0.011, of("#3f8a4a", "cloth"), 8, 5), Object.assign(frond(0.42 - (i % 3) * 0.05, 0.36, leaf(GREEN[i % 4]), true, 0.7), {})); const f = g.children[1]; f.position.set(0, up, out); f.rotation.x = 1.05 - (i % 4) * 0.15; f.rotation.order = "YXZ"; g.rotation.y = a; g.position.set(0, 0.31, 0); fuse(g); leaves.push(g); }
    live.add(...leaves);
    const bend = leaves.map(() => 0), v = new THREE.Vector3();
    return { tick: (dt, a) => { const me = a.me(); leaves.forEach((g, i) => { let to = 0; if (me) { v.set(Math.sin(g.rotation.y) * 0.4, 0, Math.cos(g.rotation.y) * 0.4); const d = Math.hypot(me.x - v.x, me.z - v.z); to = Math.max(0, 0.75 - d) * -0.9; } bend[i] += (to - bend[i]) * Math.min(1, dt * 5); g.rotation.x = bend[i] * Math.cos(g.rotation.y) + Math.sin(a.t * 0.8 + i) * 0.025; g.rotation.z = -bend[i] * Math.sin(g.rotation.y) + Math.cos(a.t * 0.7 + i * 2) * 0.025; }); } };
  },
  lava: ({ still, live, c, piece }) => {
    still.add(mesh(cyl(0.075, 0.12, 0.17, 20), of("#d6dbe6", "metal"), [0, 0.085, 0]), mesh(cyl(0.045, 0.062, 0.08, 18), of("#d6dbe6", "metal"), [0, 0.6, 0]));
    const glass = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, depthWrite: false }), pts = [[0.074, 0], [0.09, 0.08], [0.088, 0.2], [0.07, 0.33], [0.06, 0.39]].map(([x, y]) => new THREE.Vector2(x, y)), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).lerp(new THREE.Color("#fff"), 0.35).multiplyScalar(1.35) }), blobs = Array.from({ length: 6 }, (_, i) => mesh(ball(0.03 + (i % 3) * 0.009, 12), hot)), halo2 = shine(c, 0.8, [0, 0.38, 0], 0.35);
    live.add(mesh(new THREE.LatheGeometry(pts, 24), glass, [0, 0.17, 0]), ...blobs, mesh(ball(0.066, 14), hot, [0, 0.19, 0], [0, 0, 0], [1, 0.5, 1]), halo2);
    let warm = 1;
    return { tick: (dt, a) => { warm += ((piece.on ? 1 : 0) - warm) * Math.min(1, dt * 0.8); blobs.forEach((b, i) => { const k = (Math.sin(a.t * (0.23 + i * 0.05) + i * 2.1) * 0.5 + 0.5) * warm; b.position.set(Math.sin(a.t * 0.3 + i * 2) * 0.026, 0.2 + k * 0.3, Math.cos(a.t * 0.27 + i * 3) * 0.026); const s = 1 + Math.cos(a.t * (0.23 + i * 0.05) + i * 2.1) * 0.35; b.scale.set(1 / Math.sqrt(Math.max(0.5, s)), s, 1 / Math.sqrt(Math.max(0.5, s))); }); halo2.material.opacity = 0.35 * warm; glass.opacity = 0.14 + 0.18 * warm; }, react: (_n, _v, a) => a.note(300, 0.05, "square", 200) };
  },
  kettle: ({ still, live, c }) => {
    still.add(mesh(box(0.42, 0.3, 0.38, 0.03), of("#f4ead6", "painted"), [0, 0.19, 0]), mesh(box(0.44, 0.03, 0.4, 0.01), of("#3a3f50", "metal"), [0, 0.355, 0]), mesh(box(0.28, 0.15, 0.012, 0), of("#3a3f50", "china"), [0, 0.16, 0.194]), mesh(cyl(0.012, 0.012, 0.26, 8), of("#cfd6e2", "metal"), [0, 0.262, 0.215], [0, 0, Math.PI / 2]), ...[-0.13, 0, 0.13].map((x) => mesh(cyl(0.02, 0.02, 0.025, 10), of("#ff5a5f", "china"), [x, 0.31, 0.2], [Math.PI / 2, 0, 0])), ...[-1, 1].flatMap((s) => [-1, 1].map((z) => mesh(cyl(0.02, 0.014, 0.06, 8), of(WOOD, "wood"), [s * 0.16, 0.03, z * 0.14]))), mesh(ring(0.1, 0.012, 22), of("#22242e", "metal"), [0, 0.374, 0], [Math.PI / 2, 0, 0]));
    const pts = [[0, 0], [0.12, 0.005], [0.135, 0.04], [0.125, 0.1], [0.085, 0.155], [0.05, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)), k = group(mesh(new THREE.LatheGeometry(pts, 26), of(c, "china")), mesh(cyl(0.05, 0.055, 0.018, 18), of(c, "china"), [0, 0.175, 0]), mesh(ball(0.02, 10), of("#2b2438", "wood"), [0, 0.197, 0]), rope([[0.1, 0.06, 0], [0.16, 0.09, 0], [0.19, 0.15, 0]], 0.02, of(c, "china"), 8, 8), rope([[-0.09, 0.14, 0], [-0.09, 0.26, 0], [0, 0.3, 0], [0.09, 0.26, 0], [0.08, 0.15, 0]], 0.012, of("#2b2438", "wood"), 18, 7));
    fuse(k); k.position.y = 0.375; live.add(k);
    const ringing = mesh(new THREE.TorusGeometry(0.1, 0.007, 5, 20), glow("#ff6a2a", 1.6), [0, 0.374, 0], [Math.PI / 2, 0, 0]); live.add(ringing);
    let hot = 0, puff = 0;
    return { react: (_n, _v, a) => { hot = 7; a.note(260, 0.06, "square", 180); setTimeout(() => { for (let i = 0; i < 3; i++) setTimeout(() => a.note(1500 + i * 180, 0.5, "sine", 1900 + i * 160), i * 420); }, 2600); }, tick: (dt, a) => { hot = Math.max(0, hot - dt); const boil = hot > 0 && hot < 4.6 ? 1 : 0; ringing.visible = hot > 0; k.rotation.z = boil * Math.sin(a.t * 46) * 0.025; k.position.y = 0.375 + boil * Math.abs(Math.sin(a.t * 38)) * 0.008; if ((puff -= dt) < 0) { puff = boil ? 0.06 : 0.9; a.spray([0.2, 0.55, 0], 1, "#ffffff", { speed: 0.12, up: boil ? 1 : 0.35, size: boil ? 0.08 : 0.04, life: 1, gravity: -0.4 }); } } };
  },
  jukebox: ({ still, live, c }) => {
    const s = new THREE.Shape(), w = 0.36; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, 0.95); s.absarc(0, 0.95, w, 0, Math.PI); s.lineTo(-w, 0);
    const arcs = (r: number, m: THREE.Material, z: number, t = 0.03) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-r, 0.12, z], [-r, 0.5, z], [-r, 0.93, z], [-r * 0.72, 0.95 + r * 0.72, z], [0, 0.95 + r, z], [r * 0.72, 0.95 + r * 0.72, z], [r, 0.93, z], [r, 0.5, z], [r, 0.12, z]].map((p) => new THREE.Vector3(...(p as P3)))), 50, t, 8), m);
    still.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 20 }), of("#8a3f2a", "wood"), [0, 0.03, -0.2]), mesh(box(0.78, 0.07, 0.44, 0.02), of("#2b2438", "wood"), [0, 0.035, 0]), arcs(0.33, of(BRASS, "metal"), 0.165, 0.014), mesh(box(0.42, 0.26, 0.02, 0.008), of("#f8ecd0", "card"), [0, 0.32, 0.165]), ...Array.from({ length: 7 }, (_, i) => mesh(box(0.012, 0.22, 0.02, 0), of(BRASS, "metal"), [-0.18 + i * 0.06, 0.32, 0.178])), mesh(new THREE.CircleGeometry(0.2, 28), of("#1c1830", "china"), [0, 0.94, 0.165]), ...Array.from({ length: 8 }, (_, i) => mesh(box(0.035, 0.022, 0.02, 0.004), of(i % 3 ? "#fff" : "#ff5a5f", "china"), [-0.15 + (i % 4) * 0.1, 0.62 - Math.floor(i / 4) * 0.05, 0.17])));
    const tubes = [["#ffb347", 0.29], [c, 0.245]].map(([k, r]) => { const m = arcs(Number(r), new THREE.MeshBasicMaterial({ color: k }), 0.17, 0.02); return m; }), disc2 = group(mesh(cyl(0.15, 0.15, 0.012, 30), of("#15131f", "china"), [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.05, 0.05, 0.016, 18), of("#ff5a5f", "card"), [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(box(0.02, 0.05, 0.018, 0), of("#fff", "card"), [0, 0.025, 0.001])); disc2.position.set(0, 0.94, 0.18); fuse(disc2);
    const body = group(...tubes, disc2, shine(c, 1.5, [0, 0.8, 0.3], 0.2)); live.add(body);
    let left = 0, step = 0, song = 0; const SONGS = [[523, 659, 784, 659, 880, 784, 659, 523], [392, 392, 587, 587, 659, 659, 587, 0], [659, 0, 659, 698, 784, 0, 523, 587]], base = tubes.map((t) => (t.material as THREE.MeshBasicMaterial).color.clone());
    return { react: (_n, v) => { left = 9; step = 0; song = v % 3; }, tick: (dt, a) => { const on = left > 0; left = Math.max(0, left - dt); if (on) { const i = Math.floor((9 - left) / 0.28); if (i !== step) { step = i; const hz = SONGS[song][i % 8] * (i % 16 > 7 ? 1.12 : 1); if (hz > 1) a.note(hz, 0.26, "triangle"); a.note(i % 4 === 0 ? 98 : i % 4 === 2 ? 147 : 0.1 + 73, 0.2, "sine"); if (i % 2) rustle(0.04, 6000, 7000, 0.1); if (i % 4 === 0) a.spray([0, 1.5, 0.1], 2, ["#ff8fc7", "#ffd166", "#6fd3ff"][(i / 4) % 3], { speed: 0.5, up: 1, size: 0.06, life: 1.2, gravity: -0.3 }); } disc2.rotation.z -= dt * 5; } tubes.forEach((t, i) => (t.material as THREE.MeshBasicMaterial).color.copy(base[i]).multiplyScalar(1.1 + (on ? 0.7 * Math.abs(Math.sin(a.t * 5.6 + i)) : 0.15 * Math.sin(a.t * 1.4 + i)))); } };
  },
  telescope: ({ still, live, c }) => {
    for (let i = 0; i < 3; i++) { const a = i * 2.094, l = mesh(cyl(0.016, 0.022, 0.96, 8), of(WOOD, "wood"), [Math.sin(a) * 0.17, 0.45, Math.cos(a) * 0.17]); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(a) * 0.34, 0.9, -Math.cos(a) * 0.34).normalize()); still.add(l); }
    still.add(mesh(cyl(0.05, 0.05, 0.08, 14), of(BRASS, "metal"), [0, 0.92, 0]));
    const g = group(mesh(cyl(0.075, 0.065, 0.5, 20), of(c, "painted"), [0, 0.18, 0]), mesh(cyl(0.05, 0.05, 0.4, 18), of(BRASS, "metal"), [0, -0.22, 0]), mesh(cyl(0.035, 0.045, 0.12, 16), of("#2b2438", "rubber"), [0, -0.46, 0]), ...[0.42, -0.06].map((y) => mesh(cyl(0.083, 0.083, 0.035, 20), of(BRASS, "metal"), [0, y, 0])), mesh(new THREE.CircleGeometry(0.07, 20), of("#9fd8ff", "china"), [0, 0.44, 0], [-Math.PI / 2, 0, 0]));
    fuse(g); const h = group(g); h.position.set(0, 1.02, 0); g.rotation.x = 1.0; live.add(h);
    return { tick: (dt, a) => { h.rotation.y += (Math.sin(a.t * 0.13) * 0.5 - h.rotation.y) * Math.min(1, dt); }, react: (_n, _v, a) => { a.note(700, 0.08, "sine", 900); } };
  },
  books: ({ still, c }) => { const r = random(11); let y = 0; for (let i = 0; i < 5; i++) { const h = 0.045 + r() * 0.03, w = 0.26 + r() * 0.08, d = 0.2 + r() * 0.05, t = (r() - 0.5) * 0.7; still.add(group(mesh(box(w, h, d, 0.006), of(i === 1 ? c : BRIGHT[(i * 2) % 6], "cloth"), [0, y + h / 2, 0], [0, t, 0]), mesh(box(w - 0.02, h * 0.66, d, 0), of("#fff6e0", "card"), [Math.cos(t) * 0.012 + Math.sin(t) * 0.004, y + h / 2, Math.cos(t) * 0.004], [0, t, 0]))); y += h; } still.add(mesh(cyl(0.045, 0.035, 0.08, 16), of("#fff", "china"), [0.03, y + 0.04, 0]), mesh(ring(0.028, 0.008, 14), of("#fff", "china"), [0.083, y + 0.042, 0]), mesh(cyl(0.039, 0.039, 0.004, 14), of("#6b3a1f", "plain"), [0.03, y + 0.074, 0])); },
};
let crestT: THREE.Texture | null = null;
function crest(): THREE.Texture {
  if (crestT) return crestT;
  const c = document.createElement("canvas"); c.width = 128; c.height = 238; const g = c.getContext("2d")!;
  g.strokeStyle = "#ffe2a0"; g.lineWidth = 5; g.beginPath(); g.moveTo(8, 0); g.lineTo(8, 176); g.lineTo(64, 206); g.lineTo(120, 176); g.lineTo(120, 0); g.stroke();
  star(g, 64, 96, 40, "#ffe2a0"); star(g, 64, 96, 22, "#fff7de"); disc(g, 64, 28, 8, "#ffe2a0"); disc(g, 64, 160, 8, "#ffe2a0");
  crestT = new THREE.CanvasTexture(c); crestT.colorSpace = THREE.SRGBColorSpace; crestT.userData.keep = true; return crestT;
}
/** What they look like when nobody painted them. */
export const DECO_COLORS: Record<string, string> = { bunting: "#ff5a5f", neon: "#ff5fa2", clock: "#e8574f", shelf: "#4fa8b8", banner: "#b8323f", lantern: "#ff9a4a", hanger: "#f0e6d2", rug: "#e8735a", rugstar: "#f5b83d", runner: "#d9534f", teddy: "#c98f5a", octo: "#a78bfa", cushion: "#4fa8b8", monstera: "#e8dcc6", lava: "#ff4f8a", kettle: "#e8574f", jukebox: "#ff5fa2", telescope: "#3f5f9e", books: "#4fa8b8" };
