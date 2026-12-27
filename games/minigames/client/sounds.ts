import { makeSounds, playSound } from "../../../core/client/audio.ts";

/** Sounds that only the minigames need. Each is computed once, the first time it is heard. */
type Wave = (t: number, noise: () => number) => number;
const TAU = Math.PI * 2, tone = (f: number, t: number) => Math.sin(TAU * f * t), fade = (t: number, k: number) => Math.exp(-t * k);
/** A pitch that slides from one to another during `time`. */
const slide = (from: number, to: number, time: number, t: number) => { const k = Math.log(to / from) / time; return Math.sin((TAU * from * (Math.exp(k * Math.min(t, time)) - 1)) / k); };
const MAKE = {
  /** The last seconds before something happens. */
  tick: [0.12, (t) => (tone(1250, t) + tone(2500, t) * 0.4) * fade(t, 45) * 0.6],
  /** A wooden lid lands on the rim of a glass. */
  lid: [0.31, (t, n) => (n() * 0.4 + tone(230, t) * 0.7) * fade(t, 62) + (tone(1460, t) + tone(2195, t) * 0.3) * fade(t, 17) * 0.26],
  /** A lift that arrives. */
  ding: [1.1, (t) => (tone(1046, t) * fade(t, 5) + (t > 0.16 ? tone(1396, t - 0.16) * fade(t - 0.16, 4) : 0) + tone(2093, t) * fade(t, 9) * 0.3) * 0.4],
  /** The doors clunk shut, then the warning bell rings. */
  doors: [0.57, (t, n) => (n() * 0.4 + tone(110, t) * 0.6) * fade(t, 38) + (t > 0.08 ? (tone(740, t) + tone(1480, t) * 0.35) * fade(t - 0.08, 7) * 0.45 : 0)],
  leap: [0.36, (t) => slide(330, 1000, 0.32, t) * fade(t, 7) * 0.52],
  /** Two hands that meet. */
  slap: [0.22, (t, n) => n() * fade(t, 55) + tone(310, t) * fade(t, 40) * 0.6 + (t > 0.012 ? n() * fade(t - 0.012, 26) * 0.35 : 0)],
  /** Two notes as the camera focuses. */
  focus: [0.43, (t) => {
    const b = t < 0.11 ? t : t - 0.13;
    return b < 0 ? 0 : tone(t < 0.11 ? 880 : 1320, b) * Math.min(1, b * 180) * fade(b, 18) * 0.55;
  }],
  /** The shutter of an old camera, with a flash that charges again. */
  shutter: [0.9, (t, n) => n() * fade(t, 90) + (t > 0.09 ? n() * fade(t - 0.09, 70) * 0.7 : 0) + slide(1800, 6500, 0.8, t) * 0.05 * Math.min(1, t * 5) * (t < 0.8 ? 1 : 0)],
  /** Something that carries too much. */
  creak: [0.6, (t) => Math.sign(tone(70 + Math.sin(t * 9) * 26, t)) * Math.abs(tone(13 + t * 9, t)) * 0.3 * Math.sin((Math.PI * t) / 0.6)],
  /** A laugh of two notes, for whoever fell for it. */
  haha: [0.5, (t) => { const k = t < 0.2 ? t : t - 0.22, f = t < 0.2 ? 620 : 470; return k < 0 ? 0 : (tone(f, k) + tone(f * 2, k) * 0.5 + tone(f * 3, k) * 0.25) * Math.sin(Math.min(Math.PI, k * 14)) * 0.4; }],
  /** Two people change places. */
  zip: [0.32, (t) => (slide(300, 2400, 0.3, t) + slide(2400, 300, 0.3, t) * 0.7) * 0.3 * Math.sin((Math.PI * Math.min(t, 0.32)) / 0.32)],
  /** Something that gets much too hot. */
  sizzle: [0.5, (t, n) => n() * (0.35 + 0.65 * Math.abs(tone(31, t) * tone(7.3, t))) * 0.35 * Math.sin((Math.PI * t) / 0.5)],
  /** A cheap horn, for whoever comes from the other side. */
  honk: [0.42, (t) => { const k = t < 0.16 ? t : t - 0.2, on = k > 0 && (t < 0.16 || t > 0.2); return on ? (Math.sign(tone(311, t)) * 0.5 + Math.sign(tone(392, t)) * 0.4) * Math.min(1, k * 60) * Math.min(1, (t < 0.16 ? 0.16 - t : 0.42 - t) * 40) * 0.32 : 0; }],
  /** Falling for much too long. */
  whistle: [1.1, (t) => (slide(1900, 320, 1.1, t) + Math.sin(TAU * 7 * t) * 0.04) * 0.3 * Math.min(1, t * 20) * (1 - (t / 1.1) ** 4)],
  /** Something soft lands head first. */
  plop: [0.3, (t, n) => slide(520, 90, 0.12, t) * fade(t, 14) * 0.9 + n() * fade(t, 40) * 0.3],
  /** Time slows down. */
  whoom: [0.9, (t, n) => slide(210, 42, 0.8, t) * 0.8 * Math.sin((Math.PI * t) / 0.9) + n() * 0.06 * Math.sin((Math.PI * t) / 0.9)],
} satisfies Record<string, [seconds: number, wave: Wave]>;
export type MiniSound = keyof typeof MAKE;
const made = new Map<MiniSound, AudioBuffer[]>();

export function sound(name: MiniSound, near = 1, speed = 1): void {
  let list = made.get(name);
  if (!list?.length) {
    const [time, wave] = MAKE[name] as [number, Wave];
    made.set(name, (list = makeSounds((rate) => Float32Array.from({ length: Math.floor(rate * time) }, (_, i) => Math.max(-1, Math.min(1, wave(i / rate, () => Math.random() * 2 - 1)))), 2)));
  }
  playSound(list, near * 0.8, speed);
}
