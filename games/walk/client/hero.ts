import * as THREE from "three";
import { loadModel } from "../../../core/client/download.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ModernBody, loadModels } from "../../../core/client/models.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

/** What a character is doing. `arms` replaces what the arms do, for carrying and holding on. */
export interface HeroPose {
  dt: number; speed: number; aim: number; size: number; flash: number;
  /** stand = standing or walking, fall = arms and legs in the air, sit = legs still, cheer = waving. */
  body: "stand" | "fall" | "sit" | "cheer";
  arms?: "hold" | "up";
  /** Leaning over in the walking direction, in radians. Falls over at 1.5. */
  lean?: number;
  /** Turning around its own axis, on top of `aim`. */
  spin?: number;
  /** Leaning over sideways, in radians. Positive is to the right. */
  roll?: number;
  /** 0 = all muscles work, 1 = none do: arms, legs and head go wherever they like. */
  limp?: number;
  /** 0 = fresh, 1 = the longest evening of your life. */
  tired?: number;
  /** How far on the ground, from 0 to 1. */
  lying?: number;
  /** How much the road goes up in front of them. */
  slope?: number;
  /** Somebody to hold on to: on which side they are (1 is right), where their shoulder is, and if this one has the arm around them. */
  friend?: { side: number; at: THREE.Vector3; over: boolean } | null;
  /** Where to look, to the left or right in radians. */
  look?: number;
  /** Something in one hand to eat. */
  eat?: boolean;
  /** Both hands go here, in the world: on a counter, or up in the air. */
  hands?: THREE.Vector3 | null;
  /** Arms and legs go exactly here, for everything that no animation has. */
  limbs?: Limbs | null;
}
/** Where feet and hands are, left and right, seen from the body: x ahead, y up from the floor, z to the right, for a size of 1. Too far is fine, then they are stretched. */
export interface Limbs {
  feet?: [THREE.Vector3, THREE.Vector3]; hands?: [THREE.Vector3, THREE.Vector3]; /** The hands in the world instead. */ grab?: [THREE.Vector3, THREE.Vector3];
  /** How far the knees go down, how far the back and the head bend forward, and how wide the eyes are. */
  crouch?: number; bend?: number; head?: number; wide?: number;
}
export type Act = "throw" | "hit" | "land" | "back";

const SPARE = new THREE.Vector3();
const RIG = 0.66, UPPER = /^(spine|chest|upperarm|lowerarm|wrist|hand|head)/;
/** Longer legs than the model has, or nobody can walk with them. In the size of the model. */
const THIGH = 0.36, SHIN = 0.29, ANKLE = 0.15, HIPS = 0.62;
type Part = "idleLow" | "idleUp" | "hold" | "wave" | "fall" | "cheer" | "throw" | "hit" | "land";
const PARTS: Record<Part, [clip: string, half?: "up" | "low"]> = {
  idleLow: ["Idle", "low"], idleUp: ["Idle", "up"], hold: ["2H_Ranged_Aiming", "up"], wave: ["Cheer", "up"],
  fall: ["Jump_Idle"], cheer: ["Cheer"], throw: ["Throw", "up"], hit: ["Hit_A", "up"], land: ["Jump_Land"],
};
const NAMES = ["hips", "spine", "chest", "head", "upperlegl", "lowerlegl", "footl", "upperlegr", "lowerlegr", "footr", "upperarml", "lowerarml", "wristl", "upperarmr", "lowerarmr", "wristr"] as const;
type BoneName = (typeof NAMES)[number];
let clips: Record<Part, THREE.AnimationClip>;

/** The shared characters, with the parts of their animations that go with empty hands. */
export async function loadHeroes(): Promise<void> {
  const [, gltf] = await Promise.all([loadModels(), loadModel("/models/knight.glb")]);
  clips = Object.fromEntries(Object.entries(PARTS).map(([k, [name, half]]) => {
    const c = gltf.animations.find((a) => a.name === name)!;
    return [k, new THREE.AnimationClip(k, c.duration, half ? c.tracks.filter((t) => UPPER.test(t.name) === (half === "up")) : c.tracks)];
  })) as typeof clips;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), smooth = (v: number) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), POLE = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), PQ = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
/** The place of one bone in the world, when the one above it is right already. */
const refresh = (b: THREE.Object3D) => { b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent!.matrixWorld, b.matrix); };

let bare: THREE.BufferGeometry | null = null;
/** A big bare foot with five toes and a plaster on it. Nobody walks this far in new shoes. */
function bareFoot(): THREE.BufferGeometry {
  if (bare) return bare;
  const part = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, s: [number, number, number], turn = 0) => {
    const o = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, turn), new THREE.Vector3(...s)), c = new THREE.Color(color), q = g.index ? g.toNonIndexed() : g.clone(), n = q.getAttribute("position").count, a = new Float32Array(n * 3);
    q.applyMatrix4(o); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    q.setAttribute("color", new THREE.BufferAttribute(a, 3)); q.deleteAttribute("uv"); return q;
  };
  const ball = new THREE.SphereGeometry(1, 12, 9), box = new THREE.BoxGeometry(1, 1, 1);
  const list = [part(ball, "#f0b091", 0, 0.02, 0.02, [0.12, 0.09, 0.21]), part(ball, "#f0b091", 0, 0.06, -0.09, [0.095, 0.12, 0.1])];
  for (let i = 0; i < 5; i++) list.push(part(ball, i ? "#f3b89a" : "#f49a86", 0.085 - i * 0.043, -0.005 + (i ? 0 : 0.012), 0.235 - i * 0.017, i ? [0.026, 0.03, 0.038] : [0.042, 0.044, 0.055]));
  list.push(part(box, "#fff4e2", 0, 0.1, 0.06, [0.17, 0.025, 0.06], 0.7), part(box, "#fff4e2", 0, 0.102, 0.06, [0.17, 0.025, 0.06], -0.7), part(ball, "#e8505a", 0, 0.115, 0.06, [0.024, 0.012, 0.024]));
  return (bare = mergeGeometries(list)!);
}
const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });

/** A shared character without a gun. Things to carry go into `gear`, where +x is forward. */
export class Hero {
  readonly obj = new THREE.Group();
  /** Turns along with the character. Put things here that it wears or carries. */
  readonly gear = new THREE.Group();
  /** How high the top of the hat is, for a size of 1. */
  readonly top: number;
  /** Where in a double step they are, from 0 to 1, and how far their legs are apart. For their shadow. */
  phase = Math.random(); open = 0;
  private turn = new THREE.Group();
  private inner = new THREE.Group();
  private body: ModernBody;
  private rig: THREE.Object3D;
  private suit: Welded;
  private mixer: THREE.AnimationMixer;
  private acts = {} as Record<Part, THREE.AnimationAction>;
  private weights = {} as Record<Part, number>;
  private once: { part: Part; left: number } | null = null;
  private pop = 1;
  private bones = {} as Record<BoneName, THREE.Object3D>;
  private all: THREE.Object3D[] = [];
  /** What the animations left behind, because they do not write again what did not change. */
  private kept: THREE.Quaternion[] = []; private keptAt: THREE.Vector3[] = [];
  private footQ = [new THREE.Quaternion(), new THREE.Quaternion()];
  private feet = [new THREE.Vector3(), new THREE.Vector3()]; private pitch = [0, 0];
  private loose = 0; private worn = 0; private walk = 1; private go = 0; private held = 0; private side = 1; private over = false; private gripAt = new THREE.Vector3(); private reach = 0; private reachAt = new THREE.Vector3();
  private blink = Math.random() * 3; private nod = 0; private nodV = 0; private lastHip = 0; private hang = [0, 0]; private hangV = [0, 0];
  private foot: THREE.Mesh | null = null; private limbs: Limbs | null = null; private legK = 0; private armK = 0; private low = 0; private bend = 0; private headK = 0; private wide = 0;
  /** Not everybody walks in the same way: long or short steps, wide or narrow, which foot hurts, how much they swing. */
  private own = { step: 0.88 + Math.random() * 0.24, hurt: Math.random() < 0.5 ? 0 : 1, swing: 0.75 + Math.random() * 0.6, wide: 0.075 + Math.random() * 0.045, bounce: 0.7 + Math.random() * 0.7, slouch: Math.random() * 0.12, luck: Math.random() * 9, sway: 0.7 + Math.random() * 0.7 };

  /** Your own shape in one colour where something stands in front of it: a bus, a tree, and friends too. */
  seen(on: boolean): void { this.suit.through.visible = on; if (this.rim) this.rim.visible = on; }
  private rim: THREE.SkinnedMesh | null = null;
  /** A white edge around yourself, and your own colour where others stand in front of you: you never lose yourself in a crowd. */
  edged(): void {
    const { mesh, through } = this.suit, white = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false });
    white.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normalize(objectNormal) * .085;"); };
    const rim = (this.rim = new THREE.SkinnedMesh(mesh.geometry, white)); rim.bind(mesh.skeleton, mesh.bindMatrix); rim.bindMode = mesh.bindMode; rim.frustumCulled = false; rim.visible = through.visible;
    rim.onBeforeRender = through.onBeforeRender; rim.onAfterRender = through.onAfterRender; mesh.parent!.add(rim);
    // First the edge over everything, then your colour where you can't be seen, and at last yourself.
    rim.renderOrder = 3; through.renderOrder = 4; mesh.renderOrder = 5;
    const m = through.material as THREE.MeshBasicMaterial; m.opacity = 0.8; m.onBeforeCompile = () => {}; m.needsUpdate = true;
  }
  constructor(color: string, def: SkinDef) {
    this.body = new ModernBody(color, def);
    this.rig = this.body.obj.children[0].children[0];
    this.obj.add(this.turn);
    this.turn.add(this.inner, this.gear);
    this.inner.add(this.rig);
    // The model looks along +z.
    this.rig.rotation.y = Math.PI / 2;
    // The dark glass and the ears of a square head stick out next to it.
    if (def.shape === "box") this.rig.traverse((o) => { if (!(o instanceof THREE.Mesh) || o instanceof THREE.SkinnedMesh) return; const c = (o.material as THREE.MeshStandardMaterial).color.getHexString(); if (c === "0b0e1a") o.geometry.scale(0.58, 1, 1); else if (c === "262d42") o.geometry.scale(0.56, 1, 1); });
    // One draw call for everybody. Which part is what shows in the materials that models.ts gave them.
    this.suit = weld(this.rig, (o) => {
      const m = o.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
      return o instanceof THREE.SkinnedMesh ? CLOTH : c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.emissive?.getHexString() === "dff6ff" ? EYE : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
    });
    // Drawn after everybody, so that it shows through friends as well.
    this.suit.through.renderOrder = 3; (this.suit.through.material as THREE.MeshBasicMaterial).color.set(color).offsetHSL(0, 0.1, 0.12);
    this.rig.traverse((o) => { const n = o.name.replace(".", "") as BoneName; if ((NAMES as readonly string[]).includes(n)) this.bones[n] = o; });
    this.all = NAMES.map((n) => this.bones[n]);
    this.mixer = new THREE.AnimationMixer(this.rig);
    for (const k of Object.keys(PARTS) as Part[]) {
      const a = (this.acts[k] = this.mixer.clipAction(clips[k]));
      a.play(); a.setEffectiveWeight(0); this.weights[k] = 0;
    }
    this.weights.idleLow = this.weights.idleUp = 1; this.acts.idleLow.setEffectiveWeight(1); this.acts.idleUp.setEffectiveWeight(1);
    this.mixer.update(0);
    for (const b of this.all) { this.kept.push(b.quaternion.clone()); this.keptAt.push(b.position.clone()); }
    // How a foot stands flat on the ground, seen from the model.
    this.rig.updateMatrixWorld(true); this.rig.getWorldQuaternion(Q).invert();
    [this.bones.footl, this.bones.footr].forEach((f, i) => { f.getWorldQuaternion(this.footQ[i]).premultiply(Q); });
    this.acts.idleLow.time = this.acts.idleUp.time = Math.random();
    this.top = Math.max(1.75, (1.15 + HIPS - 0.39 + this.suit.top) * RIG);
  }

  /** Fewer corners, for small screens. */
  simple(on: boolean): void { this.suit.simple(on); }
  act(a: Act): void {
    if (a === "back") { this.pop = 0; return; }
    const part: Part = a, [time, from, speed] = a === "throw" ? [0.42, 0.45, 1.9] : a === "hit" ? [0.3, 0, 1.8] : [0.35, 0, 1.6];
    this.once = { part, left: time };
    this.acts[part].time = from;
    this.acts[part].timeScale = speed;
  }

  pose(p: HeroPose): void {
    const dt = p.dt, want: Partial<Record<Part, number>> = {}, b = this.bones, O = this.own;
    if (this.once && (this.once.left -= dt) <= 0) this.once = null;
    this.pop = Math.min(1, this.pop + dt * 5);
    const upright = p.body === "stand" && !((p.lying ?? 0) > 0.3) && this.once?.part !== "land";
    if (p.body === "cheer" || p.body === "fall") want[p.body] = 1;
    else if (p.body === "sit") { want.fall = 0.6; want.idleLow = 0.4; want[p.arms === "hold" ? "hold" : "idleUp"] = 3; }
    else { want.idleLow = 1; const arms: Part | null = this.once && this.once.part !== "land" ? this.once.part : p.arms === "hold" ? "hold" : p.arms === "up" ? "wave" : null; want[arms ?? "idleUp"] = 1; }
    if (this.once?.part === "land") { for (const k in want) delete want[k as Part]; want.land = 1; }
    for (const k in this.acts) {
      const c = k as Part;
      this.weights[c] += ((want[c] ?? 0) - this.weights[c]) * Math.min(1, dt * 14);
      this.acts[c].setEffectiveWeight(this.weights[c] < 0.004 ? 0 : this.weights[c]);
    }
    for (let i = 0; i < this.all.length; i++) { this.all[i].quaternion.copy(this.kept[i]); this.all[i].position.copy(this.keptAt[i]); }
    this.mixer.update(dt);
    for (let i = 0; i < this.all.length; i++) { this.kept[i].copy(this.all[i].quaternion); this.keptAt[i].copy(this.all[i].position); }
    b.lowerlegl.position.setLength(THIGH); b.lowerlegr.position.setLength(THIGH); b.footl.position.setLength(SHIN); b.footr.position.setLength(SHIN);
    b.hips.position.y += HIPS - 0.39;

    const s = p.size * (0.4 + 0.6 * this.pop * (2 - this.pop)), squash = p.flash * 0.16;
    this.worn += ((upright ? p.tired ?? 0 : 0) - this.worn) * Math.min(1, dt * 2.5);
    this.walk += ((upright ? 1 : 0) - this.walk) * Math.min(1, dt * (upright ? 8 : 16));
    this.turn.rotation.y = -p.aim + (p.spin ?? 0); this.turn.scale.setScalar(s);
    this.rig.scale.set(RIG * (1 + squash), RIG * (1 - squash), RIG * (1 + squash));
    const lean = -(p.lean ?? 0), roll = p.roll ?? 0, low = p.lying ?? 0;
    this.inner.rotation.set(roll, 0, lean); this.gear.rotation.set(roll, 0, lean);
    this.inner.position.set(0, low * 0.24, 0);

    // A body without muscles: every joint swings on its own, and stops when it lies still.
    this.loose += ((p.limp ?? 0) - this.loose) * Math.min(1, dt * 12);
    if (this.loose > 0.01) for (let i = 1; i < this.all.length; i++) {
      const o = this.all[i], t = performance.now() / 1000 * (7 + (i % 4) * 1.7) + i * 2.1 + O.luck, k = this.loose * (i < 3 ? 0.2 : i === 3 ? 0.45 : 0.95);
      o.rotateX(Math.sin(t) * k); o.rotateZ(Math.sin(t * 0.83 + 1) * k * 0.8);
    }
    if (this.walk > 0.02) this.step(p, dt, s);
    this.stretch(p.limbs ?? null, dt);
    this.wide += ((p.limbs?.wide ?? 0) - this.wide) * Math.min(1, dt * 22);
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.4 + Math.random() * 3.6;
    const sleepy = 1 - smooth((this.worn - 0.45) * 2) * 0.45, open = p.flash > 0.4 ? 0.25 : this.wide > 0.3 ? 1 + this.wide * 0.55 : this.blink > 0 ? sleepy : 0.08; this.suit.eyes.value += (open - this.suit.eyes.value) * Math.min(1, dt * 40);
    this.suit.flash.value = p.flash;
  }

  /**
   * Walking, from the metres that somebody goes: a foot stays where it is on the road until the other one takes over.
   * Fresh people bounce and swing their arms. Tired ones bend forward and drag one leg, and at the end they hold on to their knees.
   */
  private step(p: HeroPose, dt: number, s: number): void {
    const b = this.bones, O = this.own, w = this.worn, tired = smooth((w - 0.18) / 0.4), done = smooth((w - 0.66) / 0.3), fresh = 1 - tired, unit = RIG * s, v = p.speed / Math.max(0.3, p.size);
    this.go += (smooth(p.speed / 0.7) - this.go) * Math.min(1, dt * 9); const go = this.go;
    const cycle = (0.6 + 0.29 * v) * O.step * (1 - done * 0.12), hurry = smooth((v - 2.3) / 1.2);
    this.phase = (this.phase + v * dt / cycle) % 1;
    const ph = this.phase, wave = ph * Math.PI * 2, hurt = O.hurt, reach = Math.min(0.66, (0.7 - 0.065 * v) * cycle) * go, seconds = performance.now() / 1000;

    // ---- where both feet are
    let weight = 0;
    for (let i = 0; i < 2; i++) {
      const sore = i === hurt ? tired : 0, duty = clamp(0.7 - 0.065 * v - sore * 0.1 + (i !== hurt ? tired * 0.06 : 0), 0.4, 0.74), u = (ph + (i ? 0.5 : 0)) % 1, f = this.feet[i], front = reach * (0.44 - sore * 0.1), back = reach * (0.56 - sore * 0.12);
      let z: number, y = 0, pitch: number;
      if (u < duty) {
        const k = u / duty; z = mix(front, -back, k);
        const off = smooth((k - 0.62) / 0.38) * (1 - sore * 0.7); y = off * 0.085 * (0.6 + hurry * 0.5); pitch = off * 0.75 - smooth(1 - k / 0.16) * 0.32 * (1 - tired);
        weight += (i ? -1 : 1) * Math.sin(Math.min(1, k) * Math.PI);
      } else {
        const k = (u - duty) / (1 - duty), e = smooth(k); z = mix(-back, front, e);
        // The foot that hurts drags over the road.
        const high = (0.1 + hurry * 0.13 + fresh * 0.03) * (1 - sore * 0.86); y = Math.sin(k * Math.PI) * high + (1 - k) * 0.05 * (1 - sore); pitch = mix(0.75 * (1 - sore * 0.75), -0.32 * (1 - tired), e) + sore * Math.sin(k * Math.PI) * 0.35;
      }
      f.set(z, y * go + (p.slope ?? 0) * z, (i ? 1 : -1) * (O.wide + tired * 0.03)); this.pitch[i] = pitch * go;
    }
    this.open = Math.abs(this.feet[0].x - this.feet[1].x);

    // ---- the pelvis: over the leg that carries, down on the other side, and the shoulders the other way round
    const sag = (i: number) => Math.max(0, Math.cos(wave + (i ? Math.PI : 0) - 0.5)) ** 3, dip = sag(hurt) * tired * go;
    const bob = (0.5 + 0.5 * Math.cos(wave * 2 - 0.35)) * (0.035 + fresh * 0.03 * O.bounce + hurry * 0.03) * go, breath = Math.sin(seconds * (1.7 + w * 3) + O.luck) * (0.008 + w * 0.012);
    const hip = HIPS - bob / RIG - dip * 0.075 - tired * 0.035 - done * 0.07 - go * 0.018, drift = Math.sin(seconds * 1.1 * O.sway + O.luck) * done * 0.06;
    b.hips.position.set(weight * (0.055 + tired * 0.03) * go + drift, hip, 0);
    b.hips.quaternion.identity(); b.hips.rotateY(-Math.cos(wave) * (0.16 + hurry * 0.1) * go); b.hips.rotateZ(weight * (0.075 + fresh * 0.03) * go + dip * (hurt ? 1 : -1) * 0.16); b.hips.rotateX(tired * 0.1 + done * 0.14 + hurry * 0.1);
    // The head comes a bit later than the body.
    this.nodV += ((hip - this.lastHip) / Math.max(dt, 0.004) * 0.75 - this.nod * 190 - this.nodV * 15) * Math.min(dt, 0.03); this.nod = clamp(this.nod + this.nodV * Math.min(dt, 0.03), -0.3, 0.3); this.lastHip = hip;
    const bend = O.slouch + hurry * 0.12 + tired * 0.24 + done * 0.3 + dip * 0.1, tilt = p.roll ?? 0;
    b.spine.quaternion.copy(this.kept[1]).slerp(Q.identity(), go * 0.8 + tired * 0.2); b.spine.rotateX(bend * 0.6 + breath * 2); b.spine.rotateY(Math.cos(wave) * (0.2 + fresh * 0.1) * go); b.spine.rotateZ(-weight * 0.07 * go - tilt * 0.25);
    b.chest.quaternion.copy(this.kept[2]).slerp(Q.identity(), go * 0.8 + tired * 0.2); b.chest.rotateX(bend * 0.4); b.chest.rotateY(Math.cos(wave) * 0.1 * go);
    b.head.quaternion.identity(); b.head.rotateY(p.look ?? 0); b.head.rotateX(-bend * (0.75 - done * 0.3) - this.nod + tired * 0.14 + Math.max(0, Math.sin(seconds * 0.9 + O.luck)) ** 6 * done * -0.5); b.head.rotateZ(Math.sin(wave - 0.6) * (0.045 + tired * 0.06) * go - tilt * 0.35);

    // ---- everything from the top down gets its place in the world, and then the legs reach for the road
    this.obj.updateMatrix(); if (this.obj.parent) this.obj.matrixWorld.multiplyMatrices(this.obj.parent.matrixWorld, this.obj.matrix); else this.obj.matrixWorld.copy(this.obj.matrix);
    refresh(this.turn); refresh(this.inner); let o: THREE.Object3D | null = b.hips.parent; const line: THREE.Object3D[] = CHAIN; line.length = 0; while (o && o !== this.inner) { line.push(o); o = o.parent; } for (let i = line.length - 1; i >= 0; i--) refresh(line[i]);
    refresh(b.hips); refresh(b.spine); refresh(b.chest); refresh(b.head);
    this.rig.matrixWorld.decompose(D, PQ, E); const face = R.copy(PQ);
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], side = i ? 1 : -1, foot = i ? b.footr : b.footl, turnOut = Q.setFromAxisAngle(Y, -side * (0.16 + tired * 0.14));
      // `turn` looks along +x with the right hand at +z.
      T.set(f.x, f.y + ANKLE * RIG + Math.abs(this.pitch[i]) * 0.02, f.z).applyMatrix4(this.turn.matrixWorld);
      POLE.set(1, 0, side * 0.25).transformDirection(this.turn.matrixWorld);
      limb(i ? b.upperlegr : b.upperlegl, i ? b.lowerlegr : b.lowerlegl, foot, T, POLE);
      // The sole flat on the road, whatever the leg does.
      const flat = SOLE.copy(face).multiply(turnOut).multiply(PITCH.setFromAxisAngle(X, this.pitch[i])).multiply(this.footQ[i]);
      foot.parent!.matrixWorld.decompose(D, PQ, E); foot.quaternion.copy(PQ.invert().multiply(flat)); refresh(foot);
    }

    // ---- arms
    this.reach += ((p.hands ? 1 : 0) - this.reach) * Math.min(1, dt * 16); if (p.hands) this.reachAt.copy(p.hands);
    const free = this.weights.idleUp; this.held += ((p.friend ? 1 : 0) - this.held) * Math.min(1, dt * 9); if (p.friend) { this.side = p.friend.side; this.over = p.friend.over; this.gripAt.copy(p.friend.at); }
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, up = i ? b.upperarmr : b.upperarml, lowArm = i ? b.lowerarmr : b.lowerarml, hand = i ? b.wristr : b.wristl, mine = this.held * (side === this.side ? 1 : 0), k = Math.max(free, mine, this.reach);
      if (k < 0.02) continue;
      refresh(up); A.setFromMatrixPosition(up.matrixWorld);
      // Opposite to the legs. A heavy arm hangs, and swings a bit later than it should.
      const target = Math.cos(wave + (i ? 0 : Math.PI)) * (0.52 * fresh * O.swing + 0.16 + hurry * 0.3) * go - 0.04;
      this.hangV[i] += ((target - this.hang[i]) * (90 - tired * 50) - this.hangV[i] * (13 - tired * 7)) * Math.min(dt, 0.03); this.hang[i] = clamp(this.hang[i] + this.hangV[i] * Math.min(dt, 0.03), -1.3, 1.3);
      const a = this.hang[i], long = 0.49 * unit, bent = hurry * 0.5 + fresh * 0.1 * Math.max(0, a);
      T.set(Math.sin(a) * long * (1 - bent * 0.25) + bent * long * 0.5, -Math.cos(a) * long * (0.96 - bent * 0.52), side * (0.13 + fresh * 0.05) * unit);
      T.x += tired * 0.03; turned(T, this.turn.matrixWorld).add(A);
      if (done > 0.02) {
        // Hands on the knees, one at a time.
        S.setFromMatrixPosition((i ? b.lowerlegr : b.lowerlegl).matrixWorld); S.y += 0.09 * unit; turned(D.set(0.12 * unit, 0, side * 0.03 * unit), this.turn.matrixWorld); S.add(D);
        const which = done * (i === hurt ? 1 : 0.55 + 0.45 * Math.sin(seconds * 0.8 + O.luck)); T.lerp(S, clamp(which, 0, 1));
      }
      if (p.eat && i !== (this.held > 0.5 ? (this.side > 0 ? 1 : 0) : 0)) { S.setFromMatrixPosition(b.head.matrixWorld); turned(D.set(0.42 * unit, 0.16 * unit + Math.sin(seconds * 7) * 0.05 * unit, side * 0.12 * unit), this.turn.matrixWorld); S.add(D); T.lerp(S, 0.95); }
      if (this.reach > 0.01) { turned(S.set(0, 0, side * 0.24 * unit), this.turn.matrixWorld).add(this.reachAt); T.lerp(S, this.reach); }
      if (mine > 0.01) { S.copy(this.gripAt); T.lerp(S, mine); }
      POLE.set(-1, this.over && mine > 0.3 ? -0.8 : -0.15, side * 0.55).transformDirection(this.turn.matrixWorld);
      const upQ = AQ.copy(up.quaternion), lowQ = BQ.copy(lowArm.quaternion);
      limb(up, lowArm, hand, T, POLE); if (k < 0.99) { up.quaternion.slerp(upQ, 1 - k); lowArm.quaternion.slerp(lowQ, 1 - k); }
    }
    if (this.walk < 0.99) for (let i = 0; i < this.all.length; i++) this.all[i].quaternion.slerp(this.kept[i], 1 - this.walk);

    if (!this.foot && w > 0.3) { this.foot = new THREE.Mesh(bareFoot(), skinMat); this.foot.castShadow = true; this.turn.add(this.foot); }
    if (this.foot) {
      this.foot.visible = w > 0.42; const f = this.feet[hurt], k = 0.62 + smooth((w - 0.42) / 0.2) * 0.38, throb = 1 + Math.max(0, Math.sin(seconds * 6)) ** 4 * 0.1 * tired;
      this.foot.position.set(f.x + 0.04, f.y + 0.06, f.z); this.foot.rotation.set(0, Math.PI / 2, -this.pitch[hurt] * 0.9, "ZYX"); this.foot.scale.setScalar(k * throb);
    }
  }
  /** Puts hands and feet where `limbs` says, over whatever the rest of the body does. */
  private stretch(l: Limbs | null, dt: number): void {
    const b = this.bones, k = Math.min(1, dt * 20); this.legK += ((l?.feet || l?.crouch ? 1 : 0) - this.legK) * k; this.armK += ((l?.hands || l?.grab ? 1 : 0) - this.armK) * k; this.low += ((l?.crouch ?? 0) - this.low) * k; this.bend += ((l?.bend ?? 0) - this.bend) * k; this.headK += ((l?.head ?? 0) - this.headK) * k; if (l) this.limbs = l;
    const L = this.limbs; if (!L || (this.legK < 0.02 && this.armK < 0.02)) { this.limbs = null; return; }
    if (L.feet) { b.hips.position.lerp(T.set(0, HIPS - this.low / RIG, 0), this.legK); b.hips.quaternion.slerp(Q.identity(), this.legK); for (const o of [b.spine, b.chest, b.head]) o.quaternion.slerp(Q.identity(), this.legK * 0.85); } else b.hips.position.y -= this.low / RIG;
    b.spine.rotateX(this.bend * 0.6); b.chest.rotateX(this.bend * 0.4); b.head.rotateX(this.headK - this.bend * 0.4);
    this.obj.updateMatrix(); if (this.obj.parent) this.obj.matrixWorld.multiplyMatrices(this.obj.parent.matrixWorld, this.obj.matrix); else this.obj.matrixWorld.copy(this.obj.matrix);
    refresh(this.turn); refresh(this.inner); let o: THREE.Object3D | null = b.hips.parent; const line = CHAIN; line.length = 0; while (o && o !== this.inner) { line.push(o); o = o.parent; } for (let i = line.length - 1; i >= 0; i--) refresh(line[i]);
    refresh(b.hips); refresh(b.spine); refresh(b.chest); refresh(b.head); const M = this.inner.matrixWorld;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      if (this.legK > 0.02) {
        const up = i ? b.upperlegr : b.upperlegl, low = i ? b.lowerlegr : b.lowerlegl, foot = i ? b.footr : b.footl, upQ = AQ.copy(up.quaternion), lowQ = BQ.copy(low.quaternion);
        if (L.feet) T.copy(L.feet[i]); else T.set(0, 0, side * 0.13); T.y += ANKLE * RIG; T.applyMatrix4(M); POLE.set(1, 0, side * 0.3).transformDirection(M);
        limb(up, low, foot, T, POLE); if (this.legK < 0.98) { up.quaternion.slerp(upQ, 1 - this.legK); low.quaternion.slerp(lowQ, 1 - this.legK); }
        refresh(up); refresh(low); this.rig.matrixWorld.decompose(D, PQ, E); const flat = SOLE.copy(PQ).multiply(this.footQ[i]); foot.parent!.matrixWorld.decompose(D, PQ, E); foot.quaternion.copy(PQ.invert().multiply(flat)); refresh(foot);
      }
      if (this.armK > 0.02 && (L.hands || L.grab)) {
        const up = i ? b.upperarmr : b.upperarml, low = i ? b.lowerarmr : b.lowerarml, hand = i ? b.wristr : b.wristl, upQ = AQ.copy(up.quaternion), lowQ = BQ.copy(low.quaternion);
        if (L.grab) T.copy(L.grab[i]); else T.copy(L.hands![i]).applyMatrix4(M); POLE.set(-0.6, -0.5, side * 0.8).transformDirection(M);
        limb(up, low, hand, T, POLE); if (this.armK < 0.98) { up.quaternion.slerp(upQ, 1 - this.armK); low.quaternion.slerp(lowQ, 1 - this.armK); }
      }
    }
  }
  /** Where the top of the head is, and how it is turned: for a cap. */
  crown(o: THREE.Object3D, up: number): void { const h = this.bones.head; h.updateWorldMatrix(true, false); h.matrixWorld.decompose(o.position, o.quaternion, SPARE); o.position.add(SPARE.set(0, up, 0).applyQuaternion(o.quaternion)); }

  dispose(): void { this.foot?.removeFromParent(); (this.rim?.material as THREE.Material | undefined)?.dispose(); this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.rig); this.suit.dispose(); this.body.dispose(); }
}
const CHAIN: THREE.Object3D[] = [], SOLE = new THREE.Quaternion(), PITCH = new THREE.Quaternion(), AQ = new THREE.Quaternion(), BQ = new THREE.Quaternion(), W1 = new THREE.Quaternion(), W2 = new THREE.Quaternion();
/** Turned like an object, without its place and its size. */
function turned(v: THREE.Vector3, m: THREE.Matrix4): THREE.Vector3 { const l = v.length(); return l < 1e-6 ? v : v.transformDirection(m).multiplyScalar(l); }

/** Bends two bones so that the end of the second one gets to `to`, with the joint on the side of `pole`. All of it in the world. */
function limb(up: THREE.Object3D, low: THREE.Object3D, end: THREE.Object3D, to: THREE.Vector3, pole: THREE.Vector3): void {
  refresh(up); refresh(low); refresh(end);
  A.setFromMatrixPosition(up.matrixWorld); B.setFromMatrixPosition(low.matrixWorld); C.setFromMatrixPosition(end.matrixWorld);
  const a = A.distanceTo(B), c = B.distanceTo(C), way = D.copy(to).sub(A), d = clamp(way.length(), Math.abs(a - c) + 0.005, (a + c) * 0.999); way.normalize();
  const along = (a * a - c * c + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along)), side = E.copy(pole).addScaledVector(way, -pole.dot(way)); side.normalize();
  const joint = F.copy(A).addScaledVector(way, along).addScaledVector(side, out);
  // Turn the first bone towards the joint
  up.parent!.matrixWorld.decompose(S, PQ, E); W1.copy(PQ).multiply(up.quaternion);
  W2.setFromUnitVectors(B.sub(A).normalize(), C.copy(joint).sub(A).normalize()); W1.premultiply(W2); up.quaternion.copy(PQ.invert()).multiply(W1);
  refresh(up); refresh(low); refresh(end);
  // and the second one towards the end.
  B.setFromMatrixPosition(low.matrixWorld); C.setFromMatrixPosition(end.matrixWorld); D.copy(to).sub(joint);
  up.matrixWorld.decompose(S, PQ, E); W1.copy(PQ).multiply(low.quaternion);
  W2.setFromUnitVectors(C.sub(B).normalize(), D.normalize()); W1.premultiply(W2); low.quaternion.copy(PQ.invert()).multiply(W1);
  refresh(low); refresh(end);
}
