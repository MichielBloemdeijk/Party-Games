import { crowded, makeSounds, playSound } from "../../../core/client/audio.ts";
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
  /** A pair of bright pops for paint that you landed on somebody else. */
  confirm?: boolean;
}

export const WET = {
  // Guns: mostly pop and puff, with some paint in it.
  marker: { length: 0.24, puff: [0.8, 0.016, 5000, 1300], pop: [1, 0.026, 300, 115], squelch: [1.1, 0.012, 0.045, 380, 1700], drops: [2, 0.09, 0.16] },
  sprayer: { length: 0.15, puff: [0.61, 0.009, 4100, 1050], pop: [0.86, 0.019, 295, 141], squelch: [0.69, 0.009, 0.022, 430, 1510], drops: [1, 0.05, 0.12] },
  longshot: { length: 0.42, puff: [1.3, 0.035, 6000, 800], pop: [1.2, 0.05, 230, 70], squelch: [0.9, 0.018, 0.07, 300, 1400], drops: [3, 0.16, 0.14] },
  scatter: { length: 0.36, puff: [1.2, 0.03, 4500, 900], pop: [1.1, 0.04, 240, 80], squelch: [1.6, 0.012, 0.08, 320, 1800], drops: [7, 0.2, 0.18] },
  balloon: { length: 0.4, puff: [0.6, 0.05, 2200, 500], pop: [1.2, 0.06, 190, 75], squelch: [1, 0.03, 0.09, 220, 900], drops: [4, 0.2, 0.2] },
  // A brush through the air, a bow that lets go, and a can that leaves your hand.
  swish: { length: 0.3, puff: [1.4, 0.07, 1400, 3800], pop: [0.1, 0.02, 200, 100], squelch: [0.7, 0.05, 0.06, 260, 1100], drops: [3, 0.16, 0.14] },
  twang: { length: 0.36, puff: [0.5, 0.05, 3600, 1200], pop: [1, 0.075, 210, 165], squelch: [0.4, 0.03, 0.04, 400, 1500], drops: [2, 0.12, 0.1] },
  // Paint landing: mostly wet.
  splat: { length: 0.26, puff: [0.5, 0.007, 4000, 1500], pop: [0.45, 0.02, 220, 100], squelch: [1.6, 0.002, 0.05, 350, 2200], drops: [4, 0.14, 0.2] },
  hit: { length: 0.35, puff: [0.77, 0.013, 3400, 905], pop: [1.14, 0.052, 214, 78], squelch: [1.6, 0.007, 0.053, 230, 1210], drops: [5, 0.197, 0.18] },
  tag: { length: 0.26, puff: [0.53, 0.012, 4250, 1410], pop: [0.76, 0.029, 255, 120], squelch: [1.29, 0.004, 0.035, 380, 1650], drops: [4, 0.15, 0.17], confirm: true },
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
  if (w.confirm) {
    for (const [at, hz] of [[0.021, 784], [0.064, 1175]]) {
      const first = Math.round(at * rate);
      for (let i = first; i < n; i++) {
        const t = (i - first) * dt;
        out[i] += 0.4 * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / 0.029) * Math.min(1, t / 0.0015);
      }
    }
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
export const gunSound = (w?: WeaponDef): WetName => !w ? "marker" : w.look === "bow" ? "twang" : w.look !== "gun" ? "swish" : w.blastRadius > 0 ? "balloon" : w.pellets > 1 ? "scatter" : w.fireRate >= 9 ? "sprayer" : w.damage >= 50 ? "longshot" : "marker";

const LEVEL: Record<WetName, number> = { marker: 0.44, sprayer: 0.29, longshot: 0.65, scatter: 0.62, balloon: 0.6, swish: 0.45, twang: 0.55, splat: 0.38, hit: 0.57, tag: 0.53, burst: 0.49 };
const made: Partial<Record<WetName, AudioBuffer[]>> = {};

/** Alarms and jingles for kill streaks. */
export interface Tune {
  length: number;
  /** Tones: start, length, pitch from-to in Hz, and level. */
  tones: [start: number, length: number, from: number, to: number, level: number][];
  /** Rumble: level, how fast it dies out, and brightness from-to in Hz. */
  rumble?: [level: number, decay: number, from: number, to: number];
  /** Noise that swells until the end, for something coming closer: level, and brightness from-to in Hz. */
  roar?: [level: number, from: number, to: number];
  /** A hard, bright bang at the start: level, and how fast it dies out. */
  crack?: [level: number, decay: number];
  /** Debris: how many bits come down, during how many seconds, and level. */
  debris?: [count: number, during: number, level: number];
  /** How many overtones a tone has. More is harsher. */
  buzz?: number;
  /** Overdrive: 1 is clean, more is rougher. */
  drive?: number;
}
/** An air-raid siren has two rotors that turn together, a minor third apart. It winds up slowly and never quite stops. */
const rotors = (at: number, length: number, from: number, to: number): Tune["tones"] => [[at, length, from, to, 0.5], [at, length, from * 1.2, to * 1.2, 0.4]];
export const TUNES = {
  reward: { length: 0.55, tones: [[0, 0.16, 523, 523, 0.6], [0.09, 0.16, 659, 659, 0.6], [0.18, 0.34, 784, 784, 0.7]] },
  warning: { length: 0.6, tones: [[0, 0.16, 440, 440, 0.7], [0.22, 0.32, 370, 370, 0.7]] },
  siren: { length: 7, buzz: 5, drive: 1.25, tones: [...rotors(0, 2.2, 110, 415), ...rotors(2.2, 1.5, 415, 415), ...rotors(3.7, 1.3, 415, 290), ...rotors(5, 1.9, 290, 415)] },
  // Something very heavy coming down.
  incoming: { length: 3, tones: [[0, 2.95, 95, 48, 0.5]], roar: [1.2, 180, 1500], buzz: 4, drive: 1.8 },
  alarm: { length: 0.42, buzz: 4, drive: 1.25, tones: [[0, 0.105, 392, 378, 0.53], [0.136, 0.174, 330, 294, 0.62]] },
  // Air that runs out of a bunker.
  hiss: { length: 1, tones: [], rumble: [1.4, 0.4, 9000, 2600] },
  // The match is won.
  win: { length: 1.5, buzz: 5, tones: [[0, 0.16, 392, 392, 0.5], [0.13, 0.16, 523, 523, 0.5], [0.26, 0.16, 659, 659, 0.5], [0.39, 0.95, 784, 784, 0.55], [0.39, 0.95, 523, 523, 0.4], [0.39, 0.95, 659, 659, 0.4]] },
  // One blade of a helicopter, and a moment of a rocket engine. They are repeated for as long as it flies.
  chop: { length: 0.2, buzz: 4, drive: 1.5, tones: [[0, 0.09, 92, 54, 0.8]], rumble: [1.1, 0.045, 1500, 260] },
  jet: { length: 0.75, drive: 1.4, tones: [[0, 0.7, 74, 70, 0.25]], rumble: [1.3, 0.4, 2600, 900] },
  tick: { length: 0.16, tones: [[0, 0.14, 880, 880, 0.7]] },
  nuke: { length: 6.5, drive: 2.2, crack: [3.5, 0.06], tones: [[0, 0.7, 140, 34, 1.8], [0.05, 2.6, 46, 24, 0.35]], rumble: [2, 0.9, 6000, 130], debris: [90, 3.5, 0.3] },
  // Added to the wet sound of grenades and airstrikes.
  blast: { length: 0.9, drive: 3, crack: [2, 0.018], tones: [[0, 0.3, 150, 42, 1.3]], rumble: [1.6, 0.16, 5000, 160], debris: [14, 0.5, 0.35] },
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;
export function renderTune(tune: Tune, rate: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(tune.length * rate), out = new Float32Array(n), dt = 1 / rate;
  for (const [start, length, from, to, level] of tune.tones) {
    let turn = 0;
    const first = Math.floor(start * rate), count = Math.min(n - first, Math.floor(length * rate));
    for (let i = 0; i < count; i++) {
      const u = i / count;
      turn += from * (to / from) ** u * dt * 2 * Math.PI;
      // A few overtones make it sound like a horn instead of a test tone.
      let v = Math.sin(turn) + Math.sin(turn * 2) * 0.35 + Math.sin(turn * 3) * 0.2;
      for (let h = 4; h <= (tune.buzz ?? 0); h++) v += Math.sin(turn * h) / h;
      out[first + i] += v * level * Math.min(1, i / (rate * 0.006), (count - i) / (rate * 0.03));
    }
  }
  if (tune.rumble) {
    const [level, decay, from, to] = tune.rumble;
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const t = i * dt, k = 1 - Math.exp(-2 * Math.PI * (to + (from - to) * Math.exp(-t / (decay * 0.35))) * dt);
      a += (Math.random() * 2 - 1 - a) * k; b += (a - b) * k;
      out[i] += (b / Math.sqrt(k)) * level * Math.exp(-t / decay);
    }
  }
  if (tune.roar) {
    const [level, from, to] = tune.roar;
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n, k = 1 - Math.exp(-2 * Math.PI * from * (to / from) ** u * dt);
      a += (Math.random() * 2 - 1 - a) * k; b += (a - b) * k;
      out[i] += (b / Math.sqrt(k)) * level * u * u;
    }
  }
  if (tune.crack) for (let i = 0; i < n; i++) out[i] += (Math.random() * 2 - 1) * tune.crack[0] * Math.exp((-i * dt) / tune.crack[1]);
  // Rough little thuds, fewer and softer as time goes on.
  if (tune.debris) for (let d = 0; d < tune.debris[0]; d++) {
    const u = Math.random() ** 1.6, from = Math.floor((0.06 + u * tune.debris[1]) * rate), len = 0.008 + Math.random() * 0.03, level = tune.debris[2] * (1 - u * 0.7) * (0.3 + Math.random() * 0.7), k = 0.08 + Math.random() * 0.4;
    let a = 0;
    for (let i = from; i < Math.min(n, from + len * 5 * rate); i++) { a += (Math.random() * 2 - 1 - a) * k; out[i] += (a / Math.sqrt(k)) * level * Math.exp((-(i - from) * dt) / len); }
  }
  let top = 0;
  for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * (tune.drive ?? 1)); top = Math.max(top, Math.abs(out[i])); }
  const fade = Math.min(n, Math.floor(rate * 0.3));
  for (let i = 0; i < n; i++) out[i] *= (0.95 / top) * Math.min(1, (n - 1 - i) / fade);
  return out;
}
const LOUD: Record<TuneName, number> = { reward: 0.4, warning: 0.45, siren: 0.34, incoming: 0.71, alarm: 0.39, hiss: 0.4, win: 0.5, chop: 0.3, jet: 0.35, tick: 0.35, nuke: 0.7, blast: 0.5 }, tunes: Partial<Record<TuneName, AudioBuffer[]>> = {};
export function playTune(name: TuneName, near = 1, speed = 1): void { if (tunes[name]) playSound(tunes[name], LOUD[name] * near, speed, name === "jet" || name === "chop" ? 0.04 : 0); }

/** Call once after the audio has started, so the first shot does not have to wait for its sound. */
export function initWet(): void { for (const name of Object.keys(TUNES) as TuneName[]) tunes[name] = makeSounds((rate) => renderTune(TUNES[name], rate), 1); for (const name of Object.keys(WET) as WetName[]) made[name] = makeSounds((rate) => renderWet(WET[name], rate), name === "sprayer" || name === "splat" || name === "marker" ? 5 : 3); }
/** `near` is 0..1. A lower `speed` sounds bigger. */
export function playWet(name: WetName, near = 1, speed = 1, pan = 0): void { if (made[name]) playSound(made[name], LEVEL[name] * crowded(near), speed, name === "tag" ? 0 : 0.063, pan); }
