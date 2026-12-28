import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Swarm, cruiser, escort, rocket, station } from "./hulls.ts";
import { attack, type Fights, type Target } from "./fights.ts";
import { R } from "./worlds.ts";

/** Ships that go from one place to another by themselves: they turn, light their engines, jump with a flash, and come out above the other planet. */
export interface Trip { id: string; side: number; /** A planet, or a home below zero. */ at: number; kind: "fleet" | "person"; /** Where it comes from when it is new. */ from?: number }
interface Craft extends Trip { p: THREE.Vector3; way: THREE.Vector3; start: THREE.Vector3; mid: THREE.Vector3; t: number; dur: number; slot: number; of: number; angle: number; bank: number; speed: number; leave: boolean; flash: number; size: number; /** It still has to come in. */ enter: boolean; /** Where it belongs above its planet, and which way it looks there. */ spot: THREE.Vector3; look: THREE.Vector3; ready: number }
const UP = new THREE.Vector3(0, 1, 0), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smooth = (t: number) => t * t * (3 - 2 * t);
/** Slow at first, then nearly all of the way at once, and then slow again. */
const jump = (t: number) => (t < 0.32 ? 0.07 * (t / 0.32) ** 2 : t < 0.66 ? 0.07 + 0.83 * smooth((t - 0.32) / 0.34) : 0.9 + 0.1 * (1 - (1 - (t - 0.66) / 0.34) ** 2));

/** Each frame repacks active ships and particles from slot zero. Replace any range still waiting for a draw. */
export function uploadActive(attribute: THREE.BufferAttribute | null, count: number): void {
  if (!attribute || !count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/**
 * Numbers for things that are drawn many times in one go, with room for the most there can ever be. three.js remembers how many fit when it draws
 * them first, so a bigger list later on would lose whatever does not fit. The same list also saves making a new one on the graphics card.
 */
export function stock(g: THREE.InstancedBufferGeometry, most: number, names: readonly string[]): (all: readonly (readonly number[])[]) => void {
  const lists = names.map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; });
  g.instanceCount = 0;
  /** For every name one list, with four numbers for each thing. */
  return (all) => { const n = Math.min(most, all[0].length / 4); lists.forEach((a, k) => { a.array.set(all[k].slice(0, n * 4)); uploadActive(a, n); }); g.instanceCount = n; };
}

/** A flame behind every engine, longer when it goes faster. */
const FLAME = () => { const g = new THREE.CylinderGeometry(1, 0.15, 1, 10, 4, true).rotateX(Math.PI / 2).translate(0, 0, -0.5); return g; };
export class Flames {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4(); private k = new THREE.Matrix4(); private n = 0;
  constructor(private most: number) {
    this.mesh = new THREE.InstancedMesh(FLAME(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "varying float z; varying vec3 c, n, v; void main() { z = -position.z; c = instanceColor; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * vec3(normal.xy, 0.)); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying float z; varying vec3 c, n, v; void main() { float e = abs(dot(normalize(n), v)), a = pow(max(0., 1. - z), 1.8) * pow(max(e, 0.), 1.4); gl_FragColor = vec4(mix(c, vec3(1.), pow(max(0., 1. - z), 5.) * .75) * a * 1.7, 1.); }" }), most);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 3;
  }
  begin(): void { this.n = 0; }
  /** `at` is the engine on the ship. */
  put(ship: THREE.Matrix4, x: number, y: number, z: number, wide: number, long: number, c: THREE.Color): void {
    if (this.n >= this.most) return;
    this.mesh.setMatrixAt(this.n, this.m.copy(ship).multiply(this.k.makeScale(wide, wide, long).setPosition(x, y, z))); this.mesh.setColorAt(this.n++, c);
  }
  end(): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    uploadActive(this.mesh.instanceMatrix, this.n); uploadActive(this.mesh.instanceColor, this.n);
  }
}
const FIRE = new THREE.Color("#4fb4ff");

/** Where fleets lie next to their planet or home: away from the black hole. At a home that would be off the map, so there it is beside it. */
export function berthOf(x: number, z: number, home = true): { x: number; z: number } {
  const l = Math.hypot(x, z) || 1, ox = x / l, oz = z / l; if (!home) return { x: ox, z: oz };
  const s = (Math.abs(ox) > Math.abs(oz) * 1.3 ? ox * oz > 0 : ox * oz < 0) ? 1 : -1;
  return { x: oz * s, z: -ox * s };
}

export class Armada {
  readonly obj = new THREE.Group();
  readonly crafts = new Map<string, Craft>();
  readonly flames = new Flames(software ? 60 : 460);
  private big: Swarm; private little: Swarm; readonly small: Swarm; private stations: Swarm;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Vector3(); private s = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private x = new THREE.Vector3(); private y = new THREE.Vector3(); private to = new THREE.Vector3();
  private run = { p: new THREE.Vector3(), way: new THREE.Vector3(), bank: 0, fires: false };
  private groups = new Map<number, { boats: Craft[]; fleets: Craft[]; sides: number[]; fight: boolean }>();
  /** `place` says where a planet is. */
  constructor(private place: (i: number, out: THREE.Vector3) => THREE.Vector3, private fights: Fights, private hooks: { flash: (p: THREE.Vector3, c: THREE.Color, big: number) => void }) {
    this.big = new Swarm(cruiser(), 90, this.obj); this.little = new Swarm(escort(), 260, this.obj); this.small = new Swarm(rocket(), 60, this.obj); this.stations = new Swarm(station(), 40, this.obj);
    this.obj.add(this.flames.mesh);
  }
  clear(): void { this.crafts.clear(); this.groups.clear(); this.fights.clear(); }
  /** Who is where now. Whoever is somewhere else already flies there. */
  set(all: Trip[], instant = false): void {
    const keep = new Set<string>();
    for (const o of all) {
      keep.add(o.id);
      let c = this.crafts.get(o.id);
      if (!c) {
        c = { ...o, p: new THREE.Vector3(), way: new THREE.Vector3(0, 0, 1), start: new THREE.Vector3(), mid: new THREE.Vector3(), t: 1, dur: 1, slot: 0, of: 1, angle: -1, bank: 0, speed: 0, leave: false, flash: 0, size: 1, enter: o.id[0] === "d", spot: new THREE.Vector3(), look: new THREE.Vector3(0, 0, 1), ready: 0 };
        this.crafts.set(o.id, c);
        if (o.from !== undefined && !instant) { this.place(o.from, c.p); c.p.y += R * 0.8; this.send(c, o.at); } else if (o.from !== undefined || instant) c.t = 1;
      } else if (c.at !== o.at) { if (instant) { c.at = o.at; c.t = 1; } else this.send(c, o.at); }
      c.side = o.side; c.leave = false;
    }
    for (const c of this.crafts.values()) {
      // People go home before they are gone. A fleet that is lost blows up at once. When a duel is over and the camera goes on, the winner jumps away.
      if (keep.has(c.id)) continue;
      if (c.kind === "fleet" || instant) { this.crafts.delete(c.id); if (!instant) { const paint = this.paint[c.side] ?? FIRE; if (c.id[0] === "d" && c.at !== this.shown) this.hooks.flash(c.p, paint, 0.35 * c.size); else this.fights.boom(c.p, c.size, paint, c.way); } } else if (!c.leave) { c.leave = true; this.send(c, -1 - c.side); }
    }
    this.groups.clear();
    for (const c of this.crafts.values()) {
      const g = this.groups.get(c.at) ?? this.groups.set(c.at, { boats: [], fleets: [], sides: [], fight: false }).get(c.at)!;
      if (c.kind === "person") g.boats.push(c); else { g.fleets.push(c); if (!g.sides.includes(c.side)) g.sides.push(c.side); }
    }
    for (const g of this.groups.values()) { g.fight = g.sides.length > 1 && (g.fleets[0]?.at === this.shown || g.sides.some((a) => g.sides.some((b) => a !== b && this.hostile(a, b)))); g.fleets.sort((a, b) => a.side - b.side); for (const l of [g.boats, g.fleets]) l.forEach((c, i) => { c.slot = i; c.of = l.length; }); }
  }
  private paint: THREE.Color[] = [];
  private shown = -99; private front: { x: number; z: number } | null = null;
  /** At one planet everything happens on the side of the camera, and everybody there fights. */
  stage(i: number, front: { x: number; z: number } | null): void { this.shown = i; this.front = front; }
  hostile: (a: number, b: number) => boolean = (a, b) => a !== b;
  /**
   * Everything above a planet has a place of its own, so nothing goes through anything else. Fleets lie next to each other on the side
   * away from the black hole and all look that way. People wait on the other side. Two sides that fight are across from each other.
   */
  private berth(c: Craft, grow: number, far: number): void {
    const g = this.groups.get(c.at)!, o = this.place(c.at, this.a), l = Math.hypot(o.x, o.z) || 1, near = c.at < 0 ? 0.1 : 0; let ox = o.x / l, oz = o.z / l, tx = -oz, tz = ox;
    if (c.kind === "person") {
      // In a row, or in two when there are many.
      const row = c.slot >> 2, n = Math.min(4, c.of - row * 4), w = (c.slot % 4 - (n - 1) / 2) * (1.5 * c.size), r = R * grow * (1.75 + near) + row * 1.5 * c.size;
      c.spot.set(o.x - ox * r + tx * w, o.y + 0.5 + row * 0.5, o.z - oz * r + tz * w); c.look.set(ox, 0, oz); return;
    }
    if (c.at < 0) { const s = berthOf(o.x, o.z); ox = s.x; oz = s.z; tx = -oz; tz = ox; }
    const show = this.shown === c.at ? this.front : null; if (show) { ox = show.x; oz = show.z; tx = oz; tz = -ox; }
    if (g.fight) {
      const k = g.sides.indexOf(c.side), m = g.sides.length, mates = g.fleets.filter((f) => f.side === c.side), i = mates.indexOf(c), r = show ? R * 1.35 : R * grow * 2.35 + 1.2 * c.size, half = 3.1 * (1 + far * 0.45), a = (k / m) * Math.PI * 2, sx = Math.cos(a), sz = Math.sin(a) * (m > 2 ? 1 : 0), back = half + (i >> 1) * 2.5 * c.size, wide = (i % 2 ? 1 : -1) * (mates.length > 1 ? 0.9 : 0) * c.size;
      c.spot.set(o.x + ox * r + (tx * sx + ox * sz) * back + ox * wide, o.y + (show ? 2.1 : 0.5) + (i % 2) * 0.7 * c.size, o.z + oz * r + (tz * sx + oz * sz) * back + oz * wide); c.look.set(-(tx * sx + ox * sz), 0, -(tz * sx + oz * sz)).normalize(); return;
    }
    const most = c.at < 0 ? 3 : 4, row = Math.floor(c.slot / most), n = Math.min(most, c.of - row * most), r = R * grow * (1.95 + near) + 1.05 * c.size + row * 2.6 * c.size, a = (c.slot % most - (n - 1) / 2) * ((c.at < 0 ? 1.7 : 2.15) * c.size) / r, sx = ox * Math.cos(a) + tx * Math.sin(a), sz = oz * Math.cos(a) + tz * Math.sin(a);
    c.spot.set(o.x + sx * r, o.y + 0.25, o.z + sz * r); c.look.set(ox, 0, oz);
  }
  private send(c: Craft, to: number): void { c.at = to; c.start.copy(c.p); c.mid.copy(c.p).addScaledVector(c.way, R * 1.6); c.t = 0; c.flash = 0; c.dur = 2.5 + 0.13 * (c.slot % 5); }
  /** `eye` is where the camera is. A ship right in front of it makes itself small, so nobody flies through one. */
  update(dt: number, T: number, colors: THREE.Color[], far: number, grow: number, near: { i: number; owner: number }[], eye: THREE.Vector3): void {
    const { m, q, s, a, b } = this; this.paint = colors;
    for (const w of [this.big, this.little, this.small, this.stations]) w.begin();
    this.flames.begin();
    for (const c of this.crafts.values()) {
      const boat = c.kind === "person", old = this.x.copy(c.p), g = this.groups.get(c.at); if (!g) continue;
      c.size = boat ? 0.85 + far * 1.15 : 0.95 + far * 0.85; this.berth(c, grow, far);
      if (c.enter) { c.enter = false; c.p.copy(c.spot).addScaledVector(c.look, -9); c.way.copy(c.look); this.hooks.flash(c.p, colors[c.side] ?? FIRE, 1.2); }
      // On its place it only moves a little, like a boat on water.
      b.copy(c.spot); b.y += Math.sin(T * 0.7 + c.slot * 1.7 + c.side) * 0.09 * c.size;
      if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / c.dur); const k = jump(c.t), i = 1 - k; c.mid.addScaledVector(this.y.subVectors(b, c.start).normalize(), dt * R * 0.5);
        // First a curve to look the right way, and then straight on, high over everything between here and there.
        c.p.set(i * i * c.start.x + 2 * i * k * c.mid.x + k * k * b.x, i * i * c.start.y + 2 * i * k * (c.mid.y + 8) + k * k * b.y, i * i * c.start.z + 2 * i * k * c.mid.z + k * k * b.z);
        if (c.flash === 0 && c.t > 0.33) { c.flash = 1; this.hooks.flash(c.p, colors[c.side] ?? FIRE, boat ? 1 : 1.5); }
        if (c.flash === 1 && c.t > 0.64) { c.flash = 2; this.hooks.flash(c.p, colors[c.side] ?? FIRE, boat ? 0.8 : 1.3); }
        if (c.t >= 1) { c.ready = 0; if (c.leave) { this.crafts.delete(c.id); continue; } }
      } else if (c.ready < 1 && c.p.distanceToSquared(b) < 90) { c.ready += dt; c.p.lerp(b, 1 - Math.exp(-dt * 4)); } else { c.ready = 1; c.p.lerp(b, c.p.distanceToSquared(b) > 90 ? 1 : 1 - Math.exp(-dt * 5)); }
      const v = this.y.subVectors(c.p, old), fast = v.length() / Math.max(dt, 0.001); let way = v;
      if (fast > 400) { c.way.copy(c.look); c.speed = 0; } else {
        if (c.t >= 1 || fast < 0.4) way = c.look; else v.normalize();
        const side = c.way.x * way.z - c.way.z * way.x; c.way.lerp(way, 1 - Math.exp(-dt * (c.t >= 1 ? 2.2 : 7))); if (c.way.lengthSq() < 0.04) c.way.set(-way.z, 0, way.x); c.way.normalize(); c.bank += (clamp(side * (c.t >= 1 ? 0.9 : 14), -0.75, 0.75) - c.bank) * Math.min(1, dt * 3); c.speed += ((c.t >= 1 ? 0 : fast) - c.speed) * Math.min(1, dt * 6);
      }
      const close = eye.distanceTo(c.p), size = c.size * smooth(clamp((close - 1.6) / 2.2, 0, 1)), mine = colors[c.side] ?? FIRE, stretch = c.t < 1 && c.t > 0.32 && c.t < 0.66 ? 1 + Math.min(1.6, c.speed / 60) : 1;
      if (size < 0.02) continue;
      this.pose(c.p, c.way, c.bank, size, stretch);
      const burn = 0.3 + Math.min(3.2, c.speed * 0.03);
      if (boat) { this.small.put(m, mine); this.flames.put(m, 0, 0, -0.5, 0.1, burn, FIRE); this.flames.put(m, 0.32, -0.08, -0.48, 0.05, burn * 0.7, FIRE); this.flames.put(m, -0.32, -0.08, -0.48, 0.05, burn * 0.7, FIRE); continue; }
      this.big.put(m, mine);
      this.flames.put(m, 0, 0.02, -0.97, 0.085, burn, FIRE); this.flames.put(m, -0.17, 0.01, -0.97, 0.065, burn * 0.8, FIRE); this.flames.put(m, 0.17, 0.01, -0.97, 0.065, burn * 0.8, FIRE);
      const fight = g.fight && c.t >= 1, foe = fight ? this.foe(g.fleets, c, T) : null, right = this.x.crossVectors(UP, c.way).normalize(), n = software ? 2 : fight ? 4 : 2;
      // The big guns, in turns.
      if (foe && foe.t >= 1 && Math.random() < dt * 2.2) for (const k of [0.3, 0.6]) this.fights.shoot(this.to.copy(c.p).addScaledVector(c.way, k * size).setY(c.p.y + 0.15 * size), foe, mine, 1.5);
      for (let i = 0; i < n; i++) {
        if (foe) {
          const r = this.run; attack(i + c.slot * 2, this.to.copy(c.p).addScaledVector(UP, 0.4 * size), foe.p, T, size, r); this.pose(r.p, r.way, r.bank, size * 0.5); this.little.put(m, mine);
          this.flames.put(m, 0.17, -0.01, -0.52, 0.06, 1.5, FIRE); this.flames.put(m, -0.17, -0.01, -0.52, 0.06, 1.5, FIRE);
          if (r.fires && Math.random() < dt * 9) this.fights.shoot(r.p, foe, mine, 0.9);
          continue;
        }
        const w = (i % 2 ? 1 : -1) * 0.72, back = 0.62 + 0.05 * Math.sin(T * 0.9 + i * 2 + c.slot);
        a.copy(c.p).addScaledVector(right, w * size).addScaledVector(c.way, -back * size); a.y += (0.1 * Math.sin(T * 1.3 + i * 1.9 + c.side) - 0.1 - w * c.bank * 0.5) * size;
        this.pose(a, c.way, c.bank * 1.3, size * 0.46, stretch); this.little.put(m, mine);
        this.flames.put(m, 0.17, -0.01, -0.52, 0.05, burn, FIRE); this.flames.put(m, -0.17, -0.01, -0.52, 0.05, burn, FIRE);
      }
    }
    // Stations and small traffic, only around planets that are close.
    for (const o of near) {
      const c = colors[o.owner]; if (!c) continue;
      this.place(o.i, a);
      for (let i = 0; i < 2; i++) { const g = T * 0.05 + o.i * 2 + i * Math.PI * 0.9, r = R * grow * (1.3 + i * 0.09); b.set(a.x + Math.cos(g) * r, a.y + Math.sin(g + i * 2) * r * 0.32, a.z + Math.sin(g) * r); this.stations.put(m.compose(b, q.setFromAxisAngle(UP, -g * 2), s.setScalar(i ? 0.24 : 0.36)), c); }
      for (let i = 0; i < (software ? 2 : 7); i++) {
        const w = 0.22 + 0.05 * (i % 3), g = T * w * (i % 2 ? 1 : -1) + i * 1.7, tilt = i * 0.9, r = R * grow * (1.12 + 0.03 * (i % 4)), at = (h: number, out: THREE.Vector3) => { const x = Math.cos(h) * r, z = Math.sin(h) * r, k = Math.sin(tilt) * 0.8; return out.set(a.x + x, a.y + z * k, a.z + z * Math.sqrt(1 - k * k)); };
        at(g, b); at(g + (i % 2 ? 0.02 : -0.02), this.y).sub(b).normalize(); this.pose(b, this.y, 0, 0.17, 1); this.little.put(m, c); this.flames.put(m, 0, 0, -0.5, 0.09, 1.1, FIRE);
      }
    }
    for (const w of [this.big, this.little, this.small, this.stations]) w.end();
    this.flames.end();
  }
  /** Whom this fleet shoots at. */
  private foe(all: Craft[], c: Craft, T: number): Craft | null { const l = all.filter((f) => f.side !== c.side && (c.at === this.shown || this.hostile(f.side, c.side))); return l[(c.slot + Math.floor(T / 5)) % Math.max(1, l.length)] ?? null; }
  /** Puts a ship with its nose along `way` in `this.m`. */
  pose(p: THREE.Vector3, way: THREE.Vector3, bank: number, size: number, stretch = 1, m = this.m): THREE.Matrix4 {
    const z = way, x = this.e.crossVectors(UP, z).normalize(), y = this.s.crossVectors(z, x), c = Math.cos(bank), k = Math.sin(bank);
    m.set(x.x * c + y.x * k, y.x * c - x.x * k, z.x * stretch, 0, x.y * c + y.y * k, y.y * c - x.y * k, z.y * stretch, 0, x.z * c + y.z * k, y.z * c - x.z * k, z.z * stretch, 0, 0, 0, 0, 1);
    return m.scale(this.s.setScalar(size)).setPosition(p);
  }
}
