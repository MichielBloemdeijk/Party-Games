import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeSounds, playSound } from "../../../../core/client/audio.ts";
import { software } from "../../../../core/client/device.ts";
import { clock, patch } from "../../../../core/client/shade.ts";

// What the minigames with an audience share: people who jump and wave, and the noise that they make.

export interface Fan { x: number; y: number; z: number; /** Where they look, in radians. 0 is to +z. */ turn?: number; size?: number; color: string; /** What is in the air: nothing, or a big hand of foam in this colour. */ foam?: string }

/** One piece of a body. `arm` = how much it waves, `dye` = whether it takes the colour of the fan or of the hand. */
function piece(g: THREE.BufferGeometry, color: string, arm = 0, dye = 0): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g, n = o.getAttribute("position").count, c = new THREE.Color(color), col = new Float32Array(n * 3), more = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { c.toArray(col, i * 3); more[i * 2] = arm; more[i * 2 + 1] = dye; }
  o.setAttribute("color", new THREE.BufferAttribute(col, 3)); o.setAttribute("part", new THREE.BufferAttribute(more, 2)); o.deleteAttribute("uv");
  return o;
}
function shape(foam: boolean): THREE.BufferGeometry {
  const list = [
    piece(new THREE.CylinderGeometry(0.17, 0.27, 0.55, 8).translate(0, 0.3, 0), "#ffffff", 0, 1),
    piece(new THREE.SphereGeometry(0.27, 10, 8).translate(0, 0.78, 0), "#ffffff", 0, 1),
    piece(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.62, 0.5).translate(0, 0.78, 0.18), "#141830"),
    piece(new THREE.SphereGeometry(0.035, 5, 4).translate(-0.075, 0.8, 0.285), "#e6faff"), piece(new THREE.SphereGeometry(0.035, 5, 4).translate(0.075, 0.8, 0.285), "#e6faff"),
    piece(new THREE.CapsuleGeometry(0.06, 0.36, 2, 6).rotateZ(-0.5).translate(0.33, 0.72, 0), "#ffffff", 0.6, 1),
  ];
  if (foam) {
    const at = (g: THREE.BufferGeometry) => list.push(piece(g.translate(-0.36, 0, 0), "#ffffff", 1, 2));
    at(new THREE.CylinderGeometry(0.09, 0.12, 0.3, 7).translate(0, 0.78, 0)); at(new THREE.BoxGeometry(0.36, 0.36, 0.12).translate(0, 1.06, 0));
    for (let i = 0; i < 4; i++) at(new THREE.CapsuleGeometry(0.055, 0.2, 2, 5).rotateZ((1.5 - i) * 0.12).translate((i - 1.5) * 0.115, 1.33 - Math.abs(i - 1.5) * 0.035, 0)); at(new THREE.CapsuleGeometry(0.055, 0.16, 2, 5).rotateZ(0.9).translate(-0.25, 1.06, 0));
  } else list.push(piece(new THREE.CapsuleGeometry(0.06, 0.36, 2, 6).rotateZ(0.5).translate(-0.33, 0.72, 0), "#ffffff", 0.6, 1));
  const g = mergeGeometries(list)!; list.forEach((p) => p.dispose());
  return g;
}

/** A crowd. Two draw calls at most, whatever its size. */
export class Fans {
  readonly obj = new THREE.Group();
  /** 0 = they stand and look, 1 = they go mad. Falls back by itself. */
  joy = 0;
  private level = { value: 0 };
  private free: (() => void)[] = [];
  constructor(all: readonly Fan[]) {
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const foam of [false, true]) {
      const some = all.filter((f) => !!f.foam === foam); if (!some.length) continue;
      const g = shape(foam), second = new Float32Array(some.length * 3), m = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
        key: "fans", uniforms: { time: clock, joy: this.level }, attributes: "attribute vec2 part; attribute vec3 second;", head: "uniform float time, joy; varying vec3 vDye;",
        move: `float s = instanceMatrix[3].x * 1.71 + instanceMatrix[3].z * 2.37, wild = clamp(joy * 1.5 - .5 * fract(s * 3.1), 0., 1.), hop = abs(sin(time * (3.4 + fract(s) * 1.6) + s));
          float w = sin(time * (4.5 + fract(s * 1.7) * 2.5) + s * 5.) * (.05 + .2 * wild) * part.x; transformed.x += w * max(0., position.y - .5) * 1.6; transformed.y += hop * (.02 + .34 * wild) - part.x * (1. - wild) * .16; transformed.x += sin(time * 1.3 + s) * .03 * position.y;
          vDye = part.y > 1.5 ? second : vec3(1.);`,
        color: "diffuseColor.rgb *= vDye;",
      });
      g.setAttribute("second", new THREE.InstancedBufferAttribute(second, 3));
      const mesh = new THREE.InstancedMesh(g, m, some.length); mesh.frustumCulled = false;
      some.forEach((f, i) => { o.position.set(f.x, f.y, f.z); o.rotation.y = f.turn ?? 0; o.scale.setScalar(f.size ?? 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(f.color)); const k = c.clone(); c.set(f.foam ?? "#ffffff"); second[i * 3] = c.r / Math.max(0.02, k.r); second[i * 3 + 1] = c.g / Math.max(0.02, k.g); second[i * 3 + 2] = c.b / Math.max(0.02, k.b); });
      this.obj.add(mesh); this.free.push(() => { g.dispose(); m.dispose(); mesh.dispose(); });
    }
    this.obj.userData.free = () => this.free.forEach((f) => f());
  }
  cheer(joy = 1): void { this.joy = Math.max(this.joy, joy); }
  update(dt: number): void { this.joy = Math.max(0, this.joy - dt * 0.45); this.level.value += (this.joy - this.level.value) * Math.min(1, dt * 9); if (software) this.obj.position.y = Math.abs(Math.sin(clock.value * 6)) * 0.12 * this.level.value; }
}
/** Colours for people who should not be brighter than the players. */
export const CROWD = ["#7a5f8e", "#5b6f9c", "#8a6470", "#4f7f86", "#8d7a5c", "#6a5aa0", "#7d6a62", "#54708a"];

// ---------------------------------------------------------------- noise

type Wave = (t: number, noise: () => number) => number;
const TAU = Math.PI * 2, sine = (f: number, t: number) => Math.sin(TAU * f * t), fade = (t: number, k: number) => Math.exp(-t * k), saw = (f: number, t: number) => ((f * t) % 1) * 2 - 1;
/** Noise with the high tones taken away, or only the middle ones. */
const low = (k: number) => { let v = 0; return (n: number) => (v += (n - v) * k); };
const MAKE = {
  /** A line that jumps through glass. */
  crack: [0.3, () => (t, n) => [0, 0.05, 0.085, 0.16].reduce((s, a, i) => s + (t > a ? (n() * 0.7 + sine(2300 + i * 420, t - a) * 0.5) * fade(t - a, 95) : 0), 0) * 0.8],
  /** A whole pane that goes to pieces, and the pieces that fall. */
  shatter: [1.3, () => { const bits = Array.from({ length: 26 }, (_, i) => [0.02 + i * 0.022 + ((i * 7) % 5) * 0.013, 2100 + ((i * 977) % 3700)]), l = low(0.35); return (t, n) => { let s = (n() - l(n())) * fade(t, 13) * 0.8; for (const [a, f] of bits) if (t > a && t < a + 0.25) s += sine(f, t - a) * fade(t - a, 24) * 0.16; return s; }; }],
  /** Steel that gives way. */
  groan: [1.2, () => { const l = low(0.06); return (t, n) => (l(n()) * 3 + saw(58 + 14 * Math.sin(t * 7) - t * 16, t) * 0.28 + sine(171 - t * 40, t) * 0.2) * Math.sin(Math.PI * Math.min(1, t / 1.2)) * 0.8; }],
  /** Many people at once: happy, and shocked. */
  roar: [1.9, () => { const a = low(0.16), b = low(0.05); return (t, n) => { const x = n(); return (a(x) - b(x)) * (1 + 0.35 * sine(5.3, t) + 0.25 * sine(8.1, t)) * Math.min(1, t * 9) * fade(Math.max(0, t - 0.5), 2.4) * 1.7; }; }],
  ooh: [1.1, () => { const a = low(0.1); return (t, n) => { const f = 330 - 130 * t; let v = 0; for (const k of [0.97, 1, 1.034, 1.26, 0.8]) v += saw(f * k, t); return a(v * 0.22 + n() * 0.35) * Math.sin(Math.PI * Math.min(1, t / 1.1)) * 1.3; }; }],
  /** A foam hand that hits a face. */
  smack: [0.4, () => { const l = low(0.4); return (t, n) => n() * fade(t, 48) * 1.1 + l(n()) * fade(t, 13) * 0.8 + sine(150 - t * 160, t) * fade(t, 12) * 0.9; }],
  boing: [0.6, () => (t) => sine(150 + 70 * Math.sin(t * 34) * fade(t, 5) + 60 * t, t) * fade(t, 6) * 0.7],
  swing: [0.34, () => { const a = low(0.3), b = low(0.08); return (t, n) => { const x = n(); return (a(x) - b(x)) * Math.sin(Math.PI * Math.min(1, t / 0.34)) ** 2 * 1.4; }; }],
  bell: [1.6, () => (t) => (sine(784, t) + sine(1177, t) * 0.6 + sine(2093, t) * 0.4 + sine(2637, t) * 0.25) * fade(t, 3) * 0.42],
  /** A nose that grows. */
  grow: [0.55, () => (t) => sine(240 + 900 * t * t + 24 * sine(17, t), t) * Math.sin(Math.PI * Math.min(1, t / 0.55)) * 0.5],
  /** A flash that fills itself with power. */
  charge: [1, () => (t) => sine(900 + 5200 * t * t, t) * 0.12 * t],
} satisfies Record<string, [number, () => Wave]>;
export type Noise = keyof typeof MAKE;
const made = new Map<Noise, AudioBuffer[]>();
export function noise(name: Noise, near = 1, speed = 1): void {
  if (near < 0.02) return;
  let list = made.get(name);
  if (!list?.length) { const [time, make] = MAKE[name] as [number, () => Wave]; made.set(name, (list = makeSounds((rate) => { const wave = make(); return Float32Array.from({ length: Math.floor(rate * time) }, (_, i) => Math.max(-1, Math.min(1, wave(i / rate, () => Math.random() * 2 - 1)))); }, 2))); }
  playSound(list, near * 0.8, speed);
}
