import type * as THREE from "three";
import type { Effects } from "../../../core/client/effects.ts";
import type { Mood } from "../../../core/client/film.ts";
import type { Marks } from "../../../core/client/marks.ts";
import type { StudioOptions } from "../../../core/client/studio.ts";
import type { Command, Fx, PartyState, Player, Thing } from "../schema.ts";
import type { Content, Entry } from "../spec.ts";
import type { Hero, HeroPose } from "./hero.ts";

/** Somebody on screen. Stages may keep their own things in `own`. */
export interface Actor { hero: Hero; id: string; key: string; x: number; y: number; z: number; aim: number; speed: number; flash: number; alive: boolean; gone: { how: string; t: number; a: number } | null; own: Record<string, any> }
export interface Place { x: number; y: number; z: number; aim: number }
/** Looking down from a height at a spot, or from any place (`from`) to any other (`to`), as [x, up, y]. */
export type Shot = { x: number; y: number; height: number; tilt?: number } | { from: [number, number, number]; to: [number, number, number] };
/** What a stage can use of the page around it. */
export interface Stagehand {
  fx: Effects;
  /** Rings, aim lines and places where something lands. Set them every frame. */
  marks: Marks;
  me: string; mobile: boolean;
  /** TV follows this player without showing any player's private view. */
  watch?: { focus: string };
  /** Is this the practice round, before the real countdown? */
  practice(): boolean;
  state(): PartyState; content(): Content; mode(): Entry<"modes">;
  actor(id: string): Actor | undefined;
  toScreen(x: number, height: number, y: number): { x: number; y: number };
  color(id: string): string;
  /** 0..1: how close something is to what you look at, for the volume of sounds. */
  near(x: number, y: number): number;
}

/**
 * How one minigame looks. It only reads the state, so a stage can be replaced by a prettier one without touching the rules.
 * Everything goes into `root`. x and y of the rules are x and z here.
 */
export abstract class Stage {
  readonly root: THREE.Group;
  readonly k: Stagehand;
  protected time = 0;
  /** True when build() makes shapes for one size of the arena. It is built again when that changes. */
  readonly fixed: boolean = false;
  /** True when it can draw a smaller arena than it was made for by itself, while the round is on. */
  readonly closes: boolean = false;
  /** True when everybody plays in one place, so that a ghost can see all of them at once. */
  readonly together: boolean = true;
  madeFor = 0;
  /** False when it is part of the game that you can not see where people are, or whose they are: then nobody shows through walls or has a ring below them. */
  readonly outlines: boolean = true;
  /** The light and the sky around it. The view mixes in the sky colour of the mode. Without it, `LIGHT` in view.ts decides. */
  readonly mood: [Mood, StudioOptions?] | null = null;
  constructor(root: THREE.Group, k: Stagehand) { this.root = root; this.k = k; }
  /** Makes everything that is always there. */
  abstract build(): void;
  /** Makes the shape of a thing. */
  thing(_t: Thing): THREE.Object3D | null { return null; }
  /** Every frame for each thing. Its position is set already. */
  moveThing(_t: Thing, _o: THREE.Object3D, _dt: number): void {}
  /** Every frame for each player in the arena: change the pose, or what they carry. */
  player(_a: Actor, _p: Player, _pose: HeroPose, _dt: number): void {}
  /** Every frame for each player who is not in the arena: hide what belongs to them. */
  away(_a: Actor): void {}
  /** Every frame. */
  update(dt: number): void { this.time += dt; }
  /** Where a text that the rules show at (x, y) belongs, as [x, up, y]. */
  textAt(x: number, y: number): [number, number, number] { return [x, 1.8, y]; }
  /** Sound and particles of an effect. Return true when nothing else has to happen. */
  event(_f: Fx): boolean { return false; }
  /** Dangers that get an arrow at the edge when they are outside of the picture. */
  threats(): { x: number; y: number; color: string }[] { return []; }
  /** A tap on the stage can steer the same stick and buttons as the player. */
  steer?(cmd: Command, x: number): void;
  /** What the two buttons do for you right now. "" hides one. */
  abstract buttons(p: Player): [string, string];
  /** What the two buttons do, for the explanation before the start. */
  how(p: Player): [string, string] { return this.buttons(p); }
  /** How ready a button is, 0..1. */
  ready(p: Player, _button: 0 | 1): number { return this.k.content().world.main.dashCooldown > 0 ? 1 - p.dashCd / this.k.content().world.main.dashCooldown : 1; }
  /** Button, hint and, for the ordinary push, how far it reaches. */
  haunt(): [string, string, number?] { return ["Boo!", "Catch someone in your ring", this.k.content().world.main.ghostRange]; }
  /** The line below the time. */
  status(_p: Player | undefined): string { return ""; }
  /** What the list of players says behind a name. */
  score(p: Player): string { return p.lives > 0 ? "♥".repeat(p.lives) : "out"; }
  /** Above somebody's head. */
  plate(_p: Player): string { return ""; }
  /** Where the camera looks, instead of at the arena. */
  camera(_at: Place, _self: Player | undefined, _overview: boolean): Shot | null { return null; }
  dispose(): void {}
}
