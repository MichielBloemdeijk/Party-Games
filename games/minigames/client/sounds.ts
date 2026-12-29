import { audioState, effect, makeSounds, playSound, prepareEffects, volume } from "../../../core/client/audio.ts";
import type { Cue } from "../../../core/client/cue.ts";

/** The short sounds that the minigames have in common. */
type Wave = (t: number, noise: () => number) => number;
const TAU = Math.PI * 2, tone = (f: number, t: number) => Math.sin(TAU * f * t), fade = (t: number, k: number) => Math.exp(-t * k);
/** A pitch that slides from one to another during `time`. */
const slide = (from: number, to: number, time: number, t: number) => { const k = Math.log(to / from) / time; return Math.sin(TAU * (from * Math.expm1(k * Math.min(t, time)) / k + to * Math.max(0, t - time))); };
const MAKE = {
  /** The last seconds before something happens. */
  tick: { length: 0.098, notes: [[0, 790, 710, 0.018, 0.4, "wood"], [0.012, 1294, 1150, 0.011, 0.12]], noise: [0.22, 0.008, 4200, 550] },
  /** A wooden lid lands on the rim of a glass. */
  lid: { length: 0.29, notes: [[0, 223, 174, 0.034, 0.61, "wood"], [0.008, 1319, 1319, 0.066, 0.25, "glass"], [0.041, 465, 401, 0.018, 0.21, "wood"]], noise: [0.47, 0.013, 3400, 540] },
  /** A lift that arrives. */
  ding: { length: 0.77, notes: [[0, 784, 784, 0.119, 0.36, "glass"], [0.116, 1047, 1047, 0.165, 0.33, "glass"], [0.118, 523, 523, 0.131, 0.17]] },
  /** The doors clunk shut, then the warning bell rings. */
  doors: { length: 0.54, notes: [[0, 130, 77, 0.053, 0.61], [0.037, 327, 195, 0.028, 0.33, "metal"], [0.106, 740, 740, 0.123, 0.34, "metal"]], noise: [0.57, 0.035, 1500, 520] },
  leap: [0.36, (t) => slide(330, 1000, 0.32, t) * fade(t, 7) * 0.52],
  /** Two hands that meet. */
  slap: { length: 0.24, notes: [[0, 257, 124, 0.03, 0.57], [0.012, 497, 270, 0.022, 0.25, "wood"]], noise: [1.32, 0.029, 5100, 940], scatter: [3, 0.058, 610, 0.14, "wood"] },
  /** Two notes as the camera focuses. */
  focus: [0.43, (t) => {
    const b = t < 0.11 ? t : t - 0.13;
    return b < 0 ? 0 : tone(t < 0.11 ? 880 : 1320, b) * Math.min(1, b * 180) * fade(b, 18) * 0.55;
  }],
  /** The shutter of an old camera, with a flash that charges again. */
  shutter: { length: 0.53, notes: [[0, 480, 265, 0.019, 0.45, "metal"], [0.074, 224, 120, 0.026, 0.61, "wood"], [0.106, 880, 2300, 0.12, 0.09]], noise: [1.02, 0.015, 5500, 780], scatter: [4, 0.075, 1150, 0.15, "metal"] },
  /** Something that carries too much. */
  creak: { length: 0.58, notes: [[0, 198, 129, 0.136, 0.31, "reed"], [0.095, 258, 135, 0.143, 0.27, "wood"], [0.25, 176, 89, 0.134, 0.24, "reed"]], scatter: [12, 0.44, 325, 0.27, "wood"] },
  /** A laugh of two notes, for whoever fell for it. */
  haha: [0.5, (t) => { const k = t < 0.2 ? t : t - 0.22, f = t < 0.2 ? 620 : 470; return k < 0 ? 0 : (tone(f, k) + tone(f * 2, k) * 0.5 + tone(f * 3, k) * 0.25) * Math.sin(Math.min(Math.PI, k * 14)) * 0.4; }],
  /** Two people change places. */
  zip: [0.32, (t) => (slide(300, 2400, 0.3, t) + slide(2400, 300, 0.3, t) * 0.7) * 0.3 * Math.sin((Math.PI * Math.min(t, 0.32)) / 0.32)],
  /** Something that gets much too hot. */
  sizzle: [0.5, (t, n) => n() * (0.35 + 0.65 * Math.abs(tone(31, t) * tone(7.3, t))) * 0.35 * Math.sin((Math.PI * t) / 0.5)],
  /** A cheap horn, for whoever comes from the other side. */
  honk: { length: 0.42, notes: [[0, 292, 311, 0.064, 0.33, "reed"], [0.003, 363, 392, 0.055, 0.22, "reed"], [0.149, 342, 314, 0.086, 0.34, "reed"], [0.153, 424, 390, 0.082, 0.25, "reed"]] },
  /** Falling for much too long. */
  whistle: [1.1, (t) => (slide(1900, 320, 1.1, t) + Math.sin(TAU * 7 * t) * 0.04) * 0.3 * Math.min(1, t * 20) * (1 - (t / 1.1) ** 4)],
  /** Something soft lands head first. */
  plop: { length: 0.295, notes: [[0, 375, 84, 0.051, 0.7, "rubber"], [0.052, 168, 121, 0.034, 0.43]], noise: [0.54, 0.017, 2600, 570] },
  /** Time slows down. */
  whoom: [0.9, (t, n) => slide(210, 42, 0.8, t) * 0.8 * Math.sin((Math.PI * t) / 0.9) + n() * 0.06 * Math.sin((Math.PI * t) / 0.9)],
} satisfies Record<string, [seconds: number, wave: Wave] | Cue>;
export type MiniSound = keyof typeof MAKE;
export function initTones(): void {
  const { tick, lid, ding, doors, slap, shutter, creak, honk, plop } = MAKE;
  prepareEffects({ tick, lid, ding, doors, slap, shutter, creak, honk, plop });
}
const made = new Map<MiniSound, AudioBuffer[]>();

export function sound(name: MiniSound, near = 1, speed = 1): void {
  const recipe = MAKE[name];
  if (!Array.isArray(recipe)) return effect(recipe, near * 0.8, speed, name === "ding" ? 0 : 0.045);
  if (!volume.value || audioState() !== "running" || document.hidden || near < 0.025) return;
  let list = made.get(name);
  if (!list?.length) {
    const [time, wave] = recipe as [number, Wave];
    made.set(name, (list = makeSounds((rate) => Float32Array.from({ length: Math.floor(rate * time) }, (_, i) => Math.max(-1, Math.min(1, wave(i / rate, () => Math.random() * 2 - 1)))), 2)));
  }
  playSound(list, near * 0.8, speed);
}
