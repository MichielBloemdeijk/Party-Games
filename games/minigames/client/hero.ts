import * as THREE from "three";
import { loadModel } from "../../../core/client/download.ts";
import { ModernBody, loadModels } from "../../../core/client/models.ts";
import type { Expression } from "../../../core/client/face.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

/** What a character is doing. `arms` replaces what the arms do, for carrying and holding on. */
export interface HeroPose {
  dt: number; speed: number; aim: number; size: number; flash: number;
  /** 0..1: lights up the outline only, in the same colour. */ edge?: number;
  /** 0..1: black from an explosion. */ soot?: number;
  /** Colour of the flash. White if you leave it out. */
  tint?: string;
  /** stand = standing or running, fall = arms and legs in the air, sit = legs still, cheer = waving. */
  body: "stand" | "fall" | "sit" | "cheer";
  arms?: "hold" | "up";
  expression?: Expression;
  /** Leaning over in the walking direction, in radians. Falls over at 1.5. */
  lean?: number;
  /** Turning around its own axis, on top of `aim`. */
  spin?: number;
}
export type Act = "throw" | "hit" | "land" | "back" | "dash";

/** How high the neck is. */
const HEAD = 1.15;
const RIG = 0.8, UPPER = /^(spine|chest|upperarm|lowerarm|wrist|hand|head)/;
type Part = "idleLow" | "idleUp" | "runLow" | "runUp" | "hold" | "wave" | "fall" | "cheer" | "throw" | "hit" | "land";
const PARTS: Record<Part, [clip: string, half?: "up" | "low"]> = {
  idleLow: ["Idle", "low"], idleUp: ["Idle", "up"], runLow: ["Running_A", "low"], runUp: ["Running_A", "up"], hold: ["2H_Ranged_Aiming", "up"], wave: ["Cheer", "up"],
  fall: ["Jump_Idle"], cheer: ["Cheer"], throw: ["Throw", "up"], hit: ["Hit_A", "up"], land: ["Jump_Land"],
};
let clips: Record<Part, THREE.AnimationClip>;

/** The shared characters, with the parts of their animations that go with empty hands. */
export async function loadHeroes(): Promise<void> {
  const [, gltf] = await Promise.all([loadModels(), loadModel("/models/knight.glb")]);
  clips = Object.fromEntries(Object.entries(PARTS).map(([k, [name, half]]) => {
    const c = gltf.animations.find((a) => a.name === name)!;
    return [k, new THREE.AnimationClip(k, c.duration, half ? c.tracks.filter((t) => UPPER.test(t.name) === (half === "up")) : c.tracks)];
  })) as typeof clips;
}

/** A shared character without a gun. Things to carry go into `gear`, where +x is forward. */
export class Hero {
  readonly obj = new THREE.Group();
  /** Turns along with the character. Put things here that it wears or carries. */
  readonly gear = new THREE.Group();
  /** How high the top of the hat is, for a size of 1. */
  readonly top: number;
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
  /** Squashed below 0 and stretched above it, on a spring. */
  private stretch = 0; private pull = 0;
  private fall = 0; private phase = Math.random() * 7;
  private lastY = 0; private lastSpeed = 0; private surge = 0; private lastAim = 0; private bank = 0;

  constructor(color: string, def: SkinDef) {
    this.body = new ModernBody(color, def);
    this.rig = this.body.obj.children[0].children[0];
    this.obj.add(this.turn);
    this.turn.add(this.inner, this.gear);
    this.inner.add(this.rig);
    // The model looks along +z.
    this.rig.rotation.y = Math.PI / 2;
    // One draw call for everybody. Which part is what shows in the materials that models.ts gave them.
    this.suit = weld(this.rig, (o) => {
      const m = o.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
      return o instanceof THREE.SkinnedMesh ? CLOTH : c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.emissive?.getHexString() === "dff6ff" ? EYE : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
    }, { own: color });
    this.top = Math.max(1.75, (HEAD + this.suit.top) * RIG);
    this.mixer = new THREE.AnimationMixer(this.rig);
    for (const k of Object.keys(PARTS) as Part[]) {
      const a = (this.acts[k] = this.mixer.clipAction(clips[k]));
      a.play(); a.setEffectiveWeight(0); this.weights[k] = 0;
    }
    this.acts.idleLow.time = this.acts.idleUp.time = Math.random();
  }

  act(a: Act): void {
    if (a === "back") { this.pop = 0; this.pull = 6; return; }
    if (a === "dash") { this.pull = 7; return; }
    this.pull += a === "throw" ? 2.5 : -6;
    const part: Part = a, [time, from, speed] = a === "throw" ? [0.42, 0.45, 1.9] : a === "hit" ? [0.3, 0, 1.8] : [0.35, 0, 1.6];
    this.once = { part, left: time };
    this.acts[part].time = from;
    this.acts[part].timeScale = speed;
  }

  /** Shows where they are when something solid stands in front of them. */
  seen(on: boolean): void { this.suit.through.visible = on; }
  /** Fewer corners, for small screens. */
  simple(on: boolean): void { this.suit.simple(on); }
  /** Raises the body above what it stands or sits on. */
  lift(h: number): void { this.inner.position.y = h; }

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
    this.mixer.update(dt);
    // Landing squashes, starting stretches, and everything swings back.
    const y = this.obj.position.y, fell = (y - this.lastY) / Math.max(dt, 1e-3);
    if (dt > 1e-4) {
      if (this.fall < -2.5 && fell > -0.5) this.pull += Math.max(-9, this.fall * 0.9);
      this.fall = fell; this.lastY = y;
      this.surge += (Math.max(-1, Math.min(1, (p.speed - this.lastSpeed) / dt / 40)) - this.surge) * Math.min(1, dt * 10); this.lastSpeed = p.speed;
      const turn = Math.atan2(Math.sin(p.aim - this.lastAim), Math.cos(p.aim - this.lastAim)) / dt; this.lastAim = p.aim;
      this.bank += (Math.max(-0.28, Math.min(0.28, turn * 0.03 * run)) - this.bank) * Math.min(1, dt * 9);
      for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { const h = Math.min(left, 0.008); this.pull += (-this.stretch * 420 - this.pull * 17) * h; this.stretch += this.pull * h; }
    }
    this.body.face.update(dt, p.expression ?? (this.once?.part === "hit" || p.flash > 0.4 || p.body === "fall" ? "surprise" :
      p.body === "cheer" ? "joy" : this.once?.part === "throw" ? "focus" : p.arms === "up" ? "wink" : "calm"));
    const breath = p.body === "stand" ? Math.sin(performance.now() / 420 + this.phase) * 0.012 * (1 - run) : 0, tall = Math.max(-0.35, Math.min(0.35, this.stretch)) + breath, wide = 1 / Math.sqrt(1 + tall);
    const s = p.size * (0.4 + 0.6 * this.pop * (2 - this.pop)), squash = p.flash * 0.16;
    this.turn.rotation.y = -p.aim + (p.spin ?? 0);
    this.turn.scale.setScalar(s);
    this.rig.scale.set(RIG * (1 + squash) * wide, RIG * (1 - squash) * (1 + tall), RIG * (1 + squash) * wide);
    this.inner.rotation.z = this.gear.rotation.z = -(p.lean ?? Math.min(0.16, p.speed * 0.014) + this.surge * 0.22);
    this.inner.rotation.x = p.lean === undefined ? this.bank : 0;
    this.suit.flash.value = p.flash; this.suit.edge.value = p.edge ?? 0; this.suit.soot.value = p.soot ?? 0; this.suit.tint.value.set(p.tint ?? "#ffffff");
  }

  dispose(): void { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.rig); this.suit.dispose(); this.body.dispose(); }
}
