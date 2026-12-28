import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import type { Lamps } from "../../../../core/client/light.ts";
import { DOORS, spotOn, type Course } from "../../rules/course.ts";
import { drawn, sign, sprite } from "../shapes.ts";
import { Craft, Herd, noise } from "./craft.ts";

// Parts of the race through the office: foam, doors that swing, the meter around your chair, and big numbers.

/** The two directions, in the colours that tell them apart. */
export const RIGHT = "#ff8a2a", LEFT = "#3aa0ff";

/** One flat blanket of foam with a soft, wavy edge. A few of them over each other look like one. */
export function foamShape(rnd: () => number): THREE.BufferGeometry {
  const RINGS = 9, PARTS = 36, at: number[] = [0, 0, 0], index: number[] = [], bumps = Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + rnd(), d = i ? 0.25 + rnd() * 0.4 : 0; return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 0.2 + rnd() * 0.14, h: 0.07 + rnd() * 0.07 }; });
  const high = (x: number, z: number, t: number) => { let h = 0.15 * Math.sqrt(Math.max(0, 1 - t ** 4)); for (const b of bumps) h += b.h * Math.exp(-((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r)) * (1 - t ** 3); return h; };
  at[1] = high(0, 0, 0);
  for (let k = 1; k <= RINGS; k++) for (let i = 0; i < PARTS; i++) { const a = (i / PARTS) * 6.2832, t = Math.sqrt(k / RINGS), edge = 0.94 + 0.06 * Math.sin(a * 5 + 1) + 0.045 * Math.sin(a * 9), x = Math.cos(a) * t * edge, z = Math.sin(a) * t * edge; at.push(x, high(x, z, t), z); }
  for (let i = 0; i < PARTS; i++) { const j = (i + 1) % PARTS; index.push(0, 1 + j, 1 + i); for (let k = 0; k < RINGS - 1; k++) { const a = 1 + k * PARTS + i, b = 1 + k * PARTS + j; index.push(a, b, a + PARTS, b, b + PARTS, a + PARTS); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
  const c = new Craft(1).add(g, "#ffffff"); g.dispose();
  for (let i = 0; i < 16; i++) { const a = i * 2.4 + rnd(), d = 0.55 + rnd() * 0.45, s = 0.035 + rnd() * 0.06; c.ball("#ffffff", Math.cos(a) * d, 0.04 + (1 - d) * 0.22, Math.sin(a) * d, s, undefined, true); }
  return c.done(0.22);
}

/** Doors that swing open for whoever comes, and need a while to calm down again. */
export class SwingDoors {
  readonly obj = new THREE.Group();
  private leaf: Herd; private pane: Herd; private bulbs: Herd;
  private all: { x: number; z: number; turn: number; q: number; a: number; v: number; bell: number; lamp: number }[] = [];
  constructor(c: Course, private lamps: Lamps) {
    const door = new Craft().box("#e8efff", 0.5, 0.09, 0, 0.98, 0.1, 0.09, undefined, 0.02).box("#c3ccde", 0.5, 0.3, 0, 0.96, 0.34, 0.1, undefined, 0.01).box("#ff8f5e", 0.5, 0.72, 0, 0.98, 0.52, 0.08, undefined, 0.02).box("#e8efff", 0.5, 2.44, 0, 0.98, 0.14, 0.09, undefined, 0.02).box("#e8efff", 0.05, 1.25, 0, 0.09, 2.4, 0.09, undefined, 0.02).box("#e8efff", 0.95, 1.25, 0, 0.09, 2.4, 0.09, undefined, 0.02).box("#e8efff", 0.5, 1.02, 0, 0.98, 0.09, 0.09, undefined, 0.02);
    for (const s of [-1, 1]) door.box("#20243a", 0.86, 1.18, s * 0.1, 0.035, 0.5, 0.04, undefined, 0.01).box("#20243a", 0.86, 1.38, s * 0.07, 0.03, 0.04, 0.08, undefined, 0.01).box("#20243a", 0.86, 0.98, s * 0.07, 0.03, 0.04, 0.08, undefined, 0.01);
    const n = DOORS.length; this.leaf = new Herd(door.done(0.2), n * 2, solid({ vertexColors: true, roughness: 0.5 }));
    this.pane = new Herd(new THREE.PlaneGeometry(0.84, 1.32).translate(0.5, 1.72, 0), n * 2, new THREE.MeshStandardMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.26, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false })); this.pane.mesh.castShadow = false;
    this.bulbs = new Herd(new THREE.SphereGeometry(0.15, 14, 10), n * 2, new THREE.MeshBasicMaterial()); this.bulbs.mesh.castShadow = false;
    this.obj.add(this.leaf.mesh, this.pane.mesh, this.bulbs.mesh);
    const exit = drawn(256, (g, s) => {
      g.save(); g.scale(1, 2.6); const h = s / 2.6; g.fillStyle = "#0f9a58"; g.fillRect(0, 0, s, h); g.fillStyle = g.strokeStyle = "#ffffff"; g.lineCap = g.lineJoin = "round";
      // A door, somebody who runs, and an arrow.
      g.fillRect(24, 14, 46, h - 28); g.fillStyle = "#0f9a58"; g.fillRect(31, 21, 32, h - 28); g.fillStyle = "#ffffff";
      g.beginPath(); g.arc(104, 25, 8, 0, 7); g.fill(); g.lineWidth = 9; const way = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
      way(98, 40, 93, 60); way(93, 60, 108, 69, 103, 84); way(93, 60, 84, 73, 68, 74); g.lineWidth = 7; way(98, 41, 84, 48, 77, 58); way(98, 41, 110, 50, 121, 45); g.lineWidth = 12; way(150, 49, 218, 49); way(192, 26, 218, 49, 192, 72); g.restore();
    }), eg = new THREE.PlaneGeometry(1.5, 0.58), em = new THREE.MeshBasicMaterial({ map: exit, color: new THREE.Color().setScalar(1.35) });
    this.obj.userData.free = () => exit.dispose();
    const signs = new Herd(eg, DOORS.length * 2, em); signs.mesh.castShadow = signs.mesh.receiveShadow = false; let k = 0;
    for (const d of DOORS) {
      const p = spotOn(c, d.u), turn = -Math.atan2(p.dy, p.dx) + Math.PI / 2;
      for (const s of [0, Math.PI]) signs.set(k++, p.x + Math.sin(turn + s) * 0.09, 3.38, p.y + Math.cos(turn + s) * 0.09, turn + s);
      this.all.push({ x: p.x, z: p.y, turn, q: p.w + 0.12, a: 0, v: 0, bell: 0, lamp: lamps.add({ x: p.x, y: 3.1, z: p.y, color: "#ff3a2a", size: 0.01, pool: 0.01, power: 0 }) });
    }
    signs.show(k); this.obj.add(signs.mesh);
  }
  /** `warn` = the door you are heading for while somebody comes from the other side, or -1. */
  update(dt: number, time: number, people: Iterable<{ x: number; y: number; vx: number; vy: number; alive: boolean }>, warn: number): void {
    const near = this.near; near.length = 0; for (const p of people) if (p.alive) near.push(p);
    this.all.forEach((d, i) => {
      const nx = Math.sin(d.turn), nz = Math.cos(d.turn); let push = 0, best = 3.4;
      for (const p of near) { const l = Math.hypot(p.x - d.x, p.y - d.z), v = p.vx * nx + p.vy * nz; if (l < best && Math.abs(v) > 0.6) { best = l; push = Math.sign(v); } }
      const k = push ? 130 : 26; d.v += ((push * 1.62 - d.a) * k - d.v * (push ? 17 : 2.6)) * dt; d.a = Math.max(-1.75, Math.min(1.75, d.a + d.v * dt)); if (Math.abs(d.a) > 1.74) d.v *= -0.3;
      for (const s of [0, 1]) {
        const x = (s ? d.q : -d.q) * Math.cos(d.turn), z = (s ? -d.q : d.q) * Math.sin(d.turn), t = d.turn + (s ? Math.PI + d.a : -d.a); this.leaf.set(i * 2 + s, d.x + x, 0, d.z + z, t, d.q * 0.985, 1, 1); this.pane.set(i * 2 + s, d.x + x, 0, d.z + z, t, d.q * 0.985, 1, 1);
        const on = warn === i && Math.sin(time * 18 + s * Math.PI) > 0; this.bulbs.set(i * 2 + s, d.x + x * 0.86, 3.36, d.z + z * 0.86); this.bulbs.tint(i * 2 + s, on ? "#ff9a86" : "#7a2420");
      }
      const f = warn === i ? 0.55 + 0.45 * Math.sin(time * 18) : 0; if (f > 0 || d.bell > 0) this.lamps.set(d.lamp, { x: d.x, y: 3.3, z: d.z, color: "#ff3424", size: 0.01 + 1.8 * f, pool: 0.01 + 4.5 * f, power: 1.4 * f });
      if (warn === i && (d.bell -= dt) <= 0) { d.bell = 0.34; noise("bell", 0.3, 1.35); } else if (warn !== i) d.bell = 0;
    });
    this.leaf.show(this.all.length * 2); this.pane.show(this.all.length * 2); this.bulbs.show(this.all.length * 2);
  }
  private near: { x: number; y: number; vx: number; vy: number; alive: boolean }[] = [];
}

/** The two lines that wheels draw through foam. They dry up. */
export class Tracks {
  readonly herd = new Herd(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 150, new THREE.MeshBasicMaterial({ color: "#f3f8ff", transparent: true, opacity: 0.62, depthWrite: false }));
  private all: { x: number; z: number; a: number; l: number; t: number }[] = []; private next = 0;
  constructor() { this.herd.mesh.castShadow = this.herd.mesh.receiveShadow = false; for (let i = 0; i < 150; i++) this.all.push({ x: 0, z: 0, a: 0, l: 0, t: 0 }); }
  draw(x0: number, z0: number, x: number, z: number): void { const l = Math.hypot(x - x0, z - z0); if (l > 2) return; const a = -Math.atan2(z - z0, x - x0); for (const s of [-0.24, 0.24]) { const o = this.all[this.next]; this.next = (this.next + 1) % this.all.length; o.x = (x + x0) / 2 + Math.sin(a) * s; o.z = (z + z0) / 2 + Math.cos(a) * s; o.a = a; o.l = l * 1.1; o.t = 1; } }
  update(dt: number): void { let n = 0; for (const o of this.all) if (o.t > 0) { o.t -= dt * 0.28; this.herd.set(n++, o.x, 0.045, o.z, o.a, o.l, 1, 0.11 * Math.max(0, Math.min(1, o.t * 1.6))); } this.herd.show(n); }
}

/** How full your extinguisher is, as a ring on the floor around your chair. */
export class Gauge {
  readonly obj = new THREE.Group(); private bar: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private was = 1; private lost = 1;
  private rest: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  constructor() {
    const ring = (a: number, b: number) => new THREE.RingGeometry(a, b, 60, 1, Math.PI / 2, -Math.PI * 2).rotateX(-Math.PI / 2), m = (color: string, opacity: number, order: number) => { const o = new THREE.Mesh(ring(order === 1 ? 0.88 : 0.91, order === 1 ? 1.11 : 1.08), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); o.renderOrder = order; o.position.y = 0.05; this.obj.add(o); return o; };
    m("#161a30", 0.55, 1); this.rest = m("#ff6a4a", 0.9, 2); this.bar = m("#ffffff", 1, 3);
    this.obj.userData.free = () => { for (const o of this.obj.children as THREE.Mesh[]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } };
  }
  set(fill: number, turbo: boolean, time: number, dt: number): void {
    const f = Math.max(0, Math.min(1, fill)); this.lost = Math.max(f, this.lost - dt * 0.8); if (f > this.was + 0.3) this.obj.scale.setScalar(1.25); this.was = f; this.obj.scale.lerp(ONE, Math.min(1, dt * 9));
    this.bar.geometry.setDrawRange(0, Math.round(f * 60) * 6); this.rest.geometry.setDrawRange(0, Math.round((fill <= 0 ? 1 : this.lost) * 60) * 6); this.rest.material.opacity = fill <= 0 ? 0.35 + 0.45 * Math.abs(Math.sin(time * 9)) : 0.9;
    this.bar.material.color.set(turbo ? "#ffc53a" : f < 0.25 ? "#ff8a5a" : "#eafcff");
  }
}
const ONE = new THREE.Vector3(1, 1, 1);

/** Big words in the air that jump up, stay for a moment and are gone. */
export class Pops {
  readonly obj = new THREE.Group(); private all: { o: THREE.Sprite; t: number; long: number; size: number; y: number }[] = [];
  constructor(n = 5) { for (let i = 0; i < n; i++) { const o = sprite(); o.visible = false; o.renderOrder = 8; this.obj.add(o); this.all.push({ o, t: 9, long: 1, size: 1, y: 0 }); } }
  show(text: string, color: string, x: number, y: number, z: number, size = 2, long = 1.2): THREE.Sprite { const p = this.all.reduce((a, b) => (b.t - b.long > a.t - a.long ? b : a)); Object.assign(p, { t: 0, long, size, y }); p.o.material = sign(text, color); p.o.position.set(x, y, z); p.o.visible = true; return p.o; }
  update(dt: number): void { for (const p of this.all) { if (!p.o.visible) continue; p.t += dt; if (p.t > p.long) { p.o.visible = false; continue; } const a = Math.min(1, p.t / 0.14), z = Math.min(1, (p.long - p.t) / 0.16); p.o.scale.setScalar(p.size * (a < 1 ? 0.3 + a * 1.05 : 1 + 0.35 * Math.exp(-(p.t - 0.14) * 12)) * z); p.o.position.y = p.y + p.t * 0.25; } }
}

/** An arrow head that lies flat, pointing to +x. */
export function chevron(): THREE.BufferGeometry { const s = new THREE.Shape(); s.moveTo(0.5, 0); s.lineTo(-0.1, 0.62); s.lineTo(-0.5, 0.62); s.lineTo(0.1, 0); s.lineTo(-0.5, -0.62); s.lineTo(-0.1, -0.62); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); }

/** A little flag on every chair, so that you see from far which way somebody goes. */
export class Flags {
  readonly herd: Herd; private n = 0;
  constructor() { const g = new THREE.BufferGeometry().setFromPoints([[0, 0.19, 0], [0, -0.19, 0], [-0.62, 0, 0], [0, 0.19, 0], [-0.62, 0, 0], [0, -0.19, 0]].map((v) => new THREE.Vector3(...v))); g.computeVertexNormals(); this.herd = new Herd(new Craft().pole("#ffffff", 0, 0, 0, 0.022, 1.5, 0.022, undefined, 6).add(g, "#ffffff", 0, 0.55, 0).done(0), 16, solid({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })); g.dispose(); }
  fly(x: number, y: number, z: number, turn: number, color: string, lean: number): void { if (this.n > 15) return; const c = Math.cos(turn), s = Math.sin(turn); this.herd.set(this.n, x - 0.5 * c - 0.28 * s, y + 1.35, z + 0.5 * s - 0.28 * c, turn, 1, 1, 1, 0, lean); this.herd.tint(this.n++, color); }
  show(): void { this.herd.show(this.n); this.n = 0; }
}
