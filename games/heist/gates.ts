import { corner, lap, type Place } from "./place.ts";
import type { Car } from "./schema.ts";
import type { Rules } from "./spec.ts";

/** Distance from the axle to the front of a car. */
export const NOSE = 1.8;
export const gateTime = (c: Car): number => c.gate && c.speed ? (c.gate - c.s - NOSE) / c.speed : Infinity;
export const warningTime = (rules: Rules): number => rules.gateWindow + 1;
export const inLane = (c: Car): boolean => c.side * c.lane >= 0.4;
export const canOpen = (c: Car, rules: Rules): boolean => !c.escaped && !c.open && inLane(c) && gateTime(c) <= rules.gateWindow;

/** Give each car its own police cordon. Avoid putting a gate on top of a bin or a bend. */
export function nextGate(c: Car, place: Place, rules: Rules): void {
  c.open = false; c.lane = 0;
  const length = lap(place), seconds = c.passed ? rules.gateEvery : Math.min(4, rules.gateEvery);
  // On a very short custom chase, start looking halfway to the exit at the latest.
  const nose = c.s + NOSE;
  const start = Math.min(nose + c.speed * seconds, !c.passed && c.out ? (nose + c.out) / 2 : Infinity);
  c.gate = 0;
  for (let n = 0; n < length; n++) {
    const at = start + n;
    if (c.out && at > c.out - 3) break;
    if (corner(place, at) || place.bins.some(b => Math.abs((at - b.s + length * 1.5) % length - length / 2) < 3)) continue;
    c.gate = at;
    break;
  }
}
