import type * as THREE from "three";
import type { LevelDef, ObstacleDef, WeaponDef } from "../spec.ts";
import type { Arena } from "./arena.ts";
import type { Effects } from "../../../core/client/effects.ts";
import type { Body } from "../../../core/client/look.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

export * from "../../../core/client/look.ts";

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
