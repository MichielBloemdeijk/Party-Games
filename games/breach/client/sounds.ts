import { makeSounds, playSound } from "../../../core/client/audio.ts";

/** Notes as [start, pitch from, pitch to, how fast it dies out, level], and an optional burst of noise. */
interface Tone { length: number; notes: [number, number, number, number, number][]; noise?: [level: number, decay: number] }
export const TONES = {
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
export type ToneName = keyof typeof TONES;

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
const ready: Partial<Record<ToneName, AudioBuffer[]>> = {};
export function initTones(): void { for (const [k, t] of Object.entries(TONES)) ready[k as ToneName] = makeSounds((rate) => render(t, rate), 2); }
export function tone(name: ToneName, gain = 1): void { const s = ready[name]; if (s?.length && gain > 0.02) playSound(s, gain); }
