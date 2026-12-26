import type * as THREE from "three";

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

/** The part of a weapon that decides how it looks and sounds. */
export interface GunLook { color: string; blastRadius: number; pellets: number; range: number; fireRate: number }
export type GunKind = "blaster" | "minigun" | "sniper" | "shotgun" | "launcher";
/** Guns are drawn and heard by what they do, so a weapon made in the console fits in without extra art. */
export function gunKind(w?: GunLook): GunKind {
  if (!w) return "blaster";
  if (w.blastRadius > 0) return "launcher";
  if (w.pellets > 1) return "shotgun";
  if (w.range >= 32) return "sniper";
  return w.fireRate >= 9 ? "minigun" : "blaster";
}
