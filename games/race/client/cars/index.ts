import * as THREE from "three";
import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { software } from "../../../../core/client/device.ts";
import { stageOf } from "../../drive.ts";
import type { Player, RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import { KERB, along, groundAt, type Track } from "../../track.ts";
import type { Seen } from "../seen.ts";
import { PLANS, body, modelOf, wheel, type Model, type Plan } from "./bodies.ts";
import { BONE, BONES, Shaper, carMaterial } from "./build.ts";
import { makeDriver, seatIn } from "./driver.ts";
import { Glow } from "./glow.ts";
import { NUMBERS, paint } from "./paint.ts";

/** The colours of the sparks: none yet, and the three stages. The battery on the screen uses them too. */
export const SPARKS = ["#ffffff", "#4db8ff", "#ff9a2e", "#ff4fd8"] as const;
export const SURGE = "#ff4df0", BOOST = "#5ce4ff";

/** Something heavy on something soft: it goes too far, and comes back. */
class Spring {
  v = 0; x = 0; private stiff: number; private slow: number;
  constructor(stiff: number, slow: number) { this.stiff = stiff; this.slow = slow; }
  step(to: number, dt: number): number { for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((to - this.x) * this.stiff - this.v * this.slow) * h; this.x += this.v * h; } return this.x; }
}

/** A car as it is on the screen now, for the effects and the sound. */
export interface Shown {
  readonly plan: Plan; readonly root: THREE.Object3D;
  /** The bones, by number: see BONE. */ readonly bones: THREE.Bone[];
  /** Metres to the camera. */ far: number;
  /** The wheels slide, 0..1, and the road shakes the car, 0..1. */ slide: number; rough: number;
  /** Lets go of the ground, or lands: metres per second upwards. */ rise: number;
}
interface Car extends Shown {
  mesh: THREE.SkinnedMesh; tilt: THREE.Bone; key: string; near: [number, number]; small: [number, number]; range: [number, number];
  roll: Spring; pitch: Spring; heave: Spring; turn: number; steer: number; spin: number; spinFrom: number; trick: number; trickWay: number; flap: number; look: number; cheer: number; speed: number; speedUp: number; wasDrift: number; pop: number; gone: boolean; charge: number; seed: number; lastZ: number;
}

/** All cars with their drivers. One draw call for each. */
export class Cars {
  readonly obj = new THREE.Group(); readonly glow: Glow;
  /** So many frames it draws a bubble that nobody sees. */ warm = 4;
  private cars = new Map<string, Car>(); private material = carMaterial(paint());
  private bags: THREE.InstancedMesh; private time = 0;
  private m = new THREE.Matrix4(); private f = new THREE.Vector3(); private s = new THREE.Vector3(); private p = new THREE.Vector3(); private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.glow = new Glow(this.obj);
    // Two layers of a balloon: a shine at its edge, and nearly nothing in the middle.
    this.bags = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec3 n, v, c; void main() { vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])))); v = normalize(-m.xyz); c = instanceColor; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, c; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))), s = smoothstep(.93, .97, dot(reflect(-normalize(v), normalize(n)), normalize(vec3(-.4, .75, .5)))); gl_FragColor = vec4(mix(c, vec3(1.), s * .8 + e * .25), .08 + .62 * pow(e, 2.2) + s * .55);\n#include <colorspace_fragment>\n}" }), 14);
    this.bags.setColorAt(0, this.c); this.bags.frustumCulled = false; this.bags.renderOrder = 5; this.bags.count = 0; this.obj.add(this.bags); scene.add(this.obj);
  }

  get(id: string): Shown | undefined { return this.cars.get(id); }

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
    const car: Car = { root, mesh, bones, tilt, plan, key, near: shape.near, small: shape.far, range: shape.near, far: 0, slide: 0, rough: 0, rise: 0, roll: new Spring(190, 13), pitch: new Spring(170, 13), heave: new Spring(260, 15), turn: 0, steer: 0, spin: 0, spinFrom: 0, trick: 0, trickWay: 0, flap: -1.1, look: 0, cheer: 0, speed: 0, speedUp: 0, wasDrift: 0, pop: 1, gone: false, charge: 0.5, seed: Math.random() * 10, lastZ: NaN };
    // Shadows come from the simple shape. Nobody sees the difference.
    mesh.onBeforeShadow = () => shape.geo.setDrawRange(...car.small); mesh.onAfterShadow = () => shape.geo.setDrawRange(...car.range);
    this.obj.add(root); return car;
  }
  private drop(c: Car): void { c.root.removeFromParent(); c.mesh.geometry.dispose(); c.mesh.skeleton.dispose(); }

  update(list: readonly Seen[], state: RaceState, content: Content, dt: number, camera: THREE.Camera, track: Track): void {
    const R = content.drive.main, seen = new Set<string>(); let bags = 0; this.time += dt; const T = this.time;
    // The nearest few get every detail.
    const order = [...list].sort((a, b) => this.away(a, camera) - this.away(b, camera)), detail = software ? 1 : 4;
    order.forEach((o, rank) => {
      const { p, id } = o, key = [colorOf(p), p.skin, p.cls].join(); seen.add(id);
      let c = this.cars.get(id); if (c?.key !== key) { if (c) this.drop(c); this.cars.set(id, (c = this.make(p, content, key))); }
      const v = o.speed, far = (c.far = this.away(o, camera)), k = (rate: number) => 1 - Math.exp(-dt * rate), on = o.up < 0.12 && p.back <= 0, B = c.bones;
      c.range = rank < detail && far < 45 ? c.near : c.small; c.mesh.geometry.setDrawRange(...c.range);

      // ---- what the body does on its springs
      const gain = Math.max(-60, Math.min(40, (v - c.speed) / Math.max(dt, 1e-3))); c.speed = v; c.speedUp += (gain - c.speedUp) * k(9);
      const go = v > 4 ? Math.atan2(o.vy, o.vx) : o.aim, slip = Math.atan2(Math.sin(go - o.aim), Math.cos(go - o.aim)), fall = Number.isNaN(c.lastZ) ? 0 : (o.z - c.lastZ) / Math.max(dt, 1e-3); c.lastZ = o.z;
      const path = track.paths[p.path] ?? track.paths[0], half = along(path, path.half, p.s), over = Math.abs(p.lat) - half + 0.7, ground = on ? groundAt(path, p.s, p.lat + Math.sign(p.lat) * 0.7) : "road", kerb = over > 0 && over < KERB + 0.6 && ground === "kerb";
      c.slide += ((on ? Math.min(1, Math.abs(slip) * 2.4) * Math.min(1, v / 20) * (p.drift || Math.abs(slip) > 0.16 ? 1 : 0.2) : 0) - c.slide) * k(14);
      const shake = on ? (kerb ? 0.75 : ground === "grass" || ground === "sand" || ground === "snow" ? 1 : 0) * Math.min(1, v / 25) : 0; c.rough += (shake - c.rough) * k(16);
      if (p.drift && !c.wasDrift) c.heave.v += 1.7; c.wasDrift = p.drift;
      if (on && c.rise < -2) c.heave.v += Math.max(-4.5, c.rise * 0.42); c.rise = on ? 0 : c.rise + (fall - c.rise) * k(20);
      const bump = c.rough * Math.sin(T * 61 + c.seed) * 0.6 + c.rough * Math.sin(T * 43 + c.seed * 3) * 0.4;
      const lean = c.roll.step(Math.max(-0.11, Math.min(0.11, -p.yaw * v * 0.0021 - p.drift * 0.03)) + bump * 0.02, dt), dive = c.pitch.step(Math.max(-0.05, Math.min(0.045, c.speedUp * 0.0011)) + bump * 0.012, dt), heave = c.heave.step(on ? bump * 0.02 : 0.05, dt);

      // ---- where it is, and which way it points
      if (p.spin > 0) { if (!c.spinFrom) c.spinFrom = p.spin; const t = 1 - p.spin / c.spinFrom; c.spin = (1 - (1 - t) ** 1.7) * Math.PI * 4; } else { c.spinFrom = 0; c.spin = 0; }
      if (p.trick && !c.trickWay) { c.trickWay = p.trick; c.trick = 0; } if (c.trickWay) { c.trick = Math.min(1, c.trick + dt * (on ? 6 : 2.7)); if (c.trick >= 1 && (!p.trick || on)) { c.trickWay = 0; c.trick = 0; } }
      if (p.back > 0) c.gone = true; else if (c.gone) { c.gone = false; c.pop = 0; } c.pop = Math.min(1, c.pop + dt * 3.4);
      const flip = c.trick * c.trick * (3 - 2 * c.trick), size = 0.4 + 0.6 * (1 + 2.2 * (c.pop - 1) ** 3 + 1.2 * (c.pop - 1) ** 2), hop = p.spin > 0 && c.spinFrom ? Math.sin(Math.min(1, (1 - p.spin / c.spinFrom) * 2) * Math.PI) * 0.5 : 0;
      c.root.position.set(o.x, o.z + hop, o.y); c.root.rotation.set(-o.roll, -o.aim - c.spin, o.pitch, "YZX"); c.root.scale.setScalar(size);
      if (flip && flip < 1) { c.root.position.y += 0.85 * Math.sin(flip * Math.PI); c.root.rotation.x += c.trickWay * flip * Math.PI * 2; }
      c.tilt.position.y = heave; c.tilt.rotation.set(lean, 0, dive, "YZX");

      // ---- wheels. Really fast ones seem to stand still or turn back on a screen, so they never turn faster than you can see
      const want = p.drift ? Math.max(-0.5, Math.min(0.5, slip * 0.8 + p.steer * 0.16)) : p.steer * 0.36 * (1 - Math.min(1, v / 70) * 0.45); c.steer += (want - c.steer) * k(16);
      const round = Math.min(26, v / 0.44), stuck = p.spin > 0 || (p.drift && v < 8); c.turn -= (stuck ? 0.25 : 1) * round * dt; const droop = on ? 0 : -0.09;
      for (let i = 0; i < 4; i++) { const w = i < 2 ? c.plan.front : c.plan.rear, b = B[BONE.wheel + i]; b.position.y += (w.r + droop + (on ? c.rough * 0.035 * Math.sin(T * 67 + i * 2.1 + c.seed) : 0) - b.position.y) * k(on ? 40 : 9); b.rotation.set(0, i < 2 ? -c.steer : 0, c.turn * (0.44 / w.r)); }

      // ---- wing, lamps and driver
      const flat = p.wing ? 0.06 : -1.1; c.flap += (flat - c.flap) * k(13); B[BONE.flap].rotation.z = c.flap;
      c.charge += (p.power / 100 - c.charge) * k(12); B[BONE.charge].scale.set(1, 1, Math.max(0.001, c.charge)); const braking = on && c.speedUp < -9 && p.spin <= 0; B[BONE.stop].scale.setScalar(braking ? 1 : 0.001);
      const done = p.time > 0 || state.phase === "results"; c.cheer += ((done ? 1 : 0) - c.cheer) * k(5); c.look += (Math.max(-0.7, Math.min(0.7, p.steer * 0.42 + slip * 0.55)) - c.look) * k(7);
      const beat = Math.sin(T * 9 + c.seed); B[BONE.torso].rotation.set(-lean * 1.6 + c.look * 0.14, 0, c.speedUp * 0.0022 + c.cheer * beat * 0.04); B[BONE.head].rotation.set(c.look * 0.16 - lean, -c.look + (p.spin > 0 ? Math.sin(T * 26) * 0.3 : 0), dive * -2 + (p.boosting ? 0.1 : 0) + c.rough * bump * 0.05, "YXZ");
      B[BONE.head].position.y = B[BONE.head].userData.y ??= B[BONE.head].position.y; B[BONE.head].position.y += Math.max(-0.05, Math.min(0.06, -c.heave.v * 0.02));
      // Arms wide after the finish, because straight up they are behind the big head.
      for (const [b, side] of [[BONE.armL, 1], [BONE.armR, -1]] as const) { B[b].rotation.set(-side * c.cheer * (0.62 + beat * 0.2), 0, c.cheer * 1.5 + c.steer * side * 0.22 * (1 - c.cheer)); B[b].scale.setScalar(1 + c.cheer * 0.75); }
      c.mesh.updateMatrixWorld(true); c.root.updateMatrixWorld(true);

      c.mesh.visible = !software || o.mine || far > 3.4;
      if (far < 150) this.lamps(o, c, content, braking, far);
      if (p.bag > 0 || p.ghost > 0) { const fade = p.bag > 0 ? 1 + (p.bag < 1.6 ? Math.sin(p.bag * 14) * 0.06 : 0) : Math.min(1, p.ghost * 2), puff = 1 + 0.03 * Math.sin(T * 5 + c.seed); this.m.makeScale(2.75 * fade * puff, 1.6 * fade, 1.75 * fade * puff).setPosition(0, 0.55, 0).premultiply(c.root.matrixWorld); if (bags < 14) { this.bags.setMatrixAt(bags, this.m); this.bags.setColorAt(bags++, this.c.set(p.bag > 0 ? "#6fd0ff" : "#c9b8ff")); } }
    });
    for (const [id, c] of this.cars) if (!seen.has(id)) { this.drop(c); this.cars.delete(id); }
    if (!bags && this.warm > 0) { this.warm--; this.bags.setMatrixAt(bags++, this.m.makeScale(0.001, 0.001, 0.001).setPosition(0, -900, 0)); }
    this.bags.count = bags; this.bags.visible = bags > 0; this.bags.instanceMatrix.needsUpdate = this.bags.instanceColor!.needsUpdate = true;
  }

  private away(o: Seen, camera: THREE.Camera): number { return Math.hypot(o.x - camera.position.x, o.z - camera.position.y, o.y - camera.position.z); }

  /** What shines on a car and below it. */
  private lamps(o: Seen, c: Car, content: Content, braking: boolean, far: number): void {
    const G = this.glow, { p } = o, e = c.root.matrixWorld.elements, f = this.f, s = this.s, at = this.p, lift = Math.max(0, o.up), close = Math.max(0, 1 - lift / 4);
    f.set(e[0], e[1], e[2]); s.set(e[8], e[9], e[10]);
    const x = o.x, y = o.z - o.up + 0.03, z = o.y, own = colorOf(p), spark = p.drift ? stageOf(content.drive.main, p.spark) : 0;
    if (p.back <= 0) {
      // The road under a car is dark, also without real shadows.
      G.spot(x, y, z, f.clone().multiplyScalar(2.55 + lift * 0.2), s.clone().multiplyScalar(1.35 + lift * 0.2), "#05060f", (software ? 0.62 : 0.5) * close, 1);
      // Neon below it: your own colour, and brighter with a boost, sparks or Surge.
      const neon = p.surge > 0 ? SURGE : p.boosting ? BOOST : spark ? SPARKS[spark] : own, strong = (p.surge > 0 ? 0.75 + 0.15 * Math.sin(this.time * 7) : p.boosting ? 0.8 : spark ? 0.7 : 0.4) * close;
      G.spot(x, y + 0.01, z, f.clone().multiplyScalar(3.4), s.clone().multiplyScalar(2.3), neon, strong, 0);
      if (far < 60) G.spot(x + f.x * 7.4, y + f.y * 7.4 + 0.02, z + f.z * 7.4, f.clone().multiplyScalar(5.6), s.clone().multiplyScalar(2.7), "#dfe8ff", (o.mine ? 0.2 : 0.14) * close, 0, true);
    }
    const lamp = (b: number, size: number, color: string, power: number) => { at.setFromMatrixPosition(c.bones[b].matrixWorld); G.dot(at.x - f.x * 0.05, at.y, at.z - f.z * 0.05, size, color, power); };
    if (braking) lamp(BONE.stop, 0.75, "#ff2a3c", 1.5); else if (far > 25) lamp(BONE.stop, 0.4, "#ff2a3c", 0.7);
    if (p.surge > 0) lamp(BONE.charge, 1.1, SURGE, 0.8);
  }
  /** For the effects: the colour of the sparks now. */
  static color(p: Player, content: Content): string { return SPARKS[stageOf(content.drive.main, p.spark)]; }
}
