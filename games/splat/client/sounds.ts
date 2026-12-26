import { makeSounds, playSound } from "../../../core/client/audio.ts";
import type { WeaponDef } from "../spec.ts";

/** One paintball sound: a puff of gas, a dull pop from the barrel, and wet paint. Change a number to change the sound. */
export interface Wet {
  /** Seconds. */
  length: number;
  /** Gas: level, how fast it dies out, and brightness from-to in Hz. */
  puff: [level: number, decay: number, from: number, to: number];
  /** Dull thump: level, how fast it dies out, and pitch from-to in Hz. Keep it low, a high falling tone sounds like a laser. */
  pop: [level: number, decay: number, from: number, to: number];
  /** Squelch: level, start, how fast it dies out, and the lowest and highest pitch it jumps between in Hz. */
  squelch: [level: number, start: number, decay: number, low: number, high: number];
  /** Drops falling off: how many, during how many seconds, and level. */
  drops: [count: number, during: number, level: number];
}

export const WET = {
  // Guns: mostly pop and puff, with some paint in it.
  marker: { length: 0.24, puff: [0.8, 0.016, 5000, 1300], pop: [1, 0.026, 300, 115], squelch: [1.1, 0.012, 0.045, 380, 1700], drops: [2, 0.09, 0.16] },
  sprayer: { length: 0.15, puff: [0.7, 0.01, 5600, 1700], pop: [0.8, 0.016, 340, 150], squelch: [0.9, 0.008, 0.026, 500, 2100], drops: [1, 0.05, 0.12] },
  longshot: { length: 0.42, puff: [1.3, 0.035, 6000, 800], pop: [1.2, 0.05, 230, 70], squelch: [0.9, 0.018, 0.07, 300, 1400], drops: [3, 0.16, 0.14] },
  scatter: { length: 0.36, puff: [1.2, 0.03, 4500, 900], pop: [1.1, 0.04, 240, 80], squelch: [1.6, 0.012, 0.08, 320, 1800], drops: [7, 0.2, 0.18] },
  balloon: { length: 0.4, puff: [0.6, 0.05, 2200, 500], pop: [1.2, 0.06, 190, 75], squelch: [1, 0.03, 0.09, 220, 900], drops: [4, 0.2, 0.2] },
  // Paint landing: mostly wet.
  splat: { length: 0.26, puff: [0.5, 0.007, 4000, 1500], pop: [0.45, 0.02, 220, 100], squelch: [1.6, 0.002, 0.05, 350, 2200], drops: [4, 0.14, 0.2] },
  hit: { length: 0.34, puff: [0.9, 0.01, 5000, 1500], pop: [1, 0.035, 230, 85], squelch: [1.8, 0.004, 0.065, 300, 2000], drops: [6, 0.2, 0.22] },
  burst: { length: 0.95, puff: [1.2, 0.06, 4500, 500], pop: [1.3, 0.09, 150, 50], squelch: [2, 0.01, 0.2, 200, 1700], drops: [22, 0.7, 0.24] },
} satisfies Record<string, Wet>;
export type WetName = keyof typeof WET;

/** Computes a sound sample by sample, without browser parts, so it can be tested. */
export function renderWet(w: Wet, rate: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(w.length * rate), out = new Float32Array(n), dt = 1 / rate, noise = () => Math.random() * 2 - 1;
  let gas = 0, gas2 = 0, turn = 0, low = 0, band = 0, pitch = w.squelch[3], goal = pitch, wobble = 1, jump = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt, [pl, pd, pf, pt] = w.puff, [ol, od, of, ot] = w.pop, [sl, ss, sd, s0, s1] = w.squelch;
    const k = 1 - Math.exp(-2 * Math.PI * (pt + (pf - pt) * Math.exp(-t / pd)) * dt);
    gas += (noise() - gas) * k; gas2 += (gas - gas2) * k;
    let v = (gas2 / Math.sqrt(k)) * pl * Math.exp(-t / pd);
    turn += (ot + (of - ot) * Math.exp(-t / (od * 0.4))) * dt;
    v += Math.sin(turn * 2 * Math.PI) * ol * Math.exp(-t / od) * Math.min(1, t / 0.0008);
    // Squelching is noise through a mouth that keeps changing shape.
    if (--jump <= 0) { jump = rate * (0.003 + Math.random() * 0.008); goal = s0 * (s1 / s0) ** Math.random(); wobble = 0.35 + Math.random() * 0.65; }
    pitch += (goal - pitch) * Math.min(1, dt / 0.0015);
    const f = 2 * Math.sin(Math.PI * Math.min(0.2, pitch * dt));
    low += f * band;
    band += f * (noise() - low - 0.32 * band);
    if (t > ss) v += band * 1.5 * sl * wobble * Math.exp(-(t - ss) / sd) * Math.min(1, (t - ss) / 0.002);
    out[i] = v;
  }
  // Every drop is a tiny bubble: a short soft tone that goes up.
  for (let d = 0; d < w.drops[0]; d++) {
    const from = Math.floor((w.squelch[1] + Math.random() * w.drops[1]) * rate), f = 420 + Math.random() * 800, len = 0.012 + Math.random() * 0.016, level = w.drops[2] * (0.4 + Math.random() * 0.6);
    let a = 0;
    for (let i = from; i < Math.min(n, from + len * 4 * rate); i++) { const t = (i - from) * dt; a += f * (1 + t * 18) * dt; out[i] += Math.sin(a * 2 * Math.PI) * level * Math.exp(-t / len) * Math.min(1, t / 0.001); }
  }
  let top = 0;
  for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * 1.3); top = Math.max(top, Math.abs(out[i])); }
  const fade = Math.floor(n * 0.3);
  for (let i = 0; i < n; i++) out[i] *= (0.95 / top) * Math.min(1, (n - i) / fade);
  return out;
}

/** Chosen by what a gun does, so new weapons from the console get a fitting sound by themselves. */
export const gunSound = (w?: WeaponDef): WetName => !w ? "marker" : w.blastRadius > 0 ? "balloon" : w.pellets > 1 ? "scatter" : w.fireRate >= 9 ? "sprayer" : w.damage >= 50 ? "longshot" : "marker";

const LEVEL: Record<WetName, number> = { marker: 0.6, sprayer: 0.42, longshot: 0.85, scatter: 0.8, balloon: 0.75, splat: 0.6, hit: 0.85, burst: 1 };
const made: Partial<Record<WetName, AudioBuffer[]>> = {};

/** Call once after the audio has started, so the first shot does not have to wait for its sound. */
export function initWet(): void { for (const name of Object.keys(WET) as WetName[]) made[name] = makeSounds((rate) => renderWet(WET[name], rate), 5); }
/** `near` is 0..1. A lower `speed` sounds bigger. */
export function playWet(name: WetName, near = 1, speed = 1): void { if (made[name]) playSound(made[name], LEVEL[name] * near, speed); }
