import { makeSounds, playSound } from "../../../core/client/audio.ts";
import type { SkinId } from "../spec.ts";

/** Notes as [start, pitch from, pitch to, how fast it dies out, level], and an optional burst of noise. */
interface Tone { length: number; notes: [number, number, number, number, number][]; noise?: [level: number, decay: number] }
const DWARVES = {
  strike: { length: 0.2, notes: [[0, 1500, 1420, 0.028, 0.22], [0, 2300, 2240, 0.018, 0.14], [0, 190, 80, 0.03, 0.45]], noise: [0.4, 0.014] },
  fuse: { length: 0.9, notes: [[0, 1900, 3200, 0.5, 0.05]], noise: [0.32, 0.6] },
  bank: { length: 0.55, notes: [[0, 1050, 1050, 0.05, 0.25], [0.07, 1320, 1320, 0.05, 0.25], [0.14, 1570, 1570, 0.06, 0.25], [0.21, 2100, 2100, 0.12, 0.25]], noise: [0.12, 0.02] },
  full: { length: 0.4, notes: [[0, 330, 300, 0.07, 0.4], [0.13, 262, 240, 0.1, 0.4]] },
  rumble: { length: 1.1, notes: [[0, 58, 40, 0.4, 0.9]], noise: [0.55, 0.35] },
  horn: { length: 2.4, notes: [[0, 174, 196, 0.8, 0.55], [0, 262, 294, 0.8, 0.35], [0, 349, 392, 0.7, 0.22], [0.75, 262, 262, 0.9, 0.5], [0.75, 392, 392, 0.9, 0.3], [0.75, 524, 524, 0.8, 0.2]] },
  cheer: { length: 0.48, notes: [[0, 390, 523, 0.07, 0.31], [0.1, 520, 784, 0.1, 0.26]] },
  boo: { length: 0.56, notes: [[0, 640, 185, 0.13, 0.35], [0.05, 490, 130, 0.15, 0.18]] },
  swing: { length: 0.12, notes: [], noise: [0.12, 0.03] },
  dig: { length: 0.14, notes: [[0, 210, 90, 0.03, 0.5]], noise: [0.5, 0.018] },
  gone: { length: 0.3, notes: [[0, 150, 60, 0.06, 0.6]], noise: [0.7, 0.06] },
  loot: { length: 0.3, notes: [[0, 880, 880, 0.05, 0.25], [0.06, 1320, 1320, 0.09, 0.25]] },
  clink: { length: 0.25, notes: [[0, 1900, 1850, 0.05, 0.3], [0, 2870, 2800, 0.03, 0.2]], noise: [0.2, 0.008] },
  bought: { length: 0.5, notes: [[0, 1250, 1240, 0.09, 0.45], [0.13, 1250, 1240, 0.09, 0.45], [0.26, 1660, 1650, 0.14, 0.45]] },
  built: { length: 0.3, notes: [[0, 170, 110, 0.05, 0.8], [0.09, 220, 140, 0.05, 0.6]], noise: [0.35, 0.02] },
  hit: { length: 0.22, notes: [[0, 260, 80, 0.06, 0.8]], noise: [0.5, 0.03] },
  twang: { length: 0.3, notes: [[0, 480, 190, 0.06, 0.45]], noise: [0.12, 0.05] },
  boom: { length: 1.1, notes: [[0, 120, 28, 0.28, 1.2]], noise: [1.2, 0.2] },
  ko: { length: 0.7, notes: [[0, 420, 90, 0.2, 0.6]], noise: [0.2, 0.05] },
  knock: { length: 0.35, notes: [[0, 120, 70, 0.05, 0.7], [0.14, 110, 65, 0.05, 0.5]] },
  tick: { length: 0.1, notes: [[0, 900, 900, 0.03, 0.35]] },
  // Wheels over a joint of the rails, and a load that falls into the cart
  clack: { length: 0.16, notes: [[0, 640, 600, 0.02, 0.3], [0.05, 520, 490, 0.025, 0.25], [0, 120, 80, 0.03, 0.4]], noise: [0.2, 0.012] },
  load: { length: 0.35, notes: [[0, 240, 150, 0.04, 0.5], [0.07, 300, 180, 0.04, 0.4], [0.14, 220, 130, 0.05, 0.4]], noise: [0.35, 0.05] },
  alarm: { length: 0.8, notes: [[0, 330, 330, 0.14, 0.6], [0.22, 247, 247, 0.14, 0.6], [0.44, 330, 330, 0.16, 0.6]] },
  peek: { length: 0.7, notes: [[0, 330, 990, 0.25, 0.4]] },
  // A horn, with the wall coming down under it
  open: { length: 2.6, notes: [[0, 147, 147, 0.9, 0.5], [0, 220, 220, 0.9, 0.35], [0.5, 294, 294, 0.9, 0.4], [0, 60, 30, 0.8, 0.8]], noise: [0.9, 0.6] },
  cave: { length: 2.2, notes: [[0, 70, 32, 0.8, 1]], noise: [0.7, 0.7] },
  quake: { length: 2.4, notes: [[0, 52, 34, 0.9, 1], [0.35, 66, 30, 0.7, 0.8], [0.9, 48, 30, 0.6, 0.7]], noise: [0.8, 0.9] },
  vein: { length: 1.8, notes: [[0, 784, 784, 0.3, 0.35], [0.14, 988, 988, 0.3, 0.35], [0.28, 1319, 1319, 0.35, 0.35], [0.42, 1976, 1976, 0.5, 0.3]] },
  burn: { length: 0.35, notes: [[0, 170, 90, 0.05, 0.3]], noise: [0.55, 0.1] },
  core: { length: 2, notes: [[0, 990, 110, 0.5, 0.6], [0.1, 1480, 160, 0.4, 0.3]], noise: [0.9, 0.35] },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof DWARVES;
/** Snow that crunches, ice that cracks, and penguins that honk. */
const PENGUINS: Record<ToneName, Tone> = {
  strike: { length: 0.22, notes: [[0, 2100, 1980, 0.03, 0.22], [0, 3150, 3000, 0.02, 0.12]], noise: [0.7, 0.02] },
  fuse: { length: 0.9, notes: [[0, 2100, 3600, 0.5, 0.05]], noise: [0.32, 0.6] },
  bank: { length: 0.55, notes: [[0, 1175, 1175, 0.05, 0.25], [0.07, 1480, 1480, 0.05, 0.25], [0.14, 1760, 1760, 0.06, 0.25], [0.21, 2350, 2350, 0.12, 0.25]] },
  full: { length: 0.42, notes: [[0, 520, 620, 0.06, 0.4], [0.14, 470, 330, 0.1, 0.4]] },
  rumble: { length: 1.1, notes: [[0, 72, 46, 0.4, 0.8], [0.1, 1500, 300, 0.04, 0.25]], noise: [0.5, 0.35] },
  horn: { length: 2.2, notes: [[0, 440, 494, 0.3, 0.4], [0, 660, 740, 0.3, 0.2], [0.4, 440, 494, 0.3, 0.4], [0.4, 660, 740, 0.3, 0.2], [0.8, 587, 587, 0.9, 0.45], [0.8, 880, 880, 0.9, 0.22]] },
  cheer: { length: 0.48, notes: [[0, 476, 638, 0.07, 0.31], [0.1, 634, 956, 0.1, 0.26]] },
  boo: { length: 0.56, notes: [[0, 781, 226, 0.13, 0.35], [0.05, 598, 159, 0.15, 0.18]] },
  swing: { length: 0.12, notes: [], noise: [0.12, 0.03] },
  dig: { length: 0.16, notes: [[0, 320, 210, 0.02, 0.2]], noise: [0.8, 0.032] },
  gone: { length: 0.34, notes: [[0, 240, 110, 0.05, 0.4], [0.05, 1500, 1100, 0.03, 0.14]], noise: [0.95, 0.08] },
  loot: { length: 0.32, notes: [[0, 988, 990, 0.05, 0.25], [0.06, 1480, 1480, 0.05, 0.22], [0.12, 1976, 1976, 0.08, 0.2]] },
  clink: { length: 0.3, notes: [[0, 2350, 2300, 0.06, 0.28], [0.01, 3520, 3450, 0.04, 0.18]], noise: [0.12, 0.006] },
  bought: { length: 0.6, notes: [[0, 1047, 1047, 0.1, 0.4], [0.12, 1319, 1319, 0.1, 0.4], [0.24, 1568, 1568, 0.16, 0.4]] },
  built: { length: 0.3, notes: [[0, 260, 150, 0.05, 0.6], [0.1, 330, 190, 0.05, 0.5]], noise: [0.6, 0.04] },
  // A slap with a wet fish
  hit: { length: 0.24, notes: [[0, 520, 140, 0.035, 0.6]], noise: [0.95, 0.035] },
  twang: { length: 0.26, notes: [[0, 260, 620, 0.05, 0.4]], noise: [0.22, 0.05] },
  boom: { length: 1.1, notes: [[0, 150, 34, 0.24, 1.1], [0.02, 700, 180, 0.08, 0.3]], noise: [1.1, 0.24] },
  ko: { length: 0.75, notes: [[0, 620, 760, 0.07, 0.5], [0.13, 720, 300, 0.2, 0.55]], noise: [0.12, 0.05] },
  knock: { length: 0.4, notes: [[0, 210, 130, 0.05, 0.65], [0.15, 190, 120, 0.05, 0.5]], noise: [0.2, 0.02] },
  tick: { length: 0.12, notes: [[0, 1320, 1320, 0.035, 0.35]] },
  clack: { length: 0.16, notes: [[0, 990, 960, 0.02, 0.25], [0.05, 830, 800, 0.025, 0.2], [0, 140, 100, 0.03, 0.4]], noise: [0.15, 0.012] },
  load: { length: 0.35, notes: [[0, 392, 330, 0.05, 0.4], [0.07, 494, 415, 0.05, 0.35], [0.14, 330, 294, 0.05, 0.35]], noise: [0.35, 0.04] },
  alarm: { length: 0.9, notes: [[0, 420, 520, 0.09, 0.55], [0, 635, 780, 0.07, 0.25], [0.24, 420, 520, 0.09, 0.55], [0.24, 635, 780, 0.07, 0.25], [0.48, 440, 330, 0.16, 0.6]] },
  peek: { length: 0.8, notes: [[0, 1200, 1900, 0.08, 0.3], [0.2, 1900, 1100, 0.14, 0.3]] },
  // One big crack, and everything that slides after it
  open: { length: 2.6, notes: [[0, 1800, 260, 0.05, 0.6], [0.16, 1300, 200, 0.05, 0.5], [0, 75, 34, 0.8, 0.9], [0.45, 262, 262, 0.8, 0.3], [0.45, 392, 392, 0.8, 0.25], [0.8, 523, 523, 0.8, 0.3]], noise: [0.9, 0.55] },
  cave: { length: 2.2, notes: [[0, 95, 36, 0.8, 0.9], [0.1, 1500, 240, 0.05, 0.4], [0.5, 1200, 200, 0.06, 0.35]], noise: [0.6, 0.7] },
  core: { length: 1.8, notes: [[0, 1700, 500, 0.04, 0.6], [0.12, 1500, 420, 0.04, 0.6], [0.3, 660, 220, 0.4, 0.5]], noise: [0.7, 0.2] },
  // Ice that groans and cracks
  quake: { length: 2.4, notes: [[0, 64, 36, 0.9, 0.9], [0.2, 1600, 240, 0.05, 0.4], [0.7, 1300, 200, 0.06, 0.35], [1.1, 1700, 260, 0.05, 0.25]], noise: [0.7, 0.9] },
  vein: { length: 1.8, notes: [[0, 1047, 1047, 0.25, 0.3], [0.13, 1319, 1319, 0.25, 0.3], [0.26, 1568, 1568, 0.3, 0.3], [0.39, 2093, 2093, 0.5, 0.28]] },
  burn: { length: 0.4, notes: [[0, 300, 620, 0.05, 0.3], [0.08, 380, 760, 0.05, 0.22]], noise: [0.4, 0.09] },
};
/** Drills, lasers and sirens. */
const ASTRONAUTS: Record<ToneName, Tone> = {
  strike: { length: 0.2, notes: [[0, 180, 240, 0.05, 0.4], [0, 1700, 1300, 0.03, 0.2]], noise: [0.35, 0.02] },
  fuse: { length: 0.9, notes: [[0, 300, 2400, 0.6, 0.3], [0, 450, 3600, 0.6, 0.12]], noise: [0.12, 0.5] },
  bank: { length: 0.55, notes: [[0, 880, 880, 0.04, 0.25], [0.06, 1175, 1175, 0.04, 0.25], [0.12, 1760, 1760, 0.04, 0.25], [0.18, 2350, 2350, 0.14, 0.25]] },
  full: { length: 0.4, notes: [[0, 440, 440, 0.05, 0.35], [0.12, 349, 349, 0.1, 0.35]] },
  rumble: { length: 1.1, notes: [[0, 50, 68, 0.4, 0.9]], noise: [0.4, 0.35] },
  horn: { length: 2.4, notes: [[0, 392, 784, 0.45, 0.4], [0.45, 392, 784, 0.45, 0.4], [0.9, 523, 1046, 0.7, 0.45], [0.9, 784, 1568, 0.6, 0.2]] },
  cheer: { length: 0.48, notes: [[0, 332, 445, 0.07, 0.31], [0.1, 442, 666, 0.1, 0.26]] },
  boo: { length: 0.56, notes: [[0, 544, 157, 0.13, 0.35], [0.05, 416, 110, 0.15, 0.18]] },
  swing: { length: 0.12, notes: [], noise: [0.12, 0.03] },
  dig: { length: 0.17, notes: [[0, 130, 150, 0.05, 0.45], [0, 395, 440, 0.045, 0.25], [0, 790, 900, 0.03, 0.12]], noise: [0.3, 0.03] },
  gone: { length: 0.34, notes: [[0, 190, 45, 0.07, 0.7]], noise: [0.6, 0.07] },
  loot: { length: 0.3, notes: [[0, 1175, 1175, 0.04, 0.22], [0.07, 1760, 1760, 0.1, 0.24]] },
  clink: { length: 0.28, notes: [[0, 1450, 900, 0.05, 0.3], [0, 2175, 1400, 0.03, 0.18]] },
  bought: { length: 0.6, notes: [[0, 700, 700, 0.03, 0.35], [0.07, 900, 900, 0.03, 0.35], [0.14, 700, 700, 0.03, 0.35], [0.21, 1400, 1400, 0.16, 0.4]] },
  built: { length: 0.36, notes: [[0, 140, 280, 0.06, 0.7], [0.1, 560, 560, 0.08, 0.35]], noise: [0.2, 0.02] },
  hit: { length: 0.24, notes: [[0, 900, 120, 0.04, 0.6], [0, 200, 70, 0.06, 0.5]], noise: [0.3, 0.03] },
  twang: { length: 0.28, notes: [[0, 1900, 260, 0.06, 0.38], [0, 2850, 390, 0.04, 0.15]] },
  boom: { length: 1.2, notes: [[0, 45, 160, 0.1, 0.6], [0.12, 200, 24, 0.3, 1.1]], noise: [0.8, 0.26] },
  ko: { length: 0.8, notes: [[0, 1100, 110, 0.22, 0.45], [0.03, 1650, 160, 0.2, 0.2]], noise: [0.35, 0.12] },
  knock: { length: 0.4, notes: [[0, 90, 180, 0.05, 0.7], [0.15, 90, 180, 0.05, 0.5]] },
  tick: { length: 0.1, notes: [[0, 1200, 1200, 0.025, 0.35]] },
  clack: { length: 0.14, notes: [[0, 880, 860, 0.02, 0.25], [0.05, 740, 720, 0.02, 0.2], [0, 90, 70, 0.03, 0.4]] },
  load: { length: 0.35, notes: [[0, 330, 220, 0.04, 0.45], [0.07, 440, 260, 0.04, 0.4], [0.14, 300, 190, 0.05, 0.4]], noise: [0.2, 0.04] },
  alarm: { length: 0.95, notes: [[0, 520, 780, 0.13, 0.5], [0.3, 520, 780, 0.13, 0.5], [0.6, 520, 780, 0.13, 0.5]] },
  peek: { length: 0.9, notes: [[0, 1568, 1568, 0.05, 0.3], [0.18, 1568, 1568, 0.05, 0.2], [0.36, 2093, 2093, 0.12, 0.25]] },
  // The shield runs out of power
  open: { length: 2.6, notes: [[0, 880, 55, 0.55, 0.5], [0, 1320, 82, 0.5, 0.25], [0, 70, 28, 0.9, 0.9], [0.9, 196, 196, 0.7, 0.35], [0.9, 294, 294, 0.7, 0.3]], noise: [0.5, 0.5] },
  cave: { length: 2.2, notes: [[0, 60, 28, 0.9, 1], [0, 440, 330, 0.3, 0.25], [0.6, 440, 330, 0.3, 0.25]], noise: [0.7, 0.6] },
  core: { length: 2, notes: [[0, 180, 30, 0.5, 0.9], [0.1, 1300, 90, 0.4, 0.35]], noise: [1.1, 0.4] },
  quake: { length: 2.4, notes: [[0, 46, 30, 0.9, 1], [0.3, 92, 40, 0.8, 0.6], [0.3, 330, 220, 0.25, 0.2]], noise: [0.8, 0.8] },
  vein: { length: 1.8, notes: [[0, 1175, 1175, 0.12, 0.3], [0.16, 1480, 1480, 0.12, 0.3], [0.32, 1760, 1760, 0.12, 0.3], [0.48, 2349, 2349, 0.45, 0.28]] },
  burn: { length: 0.35, notes: [[0, 1400, 300, 0.05, 0.25], [0, 90, 60, 0.06, 0.4]], noise: [0.45, 0.08] },
};
export const TONES: Record<SkinId, Record<ToneName, Tone>> = { dwarves: DWARVES, penguins: PENGUINS, astronauts: ASTRONAUTS };

export function render(t: Tone, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(t.length * rate));
  for (const [at, from, to, decay, level] of t.notes) {
    let phase = 0;
    for (let i = Math.floor(at * rate); i < out.length; i++) {
      const s = i / rate - at;
      phase += (2 * Math.PI * (to + (from - to) * Math.exp(-s / decay))) / rate;
      out[i] += (Math.sin(phase) + 0.2 * Math.sin(phase * 2)) * level * Math.min(1, s / 0.004) * Math.exp(-s / decay);
    }
  }
  if (t.noise) { let low = 0; for (let i = 0; i < out.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.45; out[i] += low * 1.6 * t.noise[0] * Math.exp(-i / rate / t.noise[1]); } }
  const fade = rate * 0.02;
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}
const ready: Partial<Record<SkinId, Record<ToneName, AudioBuffer[]>>> = {};
let skin: SkinId = "dwarves", started = false;
/** Which skin is heard from now on. Its sounds are made the first time. */
export function setTones(id: SkinId): void {
  skin = id;
  if (started) ready[id] ??= Object.fromEntries(Object.entries(TONES[id]).map(([k, t]) => [k, makeSounds((rate) => render(t, rate), 2)])) as Record<ToneName, AudioBuffer[]>;
}
export function initTones(): void { started = true; setTones(skin); }
/** Small sounds that tell you something. They are soft already, so they have to stay clear of the music. */
const SMALL: ReadonlySet<ToneName> = new Set(["loot", "clink", "twang", "tick", "swing", "clack"]);
/** Long and deep sounds feel much louder than their peaks. You can't miss them anyway, because the screen shakes too. */
const HEAVY: Partial<Record<ToneName, number>> = { quake: 0.18, open: 0.18, cave: 0.18, boom: 0.27, core: 0.27, rumble: 0.27, horn: 0.27 };
/** Everything here is soft compared to other games, because so much happens at the same time. */
export const levelOf = (name: ToneName, gain: number): number => gain * (HEAVY[name] ?? (SMALL.has(name) ? 0.7 : 0.45));
export function tone(name: ToneName, gain = 1): void { const s = ready[skin]?.[name]; if (s?.length && gain > 0.02) playSound(s, levelOf(name, gain)); }
