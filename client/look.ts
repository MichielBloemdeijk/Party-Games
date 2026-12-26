import type * as THREE from "three";
import type { LevelDef, ObstacleDef, SkinDef, WeaponDef } from "../shared/content/spec.ts";
import type { Arena } from "./arena.ts";
import type { Effects } from "./effects.ts";

/** Each player picks their own look. It never affects the game itself. */
export const STYLES = { modern: "Modern", retro: "Retro" } as const;
export type Style = keyof typeof STYLES;
export const isStyle = (s: string): s is Style => s in STYLES;

/** What a character is doing right now. Looks turn this into animation. */
export interface Pose {
  dt: number; vx: number; vy: number; aim: number;
  dashing: boolean; dashDir: number;
  /** Seconds since the fall began, 0 when standing. */
  fall: number;
  /** Jumping or falling in games with height. */
  air?: boolean;
  /** 0..1 flash after a hit, and gun kick after a shot. */
  flash: number; kick: number;
  reloading: boolean; cheer: boolean;
  weapon?: GunLook;
  /** Radius relative to the default player. */
  size: number;
}
export type Act = "shot" | "hit" | "throw" | "spawn";

export interface Body { obj: THREE.Object3D; pose(p: Pose): void; act(a: Act): void; dispose(): void }
export interface Shot { obj: THREE.Object3D; dispose(): void }
export interface BombLook { obj: THREE.Object3D; set(height: number, fuse: number): void; dispose(): void }
export interface WallLook { obj: THREE.Object3D; set(grow: number, health: number, shake: number, blink: boolean): void; dispose(): void }

/** One complete visual style. To add another, implement this and list it in STYLES and in View.setStyle. */
export interface Look {
  readonly camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly arena: Arena;
  readonly fx: Effects;
  /** Height above the ground where name and damage are shown. */
  readonly plate: number;
  level(l: LevelDef): void;
  body(color: string, skin: SkinDef): Body;
  /** A knocked-out player. `mine` is easier to see. */
  ghost(color: string, mine: boolean): Body;
  shot(w: WeaponDef | undefined, vx: number, vy: number): Shot;
  bomb(color: string, w: WeaponDef | undefined): BombLook;
  wall(color: string, length: number): WallLook;
  obstacle(d: ObstacleDef): WallLook;
  boom(x: number, y: number, r: number): void;
  /** Points the camera at (x, y) from the given height and distance behind. */
  aim(x: number, y: number, height: number, back: number): void;
  /** `quality` 0 is best, 3 is fastest. */
  resize(mobile: boolean, quality: number): void;
  render(dt: number): void;
  dispose(): void;
}

/** The part of a weapon that decides how it looks and sounds. */
export type GunLook = Pick<WeaponDef, "color" | "blastRadius" | "pellets" | "range" | "fireRate">;
export type GunKind = "blaster" | "minigun" | "sniper" | "shotgun" | "launcher";
/** Guns are drawn and heard by what they do, so a weapon made in the console fits in without extra art. */
export function gunKind(w?: GunLook): GunKind {
  if (!w) return "blaster";
  if (w.blastRadius > 0) return "launcher";
  if (w.pellets > 1) return "shotgun";
  if (w.range >= 32) return "sniper";
  return w.fireRate >= 9 ? "minigun" : "blaster";
}
