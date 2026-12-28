import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import type { Lamps } from "../../../../core/client/light.ts";
import { cutAt, DOORS, nearest, spotOn, type Course } from "../../rules/course.ts";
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
  private all: { x: number; z: number; turn: number; q: number; a: number; v: number; open: number; bell: number; lamp: number; /** Per leaf, to the back and to the front: how far it turns until it lies along the wall. The track bends, so that is not a quarter turn. */ most: [number, number][] }[] = [];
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
      const q = p.w + 0.12, X = Math.cos(turn), Z = Math.sin(turn), most = [-1, 1].map((s) => [-1, 1].map((g) => {
        const hx = p.x + X * q * s, hz = p.y - Z * q * s; let wide = 1.3;
        for (const w of [-1, 1]) for (const o of [-1, 1]) for (const l of [0.5, 0.75, 1]) { const e = spotOn(c, d.u + (w * q * l) / c.long), k = o * (e.w + 0.12), ex = e.x - e.dy * k - hx, ez = e.y + e.dx * k - hz, deep = (ex * Z + ez * X) * g, across = -(ex * X - ez * Z) * s; if (deep > 0.3 && Math.hypot(ex, ez) < q * 1.4) wide = Math.max(wide, Math.atan2(deep, across)); }
        return Math.min(2.3, wide + 0.04);
      }) as [number, number]);
      this.all.push({ most, x: p.x, z: p.y, turn, q, a: 0, v: 0, open: 0, bell: 0, lamp: lamps.add({ x: p.x, y: 3.1, z: p.y, color: "#ff3a2a", size: 0.01, pool: 0.01, power: 0 }) });
    }
    signs.show(k); this.obj.add(signs.mesh);
  }
  /** `warn` = the door you are heading for while somebody comes from the other side, or -1. */
  update(dt: number, time: number, people: Iterable<{ x: number; y: number; vx: number; vy: number; alive: boolean }>, warn: number): void {
    const near = this.near; near.length = 0; for (const p of people) if (p.alive) near.push(p);
    this.all.forEach((d, i) => {
      // They fly open well before the first one is there, away from them, and stay flat against the wall until the last one is out of reach. So a door never goes through anybody.
      const nx = Math.sin(d.turn), nz = Math.cos(d.turn); let best = 9, side = 0;
      for (const p of near) { const x = p.x - d.x, z = p.y - d.z, deep = x * nx + z * nz, across = Math.abs(x * nz - z * nx), v = p.vx * nx + p.vy * nz, come = v * deep < -0.2, far = Math.abs(deep) - (come ? Math.min(1.6, Math.abs(v) * 0.13) : 0); if (across < d.q + 1 && far < best) { best = far; side = -Math.sign(deep) || 1; } }
      if (best < d.q + 0.75) { if (!d.open) { d.open = Math.abs(d.a) > 0.9 ? Math.sign(d.a) : side; if (Math.abs(d.a) < 0.3) noise("whoosh", 0.12, 1.5); } } else d.open = 0;
      if (d.open) { d.v += ((d.open * 1.6 - d.a) * 420 - d.v * 34) * dt; d.a += d.v * dt; if (Math.abs(d.a) > 1.68) { d.a = Math.sign(d.a) * 1.68; d.v *= -0.25; } }
      else { d.v += (-d.a * 17 - d.v * 2.1) * dt; d.v = Math.max(-3.6, Math.min(3.6, d.v)); d.a += d.v * dt; }
      for (const s of [0, 1]) {
        const x = (s ? d.q : -d.q) * Math.cos(d.turn), z = (s ? -d.q : d.q) * Math.sin(d.turn), t = this.turned(d, s); this.leaf.set(i * 2 + s, d.x + x, 0, d.z + z, t, d.q * 0.985, 1, 1); this.pane.set(i * 2 + s, d.x + x, 0, d.z + z, t, d.q * 0.985, 1, 1);
        const on = warn === i && Math.sin(time * 18 + s * Math.PI) > 0; this.bulbs.set(i * 2 + s, d.x + x * 0.86, 3.36, d.z + z * 0.86); this.bulbs.tint(i * 2 + s, on ? "#ff9a86" : "#7a2420");
      }
      const f = warn === i ? 0.55 + 0.45 * Math.sin(time * 18) : 0; if (f > 0 || d.bell > 0) this.lamps.set(d.lamp, { x: d.x, y: 3.3, z: d.z, color: "#ff3424", size: 0.01 + 1.8 * f, pool: 0.01 + 4.5 * f, power: 1.4 * f });
      if (warn === i && (d.bell -= dt) <= 0) { d.bell = 0.34; noise("bell", 0.3, 1.35); } else if (warn !== i) d.bell = 0;
    });
    this.leaf.show(this.all.length * 2); this.pane.show(this.all.length * 2); this.bulbs.show(this.all.length * 2);
  }
  private turned(d: { turn: number; a: number; most: [number, number][] }, s: number): number { const a = (d.a / 1.6) * d.most[s][d.a > 0 ? 1 : 0]; return d.turn + (s ? Math.PI + a : -a); }
  /** Where the leaves of door `i` are now, as lines on the floor. Only to check that they miss everybody. */
  lines(i: number): [number, number, number, number][] { const d = this.all[i]; return [0, 1].map((s) => { const x = d.x + (s ? d.q : -d.q) * Math.cos(d.turn), z = d.z + (s ? -d.q : d.q) * Math.sin(d.turn), t = this.turned(d, s); return [x, z, x + Math.cos(t) * d.q * 0.985, z - Math.sin(t) * d.q * 0.985]; }); }
  private near: { x: number; y: number; vx: number; vy: number; alive: boolean }[] = [];
}

/** The short cut through the meeting room: a tunnel of glass, with doors that slide open for a few seconds, and arrows on the floor that say when. */
export class Passage {
  readonly obj = new THREE.Group();
  private leaf: Herd; private pane: Herd; private ways: Herd; private bulbs: Herd; private ends: { x: number; z: number; turn: number; m: number; way: number; lamp: number }[] = []; private a = 0; private was = false;
  constructor(private c: Course, private lamps: Lamps, floor: THREE.Material) {
    const q = c.cut, hall = new Craft(0.8), glass = new Craft(), N = 40, H = 1.5;
    // The floor, a bit lower than the track, so that they melt together where they meet.
    const at: number[] = [], up: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= N; i++) { for (let k = 0; k <= 2; k++) { const p = cutAt(c, (i / N) * q.long, (k - 1) * (q.w + 0.06)); at.push(p.x, 0.019, p.y); up.push(0, 1, 0); uv.push((i / N) * q.long * 0.45, k * 0.65); } if (i < N) for (let k = 0; k < 2; k++) { const a = i * 3 + k; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const run = new THREE.Mesh(g, floor); run.receiveShadow = true; run.userData.free = () => g.dispose(); this.obj.add(run);
    for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
      const a = cutAt(c, (i / N) * q.long, s * (q.w + 0.1)), b = cutAt(c, ((i + 1) / N) * q.long, s * (q.w + 0.1)), x = (a.x + b.x) / 2, z = (a.y + b.y) / 2, n = nearest(c, x, z); if (Math.abs(n.off) < n.w + 0.02) continue;
      const l = Math.hypot(b.x - a.x, b.y - a.y), m = ((i + 0.5) / N) * q.long, deep = m > q.a - 0.2 && m < q.b + 0.2; for (const f of [hall, glass]) f.from(x, 0, z, -Math.atan2(b.y - a.y, b.x - a.x));
      hall.box("#7a5ac0", 0, 0.24, 0, l + 0.02, 0.44, 0.09, undefined, 0.015).box("#e9eef8", 0, 0.49, 0, l + 0.02, 0.07, 0.14, undefined, 0.015); if (!deep) continue;
      hall.box("#e9eef8", 0, H, 0, l + 0.02, 0.06, 0.1, undefined, 0.01); if (i % 4 === 0) hall.box("#e9eef8", 0, H / 2, 0, 0.09, H, 0.12, undefined, 0.01); glass.box("#bfe4ff", 0, H / 2 + 0.2, 0, l, H - 0.5, 0.03, undefined, 0.004);
    }
    const door = new Craft().box("#e8efff", 0.5, 0.07, 0, 1, 0.1, 0.07, undefined, 0.015).box("#ffd23e", 0.5, 0.62, 0, 1, 0.24, 0.07, undefined, 0.015).box("#e8efff", 0.5, 2.18, 0, 1, 0.1, 0.07, undefined, 0.015).box("#e8efff", 0.04, 1.12, 0, 0.08, 2.2, 0.07, undefined, 0.015).box("#e8efff", 0.96, 1.12, 0, 0.08, 2.2, 0.07, undefined, 0.015);
    this.leaf = new Herd(door.done(0.2), 4, solid({ vertexColors: true, roughness: 0.5 })); this.pane = new Herd(new THREE.PlaneGeometry(0.9, 1.4).translate(0.5, 1.42, 0), 4, new THREE.MeshStandardMaterial({ color: "#c8a8ff", transparent: true, opacity: 0.34, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false })); this.pane.mesh.castShadow = false;
    this.ways = new Herd(chevron(), 10, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false })); this.ways.mesh.castShadow = this.ways.mesh.receiveShadow = false; this.ways.mesh.renderOrder = 2;
    this.bulbs = new Herd(new THREE.SphereGeometry(0.17, 14, 10), 4, new THREE.MeshBasicMaterial()); this.bulbs.mesh.castShadow = false;
    for (const [m, way] of [[q.a, 1], [q.b, -1]] as const) {
      const p = cutAt(c, m), turn = -Math.atan2(p.dy, p.dx) + Math.PI / 2, w = q.w + 0.12; hall.from(p.x, 0, p.y, turn);
      for (const s of [-1, 1]) hall.box("#7a5ac0", s * w, 1.25, 0, 0.24, 2.5, 0.4, undefined, 0.03).box("#ffd23e", s * w, 0.4, 0, 0.28, 0.8, 0.44, undefined, 0.02);
      hall.box("#7a5ac0", 0, 2.55, 0, w * 2 + 0.3, 0.3, 0.44, undefined, 0.03); hall.from(p.x, 0, p.y, 0).pole("#7a5ac0", 0, 2.75, 0, 0.09, 0.3).box("#ffd23e", 0, 3.2, 0, 2.5, 0.78, 0.12, [-0.2, 0, 0], 0.05);
      this.ends.push({ x: p.x, z: p.y, turn, m, way, lamp: lamps.add({ x: p.x, y: 2.9, z: p.y, color: "#ff3a2a", size: 0.01, pool: 0.01, power: 0 }) });
    }
    const word = drawn(256, (d, n) => { d.save(); d.scale(1, 4); const h = n / 4; d.fillStyle = "#3a2470"; d.fillRect(0, 0, n, h); d.fillStyle = "#ffe27a"; d.textAlign = "center"; d.textBaseline = "middle"; d.font = "900 40px 'Lilita One', 'Arial Black', sans-serif"; d.fillText("SHORT CUT", n / 2, h / 2 + 2, n - 24); d.restore(); }), sg = new THREE.PlaneGeometry(2.16, 0.5), signs = new Herd(sg, 4, new THREE.MeshBasicMaterial({ map: word, color: new THREE.Color().setScalar(1.3) })); signs.mesh.castShadow = signs.mesh.receiveShadow = false; this.obj.userData.free = () => word.dispose();
    let k = 0; for (const e of this.ends) signs.set(k++, e.x, 3.2 + 0.02, e.z + 0.075, 0, 1.05, 1.25, 1, -0.2); signs.show(k);
    const pane = glass.mesh(0, new THREE.MeshStandardMaterial({ color: "#b8dcff", transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false })); pane.castShadow = pane.receiveShadow = false;
    this.obj.add(hall.mesh(0.3), pane, this.leaf.mesh, this.pane.mesh, this.ways.mesh, this.bulbs.mesh, signs.mesh);
  }
  /** `open` = are the doors open, `soon` = 0..1: how close the next change is. `near` = how loud. */
  update(dt: number, t: number, open: boolean, soon: number, near: number, inside: (x: number, z: number) => boolean): void {
    const q = this.c.cut; if (open !== this.was) { this.was = open; noise("whoosh", near * 0.5, open ? 1.4 : 0.9); noise("bell", near * (open ? 0.4 : 0.2), open ? 1.6 : 0.8); }
    this.ends.forEach((e, i) => {
      // Whoever is still in there can always get out.
      const want = open || inside(e.x, e.z) ? 1 : 0; if (i === 0) this.a += (Math.max(want, open || inside(this.ends[1].x, this.ends[1].z) ? 1 : 0) - this.a) * (1 - Math.exp(-14 * dt));
      const s0 = Math.sin(e.turn), c0 = Math.cos(e.turn), slide = this.a * (q.w - 0.12);
      for (const s of [0, 1]) { const d = (s ? 1 : -1) * (q.w + slide), k = i * 2 + s, x = e.x + c0 * d, z = e.z - s0 * d; this.leaf.set(k, x, 0, z, e.turn + (s ? Math.PI : 0), q.w, 1, 1); this.pane.set(k, x, 0, z, e.turn + (s ? Math.PI : 0), q.w, 1, 1); this.bulbs.set(k, e.x + c0 * (s ? 1.5 : -1.5), 2.85, e.z - s0 * (s ? 1.5 : -1.5)); this.bulbs.tint(k, open ? (soon > 0 && Math.sin(t * 16) > 0 ? "#fff0a0" : "#6affa0") : soon > 0 && Math.sin(t * 16) > 0 ? "#ffe27a" : "#ff4a3a"); }
      this.lamps.set(e.lamp, { x: e.x, y: 3, z: e.z, color: open ? "#4aff8a" : "#ff4434", size: 1.7, pool: 3.6, power: 0.55 });
      for (let k = 0; k < 4; k++) { const m = e.m - e.way * (1 + (3 - k) * 1.35), p = cutAt(this.c, m), z = open ? 0.8 + 0.4 * Math.max(0, Math.sin(t * 9 - k * 1.1)) : 0.7; this.ways.set(i * 4 + k, p.x, 0.062, p.y, -Math.atan2(p.dy * e.way, p.dx * e.way), z, 1, z * 1.25); this.ways.tint(i * 4 + k, open ? "#5affa0" : "#c8503e"); }
    });
    this.leaf.show(4); this.pane.show(4); this.bulbs.show(4); this.ways.show(8);
  }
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
