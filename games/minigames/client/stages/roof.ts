import * as THREE from "three";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice, trees } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { Town, Traffic, streets, washing, type Cloth } from "../../../../core/client/town.ts";
import type { Effects } from "../../../../core/client/effects.ts";
import { roofLeft } from "../../rules/rocket.ts";
import { G, drawn, dyed, mat, put, still } from "../shapes.ts";

/** How far below the roof the street is, and the flat roof next to the round one. */
const STREET = -14, LOW = -1.5;
/** Where the broken edge ends: what is below the floor of the round roof. And in how many pieces every ring falls. */
const LEDGE = -1.35, PIECES = 18;
interface Ring { /** How big the roof is without it. */ left: number; meshes: { mesh: THREE.InstancedMesh; per: number; at: THREE.Matrix4[] }[]; stones: THREE.InstancedMesh; t: number; /** Seconds before each piece goes. */ late: number[] }
/** The avenue on the left: where it is, and how wide all streets are. */
const AVENUE = -20, WIDE = 7.5;

const brick = (color: string, second: string) => surface("bricks", { color, second, wear: 1 });
const BRICK = () => brick("#9c5a4c", "#7c4844"), STONE = () => surface("plaster", { color: "#8b7a72", second: "#6d5f62", wear: 1 }), DARK = () => surface("metal", { color: "#565b78", size: 0.8 }), WOOD = () => surface("wood", { color: "#a8764c", size: 0.24 });

/**
 * The round roof of a tower on the corner of an avenue, in a warm city at night. On the right a lower roof with everything people
 * keep on roofs, on the left a deep street with trams. `update` makes all of it move.
 */
export class Roof {
  readonly lights = new Lamps(96);
  /** Places where smoke comes from, for the stage to draw. */
  readonly smoke: [number, number, number][] = [];
  private traffic: Traffic; private trams: { o: THREE.Group; way: number; at: number }[] = []; private fans: THREE.Object3D[] = []; private time = 0;

  constructor(root: THREE.Object3D, r: number, light: boolean, floor: string, breaks: { cracks: number; least: number }) {
    const things = new THREE.Group(), rnd = dice(5), wide = r + 3.6, left = -1.5, stone = STONE(), dark = DARK(), wood = WOOD();
    const solid = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn = 0) => { const o = put(things, geo, m, x, y, z); o.rotation.y = turn; return o; };
    const own = (g: THREE.BufferGeometry, m: THREE.Material, y = 0, shadow = true) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.receiveShadow = true; o.castShadow = shadow; o.userData.free = () => g.dispose(); root.add(o); return o; };
    root.add(this.lights.obj); this.full = r;

    // The floor, and what is painted and left on it.
    const felt = `#${new THREE.Color(floor).lerp(new THREE.Color("#6a5658"), 0.45).offsetHSL(0, -0.04, -0.06).getHexString()}`;
    const felt_ = surface("roofing", { color: felt, wear: 0.75, turn: 0.22 }), many = Math.round(breaks.cracks), least = roofLeft(r, many, breaks), top = new THREE.Mesh(puck(least + 0.32, 0.4, 0.02, 72), felt_); top.position.y = -0.2; top.receiveShadow = true; root.add(top);
    // What you see when the edge is gone: a step with old bricks.
    own(new THREE.CylinderGeometry(least + 0.12, least + 0.12, 1.2, 64, 1, true), brick("#7c4a44", "#5c3a3c"), LEDGE + 0.5, false); own(new THREE.RingGeometry(least - 0.2, r + 0.45, 72).rotateX(-Math.PI / 2), surface("dirt", { color: "#6d5552", second: "#54434c", wear: 1 }), LEDGE, false);
    this.sign(root, Math.min(2.7, r * 0.34));
    this.floor(root, things, r, rnd);

    // A low wall around it with worn stones on top.
    const wall = new THREE.LatheGeometry([[r + 0.44, STREET], [r + 0.44, LEDGE]].map(([a, b]) => new THREE.Vector2(a, b)), 96), bricks = BRICK(); own(wall, bricks);
    const n = Math.round((r * 6.6) / PIECES) * PIECES, caps = new THREE.InstancedMesh(bevel((2 * Math.PI * (r + 0.3)) / n - 0.025, 0.13, 0.46, 0.035), stone, n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = rnd(); o.position.set(Math.cos(a) * (r + 0.3), 0.36 + k * 0.015, Math.sin(a) * (r + 0.3)); o.rotation.set((rnd() - 0.5) * 0.03, -a + Math.PI / 2 + (k - 0.5) * 0.03, 0); o.updateMatrix(); caps.setMatrixAt(i, o.matrix); caps.setColorAt(i, c.setScalar(0.72 + k * 0.42)); }
    for (let i = 0; i < many; i++) this.rings.push(this.ring(root, roofLeft(r, i, breaks), roofLeft(r, i + 1, breaks), felt_, stone, rnd, i ? null : { bricks, caps, r }));
    caps.castShadow = caps.receiveShadow = true; caps.userData.free = () => caps.dispose(); root.add(caps);

    // The flat roof on the right, one step down.
    const mid = (left + wide) / 2, w = wide - left, deck = new THREE.Mesh(bevel(w, 0.4, wide * 2, 0.04), surface("roofing", { color: `#${new THREE.Color(felt).offsetHSL(0.02, 0, -0.04).getHexString()}`, wear: 1 })); deck.position.set(mid, LOW - 0.2, 0); deck.receiveShadow = true; root.add(deck);
    solid(bevel(0.36, 0.7, wide * 2 + 0.7, 0.05), stone, wide + 0.17, LOW + 0.1, 0); for (const s of [-1, 1]) solid(bevel(w + 0.4, 0.7, 0.36, 0.05), stone, mid, LOW + 0.1, s * (wide + 0.17)); for (const s of [-1, 1]) solid(bevel(0.36, 0.7, wide - r * 0.98, 0.05), stone, left - 0.1, LOW + 0.1, s * (wide + r * 0.98) / 2);
    this.right(root, solid, r, wide, stone, dark, wood);
    this.lines(root, solid, r, wide, dark, wood);
    root.add(still(things));
    this.traffic = this.town(root, r, wide, mid, w, light, rnd);
  }

  private rings: Ring[] = [];
  /** A ring of the floor in pieces that can fall, with the wall on top of it when it is the first. Its last stones wait below the floor. */
  private ring(root: THREE.Object3D, from: number, to: number, felt: THREE.Material, stone: THREE.Material, rnd: () => number, wall: { bricks: THREE.Material; caps: THREE.InstancedMesh; r: number } | null): Ring {
    const a = (Math.PI * 2) / PIECES, shape = new THREE.Shape(), out = from + (wall ? 0.44 : 0.32), in_ = to + 0.32; shape.absarc(0, 0, out, 0, a, false); shape.absarc(0, 0, in_, a, 0, true);
    const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false, curveSegments: 5 }).rotateX(Math.PI / 2), meshes: Ring["meshes"] = [], m = new THREE.Matrix4();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) => { const mesh = new THREE.InstancedMesh(geo, mat, PIECES), at = Array.from({ length: PIECES }, (_, i) => new THREE.Matrix4().makeRotationY(-i * a)); at.forEach((k, i) => mesh.setMatrixAt(i, k)); mesh.receiveShadow = true; mesh.castShadow = shadow; mesh.frustumCulled = false; mesh.userData.free = () => { geo.dispose(); mesh.dispose(); }; root.add(mesh); meshes.push({ mesh, per: 1, at }); };
    add(slab, felt, false);
    // A lathe starts at +z and goes to +x, and a piece starts at +x and goes to +z.
    if (wall) { const w = wall.r; add(new THREE.LatheGeometry([[w + 0.44, LEDGE], [w + 0.44, 0.3], [w + 0.16, 0.3], [w + 0.16, -0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 6, Math.PI / 2 - a, a), wall.bricks, true); const n = wall.caps.count, at = Array.from({ length: n }, (_, i) => { wall.caps.getMatrixAt(i, m); return m.clone(); }); meshes.push({ mesh: wall.caps, per: n / PIECES, at }); }
    const n = Math.round((to * 5.2) / PIECES) * PIECES, stones = new THREE.InstancedMesh(bevel(0.62, 0.3, 0.34, 0.05), stone, n), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.1, k = rnd(); o.position.set(Math.cos(t) * (to + 0.24), 0.02 + k * 0.1, Math.sin(t) * (to + 0.24)); o.rotation.set((rnd() - 0.5) * 0.4, -t + Math.PI / 2 + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3); o.scale.set(0.6 + rnd() * 0.6, 0.6 + k * 0.7, 0.8 + rnd() * 0.4); o.updateMatrix(); stones.setMatrixAt(i, o.matrix); stones.setColorAt(i, c.setScalar(0.6 + k * 0.4)); }
    stones.castShadow = stones.receiveShadow = true; stones.visible = false; stones.userData.free = () => stones.dispose(); root.add(stones);
    // They fall together with the next ring.
    const last = this.rings[this.rings.length - 1]; if (last) { const q = last.stones, k = q.count; meshes.push({ mesh: q, per: k / PIECES, at: Array.from({ length: k }, (_, i) => { q.getMatrixAt(i, m); return m.clone(); }) }); }
    return { left: to, meshes, stones, t: -1, late: Array.from({ length: PIECES }, () => rnd() * 0.45) };
  }
  /** Is called with how big the roof is now, when a part of it falls. */
  onBreak: ((r: number) => void) | null = null;
  private strings: { n: number; lamp: Parameters<Lamps["set"]>[1] }[] = []; private leaves!: THREE.InstancedMesh; private lie: THREE.Matrix4[] = [];
  /** Leaves and light stay on what is left of the roof. */
  private keep(r: number): void {
    const zero = this.m.makeScale(0, 0, 0); this.lie.forEach((k, i) => this.leaves.setMatrixAt(i, Math.hypot(k.elements[12], k.elements[14]) < r + 0.2 ? k : zero)); this.leaves.instanceMatrix.needsUpdate = true;
    const lost = this.full - r; for (const s of this.strings) this.lights.set(s.n, { ...s.lamp, pool: Math.max(0.3, s.lamp.pool! - lost * 2.6), power: s.lamp.power! * (lost ? 0.8 : 1) });
  }
  /** Where the next piece of the edge breaks off, while it shakes. Otherwise 0. */
  next = 0;
  /** Every frame, with how big the rules say that the roof is. */
  crack(r: number, dt: number, fx: Effects): void {
    this.next = 0; const turn = this.turn, spin = this.spin, before = this.before;
    this.rings.forEach((g, k) => {
      const from = k ? this.rings[k - 1].left : Infinity, gone = r <= g.left + 0.004, shakes = !gone && r < (k ? from : this.full) - 0.004 && r <= from;
      if (!gone && g.t >= 0) { g.t = -1; g.stones.visible = false; this.place(g, null); for (const q of g.meshes) q.mesh.visible = !k || q.mesh !== this.rings[k - 1].stones; this.keep(this.full); }
      if (gone && g.t < 0) { g.t = 0; g.stones.visible = true; this.keep(g.left); this.onBreak?.(g.left); for (let i = 0; i < PIECES; i++) { const a = ((i + 0.5) / PIECES) * Math.PI * 2, x = Math.cos(a) * (g.left + 0.5), z = Math.sin(a) * (g.left + 0.5); fx.smoke(x, 0.1, z, 2, "#b9a8b4", { a, cone: 1.6, speed: 2.4, up: 1, size: 0.8, life: 0.9, alpha: 0.7 }); if (i % 2) fx.burst(x, 0.2, z, 4, "#9a7468", { a, cone: 2, speed: 5, up: 4, size: 0.3, life: 0.9, kind: "stones" }); } }
      if (shakes) { this.next = g.left; const t = this.time; this.place(g, (i, out) => out.makeTranslation(Math.sin(t * 47 + i * 2.1) * 0.02, -0.02 + Math.sin(t * 61 + i * 1.7) * 0.028, Math.cos(t * 53 + i) * 0.02)); if (Math.random() < dt * 26) { const a = Math.random() * 6.283; fx.dust(Math.cos(a) * (g.left + 0.3), Math.sin(a) * (g.left + 0.3), 2, { color: "#b9a8b4", size: 0.4, speed: 1.4, up: 1 }); } }
      if (g.t < 0 || g.t > 2.6) return;
      g.t += dt; if (g.t > 2.6) { for (const q of g.meshes) q.mesh.visible = false; return; }
      // Every piece tips over to the outside, and falls into the street.
      this.place(g, (i, out) => { const t = Math.max(0, g.t - g.late[i]), a = ((i + 0.5) / PIECES) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), w = g.left + 0.3; return out.makeTranslation(x * (w + t * 1.6), -t * t * 9, z * (w + t * 1.6)).multiply(turn.makeRotationAxis(spin.set(z, 0, -x), t * (0.9 + (i % 3) * 0.35))).multiply(before.makeTranslation(-x * w, 0, -z * w)); });
    });
  }
  private full = 0; private m = new THREE.Matrix4(); private turn = new THREE.Matrix4(); private before = new THREE.Matrix4(); private spin = new THREE.Vector3();
  private place(g: Ring, how: ((i: number, out: THREE.Matrix4) => THREE.Matrix4) | null): void {
    for (const q of g.meshes) { for (let i = 0; i < q.at.length; i++) { if (how) q.mesh.setMatrixAt(i, how(Math.floor(i / q.per), this.m).multiply(q.at[i])); else q.mesh.setMatrixAt(i, q.at[i]); } q.mesh.instanceMatrix.needsUpdate = true; }
  }

  /** A landing place for rockets, painted long ago. */
  private sign(root: THREE.Object3D, r: number): void {
    const map = drawn(1024, (g, s) => {
      const c = s / 2, k = dice(3), ink = "#f0b856"; g.translate(c, c); g.fillStyle = g.strokeStyle = ink; g.lineCap = "butt";
      g.lineWidth = 30; g.beginPath(); g.arc(0, 0, 440, 0, 7); g.stroke();
      g.lineWidth = 46; for (let i = 0; i < 28; i++) { g.beginPath(); g.arc(0, 0, 492 - 100, (i / 28) * Math.PI * 2, ((i + 0.52) / 28) * Math.PI * 2); g.stroke(); }
      // The rocket: a body with a pointed nose, fins, a window and fire.
      g.rotate(0.35); g.beginPath(); g.moveTo(0, -300); g.bezierCurveTo(96, -210, 104, -80, 84, 110); g.lineTo(-84, 110); g.bezierCurveTo(-104, -80, -96, -210, 0, -300); g.fill();
      for (const m of [-1, 1]) { g.beginPath(); g.moveTo(m * 98, 0); g.lineTo(m * 180, 130); g.lineTo(m * 168, 190); g.lineTo(m * 92, 130); g.fill(); g.beginPath(); g.moveTo(m * 44, 140); g.lineTo(m * 26, 250); g.lineTo(m * 4, 140); g.fill(); } g.beginPath(); g.moveTo(-22, 150); g.lineTo(0, 300); g.lineTo(22, 150); g.fill();
      g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(0, -110, 44, 0, 7); g.fill(); g.lineWidth = 12; g.beginPath(); g.moveTo(-120, 40); g.lineTo(120, 40); g.stroke();
      // Years of feet and rain.
      for (let i = 0; i < 900; i++) { const a = k() * 7, d = Math.sqrt(k()) * 512, z = 1 + k() ** 5 * 26; g.globalAlpha = 0.35 + k() * 0.6; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, z * (1 + k() * 2), z, 0.3 + k(), 0, 7); g.fill(); }
      g.globalAlpha = 0.5; for (let i = 0; i < 60; i++) { g.lineWidth = 1 + k() * 4; const x = (k() - 0.5) * 1000, y = (k() - 0.5) * 1000; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (k() - 0.5) * 260, y + (k() - 0.5) * 80); g.stroke(); }
    });
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.62, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), o = new THREE.Mesh(G.spot, m);
    o.scale.setScalar(r); o.position.y = 0.006; o.receiveShadow = true; o.renderOrder = -1; o.userData.free = () => { map.dispose(); m.dispose(); }; root.add(o);
  }

  /** Flat things that nobody trips over: drains, a cable, leaves that blew up here. */
  private floor(root: THREE.Object3D, things: THREE.Object3D, r: number, rnd: () => number): void {
    const iron = mat("#2c2f42", { metal: 0.4, rough: 0.5 }), grey = mat("#7c7f92", { metal: 0.5, rough: 0.45 });
    for (const [a, d] of [[2.3, 0.66], [-0.7, 0.68]]) { const x = Math.cos(a) * r * d, z = Math.sin(a) * r * d; put(things, puck(0.3, 0.03, 0.01, 24), grey, x, 0.012, z); put(things, puck(0.23, 0.035, 0.005, 24), iron, x, 0.014, z); for (let i = -2; i <= 2; i++) put(things, bevel(0.035, 0.02, Math.sqrt(0.045 - (i * 0.09) ** 2) * 2, 0.005), grey, x + i * 0.09, 0.03, z); }
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 16; i++) { const a = -2.75 + i * 0.13, d = r * 0.72 - Math.max(0, Math.sin(i * 0.9)) * 0.35; pts.push(new THREE.Vector3(Math.cos(a) * d, 0.02, Math.sin(a) * d)); }
    const wire = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.022, 5), w = new THREE.Mesh(wire, iron); w.receiveShadow = true; w.userData.free = () => wire.dispose(); root.add(w);
    const leaf = new THREE.BufferGeometry(); leaf.setAttribute("position", new THREE.Float32BufferAttribute([-0.1, 0, 0, 0, 0.022, 0.045, 0, 0.022, -0.045, 0.11, 0, 0], 3)); leaf.setIndex([0, 1, 2, 1, 3, 2]); leaf.computeVertexNormals();
    const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 90), o = new THREE.Object3D(), c = new THREE.Color(), colors = ["#c9853c", "#a85a3a", "#8f7a3c", "#d6a548"];
    for (let i = 0; i < 90; i++) { const heap = i % 3 ? [0.6, 2.2, 4.1, 5.3][i % 4] + (rnd() - 0.5) * 0.5 : rnd() * 7, d = r - (i % 3 ? 0.1 + rnd() ** 2 * 0.9 : rnd() * r * 0.9), s = 0.7 + rnd() * 0.8; o.position.set(Math.cos(heap) * d, 0.012, Math.sin(heap) * d); o.rotation.y = rnd() * 7; o.scale.set(s, s, s); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, c.set(colors[i % 4])); }
    this.leaves = leaves; for (let i = 0; i < 90; i++) { const k = new THREE.Matrix4(); leaves.getMatrixAt(i, k); this.lie.push(k); }
    leaves.receiveShadow = true; leaves.userData.free = () => { leaf.dispose(); (leaves.material as THREE.Material).dispose(); leaves.dispose(); }; root.add(leaves);
  }

  private right(root: THREE.Object3D, solid: (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn?: number) => THREE.Mesh, r: number, wide: number, stone: THREE.Material, dark: THREE.Material, wood: THREE.Material): void {
    const c = wide - 1.5, L = this.lights;
    // A water tank on legs, behind on the right.
    const tx = c - 0.2, tz = -c + 0.1; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { solid(bevel(0.12, 1.5, 0.12, 0.02), dark, tx + x * 0.6, LOW + 0.75, tz + z * 0.6); const b = solid(bevel(0.05, 1.7, 0.05, 0.01), dark, tx + (x * z > 0 ? x * 0.6 : 0), LOW + 0.75, tz + (x * z > 0 ? 0 : z * 0.6)); if (x * z > 0) b.rotation.x = 0.75 * x; else b.rotation.z = 0.75 * x; }
    solid(puck(1.02, 1.5, 0.05, 28, 1.08), surface("wood", { color: "#97694a", size: 0.2, turn: Math.PI / 2 }), tx, LOW + 2.25, tz); for (const y of [1.68, 2.2, 2.78]) solid(puck(1.1, 0.06, 0.02, 28), mat("#5a4650", { metal: 0.4 }), tx, LOW + y, tz);
    const hat = solid(new THREE.ConeGeometry(1.28, 0.7, 28), surface("wood", { color: "#6a4c58", size: 0.2, own: true }), tx, LOW + 3.36, tz); hat.userData.free = () => hat.geometry.dispose();
    solid(G.ball, mat("#ff4a3a", { glow: 3 }), tx, LOW + 3.8, tz).scale.setScalar(0.09); L.add({ x: tx, y: LOW + 3.8, z: tz, color: "#ff3a2a", size: 1.4, pool: 0, power: 0.8, flicker: 0.6 });
    // Machines with a fan behind a grille, and rust.
    const steel = surface("metal", { color: "#8d92a6", second: "#7d7f92", size: 0.62, wear: 1 }), iron = mat("#23263a", { rough: 0.7 }), rust = surface("plaster", { color: "#8f94a8", second: "#9a5c3c", wear: 1 });
    for (const [x, z, s] of [[c + 0.5, -2.1, 1], [c + 0.6, -0.35, 0.8]]) {
      solid(bevel(1.25 * s, 0.9 * s, 1.25 * s, 0.05), steel, x, LOW + 0.55 * s, z); for (const e of [-1, 1]) solid(bevel(1.3 * s, 0.1, 0.12, 0.02), rust, x, LOW + 0.06, z + e * 0.45 * s); for (let i = 0; i < 5; i++) solid(bevel(1.02 * s, 0.05, 0.03, 0.01), iron, x, LOW + (0.3 + i * 0.13) * s, z + 0.635 * s);
      solid(puck(0.5 * s, 0.06, 0.02, 28), iron, x, LOW + 1.02 * s, z); for (const k of [0.5, 0.3]) { const g = new THREE.TorusGeometry(k * s, 0.022, 6, 32).rotateX(Math.PI / 2), o = solid(g, rust, x, LOW + 1.1 * s, z); o.userData.free = () => g.dispose(); } for (const t of [0, 1.047, 2.094]) solid(bevel(1 * s, 0.03, 0.03, 0.01), rust, x, LOW + 1.1 * s, z, t);
      const fan = new THREE.Group(); for (let i = 0; i < 4; i++) { const b = put(fan, bevel(0.4 * s, 0.02, 0.2 * s, 0.008), mat("#b9bfd2", { metal: 0.3 }), Math.cos(i * 1.571) * 0.24 * s, 0, Math.sin(i * 1.571) * 0.24 * s, 1, false); b.rotation.set(0.45, -i * 1.571, 0, "YXZ"); } fan.position.set(x, LOW + 1.065 * s, z); this.fans.push(still(fan)); root.add(fan);
    }
    // A pipe that goes from one to the other, and little chimneys for air.
    const pipe = solid(puck(0.12, 2.6, 0.01, 14), steel, c - 0.55, LOW + 0.3, -0.9); pipe.rotation.x = Math.PI / 2; for (const [x, z, s] of [[c - 1, 2.1, 1], [r * 0.55, r + 1.9, 0.9], [2.1, -wide + 1.3, 1.1]]) { solid(puck(0.17 * s, 0.6 * s, 0.01, 16), steel, x, LOW + 0.3 * s, z); solid(G.half, steel, x, LOW + 0.58 * s, z).scale.set(0.3 * s, 0.22 * s, 0.3 * s); }
    // A glass roof with a warm room below it.
    const sx = c + 0.1, sz = 4.1; solid(bevel(1.7, 0.5, 2.3, 0.05), stone, sx, LOW + 0.25, sz);
    for (const s of [-1, 1]) { solid(bevel(0.92, 0.05, 2.06, 0.02), mat("#ffbe62", { glow: 1.25 }), sx + s * 0.39, LOW + 0.68, sz).rotation.z = -s * 0.5; for (const z of [-0.99, -0.33, 0.33, 0.99]) solid(bevel(0.96, 0.08, 0.07, 0.02), dark, sx + s * 0.39, LOW + 0.71, sz + z).rotation.z = -s * 0.5; } solid(bevel(0.1, 0.1, 2.2, 0.02), dark, sx, LOW + 0.92, sz);
    L.add({ x: sx, y: LOW + 0.9, z: sz, color: "#ffb45e", size: 1.9, pool: 3.6, power: 0.85, floor: LOW });
    // Somebody's garden: pots with bushes, boxes with vegetables, a chair and a parasol.
    const clay = surface("paint", { color: "#c06a48", wear: 1 }), pots: [number, number, number][] = [[c + 0.9, r - 0.9, 1], [c + 0.1, r - 0.3, 0.75], [c + 0.75, r + 0.4, 0.85], [3.2, wide - 0.8, 0.95], [2.3, wide - 0.7, 0.7], [c + 0.9, 1.6, 0.8]];
    for (const [x, z, s] of pots) { solid(puck(0.34 * s, 0.42 * s, 0.04, 18, 0.25 * s), clay, x, LOW + 0.21 * s, z); solid(puck(0.38 * s, 0.09 * s, 0.02, 18), clay, x, LOW + 0.4 * s, z); }
    root.add(trees("bush", pots.map(([x, z, s], i) => ({ x, z, y: LOW + 0.36 * s, size: 0.62 * s, turn: i * 2 })), { dark: "#2f5f4a", light: "#7fae62", dots: "#ff8fa0" }, 0.35));
    for (const [x, z, s, t] of [[5.2, wide - 0.9, 0.7, 0.3], [6, wide - 1, 0.5, -0.2], [5.4, wide - 0.85, 0.42, 0.9]]) solid(bevel(s, s, s, 0.04), wood, x, LOW + s / 2 + (s < 0.45 ? 0.7 : 0), z, t);
    // Aerials.
    for (const [x, z, h] of [[c + 1, 0.9, 2.4], [0.6, -wide + 0.4, 2.8]]) { solid(puck(0.035, h, 0.01, 6), dark, x, LOW + h / 2, z); for (let i = 0; i < 4; i++) solid(bevel(0.9 - i * 0.16, 0.03, 0.03, 0.01), dark, x, LOW + h - 0.12 - i * 0.2, z, 0.5); }
  }

  /** Lamps on a string around the far half, where nobody hides behind them, and washing across the street. */
  private lines(root: THREE.Object3D, solid: (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn?: number) => THREE.Mesh, r: number, wide: number, dark: THREE.Material, wood: THREE.Material): void {
    const poles = 7, ph = 2.5, pr = r + 0.3, glass = ["#ffd98a", "#ffc46a", "#ffe2a0", "#ffb070", "#ffd98a"], black = mat("#23263d"), spots: THREE.Vector3[] = [], cable = (pts: THREE.Vector3[], thick = 0.016) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, thick, 4), o = solid(g, black, 0, 0, 0); o.userData.free = () => g.dispose(); };
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i < poles; i++) {
      const a = Math.PI + 0.12 + (i / (poles - 1)) * (Math.PI - 0.24), p = new THREE.Vector3(Math.cos(a) * pr, ph, Math.sin(a) * pr); solid(puck(0.045, ph - LEDGE, 0.01, 8), dark, p.x, LEDGE + (ph - LEDGE) / 2, p.z); solid(puck(0.09, 0.1, 0.02, 10), dark, p.x, 0.46, p.z);
      if (prev) { const n = 6, pts: THREE.Vector3[] = []; for (let k = 0; k <= n * 2; k++) { const t = k / (n * 2), q = prev.clone().lerp(p, t); q.y -= Math.sin(t * Math.PI) * 0.5; pts.push(q); if (k % 2) spots.push(q.clone().setY(q.y - 0.1)); } cable(pts); }
      prev = p;
    }
    spots.forEach((p, i) => { const color = glass[i % glass.length], o = solid(G.ball, mat(color, { glow: 2.4 }), p.x, p.y, p.z); o.scale.setScalar(0.09); if (i % 3 === 1) { const lamp = { x: p.x * 0.93, y: p.y, z: p.z * 0.93, color, size: 0.9, pool: 3.9, power: 0.5, floor: 0 }; this.strings.push({ n: this.lights.add(lamp), lamp }); } });
    // The whole roof is a bit warm in the middle.
    this.lights.add({ x: 0, y: -60, z: 0.5, color: "#ffb878", size: 0, pool: r * 1.1, power: 0.2, floor: 0 });
    const cloth: Cloth[] = [], colors = ["#f3e2cc", "#e2604f", "#58b0c8", "#f0b94a", "#7ac58a", "#f3e2cc", "#c78ad8"], kinds: Cloth["kind"][] = ["sheet", "shirt", "trousers", "shirt", "sheet", "shirt"];
    const line = (from: THREE.Vector3, to: THREE.Vector3, many: number, shift: number, sag: number) => {
      const at = (t: number) => { const q = from.clone().lerp(to, t); q.y -= Math.sin(t * Math.PI) * sag; return q; }, turn = -Math.atan2(to.z - from.z, to.x - from.x); cable(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.014);
      for (let i = 0; i < many; i++) { const q = at((i + 0.8) / (many + 0.6)), kind = kinds[(i + shift) % kinds.length]; cloth.push({ x: q.x, y: q.y, z: q.z, w: kind === "sheet" ? 1.05 : 0.68, h: kind === "sheet" ? 1.2 : kind === "trousers" ? 1 : 0.8, color: colors[(i * 2 + shift) % colors.length], turn, kind }); }
    };
    line(new THREE.Vector3(-r * 0.93, 1.9, -r * 0.42), new THREE.Vector3(-r - 17, 1.2, -r * 0.42 - 3), 13, 0, 1.4);
    line(new THREE.Vector3(-r * 0.9, -2.2, r * 0.5), new THREE.Vector3(-r - 17, -2.6, r * 0.5 + 1), 13, 3, 1.2);
    for (const s of [-1, 1]) solid(puck(0.05, 2.1, 0.02, 8), wood, wide - 1.2, LOW + 1.05, r * 0.72 + s * 1.5 + 2.2);
    root.add(washing(cloth));
  }

  /** The city: an avenue on the left with trams, streets with cars, and roofs up to the horizon. */
  private town(root: THREE.Object3D, r: number, wide: number, mid: number, w: number, light: boolean, rnd: () => number): Traffic {
    const step = 22, half = WIDE / 2, near = wide + half + 1.4, xs = [AVENUE - step - 4, AVENUE, near, near + step], zs = [-near - step * 2, -near - step, -near, near, near + step], town = new Town({ street: STREET, lit: 0.45, haze: "#a8583f", seed: 11 });
    town.walls(mid, 0, w + 0.6, wide * 2 + 0.6, STREET, LOW - 0.25, "#8a5a5c"); town.box(mid, LOW - 0.55, 0, w + 1, 0.3, wide * 2 + 1, "#7d6a72");
    const edges = (s: number[], end: number) => [s[0] - end, ...s, s[s.length - 1] + end], X = edges(xs, step), Z = edges(zs, step);
    for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) {
      const x0 = X[i] + half + 0.8, x1 = X[i + 1] - half - 0.8, z0 = Z[j] + half + 0.8, z1 = Z[j + 1] - half - 0.8, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, nx = 2, nz = 2, W = (x1 - x0) / nx, D = (z1 - z0) / nz;
      if (Math.abs(cz) < 4 && x0 < 0 && x1 > 0) continue;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
        const x = x0 + W * (a + 0.5), z = z0 + D * (b + 0.5), front = z > near - 2, side = Math.abs(z) < near, west = x < AVENUE, top = front ? -10 + rnd() * 3 : west ? -7.5 + rnd() * 4 : side ? -7 + rnd() * 4 : -7 + rnd() * 5.5 + (z < -40 ? 5 : 0);
        town.house({ x, z, w: W - 0.25 - rnd() * 0.5, d: D - 0.25 - rnd() * 0.5, top }); if (rnd() < 0.4) this.smoke.push([x + (rnd() - 0.5) * 3, top + 3, z]);
      }
    }
    root.add(town.mesh(), streets(STREET, xs, zs, WIDE, "#453a58", "#ffb066"), skyline("city", { ...LOOKS.night, haze: "#4d3f86" }, { near: 75, far: 120, layers: 3, high: 4, foot: STREET }));
    // Trees along the avenue.
    root.add(trees("round", Array.from({ length: light ? 6 : 12 }, (_, i) => ({ x: AVENUE + (i % 2 ? 1 : -1) * (half + 1.6), z: 14 - Math.floor(i / 2) * 7.5 + (i % 2) * 2, y: STREET, size: 0.8 + rnd() * 0.3, turn: i })), { dark: "#3d5a4a", light: "#c9954e" }, 0.3));
    // Warm mist above the avenue, from all its lamps.
    for (let i = 0; i < 9; i++) this.lights.add({ x: AVENUE + (i % 2 ? 2 : -2), y: STREET + 3.5, z: 16 - i * 7.5, color: "#ff8a4a", size: 6.5, pool: 0, power: 0.13 });
    for (let i = 0; i < (light ? 1 : 2); i++) { const o = this.tram(i ? "#c9503f" : "#e0a83c"); this.trams.push({ o, way: i ? 1 : -1, at: 12 + i * 31 }); root.add(o); }
    const cars = new Traffic(STREET, [...xs, AVENUE, AVENUE, AVENUE], zs, WIDE, light ? 26 : 60, 64); root.add(cars.obj); return cars;
  }
  /** Three coaches with light behind the windows. */
  private tram(color: string): THREE.Group {
    const g = new THREE.Group(), body = mat(color, { rough: 0.4 }), cream = mat("#f4e6cc", { rough: 0.5 }), warm = mat("#ffd07a", { glow: 1.6 }), dark = mat("#2b2a3c");
    for (const z of [-3.5, 0, 3.5]) { put(g, bevel(1.7, 0.75, 3.2, 0.12), body, 0, 0.72, z); put(g, bevel(1.6, 0.7, 3.05, 0.1), warm, 0, 1.4, z); put(g, bevel(1.72, 0.3, 3.2, 0.12), cream, 0, 1.86, z); for (const k of [-1, -0.33, 0.33, 1]) put(g, bevel(1.68, 0.72, 0.12, 0.02), cream, 0, 1.4, z + k * 1.48); put(g, bevel(1.2, 0.3, 2.2, 0.03), dark, 0, 0.26, z); put(g, bevel(0.8, 0.14, 1.3, 0.04), dark, 0, 2.06, z); }
    for (const s of [-1, 1]) for (const x of [-0.5, 0.5]) put(g, G.ball, mat(s < 0 ? "#fff2cc" : "#ff4a3a", { glow: 3 }), x, 0.8, s * 5.12, 0.13);
    g.traverse((o) => { o.castShadow = false; }); const all = still(g); all.traverse((o) => { o.castShadow = o.receiveShadow = false; }); return all;
  }

  update(dt: number): void {
    this.time += dt; this.traffic.update(dt);
    this.fans.forEach((f, i) => { f.rotation.y = this.time * (i ? 5 : 3.4); });
    for (const t of this.trams) { t.at = (t.at + dt * 4.2) % 110; t.o.position.set(AVENUE + t.way * 1.05, STREET + 0.05, t.way < 0 ? 32 - t.at : -78 + t.at); t.o.rotation.y = t.way < 0 ? 0 : Math.PI; }
  }
}

/** Four chimneys, each with its own height, pots and wear. Nothing sticks out further than people can walk, so that heads stay out of it. Two materials in all, whatever its colours are. */
export function chimney(n: number, tall = 1): THREE.Group {
  const g = new THREE.Group(), kind = n % 4, high = [1.3, 1.62, 1.12, 1.45][kind] * tall, walls = surface("bricks", { color: "#ffffff", second: "#c2b4b4", seam: "#4a3a44", wear: 1, vertexColors: true }), clay = surface("plaster", { color: "#ffffff", second: "#a8928c", wear: 1, vertexColors: true });
  const red = ["#a9604e", "#96554a", "#b06a50", "#9a5f58"][kind], lid = ["#b89072", "#a5836c", "#c09a74", "#a98a78"][kind], pots = ["#a9583e", "#8c4a3c", "#b5633f", "#9a5040"][kind], steel = "#b4bacb", dark = "#3a3d52", part = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, m = clay) => put(g, dyed(geo, color), m, x, y, z);
  part(bevel(1.14, 0.2, 1.14, 0.03), lid, 0, 0.1, 0); part(bevel(1.02, high, 1.02, 0.02), red, 0, high / 2, 0, walls); if (kind % 2) part(bevel(1.1, 0.13, 1.1, 0.02), red, 0, high - 0.12, 0, walls);
  part(bevel(1.2, 0.13, 1.2, 0.05), lid, 0, high + 0.06, 0); part(bevel(0.96, 0.08, 0.96, 0.04), lid, 0, high + 0.15, 0);
  const pot = (x: number, z: number, r: number, h: number) => { const y = high + 0.17; part(puck(r * 0.82, h, 0.02, 14, r), pots, x, y + h / 2, z); part(puck(r * 1.1, 0.07, 0.025, 14), pots, x, y + h - 0.02, z); part(puck(r * 0.72, 0.02, 0.005, 12), "#17141f", x, y + h + 0.02, z); };
  if (kind === 0) { pot(-0.22, 0.1, 0.19, 0.44); pot(0.24, -0.1, 0.16, 0.3); }
  else if (kind === 1) { part(puck(0.15, 0.4, 0.01, 14), steel, 0, high + 0.36, 0); part(puck(0.27, 0.04, 0.01, 18), steel, 0, high + 0.72, 0); part(puck(0.03, 0.15, 0.01, 18, 0.28), steel, 0, high + 0.81, 0); for (const a of [0, 2.1, 4.2]) part(bevel(0.025, 0.2, 0.025, 0.005), steel, Math.cos(a) * 0.16, high + 0.62, Math.sin(a) * 0.16); }
  else if (kind === 2) for (const [x, h] of [[-0.31, 0.26], [0, 0.4], [0.31, 0.32]]) pot(x, 0, 0.135, h);
  else { pot(0.05, 0.05, 0.24, 0.36); part(puck(0.03, 1.1, 0.01, 8), dark, -0.4, high + 0.6, -0.38); for (const [w, y] of [[0.5, 1.05], [0.36, 0.9]]) part(bevel(w, 0.025, 0.025, 0.005), dark, -0.4, high + y, -0.38); }
  g.rotation.y = n * 0.4; const all = new THREE.Group(); all.add(g); return still(all);
}
