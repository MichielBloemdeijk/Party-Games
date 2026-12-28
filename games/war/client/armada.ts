import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Swarm, cruiser, escort, rocket, station } from "./hulls.ts";
import { R } from "./worlds.ts";

/** Ships that go from one place to another by themselves: they turn, light their engines, jump with a flash, and come out above the other planet. */
export interface Trip { id: string; side: number; /** A planet, or a home below zero. */ at: number; kind: "fleet" | "person"; /** Where it comes from when it is new. */ from?: number }
interface Craft extends Trip { p: THREE.Vector3; way: THREE.Vector3; start: THREE.Vector3; mid: THREE.Vector3; t: number; dur: number; slot: number; of: number; angle: number; bank: number; speed: number; leave: boolean; flash: number }
export interface Bolt { p: THREE.Vector3; v: THREE.Vector3; to: THREE.Vector3; life: number; c: THREE.Color }
const UP = new THREE.Vector3(0, 1, 0), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smooth = (t: number) => t * t * (3 - 2 * t);
/** Slow at first, then nearly all of the way at once, and then slow again. */
const jump = (t: number) => (t < 0.32 ? 0.07 * (t / 0.32) ** 2 : t < 0.66 ? 0.07 + 0.83 * smooth((t - 0.32) / 0.34) : 0.9 + 0.1 * (1 - (1 - (t - 0.66) / 0.34) ** 2));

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
  end(): void { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}
const FIRE = new THREE.Color("#4fb4ff");

export class Armada {
  readonly obj = new THREE.Group();
  readonly crafts = new Map<string, Craft>();
  readonly flames = new Flames(software ? 60 : 460);
  readonly bolts: Bolt[] = [];
  private big: Swarm; private little: Swarm; readonly small: Swarm; private stations: Swarm;
  private shots: THREE.InstancedMesh;
  private bubbles: THREE.InstancedMesh; private hits: { p: THREE.Vector3; r: number; t: number; c: THREE.Color }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Vector3(); private s = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private x = new THREE.Vector3(); private y = new THREE.Vector3();
  /** Where a planet is, and how big. */
  constructor(private place: (i: number, out: THREE.Vector3) => THREE.Vector3, private hooks: { flash: (p: THREE.Vector3, c: THREE.Color, big: number) => void }) {
    this.big = new Swarm(cruiser(), 90, this.obj); this.little = new Swarm(escort(), 260, this.obj); this.small = new Swarm(rocket(), 60, this.obj); this.stations = new Swarm(station(), 40, this.obj);
    this.shots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 160);
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec3 n, v, c; void main() { c = instanceColor; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(instanceMatrix) * normal); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying vec3 n, v, c; void main() { float e = 1. - max(0., dot(normalize(n), v)); gl_FragColor = vec4(c * (pow(max(e, 0.), 2.2) * 1.5 + .05), 1.); }" }), 30);
    for (const m of [this.shots, this.bubbles]) { m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; m.renderOrder = 3; this.obj.add(m); }
    this.obj.add(this.flames.mesh);
  }
  clear(): void { this.crafts.clear(); this.bolts.length = 0; this.hits.length = 0; }
  /** Who is where now. Whoever is somewhere else already flies there. */
  set(all: Trip[], instant = false): void {
    const keep = new Set<string>(), at = new Map<string, Craft[]>();
    for (const o of all) {
      keep.add(o.id);
      let c = this.crafts.get(o.id);
      if (!c) {
        c = { ...o, p: new THREE.Vector3(), way: new THREE.Vector3(0, 0, 1), start: new THREE.Vector3(), mid: new THREE.Vector3(), t: 1, dur: 1, slot: 0, of: 1, angle: -1, bank: 0, speed: 0, leave: false, flash: 0 };
        this.crafts.set(o.id, c);
        if (o.from !== undefined && !instant) { this.place(o.from, c.p); c.p.y += R * 0.8; this.send(c, o.at); } else if (o.from !== undefined || instant) c.t = 1;
      } else if (c.at !== o.at) { if (instant) { c.at = o.at; c.t = 1; } else this.send(c, o.at); }
      c.side = o.side; c.leave = false;
    }
    for (const c of this.crafts.values()) {
      // People go home before they are gone. A fleet that is lost is gone at once.
      if (!keep.has(c.id)) { if (c.kind === "fleet" || instant) { this.crafts.delete(c.id); if (!instant) this.hooks.flash(c.p, FIRE, 2.4); continue; } if (!c.leave) { c.leave = true; this.send(c, -1 - c.side); } }
      const k = `${c.at}/${c.kind}`; (at.get(k) ?? at.set(k, []).get(k)!).push(c);
    }
    for (const list of at.values()) list.forEach((c, i) => { c.slot = i; c.of = list.length; if (c.angle < 0) c.angle = (i / list.length) * Math.PI * 2 + (c.at + 60) * 1.3; });
  }
  private send(c: Craft, to: number): void { c.at = to; c.start.copy(c.p); c.mid.copy(c.p).addScaledVector(c.way, R * 1.6); c.t = 0; c.flash = 0; c.dur = 2.5 + 0.13 * (c.slot % 5); }
  /** Two sides above the same planet shoot at each other. */
  shoot(from: THREE.Vector3, to: THREE.Vector3, c: THREE.Color): void { if (this.bolts.length >= 160) return; const v = to.clone().sub(from), l = v.length() || 1; this.bolts.push({ p: from.clone(), v: v.multiplyScalar(20 / l), to: to.clone(), life: l / 20, c }); }
  hit(p: THREE.Vector3, r: number, c: THREE.Color): void { if (this.hits.length < 30) this.hits.push({ p: p.clone(), r, t: 0, c }); }
  update(dt: number, T: number, colors: THREE.Color[], far: number, grow: number, near: { i: number; owner: number }[], hostile: (a: number, b: number) => boolean): void {
    const { m, q, s, a, b } = this, fights = new Map<number, Craft[]>();
    for (const w of [this.big, this.little, this.small, this.stations]) w.begin();
    this.flames.begin();
    for (const c of this.crafts.values()) {
      const boat = c.kind === "person", want = (c.slot / c.of) * Math.PI * 2 + (c.at + 60) * 1.3, r = R * grow * (c.at < 0 ? 1.75 : boat ? 1.42 : 1.86) + (boat ? 0 : far * 1.5);
      let turn = (want - c.angle) % (Math.PI * 2); if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2;
      c.angle += turn * Math.min(1, dt * 1.2);
      const g = c.angle + T * (boat ? 0.42 : 0.16), old = this.x.copy(c.p);
      this.place(c.at, a); b.set(a.x + Math.cos(g) * r, a.y + (boat ? 0.55 : 0.2) + Math.sin(g * 2) * 0.35, a.z - Math.sin(g) * r);
      if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / c.dur); const k = jump(c.t), i = 1 - k; c.mid.addScaledVector(this.y.subVectors(b, c.start).normalize(), dt * R * 0.5);
        // First a curve to look the right way, and then straight on.
        c.p.set(i * i * c.start.x + 2 * i * k * c.mid.x + k * k * b.x, i * i * c.start.y + 2 * i * k * (c.mid.y + 3) + k * k * b.y, i * i * c.start.z + 2 * i * k * c.mid.z + k * k * b.z);
        if (c.flash === 0 && c.t > 0.33) { c.flash = 1; this.hooks.flash(c.p, colors[c.side] ?? FIRE, boat ? 1.2 : 2.2); }
        if (c.flash === 1 && c.t > 0.64) { c.flash = 2; this.hooks.flash(c.p, colors[c.side] ?? FIRE, boat ? 1 : 1.8); }
        if (c.t >= 1 && c.leave) { this.crafts.delete(c.id); continue; }
      } else c.p.copy(b);
      const v = this.y.subVectors(c.p, old), fast = v.length() / Math.max(dt, 0.001); if (fast > 400) { c.way.set(-Math.sin(g), 0, -Math.cos(g)); c.speed = 0; } else if (fast > 0.02) {
        v.normalize(); const side = c.way.x * v.z - c.way.z * v.x; c.way.lerp(v, 1 - Math.exp(-dt * 7)).normalize(); c.bank += (clamp(side * 14, -0.75, 0.75) - c.bank) * Math.min(1, dt * 3); c.speed += (fast - c.speed) * Math.min(1, dt * 6);
      }
      const size = boat ? 0.95 + far * 2.3 : 1.15 + far * 1.7, mine = colors[c.side] ?? FIRE, stretch = c.t < 1 && c.t > 0.32 && c.t < 0.66 ? 1 + Math.min(1.6, c.speed / 60) : 1;
      this.pose(c.p, c.way, c.bank, size, stretch);
      const burn = 0.35 + Math.min(3.2, c.speed * 0.03);
      if (boat) { this.small.put(m, mine); this.flames.put(m, 0, 0, -0.5, 0.1, burn, FIRE); this.flames.put(m, 0.32, -0.08, -0.48, 0.05, burn * 0.7, FIRE); this.flames.put(m, -0.32, -0.08, -0.48, 0.05, burn * 0.7, FIRE); continue; }
      this.big.put(m, mine);
      this.flames.put(m, 0, 0.02, -0.97, 0.085, burn, FIRE); this.flames.put(m, -0.17, 0.01, -0.97, 0.065, burn * 0.8, FIRE); this.flames.put(m, 0.17, 0.01, -0.97, 0.065, burn * 0.8, FIRE);
      if (c.t >= 1) (fights.get(c.at) ?? fights.set(c.at, []).get(c.at)!).push(c);
      const right = this.x.crossVectors(UP, c.way).normalize(), n = software ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const w = (i % 2 ? 1 : -1) * (0.85 + 0.55 * (i >> 1)), back = 0.55 + 0.6 * (i >> 1) + 0.1 * Math.sin(T * 0.9 + i * 2 + c.slot);
        a.copy(c.p).addScaledVector(right, w * size).addScaledVector(c.way, -back * size); a.y += (0.14 * Math.sin(T * 1.3 + i * 1.9 + c.side) - 0.1 - w * c.bank * 0.5) * size;
        this.pose(a, c.way, c.bank * 1.3, size * 0.46, stretch); this.little.put(m, mine);
        this.flames.put(m, 0.17, -0.01, -0.52, 0.05, burn, FIRE); this.flames.put(m, -0.17, -0.01, -0.52, 0.05, burn, FIRE);
      }
    }
    // Stations and small traffic, only around planets that are close.
    for (const o of near) {
      const c = colors[o.owner]; if (!c) continue;
      this.place(o.i, a);
      for (let i = 0; i < 2; i++) { const g = T * 0.05 + o.i * 2 + i * Math.PI * 0.9, r = R * grow * (1.36 + i * 0.12); b.set(a.x + Math.cos(g) * r, a.y + Math.sin(g + i * 2) * r * 0.32, a.z + Math.sin(g) * r); this.stations.put(m.compose(b, q.setFromAxisAngle(UP, -g * 2), s.setScalar(i ? 0.34 : 0.55)), c); }
      for (let i = 0; i < (software ? 2 : 7); i++) {
        const w = 0.22 + 0.05 * (i % 3), g = T * w * (i % 2 ? 1 : -1) + i * 1.7, tilt = i * 0.9, r = R * grow * (1.13 + 0.035 * (i % 4)), at = (h: number, out: THREE.Vector3) => { const x = Math.cos(h) * r, z = Math.sin(h) * r, k = Math.sin(tilt) * 0.8; return out.set(a.x + x, a.y + z * k, a.z + z * Math.sqrt(1 - k * k)); };
        at(g, b); at(g + (i % 2 ? 0.02 : -0.02), this.y).sub(b).normalize(); this.pose(b, this.y, 0, 0.17, 1); this.little.put(m, c); this.flames.put(m, 0, 0, -0.5, 0.09, 1.1, FIRE);
      }
    }
    for (const [, all] of fights) if (all.length > 1 && all.some((c) => hostile(c.side, all[0].side)) && Math.random() < dt * 9) {
      const one = all[Math.floor(Math.random() * all.length)], others = all.filter((c) => hostile(c.side, one.side)), to = others[Math.floor(Math.random() * others.length)];
      if (to) for (let i = 0; i < 2; i++) this.shoot(a.copy(one.p).addScaledVector(one.way, 0.6 + i * 0.4), b.set(to.p.x + (Math.random() - 0.5) * 1.6, to.p.y + (Math.random() - 0.5) * 0.7, to.p.z + (Math.random() - 0.5) * 1.6), colors[one.side]);
    }
    for (const w of [this.big, this.little, this.small, this.stations]) w.end();
    this.flames.end();
    let n = 0;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const o = this.bolts[i]; o.life -= dt; o.p.addScaledVector(o.v, dt);
      if (o.life <= 0) { this.hit(o.to, 1.1 + far * 1.6, o.c); this.bolts.splice(i, 1); continue; }
      this.shots.setMatrixAt(n, m.compose(o.p, q.setFromUnitVectors(this.e.set(0, 0, 1), this.x.copy(o.v).normalize()), s.set(1 + far * 2.4, 1 + far * 2.4, 1 + far))); this.shots.setColorAt(n++, this.tint.copy(o.c).multiplyScalar(2.4));
    }
    this.shots.count = n; n = 0;
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if ((h.t += dt * 2.6) > 1) { this.hits.splice(i, 1); continue; } this.bubbles.setMatrixAt(n, m.compose(h.p, q.identity(), s.setScalar(h.r * (0.85 + 0.15 * h.t)))); this.bubbles.setColorAt(n++, this.tint.copy(h.c).lerp(FIRE, 0.4).multiplyScalar((1 - h.t) ** 2)); }
    this.bubbles.count = n;
    for (const o of [this.shots, this.bubbles]) { o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; }
  }
  private tint = new THREE.Color();
  /** Puts a ship with its nose along `way` in `this.m`. */
  pose(p: THREE.Vector3, way: THREE.Vector3, bank: number, size: number, stretch = 1, m = this.m): THREE.Matrix4 {
    const z = way, x = this.e.crossVectors(UP, z).normalize(), y = this.s.crossVectors(z, x), c = Math.cos(bank), k = Math.sin(bank);
    m.set(x.x * c + y.x * k, y.x * c - x.x * k, z.x * stretch, 0, x.y * c + y.y * k, y.y * c - x.y * k, z.y * stretch, 0, x.z * c + y.z * k, y.z * c - x.z * k, z.z * stretch, 0, 0, 0, 0, 1);
    return m.scale(this.s.setScalar(size)).setPosition(p);
  }
}
