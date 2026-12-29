import type * as THREE from "three";
import { rumble } from "./pad.ts";

/** Shakes the controller that somebody plays with, or else the phone. A round inside another game waits for its own first tap. TV only shows the hit. */
export function buzz(pattern: VibratePattern): boolean {
  if (document.hidden || new URLSearchParams(location.search).has("watch")) return false;
  if (rumble(pattern)) return true;
  if (navigator.userActivation?.hasBeenActive === false) return false;
  return navigator.vibrate?.(pattern) ?? false;
}

/**
 * What makes a hit feel like one: time stands still for a moment, and the camera gets a push.
 *
 *     feel.hit(0.06); feel.kick(Math.cos(a), Math.sin(a), 0.4);
 *     // every frame: dt = feel.step(dt) for what you draw, and after placing the camera: feel.aim(camera)
 *
 * Only slow down what is on screen. The rules run on the server and know nothing about this.
 */
export class Feel {
  private still = 0; private x = 0; private z = 0; private vx = 0; private vz = 0; private zoom = 0;
  /** Freezes the picture for this many seconds. 0.04 is a tap, 0.1 a big hit. */
  hit(seconds = 0.06): void { this.still = Math.max(this.still, Math.min(0.16, seconds)); }
  /** Pushes the camera over the floor in this direction. It swings back. */
  kick(x: number, z: number, amount = 0.3): void { this.vx += x * amount * 22; this.vz += z * amount * 22; }
  /** Moves the view in for a moment, 0..1. */
  punch(amount = 0.3): void { this.zoom = Math.min(1, this.zoom + amount); }
  /** Give it the real time, and use what it returns for everything that moves. */
  step(dt: number): number {
    for (let left = dt; left > 0; left -= 0.008) { const h = Math.min(left, 0.008); this.vx += (-this.x * 260 - this.vx * 20) * h; this.vz += (-this.z * 260 - this.vz * 20) * h; this.x += this.vx * h; this.z += this.vz * h; }
    this.zoom *= Math.exp(-dt * 9);
    if (this.still <= 0) return dt;
    const slow = Math.min(this.still, dt); this.still -= slow;
    return dt - slow * 0.96;
  }
  aim(camera: THREE.PerspectiveCamera, distance = 15): void { camera.position.x += this.x; camera.position.z += this.z; camera.translateZ(-this.zoom * distance * 0.09); }
}
