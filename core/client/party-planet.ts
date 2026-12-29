import * as THREE from "three";
import { Clay, ball, calm, lathe, puffs, rod } from "./clay.ts";
import { cpu, software, solid } from "./device.ts";
import { Effects } from "./effects.ts";
import { Lamps, type Lamp } from "./light.ts";
import { dice } from "./nature.ts";
import { Planet, planetTime } from "./planet.ts";
import { Puffs } from "./puffs.ts";
import { Space } from "./space.ts";
import { Studio } from "./studio.ts";
import { surface } from "./surface.ts";

/** The places on the planet, in the order in which you meet them when it turns. */
export const PLACES = ["sign", "party", "war", "arcade", "ship", "lobby", "mirror"] as const;
export type Place = (typeof PLACES)[number];
/** Radius of the planet, how far a flat place reaches, and where the hill below it has become the planet again. */
export const ROUND = 16, FLAT = 5.4, SLOPE = 7.6;
/** Which side of the planet a place is on. The ship and the lobby are never on the same planet, so they share one. */
const SIDE: Record<Place, number> = { sign: 0, party: 1, war: 2, arcade: 3, ship: 4, lobby: 4, mirror: 5 }, SIDES = 6;
const STEP = (Math.PI * 2) / SIDES;
/** Beats per minute of everything that moves to music. */
export const BPM = 112;

export interface Shot { /** Where the camera stands, and what it looks at. */ from: [number, number, number]; to: [number, number, number]; fov: number }
export interface Site { root: THREE.Group; tick: (dt: number, time: number, beat: number) => void; /** Shine while you are there. */ lamps: Lamp[] }
const LAMPS = 26;

/** Height of the round ground, where nothing made it flat. */
export const round = (x: number, z: number): number => Math.sqrt(ROUND * ROUND - x * x - z * z) - ROUND;
/** Low hills all over it, -0.7 to 0.7. */
const hilly = (n: THREE.Vector3): number => 0.5 * Math.sin(n.x * 5 + 1) * Math.sin(n.z * 6 + n.y * 3) + 0.24 * Math.sin(n.x * 11 + n.z * 9) * Math.sin(n.y * 12);
/** Where people walk around the planet: z of the path. Nothing stands there. */
export const LANE = 1.9;
/** Height of the ground at a place with a floor, as seen from the middle of that place. */
export function ground(x: number, z: number): number {
  const d = Math.hypot(x, z), a = Math.min(1.2, d / ROUND), k = THREE.MathUtils.smoothstep(d, FLAT, SLOPE), r = THREE.MathUtils.lerp(ROUND / Math.cos(a), ROUND, k);
  return d < FLAT ? 0 : Math.cos(a) * r - ROUND;
}

interface Plant { m: THREE.Matrix4; c: THREE.Color }

/** Keep each side in seed order, but submit only the plants in the picture or its shadow map. */
class Grove extends THREE.InstancedMesh {
  private bounds: THREE.Sphere[];
  private slots: Plant[];
  constructor(shape: THREE.BufferGeometry, look: THREE.Material, private plants: Plant[], tinted: boolean) {
    super(shape, look, plants.length);
    plants.forEach((p, i) => { this.setMatrixAt(i, p.m); if (tinted) this.setColorAt(i, p.c); });
    this.slots = plants.slice();
    this.computeBoundingSphere(); // Keep the whole side's centre for draw order.
    this.bounds = plants.map((p) => shape.boundingSphere!.clone().applyMatrix4(p.m));
    this.frustumCulled = false;
  }
  select(view: THREE.Frustum, shadow: THREE.Frustum | null): void {
    let count = 0, first = this.plants.length;
    for (let i = 0; i < this.plants.length; i++) {
      const sphere = this.bounds[i];
      if (!view.intersectsSphere(sphere) && !(this.castShadow && shadow?.intersectsSphere(sphere))) continue;
      const p = this.plants[i];
      if (this.slots[count] !== p) {
        this.slots[count] = p; this.setMatrixAt(count, p.m); if (this.instanceColor) this.setColorAt(count, p.c);
        first = Math.min(first, count);
      }
      count++;
    }
    this.count = count; this.visible = count > 0;
    if (first < count) {
      this.instanceMatrix.addUpdateRange(first * 16, (count - first) * 16);
      this.instanceMatrix.needsUpdate = true;
      if (this.instanceColor) {
        this.instanceColor.addUpdateRange(first * 3, (count - first) * 3);
        this.instanceColor.needsUpdate = true;
      }
    }
  }
}

/**
 * The small planet of the party: the title, the main menu and the lobby are places on it.
 * The place you are at is always on top, at the origin, so that light and camera stay the same, and the planet rolls below your feet when you go to another one.
 */
export class PartyPlanet {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 900);
  readonly studio: Studio;
  readonly effects: Effects;
  readonly globe = new THREE.Group();
  readonly puffs = new Puffs();
  readonly sites: Partial<Record<Place, Site>> = {};
  /** The colour of the player, on the rocket. */
  readonly paint = solid({ color: "#4cc9f0", roughness: 0.32, metalness: 0.1 });
  readonly canvas: HTMLCanvasElement;
  time = 0; beat = 0;
  /** How far it has rolled, and how fast it does. */
  turn = 0; speed = 0;
  place: Place;
  /** What the camera does. It glides there. */
  shot: Shot = { from: [0, 4, 24], to: [0, 3, 0], fov: 30 };
  private view = { from: new THREE.Vector3(0, 9, 46), to: new THREE.Vector3(0, 2, 0), fov: 30, ease: 2.2 };
  private goal = 0;
  private space: Space;
  private balls: Planet[] = [];
  private sides: Grove[][] = Array.from({ length: SIDES }, () => []);
  private viewArea = new THREE.Frustum(); private shadeArea = new THREE.Frustum(); private clip = new THREE.Matrix4();
  private size = "";
  private skip = 0;
  private lights = new Lamps(LAMPS); private lit = "";

  constructor(canvas: HTMLCanvasElement, places: readonly Place[], start: Place) {
    this.canvas = canvas; this.place = start;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
    this.studio = new Studio(this.renderer, this.scene, this.camera, "party", { look: { from: [-0.55, 0.8, 0.62], key: "#ffe9cf", power: 3.5, sky: "#c9c2ff", ground: "#4b3f7a", fill: 1.15, edge: "#ff9ad8", edgePower: 1.5, stars: 1 }, grade: { bloom: 0.55, vignette: 0.26, tilt: 0.25 } });
    this.studio.sky.obj.visible = false;
    this.space = new Space(this.renderer, { colors: { a: "#3f49e8", b: "#c93fd0", sun: "#ffa36b" }, seed: 12, near: 40, far: 300, clouds: 10, rocks: 50, sun: new THREE.Vector3(0.7, 0.05, -0.8) });
    this.scene.backgroundIntensity = 1.2;
    this.scene.add(this.space.obj, this.globe); this.effects = new Effects(this.scene); this.scene.add(this.puffs.obj);
    const sun = new THREE.Vector3(-0.5, 0.55, 0.6);
    if (!software) {
      const giant = new Planet("gas", 26, 5, sun), ice = new Planet("ice", 7, 3, sun), moon = new Planet("toxic", 4, 4, sun);
      giant.obj.position.set(74, 34, -170); giant.obj.rotation.z = 0.42; giant.ring(1.4, 2.3, "#ffd6b0", 0.4);
      ice.obj.position.set(-72, 40, -150); moon.obj.position.set(-30, 58, -190);
      this.balls.push(giant, ice, moon); this.space.obj.add(giant.obj, ice.obj, moon.obj);
    }
    this.globe.position.y = -ROUND;
    for (let i = 0; i < LAMPS; i++) this.lights.add({ x: 0, y: -50, z: 0, color: "#000", size: 0, pool: 0 });
    this.scene.add(this.lights.obj);
    this.land(places); this.nature(places);
    for (const p of places) { const i = SIDE[p], root = new THREE.Group(), at = -i * STEP; root.position.set(Math.sin(-at) * ROUND, Math.cos(at) * ROUND, 0); root.rotation.z = at; this.globe.add(root); this.sites[p] = { root, tick: () => {}, lamps: [] }; }
    this.goal = this.turn = SIDE[start] * STEP;
    this.globe.rotation.z = this.turn;
  }
  /** How far the planet has rolled when a place is on top. */
  static angle(p: Place): number { return SIDE[p] * STEP; }
  /** The middle of a place, where its things go. */
  site(p: Place): Site { return this.sites[p]!; }

  // ---------------------------------------------------------------- the planet itself
  private land(places: readonly Place[]): void {
    const fine = software ? 64 : 200, g = new THREE.SphereGeometry(1, fine, Math.round(fine * 0.6)), v = g.attributes.position, n = new THREE.Vector3(), rgb = new Float32Array(v.count * 3), c = new THREE.Color();
    const low = new THREE.Color("#177f78"), high = new THREE.Color("#5cba58"), path = new THREE.Color("#f3cf8e"), ups = places.filter((p) => p !== "sign").map((p) => { const a = SIDE[p] * STEP; return new THREE.Vector3(Math.sin(a), Math.cos(a), 0); });
    for (let i = 0; i < v.count; i++) {
      n.fromBufferAttribute(v, i).normalize();
      const hills = hilly(n);
      let r = ROUND + hills * 0.45, near = 0;
      for (const up of ups) {
        const a = Math.acos(Math.min(1, n.dot(up))), d = a * ROUND; if (d > SLOPE + 0.6) continue;
        const k = THREE.MathUtils.smoothstep(d, FLAT, SLOPE); near = 1 - k; r = THREE.MathUtils.lerp(ROUND / Math.cos(a), r, k);
      }
      // A path runs around the planet, from one place to the next.
      const way = Math.abs(n.z * ROUND + Math.sin(Math.atan2(n.x, n.y) * 12) * 0.35 - LANE + 0.2), on = (1 - THREE.MathUtils.smoothstep(way, 1.0, 1.35)) * (1 - near * 0.6);
      c.copy(low).lerp(high, THREE.MathUtils.clamp(0.55 + hills * 0.9 + near * 0.2, 0, 1)).lerp(path, on * 0.9).toArray(rgb, i * 3);
      n.multiplyScalar(r); v.setXYZ(i, n.x, n.y, n.z);
    }
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); g.computeVertexNormals();
    const ground = calm(surface("grass", { color: "#ffffff", own: true, vertexColors: true, size: 1 }));
    const m = new THREE.Mesh(g, ground); m.receiveShadow = true; this.globe.add(m);
    // Its air, as a soft edge against the dark.
    if (software) return;
    const air = new THREE.Mesh(new THREE.SphereGeometry(ROUND * 1.075, 64, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec3 n, e; void main() { n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, e; void main() { float k = pow(clamp(-dot(n, e) * 2.6, 0., 1.), 2.2); gl_FragColor = vec4(vec3(.42, .62, 1.) * k * .62, 1.); }" }));
    air.position.y = -ROUND; this.scene.add(air);
  }
  /** Everything that grows between the places. It never stands in front of the camera. */
  private nature(places: readonly Place[]): void {
    const rnd = dice(7), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), m = new THREE.Matrix4(), s = new THREE.Vector3();
    const spots = places.map((p) => SIDE[p] * STEP);
    const sow = (shape: THREE.BufferGeometry, count: number, size: [number, number], ok: (z: number, near: number) => boolean, shadow: boolean, tints?: string[], y = 0) => {
      const look = calm(surface("paint", { color: "#ffffff", own: true, vertexColors: true, wear: 0.3, rough: 0.7 })), parts: Plant[][] = Array.from({ length: SIDES }, () => []); let k = 0;
      for (let i = 0; i < count * 30 && k < count; i++) {
        const a = rnd() * Math.PI * 2, z = (rnd() * 2 - 1) * 14.5; n.set(Math.sin(a), Math.cos(a), 0).multiplyScalar(Math.sqrt(ROUND * ROUND - z * z)).setZ(z);
        let near = 99; for (const at of spots) near = Math.min(near, Math.hypot(Math.atan2(Math.sin(a - at), Math.cos(a - at)) * Math.hypot(n.x, n.y), z));
        const way = Math.abs(z - LANE); if (near < FLAT + 0.9 || way < 1.8 || !ok(z, near)) continue;
        const r = ROUND - 0.12 + y; n.setLength(r); q.setFromUnitVectors(up, s.copy(n).normalize()); spin.setFromAxisAngle(up, rnd() * 6.3);
        const w = size[0] + (size[1] - size[0]) * rnd(); m.compose(n, q.clone().multiply(spin), s.set(w, w * (0.85 + 0.3 * rnd()), w)); parts[(Math.round(a / STEP) + SIDES) % SIDES].push({ m: m.clone(), c: new THREE.Color(tints?.[Math.floor(rnd() * tints.length)] ?? "#ffffff") }); k++;
      }
      // One mesh for every side of the planet, so that what is below the horizon costs nothing.
      parts.forEach((part, i) => {
        if (!part.length) return;
        const all = new Grove(shape, look, part, !!tints);
        all.castShadow = shadow && !software; all.receiveShadow = true; this.globe.add(all); this.sides[i].push(all);
      });
    };
    const back = (z: number) => z < -2.5, far = (z: number) => z < 4.5, few = software ? 0.3 : 1;
    const tree = new Clay(); tree.add(lathe([[0.26, 0], [0.15, 0.5], [0.12, 1.1], [0.2, 1.7]], 12), "#6b4a3a", 0, 0, 0, { top: "#a8765a" });
    puffs(tree, [[0, 2.35, 0, 0.95], [0.62, 1.9, 0.2, 0.62], [-0.6, 1.95, -0.1, 0.66], [0.05, 1.85, 0.62, 0.6], [0, 2.0, -0.6, 0.62], [0.25, 3.0, 0, 0.58]], "#b9b9b9", "#ffffff", 0.12, software ? 1 : 3);
    sow(tree.shape(), Math.round(46 * few), [0.8, 1.5], back, true, ["#ff8fb8", "#ff7aa8", "#ffb36b", "#4fc9a0", "#8a7bff", "#ffd36b"]);
    const bush = new Clay(); puffs(bush, [[0, 0.3, 0, 0.5], [0.42, 0.22, 0.1, 0.36], [-0.38, 0.24, 0.12, 0.38]], "#2a9a63", "#a5ea77", 0.12, software ? 1 : 2); sow(bush.shape(), Math.round(70 * few), [0.6, 1.2], far, true);
    const cap = new Clay(); cap.add(lathe([[0.12, 0], [0.09, 0.25], [0.1, 0.42]], 12), "#e9dcc6", 0, 0, 0, { top: "#fff7e6" }); cap.add(lathe([[0.02, 0.3], [0.34, 0.33], [0.36, 0.42], [0.22, 0.62], [0.001, 0.68]], 22), "#e0443f", 0, 0, 0, { top: "#ff7a5e" });
    for (let i = 0; i < 6; i++) { const a = i * 1.05; cap.add(ball(8), "#fff6e0", Math.cos(a) * 0.23, 0.57, Math.sin(a) * 0.23, { size: [0.055, 0.03, 0.055], top: "#fff6e0" }); } cap.add(ball(8), "#fff6e0", 0, 0.68, 0, { size: [0.07, 0.03, 0.07], top: "#fff6e0" });
    sow(cap.shape(), Math.round(46 * few), [0.6, 1.9], far, true);
    const tuft = new Clay(); for (let i = 0; i < 6; i++) { const a = i * 1.1; tuft.add(rod(0.035, 0.42, 0.004, 5), "#2fa05e", Math.cos(a) * 0.07, 0.17, Math.sin(a) * 0.07, { turn: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], top: "#b6f07c" }); } sow(tuft.shape(), Math.round(520 * few), [0.7, 1.7], () => true, false);
    const bloom = new Clay(); bloom.add(rod(0.015, 0.3, 0.012, 5), "#2fa05e", 0, 0.14, 0); for (let i = 0; i < 5; i++) { const a = i * 1.257; bloom.add(ball(6), "#ffffff", Math.cos(a) * 0.075, 0.3, Math.sin(a) * 0.075, { size: [0.06, 0.025, 0.06], top: "#ffffff" }); } bloom.add(ball(6), "#ffce4a", 0, 0.315, 0, { size: 0.042 }); sow(bloom.shape(), Math.round(260 * few), [0.9, 1.7], () => true, false, ["#ffffff", "#ff9ecb", "#ffe07a", "#a9c4ff"]);
    const stone = new Clay(); stone.add(new THREE.IcosahedronGeometry(0.4, 1), "#8d86b5", 0, 0.12, 0, { size: [1.2, 0.8, 1], top: "#cfc9ea" }); sow(stone.shape(), Math.round(60 * few), [0.4, 1.4], far, true);
  }

  /** Work in planet coordinates so the bounds of each plant stay fixed as it turns. */
  private cullPlants(): void {
    this.globe.updateMatrix(); this.camera.updateMatrixWorld();
    this.viewArea.setFromProjectionMatrix(this.clip.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.globe.matrix));
    const key = this.studio.rig.key;
    // The light follows the camera. Include offscreen plants that can still cast a shadow.
    if (key.castShadow) {
      key.updateMatrixWorld(); key.shadow.updateMatrices(key);
      const cam = key.shadow.camera;
      this.shadeArea.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.globe.matrix));
    }
    this.sides.forEach((side, i) => {
      const a = this.turn - i * STEP, on = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.35;
      for (const m of side) { if (on) m.select(this.viewArea, key.castShadow ? this.shadeArea : null); else m.visible = false; }
    });
  }

  // ---------------------------------------------------------------- travelling
  /** Height of whatever is below somebody who stands in the world, also while the planet rolls: hills, slopes, and the floors of the places. */
  footing(x: number, z: number): number {
    const n = TMP.set(x, ROUND, z).normalize().applyAxisAngle(AXIS, -this.turn); let r = ROUND + hilly(n) * 0.45, up = 0;
    for (const p of PLACES) {
      if (!this.sites[p] || p === "sign") continue; const a = SIDE[p] * STEP, off = Math.acos(Math.min(1, n.x * Math.sin(a) + n.y * Math.cos(a))), d = off * ROUND; if (d > SLOPE) continue;
      r = THREE.MathUtils.lerp(ROUND / Math.cos(off), r, THREE.MathUtils.smoothstep(d, FLAT, SLOPE)); up = 0.28 * (1 - THREE.MathUtils.smoothstep(d, 4.2, 4.6));
    }
    return Math.sqrt(Math.max(0, r * r - x * x - z * z)) - ROUND + up;
  }
  /** Goes to another place, over the shorter side. Returns which way: 1 is to the right. */
  go(place: Place, jump = false): number {
    const want = SIDE[place] * STEP, d = Math.atan2(Math.sin(want - this.goal), Math.cos(want - this.goal));
    this.place = place; this.goal += d;
    if (jump) { this.turn = this.goal; this.speed = 0; }
    return Math.sign(d);
  }
  /** How far it still has to roll, and how far a place is from the top. In radians. */
  get left(): number { return Math.abs(this.goal - this.turn); }
  off(p: Place): number { const a = this.turn - SIDE[p] * STEP; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); }
  get moving(): boolean { return Math.abs(this.goal - this.turn) > 0.06; }
  /** Cuts to the shot at once. */
  cut(): void { this.view.from.set(...this.shot.from); this.view.to.set(...this.shot.to); this.view.fov = this.shot.fov; }
  /** How quickly the camera follows. */
  set ease(v: number) { this.view.ease = v; }

  /** A cone of light in the air, as from a lamp on a stage. */
  beam(color: string, long: number, wide: number, power = 0.5): THREE.Mesh {
    const g = new THREE.CylinderGeometry(0.12, wide, long, 28, 1, true).translate(0, -long / 2, 0), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: power }, l: { value: long } },
      vertexShader: "varying float y; varying vec3 n, e; uniform float l; void main() { y = -position.y / l; n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying float y; varying vec3 n, e; uniform vec3 c; uniform float k; void main() { float edge = pow(clamp(abs(dot(n, e)), 0., 1.), 1.8); gl_FragColor = vec4(c * edge * k * pow(clamp(1. - y, 0., 1.), 1.3) * smoothstep(0., .04, y), 1.); }" }));
    m.visible = !software; m.renderOrder = 4; return m;
  }
  /** The lamps of the place you are at. They go on when you arrive. */
  private glow(): void {
    let site: Site | undefined, k = 0;
    for (const p of PLACES) { const s = this.sites[p]; if (!s) continue; const a = this.turn - SIDE[p] * STEP, near = 1 - Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 9; if (near > k) { k = near; site = s; } }
    const key = `${k.toFixed(2)} ${site?.root.id} ${site?.lamps.length}`; if (key === this.lit) return; this.lit = key;
    for (let i = 0; i < LAMPS; i++) { const l = site?.lamps[i]; this.lights.set(i, l ? { ...l, power: (l.power ?? 1) * Math.min(1, k * 1.4) } : { x: 0, y: -50, z: 0, color: "#000", size: 0, pool: 0 }); }
  }

  /** The same picture twice as slow is still a picture: without a graphics card only every third frame is drawn. */
  draw(dt: number, phone: boolean, before?: () => void): void {
    this.time += dt; this.beat = (this.time * BPM) / 60; planetTime.value += dt;
    if (!software) this.studio.pace(dt * 1000);
    // ---- the planet rolls, with a little too much and back
    for (let k = 0; k < 2; k++) { const h = dt / 2; this.speed += ((this.goal - this.turn) * 26 - this.speed * 8.2) * h; this.turn += this.speed * h; }
    this.globe.rotation.z = this.turn;
    this.space.obj.rotation.z = this.turn * 0.12; this.scene.backgroundRotation.set(0, 0, this.turn * 0.12);
    for (const p of PLACES) {
      const s = this.sites[p]; if (!s) continue;
      const away = Math.abs(Math.atan2(Math.sin(this.turn - SIDE[p] * STEP), Math.cos(this.turn - SIDE[p] * STEP)));
      s.root.visible = away < 1.35; if (s.root.visible) s.tick(dt, this.time, this.beat);
    }
    this.glow();
    // ---- the camera
    const v = this.view, k = 1 - Math.exp(-dt * v.ease), s = this.shot, back = 1 + Math.min(0.32, Math.abs(this.speed) * 0.085);
    v.from.lerp(TMP.set(...s.from), k); v.to.lerp(TMP.set(...s.to), k); v.fov += (s.fov - v.fov) * k;
    this.camera.position.copy(v.to).lerp(v.from, back); this.camera.position.x += Math.sin(this.time * 0.23) * 0.02 * v.from.z; this.camera.position.y += Math.sin(this.time * 0.31) * 0.008 * v.from.z;
    this.camera.fov = v.fov; this.camera.lookAt(v.to); this.camera.rotation.z += this.speed * 0.018;
    this.effects.update(dt); this.puffs.update(dt);
    before?.();
    if (cpu && this.skip++ % 3) return;
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, size = `${w} ${h} ${phone}`;
    if (size !== this.size) { this.size = size; this.space.wake(); const less = software ? 0.6 : 1; this.studio.resize(Math.round(w * less), Math.round(h * less), phone); this.camera.aspect = w / h; }
    this.camera.updateProjectionMatrix();
    this.space.update(dt, this.camera, this.studio.film.height);
    this.studio.look(v.to.x, 1, 0, Math.max(9, v.from.distanceTo(v.to) * 0.55));
    this.cullPlants();
    this.studio.render(dt);
  }
  /** Lets go of its large pictures. The next draw makes them again. */
  shrink(): void { if (this.size) { this.size = ""; this.studio.resize(2, 2); this.studio.rig.rest(); this.space.rest(); } }
  dispose(): void { this.studio.dispose(); this.space.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
const TMP = new THREE.Vector3(), AXIS = new THREE.Vector3(0, 0, 1);
