import * as THREE from "three";
import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { airLight } from "../../../../core/client/shade.ts";
import { stageOf } from "../../drive.ts";
import type { Item } from "../../items.ts";
import type { Fx, Player, RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import { KERB, along, groundAt, heightAt, nearest, type Path, type Track } from "../../track.ts";
import type { Seen } from "../seen.ts";
import { PLANS, body, modelOf, wheel, type Model, type Plan } from "./bodies.ts";
import { BONE, BONES, Shaper, carMaterial, veilDepth, veilMaterial } from "./build.ts";
import { makeDriver, seatIn } from "./driver.ts";
import { Glow } from "./glow.ts";
import { Jolt, Spring } from "./jolt.ts";
import { NUMBERS, paint } from "./paint.ts";
import { send } from "./spray.ts";

/** The colours of the sparks: none yet, and the three stages. The battery on the screen uses them too. */
export const SPARKS = ["#ffffff", "#4db8ff", "#ff9a2e", "#ff4fd8"] as const;
export const SURGE = "#ff4df0", BOOST = "#7dffb0";

/** A car as it is on the screen now, for the effects and the sound. */
export interface Shown {
  readonly plan: Plan; readonly root: THREE.Object3D;
  /** The bones, by number: see BONE. */ readonly bones: THREE.Bone[];
  /** Metres to the camera. */ far: number;
  /** The wheels slide, 0..1, and the road shakes the car, 0..1. */ slide: number; rough: number;
  /** Lets go of the ground, or lands: metres per second upwards. */ rise: number;
  /** How hard it came down in this frame, in metres per second. 0 nearly always. */ landed: number;
  /** What the last knock still does to it. */ readonly jolt: Jolt;
}
/** Seconds of the donut of a winner. */
const DONUT = 2.1;
interface Car extends Shown {
  mesh: THREE.SkinnedMesh; tilt: THREE.Bone; key: string; near: [number, number]; small: [number, number]; range: [number, number];
  arms: [number, number]; roll: Spring; pitch: Spring; heave: Spring; turn: number; steer: number; spinFrom: number; trick: number; trickWay: number; flap: number; look: number; gaze: number; cheer: number; speed: number; speedUp: number; wasDrift: number; hop: number; more: number; wasTrick: boolean; revs: number; wasBoost: boolean; squash: Spring; pop: number; gone: boolean; charge: number; seed: number; lastZ: number; burst: number; flash: number; arc: number; turns: number; rolls: number; pose: Pose; since: number; donut: number; stand: number; sad: number; veil: number; veiled: [THREE.SkinnedMesh, THREE.SkinnedMesh] | null;
}

/** How much is left of a car that you look through. */
const VEIL = 0.36;
/** Closer to the camera than this, in metres, and there is nothing left of it: a giant tyre in your face says nothing. */
const GONE = 3, THIN = 5.6;
/** Whoever does not want a screen that moves gets a car that shakes less. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.2 : 1;
/** What a driver does after the line: a donut for the winner, a fist for the podium, a shrug in the middle, and a head on the wheel for the last one. */
type Pose = "" | "win" | "good" | "meh" | "last";
/** Seconds until a car that flies is on the road again, when it goes on like this. */
function flight(path: Path, o: Seen, gravity: number): number {
  const p = o.p, v = o.speed; let z = o.z, vz = p.vz;
  for (let t = 0.05; t < 2.4; t += 0.05) { vz -= gravity * 0.05; z += vz * 0.05; const s = p.s + v * t; if (!path.hole[nearest(path, s)] && z <= heightAt(path, s, p.lat)) return t; }
  return 1;
}

/** All cars with their drivers. One draw call for each. */
export class Cars {
  readonly obj = new THREE.Group(); readonly glow: Glow;
  /** So many frames it draws a bubble that nobody sees. */ warm = 4;
  private cars = new Map<string, Car>(); private material = carMaterial(paint());
  /** Below this height a fallen car is under water, or gone in the depth. */ sea = -1e4;
  /** Where that water is. Left out: everywhere. */ over: ((x: number, z: number) => boolean) | undefined;
  private bags: THREE.InstancedMesh; private hats: THREE.InstancedMesh; private time = 0;
  private m = new THREE.Matrix4(); private f = new THREE.Vector3(); private s = new THREE.Vector3(); private p = new THREE.Vector3(); private c = new THREE.Color(); private e = new THREE.Euler();

  constructor(scene: THREE.Scene) {
    this.glow = new Glow(this.obj);
    // Two layers of a balloon: a shine at its edge, and nearly nothing in the middle.
    this.bags = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec3 n, v, c; void main() { vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])))); v = normalize(-m.xyz); c = instanceColor; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, c; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))), s = smoothstep(.955, .985, dot(normalize(n), normalize(vec3(-.52, .62, .5)))); gl_FragColor = vec4(mix(c, vec3(1.), s * .8 + e * .25), .08 + .62 * pow(e, 2.2) + s * .55);\n#include <colorspace_fragment>\n}" }), 14);
    // The cone that you drove into is a party hat for a moment.
    const cone = new THREE.CylinderGeometry(0.035, 0.24, 0.52, software ? 9 : 14, 4).translate(0, 0.26, 0), at = cone.getAttribute("position"), tint = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) { const y = at.getY(i); this.c.set(y > 0.12 && y < 0.3 ? "#ffffff" : "#ff7a1a").toArray(tint, i * 3); } cone.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    this.hats = new THREE.InstancedMesh(cone, solid({ vertexColors: true, roughness: 0.6 }), 12); this.hats.frustumCulled = false; this.hats.count = 0; this.obj.add(this.hats);
    this.bags.setColorAt(0, this.c); this.bags.frustumCulled = false; this.bags.renderOrder = 5; this.bags.count = 0; this.obj.add(this.bags); scene.add(this.obj);
  }

  get(id: string): Shown | undefined { return this.cars.get(id); }

  /** Something happened, and you see it in the cars and in the drivers. Also in whoever is close by. */
  all(): Iterable<[string, Car]> { return this.cars; }
  event(f: Fx, get: (id: string) => Seen | undefined, me: string): void {
    // Every red light everybody gives gas, and now and then they look at whoever is next to them.
    if (f.k === "light") {
      const all = [...this.cars].map(([id, c]) => ({ id, c, o: get(id)! })).filter((q) => q.o);
      for (const q of all) {
        const pick = Math.sin(q.c.seed * 37 + f.n * 5.3) * 0.5 + 0.5; q.c.jolt.launch(0.22 + f.n * 0.05 + pick * 0.12); q.c.revs = 1;
        if (f.n > 4 || pick < 0.4) continue; let near = q, far = 24; for (const r of all) { const d = r === q ? 99 : Math.hypot(r.o.x - q.o.x, r.o.y - q.o.y); if (d < far) { far = d; near = r; } } if (near === q) continue;
        q.c.jolt.look(near.id, 0.85, pick * 0.2); if (pick > 0.66) q.c.jolt.sign(0.8, (near.o.x - q.o.x) * -Math.sin(q.o.aim) + (near.o.y - q.o.y) * Math.cos(q.o.aim) > 0 ? 1 : -1, pick > 0.8);
      }
    }
    if (!("id" in f)) return; const o = get(f.id), c = this.cars.get(f.id); if (!o || !c) return;
    const right = (a: Seen, b: Seen) => { const x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1, cx = Math.cos(a.aim), cy = Math.sin(a.aim); return [(x * -cy + y * cx) / d, (x * cx + y * cy) / d] as const; };
    if (f.k === "drift" && f.n) c.jolt.launch(0.4 + f.n * 0.22);
    else if (f.k === "cell" || f.k === "gold") { c.flash = 1; c.squash.v += f.k === "gold" ? 3.2 : 1.8; }
    else if (f.k === "snap") { c.jolt.launch(1 + f.n * 0.2); c.burst = 1; }
    // Boosted too early: the motor bangs, and whoever sits in front of it sees nothing for a moment.
    else if (f.k === "start" && f.t < 0) { c.jolt.smoke = 1.9; c.jolt.crush.v += 7; c.jolt.pitch.v += 3.5; c.jolt.nod.v += 9; c.jolt.stars = 1.1; c.jolt.jump(2.6); }
    else if (f.k === "land") { c.squash.v -= 2 + f.p * 5; c.jolt.crush.v += f.p * 1.6; c.jolt.nod.v += 3 * f.p; if (f.p > 0.35) c.jolt.jump(1.6 + f.p * 2); }
    else if (f.k === "wall") c.jolt.wall(f.p, Math.sign(o.p.lat) || 1, f.id === me);
    else if (f.k === "bump") { const q = get(f.by), d = this.cars.get(f.by); if (!q || !d) return; const [s, a] = right(o, q), [t, b] = right(q, o); c.jolt.bump(f.p, s, a, f.by, f.id === me); d.jolt.bump(f.p, t, b, f.id, f.by === me); }
    else if (f.k === "shove") { const q = get(f.by), d = this.cars.get(f.by); if (!q || !d) return; const [s] = right(o, q), [t] = right(q, o); c.jolt.bump(1, s, 0, f.by, f.id === me); c.jolt.roll.v -= Math.sign(s) * 3; d.jolt.bump(0.5, t, 0, f.id, f.by === me, true); d.jolt.sign(1.2, t < 0 ? 1 : -1, true); }
    else if (f.k === "hit") {
      const q = get(f.by), way = q && f.by !== f.id ? -Math.sign(right(o, q)[0]) || 1 : c.seed > 5 ? 1 : -1; c.jolt.hit(f.item as Item, way, f.id === me);
      for (const [id, n] of this.cars) if (id !== f.id && Math.hypot(n.root.position.x - o.x, n.root.position.z - o.y) < 24) n.jolt.look(f.id, 1.1, 0.12);
      if (f.by !== f.id) this.cars.get(f.by)?.jolt.sign(1.3, 1, true);
    }
  }

  private make(p: Player, content: Content, key: string): Car {
    const color = colorOf(p), skin = skinOf(content, p), model: Model = modelOf(p.cls), plan = PLANS[model], driver = makeDriver(color, skin, 1.02, plan.seat), looks = { own: color, trim: skin.accent, number: p.color % NUMBERS.length };
    const [near, far] = [false, true].map((small) => {
      const s = new Shaper(small); body(s, model, looks); seatIn(s, driver);
      ([[plan.front, 1], [plan.front, -1], [plan.rear, 1], [plan.rear, -1]] as const).forEach(([w, side], i) => { s.bone = BONE.wheel + i; wheel(s, w, side, model, looks); }); return s;
    });
    const shape = Shaper.join(near, far), bones = Array.from({ length: BONES }, () => new THREE.Bone()), root = new THREE.Group(), mesh = new THREE.SkinnedMesh(shape.geo, this.material), tilt = bones[BONE.body];
    root.add(mesh); mesh.add(tilt); ([plan.front, plan.front, plan.rear, plan.rear]).forEach((w, i) => { const b = bones[BONE.wheel + i]; b.rotation.order = "YXZ"; b.position.set(w.x, w.r, i % 2 ? -w.z : w.z); mesh.add(b); });
    const J = driver.joints, on = (b: number, to: THREE.Object3D, at: readonly number[], from: readonly number[] = [0, 0, 0]) => { bones[b].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]); to.add(bones[b]); };
    on(BONE.torso, tilt, J.torso); on(BONE.head, bones[BONE.torso], J.head, J.torso); on(BONE.armL, bones[BONE.torso], J.armL, J.torso); on(BONE.armR, bones[BONE.torso], J.armR, J.torso);
    on(BONE.flap, tilt, [plan.flap.x, plan.flap.y, 0]); on(BONE.charge, tilt, [plan.lamp.x - 0.012, plan.lamp.y, 0]); on(BONE.stop, tilt, [plan.stop.x - 0.03, plan.stop.y, 0]); on(BONE.rim, tilt, [0, 0, 0]);
    mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    const car: Car = { root, mesh, bones, tilt, plan, key, near: shape.near, small: shape.far, range: shape.near, far: 0, slide: 0, rough: 0, rise: 0, landed: 0, jolt: new Jolt(), revs: 0, arms: [0, 0], roll: new Spring(190, 13), pitch: new Spring(170, 13), heave: new Spring(260, 15), turn: 0, steer: 0, spinFrom: 0, trick: 0, trickWay: 0, flap: -1.1, look: 0, gaze: 0, cheer: 0, speed: 0, speedUp: 0, wasDrift: 0, hop: 1, more: 0, wasTrick: false, wasBoost: false, squash: new Spring(420, 17), burst: 0, flash: 0, arc: 0, turns: 1, rolls: 0.476, pose: "", since: 0, donut: 0, stand: 0, sad: 0, veil: 0, veiled: null, pop: 1, gone: false, charge: 0.5, seed: Math.random() * 10, lastZ: NaN };
    // Shadows come from the simple shape. Nobody sees the difference.
    mesh.onBeforeShadow = () => shape.geo.setDrawRange(...car.small); mesh.onAfterShadow = () => shape.geo.setDrawRange(...car.range);
    this.obj.add(root); return car;
  }
  private drop(c: Car): void { c.root.removeFromParent(); if (c.veiled) (c.veiled[1].material as THREE.Material).dispose(); c.mesh.geometry.dispose(); c.mesh.skeleton.dispose(); }

  update(list: readonly Seen[], state: RaceState, content: Content, dt: number, camera: THREE.Camera, track: Track): void {
    const R = content.drive.main, mine = list.find((o) => o.mine), VIEW = { more: content.view.main.driftMore, most: content.view.main.driftMost, hop: content.view.main.driftHop }, seen = new Set<string>(); let bags = 0, hats = 0; this.time += dt; const T = this.time;
    // The nearest few get every detail.
    const order = [...list].sort((a, b) => this.away(a, camera) - this.away(b, camera)), detail = software ? 1 : 4;
    order.forEach((o, rank) => {
      const { p, id } = o, key = [colorOf(p), p.skin, p.cls].join(); seen.add(id);
      let c = this.cars.get(id); if (c?.key !== key) { if (c) this.drop(c); this.cars.set(id, (c = this.make(p, content, key))); }
      const v = o.speed, far = (c.far = this.away(o, camera)), k = (rate: number) => 1 - Math.exp(-dt * rate), on = o.up < 0.12 && o.up > -0.6 && (p.air < 0.12 || o.up > 0) && p.back <= 0, B = c.bones;
      c.range = rank < detail && far < 45 ? c.near : c.small; c.mesh.geometry.setDrawRange(...c.range);

      // ---- what the body does on its springs
      const gain = Math.max(-60, Math.min(40, (v - c.speed) / Math.max(dt, 1e-3))); c.speed = v; c.speedUp += (gain - c.speedUp) * k(9);
      const go = v > 4 ? Math.atan2(o.vy, o.vx) : o.aim, slip = Math.atan2(Math.sin(go - o.aim), Math.cos(go - o.aim)), fall = Number.isNaN(c.lastZ) ? 0 : (o.z - c.lastZ) / Math.max(dt, 1e-3); c.lastZ = o.z;
      const path = track.paths[p.path] ?? track.paths[0], half = along(path, path.half, p.s), over = Math.abs(p.lat) - half + 0.7, ground = on ? groundAt(path, p.s, p.lat + Math.sign(p.lat) * 0.7) : "road", kerb = over > 0 && over < KERB + 0.6 && ground === "kerb";
      c.slide += ((on ? Math.min(1, Math.abs(slip) * 2.4) * Math.min(1, v / 20) * (p.drift || Math.abs(slip) > 0.16 ? 1 : 0.2) : 0) - c.slide) * k(14);
      const shake = on ? (kerb ? 0.75 : ground === "grass" || ground === "sand" || ground === "snow" ? 1 : 0) * Math.min(1, v / 25) : 0; c.rough += (shake - c.rough) * k(16);
      // A drift begins with a hop, and you see more of its side than there really is.
      if (p.drift && !c.wasDrift && on) { c.hop = 0; c.squash.v += 1.6; } c.wasDrift = p.drift; c.hop = Math.min(1, c.hop + dt / 0.24);
      c.more += ((p.drift && p.spin <= 0 ? Math.max(-VIEW.most, Math.min(VIEW.most, -slip * VIEW.more)) : 0) - c.more) * k(p.drift ? 11 : 8);
      c.landed = 0; if (on && c.rise < -2) { c.landed = -c.rise; c.heave.v += Math.max(-4.5, c.rise * 0.42); c.squash.v += Math.max(-9, c.rise * 0.95); if (c.rise < -5) c.jolt.jump(Math.min(3.4, 0.9 - c.rise * 0.16)); } c.rise = on ? 0 : c.rise + (fall - c.rise) * k(20);
      const bump = c.rough * Math.sin(T * 61 + c.seed) * 0.6 + c.rough * Math.sin(T * 43 + c.seed * 3) * 0.4;
      const lean = c.roll.step(Math.max(-0.11, Math.min(0.11, -p.yaw * v * 0.0021 - p.drift * 0.03)) + bump * 0.02, dt), dive = c.pitch.step(Math.max(-0.05, Math.min(0.045, c.speedUp * 0.0011)) + bump * 0.012, dt), heave = c.heave.step(on ? bump * 0.02 : 0.05, dt);

      // ---- where it is, and which way it points
      if (p.spin > 0) c.spinFrom ||= p.spin; else c.spinFrom = 0;
      const J = c.jolt; if (p.boosting && !c.wasBoost) { c.burst = 1; if (on) J.launch(1.05); } c.wasBoost = p.boosting; c.burst = Math.max(0, c.burst - dt * 2.6); c.flash = Math.max(0, c.flash - dt / 0.12); const down = J.step(dt, v, c.spinFrom ? 1 - p.spin / c.spinFrom : -1); if (down) { c.squash.v -= 3.4; c.heave.v -= 1.6; }
      // One trick is one roll. Back on its wheels too early, it goes to the nearest way up instead of finishing the turn on the road.
      // A tiny hop over a kerb is too short for it.
      if (!p.trick) c.wasTrick = false; else if (!c.wasTrick && !on && p.air > 0.18) { c.wasTrick = true; c.trickWay = p.trick; c.trick = 0; const left = flight(path, o, R.gravity); c.turns = left > 0.8 ? 2 : 1; c.rolls = Math.max(0.36, Math.min(1.7, left * 0.9)); }
      if (c.trickWay) { if (on) { const to = Math.round(c.trick * c.turns) / c.turns; c.trick += (to - c.trick) * k(26); if (Math.abs(to - c.trick) < 0.012) c.trickWay = c.trick = 0; } else if ((c.trick += dt / c.rolls) >= 1) c.trickWay = c.trick = 0; }
      if (p.back > 0) c.gone = true; else if (c.gone) { c.gone = false; c.pop = 0; } c.pop = Math.min(1, c.pop + dt * 3.4);
      const flip = c.trick * c.trick * (3 - 2 * c.trick), size = 0.4 + 0.6 * (1 + 2.2 * (c.pop - 1) ** 3 + 1.2 * (c.pop - 1) ** 2);
      const flat = Math.max(-0.35, Math.min(0.16, c.squash.step(0, dt))), skip = on && c.hop < 1 ? Math.sin(c.hop * Math.PI) * VIEW.hop : 0;
      // In the air the nose follows the way it flies.
      c.arc += ((on ? 0 : Math.max(-0.26, Math.min(0.2, fall * 0.02))) - c.arc) * k(on ? 18 : 7);
      const cr = J.crush.x, late = J.behind / Math.max(1, v);
      c.root.position.set(o.x - o.vx * late, o.z + skip + J.hop + J.up + J.lift, o.y - o.vy * late); c.root.rotation.set(-o.roll + J.roll.x + J.over, -o.aim - c.more - J.yaw.x - J.round - c.donut, o.pitch + J.pitch.x + J.dive + c.arc, "YZX"); c.root.scale.set(size * (1 - flat * 0.4 - cr), size * (1 + flat + cr * 0.45), size * (1 - flat * 0.55 + cr * 0.55));
      if (flip && flip < 1) { if (!on) c.root.position.y += 0.85 * Math.sin(flip * Math.PI); c.root.rotation.x += c.trickWay * flip * Math.PI * 2 * c.turns; }
      // Waiting for the lights the motor shakes the car, more with every light.
      c.revs *= Math.exp(-dt * 3.2); const idle = state.stage === "lights" ? (0.35 + state.lights * 0.13 + c.revs * 0.9) : 0;
      const sits = state.stage === "lights" ? state.lights * 0.011 + c.revs * 0.02 : 0;
      // A boost pushes the tail down and rattles everything that is loose.
      const push = (p.boosting ? 1 : 0) * still, rattle = push * (0.6 + c.burst * 1.2);
      c.tilt.position.y = heave - sits * 0.9 + idle * 0.024 * Math.sin(T * 88 + c.seed) + rattle * 0.017 * Math.sin(T * 107 + c.seed); c.tilt.rotation.set(lean + idle * 0.02 * Math.sin(T * 71 + c.seed * 2) + rattle * 0.014 * Math.sin(T * 145 + c.seed), 0, dive + sits + push * (0.035 + c.burst * 0.05) + idle * 0.012 * Math.sin(T * 63 + c.seed), "YZX");

      // ---- wheels. Really fast ones seem to stand still or turn back on a screen, so they never turn faster than you can see
      const want = p.drift ? Math.max(-0.5, Math.min(0.5, slip * 0.8 + p.steer * 0.16)) : p.steer * 0.36 * (1 - Math.min(1, v / 70) * 0.45); c.steer += (want - c.steer) * k(16);
      const round = Math.min(26, v / 0.44), stuck = p.spin > 0 || (p.drift && v < 8); c.turn -= (stuck ? 0.25 : 1) * round * dt; const droop = on ? 0 : -0.15;
      for (let i = 0; i < 4; i++) { const w = i < 2 ? c.plan.front : c.plan.rear, b = B[BONE.wheel + i]; b.position.y += (w.r + droop + (on ? c.rough * 0.035 * Math.sin(T * 67 + i * 2.1 + c.seed) : 0) - b.position.y) * k(on ? 40 : 9); b.rotation.set(0, i < 2 ? -c.steer : 0, c.turn * (0.44 / w.r)); }

      // ---- wing, lamps and driver
      const lies = p.wing ? 0.06 : -1.1; c.flap += (lies - c.flap) * k(13); B[BONE.flap].rotation.z = c.flap + rattle * 0.16 * Math.sin(T * 92 + c.seed);
      c.charge += (p.power / 100 - c.charge) * k(12); B[BONE.charge].scale.set(1, 1, Math.max(0.001, c.charge)); const braking = on && c.speedUp < -9 && p.spin <= 0; B[BONE.stop].scale.setScalar(braking ? 1 : 0.001);
      const done = p.time > 0 || state.phase === "results"; if (!done) { if (c.pose) J.smoke = 0; c.pose = ""; c.since = 0; } else { if (!c.pose || state.phase === "results") { const n = Math.abs(p.came) || p.place, all = list.length; c.pose = n <= 1 ? "win" : n >= all && all > 2 ? "last" : n <= Math.max(3, all / 3) ? "good" : "meh"; } c.since += dt; }
      const P = c.pose, U = c.since; if (P === "last" && p.time > 0 && Math.sin(U * 2.6) > 0.3) J.smoke = Math.max(J.smoke, 1);
      // The winner turns three times on the spot, in a cloud of smoke. It ends the way it began, so nobody sees a jump.
      if (P === "win" && p.time > 0 && U < DONUT) { const u = U / DONUT; c.donut = Math.PI * 2 * 3 * u * u * (3 - 2 * u); c.slide = Math.max(c.slide, Math.sin(u * Math.PI) * 1.1); c.tilt.rotation.x += 0.13 * Math.sin(u * Math.PI); } else c.donut = 0;
      const stands = P === "win" && U > DONUT * 0.8 ? 1 : P === "good" && U > 0.5 ? 0.4 : 0; c.stand += (stands - c.stand) * k(8);
      c.cheer += ((P === "win" || P === "good" ? 1 : P === "meh" ? 0.42 : 0) - c.cheer) * k(5); c.look += (Math.max(-0.7, Math.min(0.7, p.steer * 0.42 + slip * 0.55)) - c.look) * k(7);
      const beat = Math.sin(T * 9 + c.seed), H = B[BONE.head]; let gaze = -c.look;
      // Whoever just hit you gets a look, and a fist.
      if (J.looks && p.spin <= 0) { const q = list.find((l) => l.id === J.who); if (q && Math.hypot(q.x - o.x, q.y - o.y) < 26) gaze = Math.max(-1.75, Math.min(1.75, Math.atan2(Math.sin(o.aim - Math.atan2(q.y - o.y, q.x - o.x)), Math.cos(o.aim - Math.atan2(q.y - o.y, q.x - o.x))))); }
      c.gaze += (gaze - c.gaze) * k(gaze === -c.look ? 9 : 15); const dizzy = p.spin > 0 ? 1 : Math.min(1, J.stars) * 0.8;
      B[BONE.torso].rotation.set(-lean * 1.6 + c.look * 0.14 + J.tip.x * 0.35 - J.roll.x * 0.5, 0, c.speedUp * 0.0022 + c.cheer * beat * 0.04 - J.nod.x * 0.25 + push * 0.06 - c.sad * 0.42);
      const chest = B[BONE.torso]; chest.position.y = (chest.userData.y ??= chest.position.y) + c.stand * (0.3 + 0.05 * Math.abs(Math.sin(T * 7))); c.sad += ((P === "last" ? 1 : 0) - c.sad) * k(4);
      H.rotation.set((P === "meh" ? 0.24 * Math.sin(U * 1.7) : 0) + c.look * 0.16 - lean + J.tip.x - J.roll.x * 0.4 + dizzy * Math.sin(T * 8.5) * 0.3, c.gaze, dive * -2 + (p.boosting ? 0.2 + c.burst * 0.2 : 0) - c.sad * (0.62 + 0.09 * Math.sin(U * 3.1)) + (P === "meh" ? 0.1 : 0) + c.rough * bump * 0.05 - J.nod.x + dizzy * Math.cos(T * 8.5) * 0.24, "YXZ");
      H.position.y = H.userData.y ??= H.position.y; H.position.y += Math.max(-0.05, Math.min(0.06, -c.heave.v * 0.02));
      // Arms wide after the finish, because straight up they are behind the big head. In the air both go up, and a fist or a wave is one of them.
      for (const [i, b, side] of [[0, BONE.armL, 1], [1, BONE.armR, -1]] as const) {
        const signs = J.fist > 0 && J.hand === -side, scared = p.spin > 0 || c.trickWay || (!on && p.air > 0.3 && p.back <= 0) ? 1 : 0; c.arms[i] += (Math.max(signs || scared ? 1 : 0, P === "good" && i ? 0.12 : c.cheer) - c.arms[i]) * k(signs || scared ? 20 : c.cheer > 0.02 ? 30 : 9);
        const up = c.arms[i], pump = signs ? (J.happy ? Math.sin(T * 15) * 0.32 : Math.abs(Math.sin(T * 13)) * 0.5 - 0.2) : scared ? Math.sin(T * 24 + i * 2) * 0.24 : P === "good" ? Math.abs(Math.sin(T * 7)) * 0.9 - 0.2 : P === "win" ? Math.sin(T * 11 + i * 0.6) * 0.34 : P === "meh" ? -0.25 + Math.max(0, Math.sin(U * 1.7)) * 0.3 : beat * 0.2;
        B[b].rotation.set(-side * up * (0.62 + (signs && !J.happy ? 0 : pump)), 0, up * (1.5 + (signs && !J.happy ? pump : 0)) + c.steer * side * 0.22 * (1 - up)); B[b].scale.setScalar(1 + up * 0.75);
      }
      c.mesh.updateMatrixWorld(true); c.root.updateMatrixWorld(true);

      this.veil(o, c, mine, camera, dt); c.root.visible = o.z >= this.sea - 0.5 || heightAt(track.paths[p.path] ?? track.paths[0], p.s, 0) < this.sea || !(this.over?.(o.x, o.y) ?? true); // on the floor next to a full bath you are not under water, nor beside the pan of soup
      if (far < 150) this.lamps(o, c, content, braking, far);
      if (J.hat > 0 && hats < 12) {
        // At the end it blows off.
        const u = Math.max(0, 1 - J.hat / 0.4), grow = Math.min(1, (1.9 - J.hat) * 9); this.m.makeRotationFromEuler(this.e.set(0.16 + u * 2.5, 0, 0.1 + u * 3)).scale(this.s.setScalar(Math.max(0.01, 1.5 * grow * (1 - u * 0.4)))).setPosition(-0.03 - u * 1.6, 0.5 + u * 1.3, u * 0.5).premultiply(B[BONE.head].matrixWorld); this.hats.setMatrixAt(hats++, this.m);
      }
      if (p.bag > 0 || p.ghost > 0) { const fade = p.bag > 0 ? 1 + (p.bag < 1.6 ? Math.sin(p.bag * 14) * 0.06 : 0) : Math.min(1, p.ghost * 2), puff = 1 + 0.03 * Math.sin(T * 5 + c.seed); this.m.makeScale(2.75 * fade * puff, 1.6 * fade, 1.75 * fade * puff).setPosition(0, 0.55, 0).premultiply(c.root.matrixWorld); if (bags < 14) { this.bags.setMatrixAt(bags, this.m); this.bags.setColorAt(bags++, this.c.set(p.bag > 0 ? "#6fd0ff" : "#c9b8ff")); } }
    });
    for (const [id, c] of this.cars) if (!seen.has(id)) { this.drop(c); this.cars.delete(id); }
    this.hats.count = hats; send(this.hats);
    if (!bags && this.warm > 0) { this.warm--; this.bags.setMatrixAt(bags++, this.m.makeScale(0.001, 0.001, 0.001).setPosition(0, -900, 0)); }
    this.bags.count = bags; send(this.bags);
  }

  /** Whoever drives between the camera and your car, or through the camera, becomes a thin veil in one piece: first its depth, then its colour once. */
  private veil(o: Seen, c: Car, me: Seen | undefined, camera: THREE.Camera, dt: number): void {
    let want = 0;
    if (me && !o.mine && c.far < 11) {
      const cx = camera.position.x, cz = camera.position.z, dx = me.x - cx, dz = me.y - cz, D = Math.hypot(dx, dz) || 1, ox = o.x - cx, oz = o.y - cz, along = (ox * dx + oz * dz) / D, side = Math.abs(ox * dz - oz * dx) / D;
      if (along > -2.2 && along < D - 1.6 && side < 1.5 + 0.5 * Math.max(0, along / D) || c.far < THIN) want = 1;
    }
    c.veil += (want - c.veil) * (1 - Math.exp(-dt * (want ? 16 : 9))); const on = c.veil > 0.03;
    if (on && !c.veiled) {
      const depth = new THREE.SkinnedMesh(c.mesh.geometry, veilDepth), skin = new THREE.SkinnedMesh(c.mesh.geometry, veilMaterial(paint(), this.c.set(colorOf(o.p)))); c.veiled = [depth, skin];
      for (const [i, m] of c.veiled.entries()) { m.bind(c.mesh.skeleton, c.mesh.bindMatrix); m.frustumCulled = false; m.renderOrder = 2 + i; m.receiveShadow = i > 0; c.root.add(m); }
    }
    c.mesh.visible = !on; if (!c.veiled) return; for (const m of c.veiled) m.visible = on;
    if (on) { const m = c.veiled[1].material as THREE.Material; m.opacity = (1 - (1 - VEIL) * Math.min(1, c.veil * 1.05)) * Math.max(0, Math.min(1, (c.far - GONE) / (THIN - GONE))); if (m.opacity < 0.02) for (const x of c.veiled) x.visible = false; c.veiled[0].updateMatrixWorld(true); c.veiled[1].updateMatrixWorld(true); }
  }

  private away(o: Seen, camera: THREE.Camera): number { return Math.hypot(o.x - camera.position.x, o.z - camera.position.y, o.y - camera.position.z); }

  /** What shines on a car and below it. */
  private lamps(o: Seen, c: Car, content: Content, braking: boolean, far: number): void {
    const G = this.glow, { p } = o, e = c.root.matrixWorld.elements, f = this.f, s = this.s, at = this.p, lift = Math.max(0, o.up), close = Math.max(0, 1 - lift / 4);
    f.set(e[0], e[1], e[2]); s.set(e[8], e[9], e[10]);
    const x = o.x, y = o.z - o.up + 0.03, z = o.y, own = colorOf(p), spark = p.drift ? stageOf(content.drive.main, p.spark) : 0;
    if (p.back <= 0 && o.up > -0.4) {
      // Neon around it: your own colour, soft as long as nothing happens. The stage of a drift goes first, because that is what you wait for.
      const neon = spark ? SPARKS[spark] : p.surge > 0 ? SURGE : p.boosting ? BOOST : own, strong = (spark ? 0.55 + spark * 0.1 : p.surge > 0 ? 0.75 + 0.15 * Math.sin(this.time * 7) : p.boosting ? 0.42 + c.burst * 0.4 : 0.24 - 0.14 * Math.min(1, airLight.value.g)) * close;
      if (far < 60) G.spot(x + f.x * 7.4, y + f.y * 7.4 + 0.02, z + f.z * 7.4, f.clone().multiplyScalar(5.6), s.clone().multiplyScalar(2.7), "#dfe8ff", (o.mine ? 0.2 : 0.14) * close, 0, "beam");
      G.spot(x, y + 0.01, z, f.clone().multiplyScalar(p.boosting && !spark ? 2.75 : 3.3), s.clone().multiplyScalar(p.boosting && !spark ? 1.75 : 2.25), neon, strong, 0, "ring");
      // The road under a car is dark, also without real shadows, and darkest where the tyres stand. Without that a car floats.
      G.spot(x, y + 0.02, z, f.clone().multiplyScalar(2.35 + lift * 0.2), s.clone().multiplyScalar(1.22 + lift * 0.2), "#04050c", (software ? 0.72 : 0.8) * close, 1);
      if (far < 40 && lift < 0.6) for (let i = 0; i < 4; i++) { const w = i < 2 ? c.plan.front : c.plan.rear, d = i % 2 ? -w.z : w.z; G.spot(x + f.x * w.x + s.x * d, y + f.y * w.x + s.y * d + 0.03, z + f.z * w.x + s.z * d, f.clone().multiplyScalar(w.r * 1.15), s.clone().multiplyScalar(w.w * 0.85), "#020308", 0.85 * (1 - lift / 0.6), 1); }
    }
    const lamp = (b: number, size: number, color: string, power: number) => { at.setFromMatrixPosition(c.bones[b].matrixWorld); G.dot(at.x - f.x * 0.05, at.y, at.z - f.z * 0.05, size, color, power); };
    if (braking) lamp(BONE.stop, 0.75, "#ff2a3c", 1.5); else if (far > 25) lamp(BONE.stop, 0.4, "#ff2a3c", 0.7);
    if (c.jolt.stars > 0 && p.back <= 0) { at.setFromMatrixPosition(c.bones[BONE.head].matrixWorld); const n = Math.min(1, c.jolt.stars * 3), T = this.time * 6.2; for (let i = 0; i < 3; i++) { const a = T + (i * Math.PI * 2) / 3; G.pop(at.x + Math.cos(a) * 0.62, at.y + 0.62 + Math.sin(a * 2) * 0.06, at.z + Math.sin(a) * 0.62, 0.27 * n, "#ffd23d", 1, T * 0.8 + i); } }
    if (c.flash > 0) G.dot(x, o.z + 0.6, z, 2.6, "#5dffc0", c.flash * 1.1);
    if (p.surge > 0) lamp(BONE.charge, 1.1, SURGE, 0.8);
  }
  /** For the effects: the colour of the sparks now. */
  static color(p: Player, content: Content): string { return SPARKS[stageOf(content.drive.main, p.spark)]; }
}
