import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ModernBody, loadModels } from "../../../core/client/models.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { lit } from "./glow.ts";

/**
 * What somebody acts out with all of the body, in the scenes at the car.
 * tug = pulls somebody out, pulled = holds on while being pulled out, chain = holds on to the one in front, boot = kicks from the seat, wheel = drives,
 * laugh = has a seat and somebody else has not, woe = hands on the head, knees = down on the knees with the arms up, bang = on the window,
 * hang = on the bumper with the legs in the air, toss = both arms over the head.
 */
export type Play = "tug" | "pulled" | "chain" | "boot" | "wheel" | "laugh" | "woe" | "knees" | "bang" | "hang" | "toss" | "wave";
export type Face = "calm" | "wide" | "grit" | "grin" | "cry";
/** What a character is doing. `arms` replaces what the arms do, for carrying and holding on. */
export interface HeroPose {
  dt: number; speed: number; aim: number; size: number; flash: number;
  /** stand = standing or running, fall = arms and legs in the air, sit = legs still, cheer = waving. */
  body: "stand" | "fall" | "sit" | "cheer";
  arms?: "hold" | "up";
  /** Leaning over in the walking direction, in radians. Falls over at 1.5. */
  lean?: number;
  /** Turning around its own axis, on top of `aim`. */
  spin?: number;
  play?: Play;
  /** How far the play is, 0 to 1, and a jerk that fades out, 0 to 1. */
  k?: number; jerk?: number;
  /** Where the hands and a foot are, in the world. */
  left?: THREE.Vector3; right?: THREE.Vector3; foot?: THREE.Vector3;
  face?: Face;
}
export type Act = "throw" | "hit" | "land" | "back";

const RIG = 0.7, UPPER = /^(spine|chest|upperarm|lowerarm|wrist|hand|head)/;
type Part = "idleLow" | "idleUp" | "runLow" | "runUp" | "hold" | "wave" | "fall" | "cheer" | "throw" | "hit" | "land";
const PARTS: Record<Part, [clip: string, half?: "up" | "low"]> = {
  idleLow: ["Idle", "low"], idleUp: ["Idle", "up"], runLow: ["Running_A", "low"], runUp: ["Running_A", "up"], hold: ["2H_Ranged_Aiming", "up"], wave: ["Cheer", "up"],
  fall: ["Jump_Idle"], cheer: ["Cheer"], throw: ["Throw", "up"], hit: ["Hit_A", "up"], land: ["Jump_Land"],
};
let clips: Record<Part, THREE.AnimationClip>;

/** The shared characters, with the parts of their animations that go with empty hands. */
export async function loadHeroes(): Promise<void> {
  const [, gltf] = await Promise.all([loadModels(), new GLTFLoader().loadAsync("/models/knight.glb")]);
  clips = Object.fromEntries(Object.entries(PARTS).map(([k, [name, half]]) => {
    const c = gltf.animations.find((a) => a.name === name)!;
    return [k, new THREE.AnimationClip(k, c.duration, half ? c.tracks.filter((t) => UPPER.test(t.name) === (half === "up")) : c.tracks)];
  })) as typeof clips;
}

const V = () => new THREE.Vector3(), a_ = V(), b_ = V(), c_ = V(), d_ = V(), e_ = V(), p_ = V(), q_ = new THREE.Quaternion(), r_ = new THREE.Quaternion(), w_ = new THREE.Quaternion();
/** Turns a bone in the world, whatever it hangs on. */
function spin(bone: THREE.Object3D, by: THREE.Quaternion): void { bone.getWorldQuaternion(q_); bone.parent!.getWorldQuaternion(r_); bone.quaternion.copy(r_.invert().multiply(by).multiply(q_)); bone.updateWorldMatrix(false, true); }

const BAR = new THREE.PlaneGeometry(0.012, 0.1);
let mouths: Record<"o" | "teeth" | "grin", THREE.BufferGeometry> | null = null;
const ink = new THREE.MeshBasicMaterial({ color: "#12060c" }), tooth = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fffdf4").multiplyScalar(1.5) });
/** Mouths, for when it gets exciting. */
function mouthOf(kind: "o" | "teeth" | "grin"): THREE.BufferGeometry {
  if (!mouths) {
    const line = (w: number, h: number, bend: number) => { const s = new THREE.Shape(), n = 14; for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w; s[i ? "lineTo" : "moveTo"](x, bend * (x / w * 2) ** 2 + h / 2 * Math.sqrt(Math.max(0, 1 - (x / w * 2) ** 4))); } for (let i = n; i >= 0; i--) { const x = (i / n - 0.5) * w; s.lineTo(x, bend * (x / w * 2) ** 2 - h / 2 * Math.sqrt(Math.max(0, 1 - (x / w * 2) ** 4))); } return new THREE.ShapeGeometry(s); };
    const o = new THREE.CircleGeometry(0.09, 18); o.scale(0.85, 1.15, 1); mouths = { o, teeth: line(0.34, 0.12, -0.03), grin: line(0.34, 0.13, 0.09) };
  }
  return mouths[kind];
}

/** A shared character without a gun. What it wears goes into `gear`, where +x is forward. */
export class Hero {
  readonly obj = new THREE.Group();
  /** Turns along with the character. Put things here that it wears or carries. */
  readonly gear = new THREE.Group();
  private turn = new THREE.Group();
  private inner = new THREE.Group();
  private body: ModernBody;
  private rig: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private acts = {} as Record<Part, THREE.AnimationAction>;
  private weights = {} as Record<Part, number>;
  private once: { part: Part; left: number } | null = null;
  private suit: Welded;
  private pop = 1;
  private bones = new Map<string, THREE.Object3D>();
  private grip = 0; private was: Play | undefined; private t = Math.random() * 9;
  private blink = 1 + Math.random() * 3;
  private mouth: THREE.Group | null = null; private lips = { front: 0.6 }; private smile: "o" | "teeth" | "grin" | "" = "";
  /** The same shape in one colour, for where something stands in front of you. */
  private ghost: THREE.SkinnedMesh | null = null;

  constructor(color: string, def: SkinDef) {
    this.body = new ModernBody(color, def);
    this.rig = this.body.obj.children[0].children[0];
    this.obj.add(this.turn);
    this.turn.add(this.inner, this.gear);
    this.inner.add(this.rig);
    // The model looks along +z.
    this.rig.rotation.y = Math.PI / 2;
    this.lips.front = ({ capsule: 0.24, ball: 0.29, cone: 0.22, box: 0.2 })[def.shape] + 0.3;
    // One draw call for everybody. Which part is what shows in the materials that models.ts gave them.
    this.suit = weld(this.rig, (o) => {
      const m = o.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
      return o instanceof THREE.SkinnedMesh ? CLOTH : c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.emissive?.getHexString() === "dff6ff" ? EYE : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
    });
    // Each eye opens and shuts around its own middle.
    { const g = this.suit.mesh.geometry, is = g.getAttribute("is"), at = g.getAttribute("position"), lid = g.getAttribute("lid"), low = [9, 9], top = [-9, -9]; for (let i = 0; i < at.count; i++) if (is.getX(i) === EYE) { const e = at.getX(i) > 0 ? 1 : 0; low[e] = Math.min(low[e], at.getY(i)); top[e] = Math.max(top[e], at.getY(i)); } for (let i = 0; i < at.count; i++) if (is.getX(i) === EYE) { const e = at.getX(i) > 0 ? 1 : 0; lid.setXYZ(i, 0, (low[e] + top[e]) / 2 - at.getY(i), 0); } }
    // The light of the room falls on them too, but never so little that you lose them.
    lit(this.suit.mesh.material as THREE.Material, { glow: "vIs.w", lift: 0.42 }); this.suit.mesh.layers.enable(1); this.suit.mesh.renderOrder = 6;
    for (const n of ["spine", "chest", "head", ...["l", "r"].flatMap((d) => [`upperarm${d}`, `lowerarm${d}`, `wrist${d}`, `upperleg${d}`, `lowerleg${d}`, `foot${d}`])]) this.bones.set(n, this.rig.getObjectByName(n)!);
    this.mixer = new THREE.AnimationMixer(this.rig);
    for (const k of Object.keys(PARTS) as Part[]) {
      const a = (this.acts[k] = this.mixer.clipAction(clips[k]));
      a.play(); a.setEffectiveWeight(0); this.weights[k] = 0;
    }
    this.acts.idleLow.time = this.acts.idleUp.time = Math.random();
  }

  act(a: Act): void {
    if (a === "back") { this.pop = 0; return; }
    const part: Part = a, [time, from, speed] = a === "throw" ? [0.42, 0.45, 1.9] : a === "hit" ? [0.3, 0, 1.8] : [0.35, 0, 1.6];
    this.once = { part, left: time };
    this.acts[part].time = from;
    this.acts[part].timeScale = speed;
  }

  /** Puts something on the head. It looks along +x, and its origin is the middle of the head. */
  wear(o: THREE.Object3D): void {
    o.rotation.y = -Math.PI / 2; o.position.y = 0.44;
    this.rig.getObjectByName("head")!.add(o);
  }
  /** Fewer corners, for small screens. */
  simple(on: boolean): void { this.suit.simple(on); }
  /** Shows a flat shape in this colour wherever something hides the character. */
  shine(color: string | null): void {
    if (!color) { if (this.ghost) this.ghost.visible = false; return; }
    if (!this.ghost) {
      const m = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, opacity: 0.5, toneMapped: false, fog: false });
      this.ghost = new THREE.SkinnedMesh(this.suit.mesh.geometry, m); this.ghost.bind(this.suit.mesh.skeleton, this.suit.mesh.bindMatrix); this.ghost.frustumCulled = false; this.ghost.renderOrder = 5; this.suit.mesh.parent!.add(this.ghost);
    }
    this.ghost.visible = true; (this.ghost.material as THREE.MeshBasicMaterial).color.set(color);
  }

  /** How the animations left every bone, before play(). */
  private clean = new Map<string, THREE.Quaternion>();
  private turnBone(name: string, axis: THREE.Vector3, by: number): void { spin(this.bones.get(name)!, w_.setFromAxisAngle(axis, by)); }
  /** Puts a hand or a foot somewhere. Arms get longer when they have to, because that is funny. */
  private reach(limb: "arm" | "leg", side: "l" | "r", to: THREE.Vector3, pole: THREE.Vector3, w: number, long = 1.5): void {
    const up = this.bones.get(`upper${limb}${side}`)!, low = this.bones.get(`lower${limb}${side}`)!, end = this.bones.get(limb === "arm" ? `wrist${side}` : `foot${side}`)!;
    up.scale.setScalar(1); up.updateWorldMatrix(true, true);
    const S = up.getWorldPosition(a_), E = low.getWorldPosition(b_), H = end.getWorldPosition(c_), T = d_.copy(H).lerp(to, w), want = T.distanceTo(S), all = S.distanceTo(E) + E.distanceTo(H);
    if (want > all) { up.scale.set(1, Math.min(long, want / all), 1); up.updateWorldMatrix(false, true); low.getWorldPosition(E); end.getWorldPosition(H); }
    const la = S.distanceTo(E), lb = E.distanceTo(H), dir = e_.copy(T).sub(S), d = Math.max(Math.abs(la - lb) + 0.01, Math.min(la + lb - 0.002, dir.length())); dir.normalize();
    const cos = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d))), out = p_.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), knee = out.multiplyScalar(la * Math.sqrt(1 - cos * cos)).addScaledVector(dir, la * cos);
    spin(up, w_.setFromUnitVectors(E.sub(S).normalize(), knee.normalize())); low.getWorldPosition(E); end.getWorldPosition(H);
    spin(low, w_.setFromUnitVectors(H.sub(E).normalize(), T.sub(E).normalize()));
  }
  /** Everything that the animations do not have: scenes between two people, with hands and feet where they belong. */
  private play(p: HeroPose): void {
    const kind = p.play!, w = this.grip, t = this.t, k = p.k ?? 0, j = p.jerk ?? 0, root = this.inner;
    root.updateWorldMatrix(true, true);
    const at = (x: number, y: number, z: number) => root.localToWorld(new THREE.Vector3(x, y, z)), dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).transformDirection(root.matrixWorld), side = dir(0, 0, 1), up = dir(0, 1, 0), fore = dir(1, 0, 0), down = dir(-0.3, -1, 0);
    const nod = (bone: string, by: number) => this.turnBone(bone, side, -by * w), shake = (bone: string, by: number) => this.turnBone(bone, up, by * w), arm = (s: "l" | "r", to: THREE.Vector3, pole = down, long = 1.5) => this.reach("arm", s, to, pole, w, long), leg = (s: "l" | "r", to: THREE.Vector3, pole = fore, long = 1.25) => this.reach("leg", s, to, pole, w, long), S = Math.sin;
    switch (kind) {
      case "tug": nod("chest", 0.35 - j * 0.3); nod("head", -0.1 - j * 0.35); shake("head", S(t * 31) * 0.05); if (p.left) arm("l", p.left); if (p.right) arm("r", p.right); if (p.foot) leg("r", p.foot); leg("l", at(0.12, 0.07, -0.14)); break;
      case "chain": nod("chest", 0.3 - j * 0.2); nod("head", -0.1 - j * 0.3); arm("l", p.left ?? at(0.42, 0.62, -0.13)); arm("r", p.right ?? at(0.42, 0.62, 0.13)); leg("r", at(0.24, 0.07, 0.16)); break;
      case "pulled": nod("chest", -0.45 * k); nod("head", -0.4 - 0.75 * k - 0.15 * S(t * 9)); shake("head", S(t * 17) * 0.22); if (p.left) arm("l", p.left, up); if (p.right) arm("r", p.right, up); leg("l", at(-0.12 - 0.1 * S(t * 19), 0.12 + 0.16 * S(t * 19), -0.13), down); leg("r", at(-0.12 + 0.1 * S(t * 19), 0.12 - 0.16 * S(t * 19), 0.13), down); break;
      case "boot": nod("chest", -0.3); arm("l", at(-0.12, 0.4, -0.3)); arm("r", at(-0.12, 0.4, 0.3)); if (p.foot) leg("r", p.foot, up, 1.9); leg("l", at(0.3, 0.3, -0.12)); break;
      case "wheel": nod("chest", 0.08); arm("l", p.left ?? at(0.4, 0.62, -0.13)); arm("r", p.right ?? at(0.4, 0.62, 0.13)); break;
      case "laugh": { const h = Math.abs(S(t * 13)); nod("chest", -0.12 + h * 0.2); nod("head", -0.32 + h * 0.18); shake("head", S(t * 3) * 0.16); if (p.right) arm("r", p.right, down, 1.2); else arm("r", at(0.2, 0.52, 0.1)); arm("l", at(0.2, 0.5, -0.08)); break; }
      case "wave": nod("head", -0.12); shake("chest", S(t * 9) * 0.12); arm("r", at(0.05, 1.25, 0.34 + S(t * 14) * 0.14), side); break;
      case "woe": nod("chest", 0.12 + S(t * 6) * 0.06); nod("head", -0.2); shake("head", S(t * 8) * 0.3); arm("l", at(0.1, 1.16, -0.33), dir(0, 0, -1)); arm("r", at(0.1, 1.16, 0.33), side); break;
      case "knees": { const up_ = 1 - k; nod("chest", -0.3 * up_ + 0.2 * k); nod("head", -0.6 * up_ - 0.12 * k); shake("head", S(t * 11) * 0.12); leg("l", at(-0.3, 0.2, -0.17), fore); leg("r", at(-0.3, 0.2, 0.17), fore); const h = 1.34 * up_ + 0.42 * k; arm("l", at(0.12 + 0.2 * k, h, -0.42 + 0.24 * k + S(t * 25) * 0.02), dir(0, 0, -1)); arm("r", at(0.12 + 0.2 * k, h + S(t * 25) * 0.02, 0.42 - 0.24 * k), side); break; }
      case "bang": { const h = S(t * 17); nod("chest", 0.12); shake("head", h * 0.12); arm("l", at(0.42 + h * 0.13, 1.02 + h * 0.1, -0.15), down); arm("r", at(0.42 - h * 0.13, 1.02 - h * 0.1, 0.15), down); break; }
      case "hang": nod("head", -0.9); shake("head", S(t * 15) * 0.12); if (p.left) arm("l", p.left, up); if (p.right) arm("r", p.right, up); leg("l", at(-0.08 + 0.12 * S(t * 23), 0.03, -0.15 + 0.1 * S(t * 11)), fore); leg("r", at(-0.08 - 0.12 * S(t * 23), 0.03, 0.15 + 0.1 * S(t * 13)), fore); break;
      case "toss": nod("chest", -0.3 + 0.7 * k); arm("l", at(-0.1 + 0.5 * k, 1.4 - 0.3 * k, -0.2), dir(0, 0, -1)); arm("r", at(-0.1 + 0.5 * k, 1.4 - 0.3 * k, 0.2), side); break;
    }
  }
  private speak(face: Face, dt: number): void {
    const kind = face === "wide" ? "o" : face === "grit" ? "teeth" : face === "grin" ? "grin" : face === "cry" ? "o" : "";
    if (kind !== this.smile) {
      this.smile = kind; this.mouth?.removeFromParent(); this.mouth = null;
      if (kind) {
        const g = (this.mouth = new THREE.Group()), m = new THREE.Mesh(mouthOf(kind), tooth); g.add(m); g.position.set(0, 0.25, this.lips.front); g.rotation.x = 0.5;
        if (kind === "o") { const w = new THREE.Mesh(mouthOf(kind), ink); w.scale.setScalar(0.66); w.position.z = 0.006; g.add(w); } else for (const x of kind === "teeth" ? [-0.09, -0.03, 0.03, 0.09] : [-0.06, 0, 0.06]) { const l = new THREE.Mesh(BAR, ink); l.position.set(x, kind === "grin" ? 0.01 : 0, 0.006); g.add(l); }
        g.traverse((o) => o.layers.enable(1)); this.bones.get("head")!.add(g);
      }
    }
    if ((this.blink -= dt) < -0.13) this.blink = 1.4 + Math.random() * 3.6;
    const want = face === "wide" ? 1.75 : face === "cry" ? 0.42 : face === "grit" ? 0.5 : face === "grin" ? 0.55 : 1, to = this.blink > 0 || face === "wide" ? want : 0.08, e = this.suit.eyes; e.value += (to - e.value) * Math.min(1, dt * 30);
    if (this.mouth) this.mouth.scale.setScalar(kind === "o" ? 0.95 + 0.3 * Math.sin(this.t * 21) : kind === "grin" ? 1 + 0.12 * Math.sin(this.t * 26) : 1);
  }
  pose(p: HeroPose): void {
    const dt = p.dt, want: Partial<Record<Part, number>> = {}, run = p.body === "stand" ? Math.min(1, p.speed / 2.2) : 0;
    if (this.once && (this.once.left -= dt) <= 0) this.once = null;
    this.pop = Math.min(1, this.pop + dt * 5);
    if (p.body === "cheer" || p.body === "fall") want[p.body] = 1;
    else if (p.body === "sit") { want.fall = 0.6; want.idleLow = 0.4; want[p.arms === "hold" ? "hold" : "idleUp"] = 3; }
    else {
      want.idleLow = 1 - run; want.runLow = run;
      const arms: Part | null = this.once && this.once.part !== "land" ? this.once.part : p.arms === "hold" ? "hold" : p.arms === "up" ? "wave" : null;
      if (arms) want[arms] = 1; else { want.idleUp = 1 - run; want.runUp = run; }
    }
    if (this.once?.part === "land") { for (const k in want) delete want[k as Part]; want.land = 1; }
    this.acts.runLow.timeScale = this.acts.runUp.timeScale = Math.max(0.6, Math.min(2.2, p.speed / 4.4));
    for (const k in this.acts) {
      const c = k as Part;
      this.weights[c] += ((want[c] ?? 0) - this.weights[c]) * Math.min(1, dt * 14);
      this.acts[c].setEffectiveWeight(this.weights[c] < 0.004 ? 0 : this.weights[c]);
    }
    // The mixer only writes what changed, so what play() did to a bone has to be taken back first.
    if (this.was) for (const [n, q] of this.clean) this.bones.get(n)!.quaternion.copy(q);
    this.mixer.update(dt); this.t += dt;
    if (p.play) for (const [n, b] of this.bones) { const q = this.clean.get(n); if (q) q.copy(b.quaternion); else this.clean.set(n, b.quaternion.clone()); }
    const s = p.size * (0.4 + 0.6 * this.pop * (2 - this.pop)), squash = p.flash * 0.16;
    this.turn.rotation.y = -p.aim + (p.spin ?? 0);
    this.turn.scale.setScalar(s);
    this.rig.scale.set(RIG * (1 + squash), RIG * (1 - squash), RIG * (1 + squash));
    this.inner.rotation.z = this.gear.rotation.z = -(p.lean ?? Math.min(0.16, p.speed * 0.014));
    this.suit.flash.value = p.flash;
    if (p.play !== this.was) { if (!p.play || !this.was) this.grip = 0; this.was = p.play; if (!p.play) for (const n of ["upperarml", "upperarmr", "upperlegl", "upperlegr"]) this.bones.get(n)!.scale.setScalar(1); }
    this.grip = p.play ? Math.min(1, this.grip + dt * 7) : 0;
    this.inner.position.y = p.play === "knees" ? -0.2 * this.grip : 0;
    if (p.play) this.play(p);
    this.speak(p.face ?? "calm", dt);
  }

  dispose(): void { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.rig); this.suit.dispose(); (this.ghost?.material as THREE.Material | undefined)?.dispose(); this.body.dispose(); }
}
