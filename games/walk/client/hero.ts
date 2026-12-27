import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ModernBody, loadModels } from "../../../core/client/models.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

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
  /** Leaning over sideways, in radians. Positive is to the right. */
  roll?: number;
  /** 0 = all muscles work, 1 = none do: arms, legs and head go wherever they like. */
  limp?: number;
  /** How far on the ground, from 0 to 1. */
  lying?: number;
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

/** A shared character without a gun. Things to carry go into `gear`, where +x is forward. */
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
  private skin: THREE.MeshStandardMaterial[] = [];
  private pop = 1;
  private bones: THREE.Object3D[] = [];
  private loose = 0;
  private luck = Math.random() * 9;

  constructor(color: string, def: SkinDef) {
    this.body = new ModernBody(color, def);
    this.rig = this.body.obj.children[0].children[0];
    this.obj.add(this.turn);
    this.turn.add(this.inner, this.gear);
    this.inner.add(this.rig);
    // The model looks along +z.
    this.rig.rotation.y = Math.PI / 2;
    const found = new Set<THREE.Material>();
    this.rig.traverse((o) => { if (o instanceof THREE.SkinnedMesh) found.add(o.material as THREE.Material); });
    this.skin = [...found].filter((m): m is THREE.MeshStandardMaterial => "emissive" in m);
    this.rig.traverse((o) => { if (/^(upperarm|lowerarm|upperleg|lowerleg|head|spine)/.test(o.name)) this.bones.push(o); });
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

  /** Raises the body above what it stands or sits on. */
  lift(h: number): void { this.high = h; }
  private high = 0;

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
    this.acts.runLow.timeScale = this.acts.runUp.timeScale = Math.max(0.6, Math.min(2.2, p.speed / 3.6));
    for (const k in this.acts) {
      const c = k as Part;
      this.weights[c] += ((want[c] ?? 0) - this.weights[c]) * Math.min(1, dt * 14);
      this.acts[c].setEffectiveWeight(this.weights[c] < 0.004 ? 0 : this.weights[c]);
    }
    this.mixer.update(dt);
    // A body without muscles: every joint swings on its own, and stops when it lies still.
    this.loose += ((p.limp ?? 0) - this.loose) * Math.min(1, dt * 12);
    if (this.loose > 0.01) this.bones.forEach((b, i) => {
      const t = performance.now() / 1000 * (7 + (i % 4) * 1.7) + i * 2.1 + this.luck, k = this.loose * (b.name.startsWith("spine") ? 0.2 : b.name.startsWith("head") ? 0.45 : 0.95);
      b.rotateX(Math.sin(t) * k); b.rotateZ(Math.sin(t * 0.83 + 1) * k * 0.8);
    });
    const s = p.size * (0.4 + 0.6 * this.pop * (2 - this.pop)), squash = p.flash * 0.16;
    this.turn.rotation.y = -p.aim + (p.spin ?? 0);
    this.turn.scale.setScalar(s);
    this.rig.scale.set(RIG * (1 + squash), RIG * (1 - squash), RIG * (1 + squash));
    const lean = -(p.lean ?? Math.min(0.12, p.speed * 0.012)), roll = p.roll ?? 0, low = p.lying ?? 0;
    this.inner.rotation.set(roll, 0, lean); this.gear.rotation.set(roll, 0, lean);
    this.inner.position.y = this.high + low * 0.24;
    for (const m of this.skin) m.emissive.setScalar(p.flash * 0.8);
  }

  dispose(): void { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.rig); this.body.dispose(); }
}
