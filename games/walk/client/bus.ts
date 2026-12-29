import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import { buttonAt, buttonsFor, seatAt } from "../move.ts";
import { AIR } from "./air.ts";
import { Sign, farSide, floorPicture } from "./inside.ts";
import { G, drawn, mat, paint, put, still } from "./shapes.ts";
import { Meter } from "./meter.ts";
import { release } from "./release.ts";

const B = G.box, S = G.ball, T = G.tube;
const ease = (v: number, to: number, k: number, dt: number) => v + (to - v) * (1 - Math.exp(-k * dt));
/** How high the floor is above the road. */
export const FLOOR = 1.15;
const SIDE = drawn(1024, (g, s) => { g.scale(1, 8.04); g.fillStyle = "#f6e8c8"; g.textBaseline = "middle"; g.font = "900 58px system-ui, sans-serif"; g.textAlign = "left"; g.fillText("THE LAST BUS", 20, s / 16.08); g.font = "800 27px system-ui, sans-serif"; g.fillText("Hold on. Or not.", 640, s / 16.08 + 2); });

function rod(to: THREE.Object3D, m: THREE.Material, a: [number, number, number], b: [number, number, number], r: number, shadow = false): THREE.Mesh {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), o = put(to, T, m, 0, 0, 0, [r, d.length(), r], shadow); o.position.copy(p).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o;
}
/** What there is to see at one wheel. */
export interface SeatLook { color: string; /** How full the wheel is. */ charge: number; /** Nobody can pull them out yet. */ safe: boolean; /** The driver winds up for a swing to this side. */ wind: number; pull: number; puller: string; steer: number; /** Which way it leans, from -1 to 1. */ lean: number }
export interface Mood { eye: THREE.Quaternion;
  speed: number; /** The buttons that are lit, and the one that was pressed. */ lit: readonly number[]; pressed: number;
  /** How much the button gives, from 0 to 1. */ heat: number; /** How hard it brakes, from 0 to 1. */ brake: number; seats: readonly SeatLook[];
  /** The walls at the side are gone. */ open: boolean; /** Colour of whoever holds each pole, or "". */ holders: readonly string[]; /** Hold on, everybody! */ alarm: boolean; ice: boolean;
}
interface Button { group: THREE.Group; box: THREE.Group; top: THREE.Mesh; glow: THREE.MeshStandardMaterial; ring: THREE.Mesh; beam: THREE.Mesh; push: number; up: number }
interface Place { wheel: THREE.Group; grown: number; charge: Meter; pull: Meter; arrow: THREE.Mesh; empty: THREE.Mesh; at: number; dir: number }

/**
 * The last bus, after its roof blew off. A wide wooden floor, yellow poles, straps on a rail, a wheel that everybody wants, and red buttons.
 * +x is its front and the middle of its floor is at 0. Everything that leans is in `deck`, and the people stand in there too.
 */
export class Bus {
  readonly obj = new THREE.Group(); readonly deck = new THREE.Group();
  /** Front tyre on the right, along and across the bus. */
  readonly frontWheel = new THREE.Vector2();
  private made = ""; private wheels: THREE.Object3D[] = []; private straps: THREE.Group[] = []; private buttons: Button[] = []; private rings: THREE.Mesh[] = []; private walls: { o: THREE.Object3D; side: number; v: THREE.Vector3; gone: number }[] = [];
  private lids: THREE.Group[] = []; private places: Place[] = []; private ice!: THREE.Mesh; private driver = new THREE.Group(); private head = new THREE.Group(); private brows: THREE.Mesh[] = []; private jaw!: THREE.Mesh; private arrow!: THREE.Mesh;
  readonly light = new THREE.SpotLight("#ffe0a4", 0, 60, 0.62, 0.75, 1.15);
  /** Leaning forward and to the right, on springs, and the same for the straps. */
  private nose = 0; private noseV = 0; private tip = 0; private tipV = 0; private sx = 0; private svx = 0; private sy = 0; private svy = 0; shout = 0;
  readonly sign = new Sign(); private stems = new THREE.Group(); private grown = 1; private grownV = 0; private sprouts = 9;
  /** The driver throws the wheel around: the harder, the further it tips and the higher the rings fly. */
  kick(way: number, power: number): void { this.tipV += way * power * power * 3.4; this.svy += way * power * 11; }
  /** How far the bus leans over, for what slides on its floor. */
  get leaning(): number { return this.tip; }
  /** All poles jump out of the floor. */
  sprout(): void { this.grown = this.grownV = this.sprouts = 0; }
  constructor() { this.deck.add(this.sign.obj); this.sign.say("13  NOWHERE"); this.obj.add(this.deck); this.deck.position.y = FLOOR; }

  private torn = 0; private beat = 0;
  /** A wheel for whoever took it along. The bus gets another one when somebody sits down. */
  spare(): THREE.Group { const o = new THREE.Group(), w = this.places[0]?.wheel.clone(); if (w) { w.position.set(0, 0, 0); w.rotation.set(0, 0, 1); w.scale.setScalar(1); w.visible = true; o.add(w); } this.torn = 1.3; return o; }

  /** Builds it again when it has another size. */
  build(long: number, wide: number, poles: readonly (readonly [number, number])[], wheels: number): void {
    const key = `${long} ${wide} ${wheels} ${poles.join()}`; if (key === this.made) return; this.made = key;
    for (const o of [...this.deck.children, ...this.obj.children.filter((c) => c !== this.deck)]) if (!o.userData.hero) { release(o); o.removeFromParent(); }
    this.wheels = []; this.straps = []; this.buttons = []; this.rings = []; this.walls = []; this.lids = []; this.places = []; this.brows = []; this.stems = new THREE.Group(); this.driver = new THREE.Group(); this.head = new THREE.Group();
    const D = this.deck, f = new THREE.Group(), hx = long / 2, hy = wide / 2, NOSE = 1.75;
    const red = mat("#d2413a", { rough: 0.32 }), deep = mat("#8f2830", { rough: 0.4 }), cream = mat("#f6e8c8", { rough: 0.4 }), dark = mat("#221f2e", { rough: 0.5 }), chrome = mat("#d3d6e2", { metal: 0.8, rough: 0.22 }), slab = mat("#6d889e"), pole = mat("#f2b83c", { rough: 0.35 }), rubber = mat("#38344a");
    D.add(f);
    // Below the floor
    put(f, bevel(long + 0.1, 0.62, wide + 0.12, 0.16), red, 0, -0.36, 0); put(f, bevel(long + 0.2, 0.1, wide + 0.24, 0.04), cream, 0, -0.06, 0); put(f, bevel(long - 0.2, 0.3, wide - 0.1, 0.08), deep, 0, -0.72, 0);
    const seats = Array.from({ length: wheels }, (_, i) => seatAt(i, long)), picture = floorPicture(long, wide, seats), cover = new THREE.MeshStandardMaterial({ map: picture, roughness: 0.55 }); put(f, bevel(long - 0.02, 0.06, wide - 0.02, 0.02), slab, 0, 0, 0);
    const floor = put(D, new THREE.PlaneGeometry(long - 0.04, wide - 0.04).rotateX(-Math.PI / 2), cover, 0, 0.034, 0, 1, false); floor.userData.free = () => { picture.dispose(); cover.dispose(); floor.geometry.dispose(); };
    // Low walls. They come off in the end.
    for (const s of [-1, 1]) {
      const w = new THREE.Group(), gap = 1.3; if (s < 0) { farSide(w, long, 0); w.position.set(0, 0, -hy - 0.02); D.add(still(w, true)); this.walls.push({ o: w, side: s, v: new THREE.Vector3(), gone: 0 }); continue; }
      for (const k of [-1, 1]) { const l = hx - gap, x = k * (gap + l / 2); put(w, bevel(l, 0.42, 0.13, 0.05), red, x, 0.2, 0); put(w, bevel(l + 0.04, 0.09, 0.2, 0.04), cream, x, 0.44, 0); for (let i = 0; i < 3; i++) put(w, bevel(0.1, 0.4, 0.1, 0.03), red, x + (i - 1) * l * 0.42, 0.62 - i * 0.05, 0); }
      const name = put(w, new THREE.PlaneGeometry(Math.min(3.9, hx - gap - 0.2), 0.42), new THREE.MeshStandardMaterial({ map: SIDE, transparent: true, roughness: 0.4, emissive: "#f6e8c8", emissiveMap: SIDE, emissiveIntensity: 0.45 }), -(gap + (hx - gap) / 2), 0.2, s * 0.075, 1, false); name.rotation.y = s > 0 ? 0 : Math.PI;
      w.position.set(0, 0, s * (hy + 0.02)); D.add(w); this.walls.push({ o: w, side: s, v: new THREE.Vector3(), gone: 0 });
    }
    for (const s of [1]) for (const e of [-1, 1]) { put(f, bevel(0.3, 0.5, 0.3, 0.08), red, e * (hx - 0.1), 0.2, s * (hy - 0.1)); put(f, S, mat("#ffb347", { glow: 1 }), e * (hx - 0.1), 0.5, s * (hy - 0.1), [0.1, 0.08, 0.1], false); }
    // The nose, with the driver in front of everybody
    put(f, bevel(NOSE, 0.72, wide * 0.92, 0.22), red, hx + NOSE / 2 - 0.05, -0.38, 0); put(f, bevel(NOSE - 0.1, 0.08, wide * 0.93, 0.03), cream, hx + NOSE / 2 - 0.05, -0.02, 0); put(f, bevel(0.24, 0.24, wide * 0.96, 0.09), chrome, hx + NOSE, -0.68, 0);
    put(f, bevel(0.5, 0.28, wide * 0.8, 0.08), dark, hx + NOSE - 0.42, 0.1, 0);
    for (const z of [-1, 1]) {
      put(f, puck(0.4, 0.24, 0.08, 28).clone().rotateZ(-Math.PI / 2), chrome, hx + NOSE - 0.02, -0.22, z * wide * 0.33);
      put(D, new THREE.SphereGeometry(0.3, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.8, 1.25) }), hx + NOSE + 0.02, -0.22, z * wide * 0.33, [0.6, 1, 1], false);
      const lid = new THREE.Group(); put(lid, new THREE.SphereGeometry(0.35, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0, 0, [0.66, 1, 1], false); lid.position.set(hx + NOSE + 0.03, -0.22, z * wide * 0.33); D.add(lid); this.lids.push(lid);
      put(f, bevel(0.05, 0.26, 0.24, 0.02), mat("#ff3a30", { glow: 1.3 }), -hx - 0.06, -0.34, z * wide * 0.4, 1, false);
      const m: [number, number, number] = [hx + NOSE - 0.2, 1.1, z * (hy + 0.3)]; rod(f, dark, [hx + NOSE - 0.5, 0.05, z * hy * 0.9], m, 0.03); put(f, bevel(0.11, 0.5, 0.32, 0.05), red, ...m);
    }
    // Poles, straps on a rail along both sides of the middle
    poles.forEach(([x, y]) => {
      const P = this.stems; rod(P, pole, [x, 0, y], [x, 2.2, y], 0.095, true); put(P, S, pole, x, 2.24, y, 0.17); for (const h of [0.5, 1.75]) put(P, G.coin, cream, x, h, y, [0.115, 0.1, 0.115], false); put(f, G.coin, chrome, x, 0.05, y, [0.2, 0.08, 0.2]);
      const ring = put(D, new THREE.RingGeometry(0.46, 0.58, 36).rotateX(-Math.PI / 2), paint("#ffffff", 0.3).clone(), x, 0.05, y, 1, false); this.rings.push(ring);
    });
    D.add(still(this.stems, true));
    for (const s of [-1]) {
      const z = s * hy * 0.98; for (const e of [-1, 1]) rod(f, chrome, [e * (hx - 0.12), 0, z], [e * (hx - 0.12), 2.5, z], 0.04); rod(f, chrome, [-hx + 0.3, 2.5, z], [hx - 0.3, 2.5, z], 0.026);
      const k = Math.floor(long / 1.5); for (let i = 0; i < k; i++) { const g = new THREE.Group(); put(g, B, rubber, 0, -0.17, 0, [0.05, 0.34, 0.08], false); put(g, G.ring, cream, 0, -0.45, 0, [0.16, 0.4, 0.16], false).rotation.x = Math.PI / 2; g.position.set(-hx + 0.9 + (i * (long - 1.8)) / Math.max(1, k - 1), 2.5, z); D.add(g); this.straps.push(g); }
    }
    // The wheels lift with the body when the bus tips forward under braking.
    this.frontWheel.set(hx - 0.6, hy - 0.05);
    for (const w of long > 15 ? [-hx + 1.7, -hx * 0.28, this.frontWheel.x] : [-hx + 1.7, this.frontWheel.x]) for (const s of [-1, 1]) { const o = new THREE.Group(); put(o, puck(0.52, 0.36, 0.1, 28).clone().rotateX(Math.PI / 2), dark); put(o, T, cream, 0, 0, s * 0.165, [0.31, 0.05, 0.31]).rotation.x = Math.PI / 2; for (let i = 0; i < 5; i++) put(o, S, chrome, Math.cos(i * 1.257) * 0.15, Math.sin(i * 1.257) * 0.15, s * 0.2, 0.04, false); still(o); o.position.set(w, 0.52 - FLOOR, s * this.frontWheel.y); D.add(o); this.wheels.push(o); }
    // Red buttons on a post, like the ones on every bus. They are small until one lights up.
    for (let i = 0; i < buttonsFor(wheels); i++) {
      const [x, y] = buttonAt(i, long, wide, wheels), g = new THREE.Group(), box = new THREE.Group(), glow = new THREE.MeshStandardMaterial({ color: "#8a2f2c", emissive: "#ff1408", emissiveIntensity: 0, roughness: 0.3 });
      rod(g, chrome, [0, 0, 0], [0, 0.8, 0], 0.07); put(g, G.coin, chrome, 0, 0.04, 0, [0.2, 0.06, 0.2]); put(box, G.coin, pole, 0, 0, 0, [0.42, 0.2, 0.42]); put(box, G.coin, cream, 0, 0.09, 0, [0.38, 0.06, 0.38]);
      const top = put(box, new THREE.SphereGeometry(0.31, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glow, 0, 0.11, 0, [1, 0.75, 1]); box.position.y = 0.84; g.add(box);
      const ring = put(g, new THREE.RingGeometry(1.12, 1.32, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff4a30", transparent: true, opacity: 0, depthWrite: false }), 0, 0.055, 0, 1, false);
      const beam = put(g, new THREE.CylinderGeometry(0.5, 0.42, 5, 20, 1, true).translate(0, 2.5, 0), new THREE.MeshBasicMaterial({ color: "#ff5a34", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, map: BEAM }), 0, 1.1, 0, 1, false);
      g.position.set(x, 0, y); D.add(g); this.buttons.push({ group: g, box, top, glow, ring, beam, push: 0, up: 0 });
    }
    // The wheel, and a worn seat behind it. The second one looks out of the back.
    for (let i = 0; i < wheels; i++) {
      const [x, y] = seatAt(i, long), dir = i ? -1 : 1, plush = mat("#3f7a6c"), back = mat("#d98a3a");
      put(f, puck(0.78, 0.2, 0.07, 32), deep, x, 0.1, y); put(f, puck(0.68, 0.22, 0.07, 32), mat("#ffc93d", { rough: 0.4 }), x, 0.2, y); put(f, T, chrome, x, 0.42, y, [0.12, 0.3, 0.12]); put(f, bevel(0.68, 0.2, 0.84, 0.09), plush, x - dir * 0.05, 0.64, y); put(f, bevel(0.16, 0.6, 0.84, 0.07), back, x - dir * 0.42, 0.94, y); put(f, bevel(0.12, 0.2, 0.4, 0.06), plush, x - dir * 0.42, 1.3, y);
      rod(f, dark, [x + dir * 0.86, 0, y], [x + dir * 0.58, 1.1, y], 0.06); put(f, bevel(0.24, 0.62, 1.5, 0.08), dark, x + dir * 0.96, 0.31, y); for (const [k, z] of [-0.45, 0, 0.45].entries()) put(f, G.coin, mat(["#7fe8ff", "#ffcf4a", "#ff6a5a"][k], { glow: 0.6 }), x + dir * 0.95, 0.63, y + z, [0.12, 0.05, 0.12], false);
      const w = new THREE.Group(); put(w, G.ring, dark, 0, 0, 0, [0.4, 0.62, 0.4]); put(w, B, dark, 0, 0, 0, [0.74, 0.05, 0.08], false); put(w, B, dark, 0, 0, 0, [0.08, 0.05, 0.4], false); put(w, G.coin, mat("#ffcf4a", { glow: 0.6 }), 0, 0.03, 0, [0.12, 0.08, 0.12], false);
      w.position.set(x + dir * 0.5, 1.2, y); w.rotation.order = "ZYX"; w.rotation.z = dir * 0.85; D.add(w);
      const charge = new Meter(D, 1.06, 0.2, 0.45), pull = new Meter(D, 0.78, 0.26, 0.7), empty = put(D, new THREE.CylinderGeometry(0.7, 0.55, 5, 24, 1, true).translate(0, 2.5, 0), new THREE.MeshBasicMaterial({ color: "#ffe28a", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, map: BEAM }), x, 0.3, y, 1, false);
      charge.obj.position.set(x, 0.06, y); pull.obj.position.set(x - dir * 0.05, 1.98, y); pull.obj.renderOrder = 8; (pull.obj.material as THREE.ShaderMaterial).depthTest = false;
      const arrow = put(D, lanes(wheels > 1 ? 3 : 4, (wheels > 1 ? 0.46 : 0.8) * long), new THREE.MeshBasicMaterial({ map: ARROW, transparent: true, opacity: 0, depthWrite: false }), 0, 0.06, 0, 1, false);
      this.places.push({ wheel: still(w), grown: 1, charge, pull, arrow, empty, dir, at: wheels > 1 ? dir * long * 0.24 : 0 });
    }
    this.ice = put(D, new THREE.PlaneGeometry(long - 0.1, wide - 0.1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#bfe6ff", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.62, depthWrite: false }), 0, 0.045, 0, 1, false); this.ice.receiveShadow = true; this.ice.visible = false;
    // An arrow on the floor, as soon as the bell rings.
    this.arrow = put(D, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ARROW, transparent: true, opacity: 0, depthWrite: false, color: new THREE.Color(1.6, 1.3, 0.7) }), 0, 0.06, 0, 1, false);
    still(f, true);
    this.makeDriver(hx + 0.62, wide * -0.32);
    if (!software) { this.light.position.set(hx + NOSE, 1.2, 0); this.light.target.position.set(hx + 16, 0, 0); this.obj.add(this.light, this.light.target); }
  }
  /** A moustache, no cap, and no patience left. */
  private makeDriver(x: number, z: number): void {
    const d = this.driver, h = this.head, blue = mat("#2c3f78"), skin = mat("#e6a681"), dark = mat("#2a1f28"), b = new THREE.Group();
    put(b, G.plush, blue, 0, 0.1, 0, [0.5, 0.78, 0.8]); put(b, G.plush, mat("#f4f1ea"), 0.2, 0.3, 0, [0.16, 0.3, 0.24], false); put(b, B, mat("#cf3f36"), 0.29, 0.2, 0, [0.03, 0.3, 0.09], false); put(b, G.plush, dark, -0.3, 0.1, 0, [0.16, 1.1, 0.7]);
    for (const s of [-1, 1]) { rod(b, blue, [0.02, 0.34, s * 0.4], [0.28, 0.08, s * 0.44], 0.095); rod(b, blue, [0.28, 0.08, s * 0.44], [0.53, 0.26, s * 0.27], 0.085); put(b, S, skin, 0.58, 0.29, s * 0.25, 0.1, false); } still(b); d.add(b);
    const f = new THREE.Group(); put(f, S, skin, 0, 0, 0, [0.31, 0.34, 0.31]); put(f, S, skin, 0.31, -0.04, 0, [0.12, 0.1, 0.11], false);
    for (const s of [-1, 1]) { put(f, S, skin, 0, -0.02, s * 0.31, [0.08, 0.11, 0.06], false); put(f, S, mat("#ffffff"), 0.24, 0.05, s * 0.115, [0.06, 0.085, 0.08], false); put(f, S, dark, 0.292, 0.045, s * 0.115, [0.018, 0.042, 0.04], false); put(f, G.plush, dark, 0.3, -0.13, s * 0.1, [0.1, 0.1, 0.24], false).rotation.x = s * 0.35; }
// Somebody has his cap, so there is only a bald head, and what is left around it.
    for (let k = 0; k < 7; k++) { const a = Math.PI * 0.5 + (k / 6) * Math.PI; put(f, S, mat("#8a8494"), Math.cos(a) * 0.27, 0.03 + Math.sin(k * 2.1) * 0.02, Math.sin(a) * 0.29, [0.1, 0.12, 0.1], false); } for (const z of [-0.05, 0.04]) rod(f, mat("#8a8494"), [0, 0.32, z], [-0.1, 0.45, z * 2.4], 0.012); still(f); h.add(f);
    this.jaw = put(h, S, mat("#5a1420"), 0.27, -0.22, 0, [0.07, 0.02, 0.1], false); for (const s of [-1, 1]) this.brows.push(put(h, G.plush, dark, 0.27, 0.145, s * 0.115, [0.05, 0.045, 0.15], false));
    h.position.set(0.06, 0.7, 0); d.add(h); d.position.set(x, 0.28, z); d.scale.setScalar(1.12); this.deck.add(d);
  }
  update(m: Mood, dt: number, now: number): void {
    const h = Math.min(dt, 0.03), F = m.brake, side = m.seats.reduce((n, q) => n + q.lean, 0) / Math.max(1, m.seats.length) * (m.seats.length > 1 ? 1.3 : 1), wind = m.seats.reduce((n, q) => n + q.wind, 0) / Math.max(1, m.seats.length), [, wide] = this.made.split(" ").map(Number);
    for (const w of this.wheels) w.rotation.z -= (m.speed / 0.52) * dt;
    // The bus tips. The camera never does.
    this.noseV += ((-F * 0.17 - this.nose) * 130 - this.noseV * 11) * h; this.nose += this.noseV * h; this.sign.update(dt); this.torn = Math.max(0, this.torn - dt);
    if ((this.sprouts += dt) < 4) { this.grownV += ((this.sprouts > 0.25 ? 1 : 0) - this.grown) * 190 * h - this.grownV * 11 * h; this.grown = Math.max(0.01, this.grown + this.grownV * h); this.stems.scale.y = this.grown; } else this.stems.scale.y = 1;
    this.tipV += ((side * 0.34 - wind * 0.1 - this.tip) * 170 - this.tipV * 10) * h; this.tip += this.tipV * h;
    this.deck.rotation.z = this.nose + Math.sin(now * 2.1) * 0.004; this.deck.rotation.x = this.tip + Math.sin(now * 1.3) * 0.005;
    this.deck.position.y = FLOOR + Math.sin(now * 31) * 0.005 + Math.abs(Math.sin(now * 2.3)) ** 8 * 0.04 + Math.abs(this.nose) * this.frontWheel.x + Math.abs(this.tip) * this.frontWheel.y;
    this.svx += ((F * 1.25 - this.sx) * 70 - this.svx * 5) * h; this.sx += this.svx * h; this.svy += ((side * 1.25 - this.sy) * 70 - this.svy * 5) * h; this.sy += this.svy * h;
    this.straps.forEach((s, i) => { s.rotation.z = this.sx + Math.sin(now * 3 + i) * 0.05; s.rotation.x = -this.sy + Math.sin(now * 2.4 + i * 2) * 0.05; });
    this.beat += dt * (8 + m.heat * 22);
    this.buttons.forEach((b, i) => {
      const lit = m.lit.includes(i), hit = m.pressed === i, beat = 0.5 + 0.5 * Math.sin(this.beat);
      b.push = ease(b.push, hit ? 1 : 0, 30, dt); b.up = ease(b.up, lit || hit ? 1 : 0, 12, dt); b.top.scale.y = 0.75 - b.push * 0.5;
      b.glow.emissiveIntensity = hit ? 1.5 : lit ? 0.6 + beat * (0.5 + m.heat * 0.7) : 0; b.glow.color.set(lit || hit ? "#e01b10" : "#8a2f2c"); b.box.scale.setScalar(0.72 + b.up * (0.5 + (lit ? beat * 0.12 + m.heat * 0.34 : 0)));
      (b.ring.material as THREE.MeshBasicMaterial).opacity = b.up * (lit ? 0.6 + beat * 0.35 : 0.3); b.ring.scale.setScalar(0.6 + b.up * (0.4 + (lit ? m.heat * 0.3 : 0)));
      const l = b.beam.material as THREE.MeshBasicMaterial; l.opacity = ease(l.opacity, lit ? 0.75 : 0, 14, dt); b.beam.visible = l.opacity > 0.01;
    });
    this.places.forEach((p, i) => {
      const q = m.seats[i]; if (!q) return;
      p.wheel.rotation.y = -q.steer * p.dir; p.grown = ease(p.grown, this.torn > 0 && !q.color ? 0 : 1, this.torn > 0 && !q.color ? 60 : 9, dt); p.wheel.visible = p.grown > 0.03; p.wheel.scale.setScalar(p.grown);
      // Full and red: come closer and you fly. Empty and green: now!
      p.charge.obj.visible = !!q.color; if (q.color) p.charge.set(Math.max(0.02, q.charge), q.safe ? "#8fc4ff" : q.charge > 0.97 ? "#ff4030" : q.charge > 0.5 ? "#ff9a3c" : "#6dff7a", q.charge > 0.97 ? 1.3 + Math.sin(now * 20) * 0.35 : 1.25);
      p.pull.obj.visible = q.pull > 0.02; if (p.pull.obj.visible) { p.pull.set(q.pull, q.puller, 1.5); p.pull.obj.quaternion.copy(this.deck.getWorldQuaternion(QA).invert()).multiply(m.eye).multiply(QB); p.pull.obj.scale.setScalar(0.78 + (q.pull > 0.6 ? Math.sin(now * 26) * 0.05 : 0)); }
      const e = p.empty.material as THREE.MeshBasicMaterial; e.opacity = ease(e.opacity, q.color ? 0 : 0.55 + Math.sin(now * 8) * 0.2, 10, dt); p.empty.visible = e.opacity > 0.02;
      const a = p.arrow.material as THREE.MeshBasicMaterial, on = Math.abs(q.lean) > 0.05 && !m.alarm && !F; a.opacity = ease(a.opacity, on ? 0.8 : 0, on ? 20 : 34, dt); p.arrow.visible = a.opacity > 0.02;
      if (on) { const w = Math.sign(q.lean); a.color.set(q.color || "#ffd98a").multiplyScalar(1.4); p.arrow.rotation.y = -w * Math.PI / 2; p.arrow.position.set(p.at, 0.062, w * ((now * 3) % 0.7)); p.arrow.scale.set(wide * 0.5, 1, 1); }
    });
    this.rings.forEach((r, i) => { const c = r.material as THREE.MeshBasicMaterial, who = m.holders[i], beat = Math.sin(now * 22) * 0.5 + 0.5; c.color.set(who || (m.alarm ? "#6dff7a" : "#ffe9b0")); c.opacity = who ? 0.95 : m.alarm ? 0.6 + beat * 0.4 : 0.35; r.scale.setScalar(who ? 1.12 : m.alarm ? 1.2 + beat * 0.25 : 1); });
    const a = this.arrow.material as THREE.MeshBasicMaterial; a.opacity = ease(a.opacity, F > 0 ? 0.85 : 0, 18, dt); this.arrow.visible = a.opacity > 0.02; this.arrow.position.set((now * 3) % 0.8, 0.06, 0); this.arrow.scale.set(4.4, 1, 2.6);
    this.ice.visible = m.ice;
    // The walls fly off and stay behind.
    for (const w of this.walls) {
      if (!m.open) { w.gone = 0; w.o.visible = true; w.o.rotation.set(0, 0, 0); w.o.position.set(0, 0, w.side * (wide / 2 + 0.02)); continue; }
      if (!w.gone) w.v.set(-2, 5, w.side * 6); w.gone += dt; if (w.gone > 2.4) { w.o.visible = false; continue; }
      w.v.y -= 13 * dt; w.v.x -= 7 * dt; w.o.position.addScaledVector(w.v, dt); w.o.rotation.x += w.side * 3 * dt; w.o.rotation.y += w.side * 0.8 * dt;
    }
    // The driver
    this.shout = Math.max(0, this.shout - dt); const mad = this.shout > 0 || F > 0;
    this.head.rotation.y = ease(this.head.rotation.y, this.shout > 0 ? 2.5 : Math.sin(now * 0.4) * 0.25 + (m.seats[0]?.color ? -0.5 : 0), 13, dt); this.head.rotation.z = this.shout > 0 ? Math.sin(now * 34) * 0.07 : Math.sin(now * 1.7) * 0.03; this.jaw.scale.y = ease(this.jaw.scale.y, this.shout > 0 ? 0.05 + Math.abs(Math.sin(now * 19)) * 0.08 : 0.015, 30, dt);
    this.brows.forEach((b, i) => { b.rotation.x = (i ? 1 : -1) * (mad ? -0.55 : 0.1); }); this.driver.rotation.z = -F * 0.3;
    this.lids.forEach((l, i) => { l.rotation.z = ease(l.rotation.z, F > 0.4 ? 0.5 : -0.35, 12, dt); l.rotation.x = (i ? -1 : 1) * (mad ? -0.4 : 0.15); });
    this.light.intensity = 40 + AIR.night.value * 66;
  }
}
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const BEAM = drawn(64, (g, s) => { const l = g.createLinearGradient(0, 0, 0, s); l.addColorStop(0, "#0000"); l.addColorStop(1, "#ffffffcc"); g.fillStyle = l; g.fillRect(0, 0, s, s); });
/** Arrows next to each other over this many metres. */
function lanes(n: number, long: number): THREE.BufferGeometry { return mergeGeometries(Array.from({ length: n }, (_, i) => new THREE.PlaneGeometry(1, 1.5).rotateX(-Math.PI / 2).translate(0, 0, ((i + 0.5) / n - 0.5) * long)))!; }
const ARROW = drawn(256, (g, s) => { g.fillStyle = "#fff"; for (let i = 0; i < 3; i++) { const x = s * (0.08 + i * 0.29); g.globalAlpha = 0.35 + i * 0.3; g.beginPath(); g.moveTo(x, s * 0.12); g.lineTo(x + s * 0.13, s * 0.12); g.lineTo(x + s * 0.32, s * 0.5); g.lineTo(x + s * 0.13, s * 0.88); g.lineTo(x, s * 0.88); g.lineTo(x + s * 0.19, s * 0.5); g.closePath(); g.fill(); } });
