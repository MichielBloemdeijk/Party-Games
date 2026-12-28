import * as THREE from "three";
import type { Spot } from "./view.ts";
import type { Ride } from "./cars.ts";
import type { HeroPose } from "./hero.ts";

/** Where somebody is, and how high the feet are. */
export type Stand = Spot & { h: number };
const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
/** A spot on a car, wherever it stands and however it rocks. u is forward, v to the right. */
const on = (car: Ride, u: number, h: number, v: number) => car.body.localToWorld(new THREE.Vector3(u, h, v));
/** The same, but on the street next to it. */
const by = (car: Ride, u: number, v: number, aim: number, h = 0): Stand => { const p = car.obj.localToWorld(new THREE.Vector3(u, 0, v)); return { x: p.x, y: p.z, aim: aim - car.obj.rotation.y, h }; };
const DOOR = 0.24, H = Math.PI / 2;
/** Where the hands of the two meet. */
const grip = (side: number, k: number, jerk: number): [number, number, number] => [DOOR, 1.12 - k * 0.12 + jerk * 0.05, side * (0.98 + k * 0.34 + jerk * 0.09)];
const away = (k: number, jerk: number) => 1.42 + k * 0.38 + jerk * 0.1;

/** Being pulled out: first an arm, then half of you hangs over the sill, and one hand still has the door post. */
export function pulled(car: Ride, seat: readonly [number, number], side: number, tug: number, jerk: number, p: HeroPose): Stand {
  const k = ease(tug), t = ease(Math.min(1, 0.45 + tug * 2)), [u, h, v] = grip(side, k, jerk), arm = on(car, u, h, v), post = on(car, 0.8, 1.06, side * 0.7);
  p.play = "pulled"; p.k = k; p.jerk = jerk; p.face = "wide"; p.body = "fall"; p.speed = 0; p.lean = 0.12 + k * 1.02 + jerk * 0.12;
  if (side > 0) { p.right = arm; p.left = post; } else { p.left = arm; p.right = post; }
  const z = seat[1] + (side * 0.52 - seat[1]) * Math.max(k, t * 0.3) + side * jerk * 0.05, c = on(car, seat[0] + (DOOR - seat[0]) * k, 0, z);
  return { x: c.x, y: c.z, aim: side * H * t - car.obj.rotation.y, h: 0.5 + k * 0.24 };
}
/** Pulling: one foot against the car, leaning back with all of your weight. Whoever helps, holds on to the one in front. */
export function pulls(car: Ride, side: number, tug: number, jerk: number, row: number, p: HeroPose): Stand {
  const k = ease(tug), z = side * (away(k, jerk) + row * 0.62), at = by(car, DOOR, z, -side * H);
  p.k = k; p.jerk = jerk; p.face = "grit"; p.speed = 0; p.lean = -0.24 - k * 0.1 - jerk * 0.22; p.body = "stand";
  if (row) { p.play = "chain"; const w = side * (away(k, jerk) + (row - 1) * 0.62 + 0.18); p.left = on(car, DOOR + side * 0.16, 0.66, w); p.right = on(car, DOOR - side * 0.16, 0.66, w); return at; }
  const [u, h, v] = grip(side, k, jerk); p.play = "tug"; p.left = on(car, u + side * 0.07, h, v + side * 0.03); p.right = on(car, u - side * 0.07, h, v + side * 0.09); p.foot = on(car, DOOR + side * 0.16, 0.5, side * 0.97);
  return at;
}
/** A kick from the seat, at somebody who stands next to the car. */
export function boot(car: Ride, seat: readonly [number, number], side: number, k: number, p: HeroPose): Stand {
  const out = Math.sin(Math.min(1, k) * Math.PI), c = on(car, seat[0], 0, seat[1] + side * out * 0.12);
  p.play = "boot"; p.face = "grit"; p.body = "sit"; p.speed = 0; p.lean = -0.5 * out; p.foot = on(car, DOOR, 0.75 + out * 0.3, side * (0.7 + out * 0.78));
  return { x: c.x, y: c.z, aim: side * H * 0.95 - car.obj.rotation.y, h: 0.5 };
}
/** On the bumper: both hands on the edge of the car, and the rest in the wind. */
export function hangs(car: Ride, swing: number, now: number, p: HeroPose): Stand {
  const v = Math.max(-0.7, Math.min(0.7, swing)), z = v + (swing - v) * 1.3 + Math.sin(now * 9) * 0.12, c = car.obj.localToWorld(new THREE.Vector3(-3.15, 0, z));
  p.play = "hang"; p.face = "wide"; p.body = "fall"; p.speed = 0; p.lean = 1.2 + Math.sin(now * 13) * 0.1; p.left = on(car, -2.02, 1.02, v - 0.17); p.right = on(car, -2.02, 1.02, v + 0.17);
  return { x: c.x, y: c.z, aim: Math.atan2(v - z, 1.1) - car.obj.rotation.y, h: 0.5 + Math.abs(Math.sin(now * 11)) * 0.16 };
}
