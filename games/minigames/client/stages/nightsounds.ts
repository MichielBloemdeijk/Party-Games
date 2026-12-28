import { makeSounds, playSound } from "../../../../core/client/audio.ts";

/** Sounds of the three games at night: One Blanket, Behind You and Midnight. Each is computed once, the first time it is heard. */
type Wave = (t: number, noise: () => number) => number;
const TAU = Math.PI * 2, tone = (f: number, t: number) => Math.sin(TAU * f * t), fade = (t: number, k: number) => Math.exp(-t * k), swell = (t: number, d: number) => Math.sin((Math.PI * Math.min(t, d)) / d);
const slide = (from: number, to: number, time: number, t: number) => { const k = Math.log(to / from) / time; return Math.sin((TAU * from * (Math.exp(k * Math.min(t, time)) - 1)) / k); };
const bell = (f: number, t: number) => (tone(f * 0.5, t) * fade(t, 1.1) * 0.6 + tone(f, t) * fade(t, 1.6) + tone(f * 1.19, t) * fade(t, 2.2) * 0.6 + tone(f * 1.5, t) * fade(t, 2.8) * 0.4 + tone(f * 2.02, t) * fade(t, 3.4) * 0.5 + tone(f * 2.74, t) * fade(t, 6) * 0.3) * 0.3;
const MAKE = {
  /** The church, for every second that counts, and for twelve o'clock. */
  bell: [2.6, (t) => bell(294, t)], bigbell: [3.8, (t) => bell(196, t) * 1.2],
  /** A rocket that leaves. */
  whoosh: [0.9, (t, n) => (n() * 0.5 * Math.min(1, t * 30) + slide(420, 2600, 0.7, t) * 0.12) * fade(t, 3.6)],
  /** Burning fuse. */
  hiss: [0.5, (t, n) => n() * 0.18 * swell(t, 0.5) * (0.6 + 0.4 * tone(37, t))],
  /** A burst far away in the sky, with crackle. */
  far: [1.6, (t, n) => (tone(58 - t * 14, t) * fade(t, 6) * 0.9 + n() * fade(t, 9) * 0.35) * Math.min(1, t * 200) + (t > 0.35 && n() > 0.965 ? n() * 0.7 * fade(t - 0.35, 2.6) : 0)],
  snow: [0.16, (t, n) => n() * fade(t, 34) * 0.55 + slide(260, 90, 0.1, t) * fade(t, 30) * 0.5],
  toss: [0.2, (t, n) => n() * swell(t, 0.2) * 0.22 + slide(300, 620, 0.2, t) * swell(t, 0.2) * 0.12],
  /** The hinge of an old door, slow. */
  hinge: [1.05, (t, n) => { const f = 190 + 130 * Math.sin(t * 3.1) + 60 * Math.sin(t * 11), stick = Math.max(0, tone(17 + t * 16, t)) ** 3; return (tone(f, t) * 0.5 + tone(f * 2.01, t) * 0.35 + tone(f * 3.03, t) * 0.25 + n() * 0.1) * stick * swell(t, 1.05) * 0.75; }],
  /** Light goes on, and somebody breathes in. */
  gasp: [0.7, (t, n) => (t < 0.03 ? n() * 0.7 : 0) + (tone(130, t) + tone(164, t) + tone(195, t) + tone(247, t)) * 0.16 * fade(t, 3.5) * Math.min(1, t * 90)],
  shut: [0.35, (t, n) => n() * fade(t, 60) * 0.5 + tone(84, t) * fade(t, 15) * 0.9],
  /** "Ooh!" Something ice cold. */
  yelp: [0.42, (t) => { const f = 520 + 520 * Math.sin(Math.min(1, t * 5) * 1.4) - t * 300 + 14 * Math.sin(t * 160); return (Math.sin((TAU * f * t) / 1) * 0.5 + Math.sin((TAU * f * 2 * t)) * 0.28) * swell(t, 0.42) * 0.8; }],
  /** Cloth that is pulled. */
  rub: [0.3, (t, n) => n() * 0.2 * swell(t, 0.3) * (0.5 + 0.5 * tone(21, t))],
  /** The window blows open. */
  gust: [2.4, (() => { let a = 0; return (t: number, n: () => number) => { a += (n() - a) * (0.03 + 0.05 * swell(t, 2.4)); return a * 2.4 * swell(t, 2.4); }; })()],
  purr: [1.3, (t, n) => (n() * 0.3 + tone(52, t) * 0.7) * (0.5 + 0.5 * Math.sign(tone(25, t))) * swell(t, 1.3) * 0.4],
  meow: [0.6, (t) => { const f = 480 + 330 * swell(t, 0.6); let p = 0; for (let k = 1; k < 5; k++) p += Math.sin(TAU * f * k * t * 0.98) / k; return p * 0.25 * swell(t, 0.6); }],
  shiver: [0.4, (t, n) => n() * 0.25 * (Math.abs(tone(11, t)) > 0.7 ? 1 : 0.05) * swell(t, 0.4)],
  /** Your own heart. */
  heart: [0.42, (t) => tone(56 - t * 30, t) * fade(t, 16) * 1.1 + (t > 0.16 ? tone(50 - (t - 0.16) * 30, t - 0.16) * fade(t - 0.16, 17) * 0.8 : 0)],
  /** A ghost giggles. */
  giggle: [0.7, (t) => { const k = t % 0.12, f = 690 + 160 * Math.sin(t * 9) - t * 130; return (tone(f, t) * 0.5 + tone(f * 1.5, t) * 0.2) * swell(k, 0.12) * fade(t, 1.6) * 0.5; }],
  /** And has you. */
  scream: [0.9, (t, n) => { const f = 260 + 700 * Math.min(1, t * 5) - t * 240 + 40 * Math.sin(t * 60); return (Math.sign(tone(f, t)) * 0.2 + tone(f * 0.5, t) * 0.4 + n() * 0.16) * swell(t, 0.9); }],
  /** It did not expect the light. */
  eek: [0.5, (t) => slide(1500, 420, 0.45, t) * swell(t, 0.5) * 0.45 + slide(2260, 640, 0.45, t) * swell(t, 0.5) * 0.2],
  coin: [0.4, (t) => (tone(988, t) * (t < 0.07 ? 1 : 0) + (t >= 0.07 ? tone(1319, t - 0.07) * fade(t - 0.07, 9) : 0)) * 0.34],
  jewel: [1, (t) => [784, 988, 1175, 1568].reduce((a, f, i) => a + (t > i * 0.07 ? tone(f, t - i * 0.07) * fade(t - i * 0.07, 5) : 0), 0) * 0.2],
  /** Hands around a mouth. */
  hey: [0.34, (t) => { const f = 330 + 120 * swell(t, 0.34); let p = 0; for (let k = 1; k < 7; k++) p += tone(f * k, t) * (k === 2 || k === 3 ? 0.6 : 0.25); return p * 0.35 * swell(t, 0.34); }],
  thunder: [2.6, (() => { let a = 0; return (t: number, n: () => number) => { a += (n() - a) * 0.035; return a * 5 * fade(t, 1.4) * (0.6 + 0.4 * tone(3.1, t)) * Math.min(1, t * 12); }; })()],
  /** The big clock, and all lamps go out. */
  doom: [2.8, (t, n) => bell(131, t) + slide(300, 40, 1.2, t) * fade(t, 2) * 0.4 + n() * 0.05 * fade(t, 2)],
} satisfies Record<string, [seconds: number, wave: Wave]>;
export type NightSound = keyof typeof MAKE;
const made = new Map<NightSound, AudioBuffer[]>();
export function night(name: NightSound, near = 1, speed = 1): void {
  let list = made.get(name);
  if (!list?.length) {
    const [time, wave] = MAKE[name] as [number, Wave];
    made.set(name, (list = makeSounds((rate) => Float32Array.from({ length: Math.floor(rate * time) }, (_, i) => Math.max(-1, Math.min(1, wave(i / rate, () => Math.random() * 2 - 1)))), 1)));
  }
  playSound(list, near * 0.8, speed);
}
