import { makeSounds, playSound } from "../../../core/client/audio.ts";

/** Notes as [start, pitch from, pitch to, how fast it dies out, level], and an optional burst of noise. */
interface Tone { length: number; notes: [number, number, number, number, number][]; noise?: [level: number, decay: number] }
const TONES = {
  bell: { length: 1.1, notes: [[0, 1568, 1568, 0.32, 0.5], [0, 2349, 2349, 0.2, 0.25], [0.09, 1319, 1319, 0.4, 0.5], [0.09, 1976, 1976, 0.2, 0.2]] },
  brake: { length: 1.2, notes: [[0, 1900, 1100, 0.5, 0.16], [0.02, 2460, 1500, 0.4, 0.12], [0, 90, 40, 0.3, 0.6]], noise: [0.9, 0.35] },
  lit: { length: 0.35, notes: [[0, 660, 660, 0.05, 0.3], [0.07, 988, 988, 0.12, 0.35]] },
  out: { length: 0.8, notes: [[0, 500, 1300, 0.2, 0.35], [0.12, 1200, 500, 0.3, 0.3]] },
  splat: { length: 0.4, notes: [[0, 170, 45, 0.07, 1]], noise: [0.9, 0.06] },
  grab: { length: 0.16, notes: [[0, 420, 300, 0.03, 0.4]], noise: [0.25, 0.015] },
  slip: { length: 0.4, notes: [[0, 600, 1500, 0.1, 0.35]] },
  whiff: { length: 0.2, notes: [[0, 300, 500, 0.05, 0.12]], noise: [0.45, 0.05] },
  shove: { length: 0.26, notes: [[0, 240, 70, 0.05, 0.9]], noise: [0.8, 0.03] },
  bowl: { length: 0.4, notes: [[0, 900, 700, 0.03, 0.4], [0.03, 1200, 900, 0.03, 0.35], [0.07, 800, 600, 0.03, 0.35], [0, 140, 60, 0.08, 0.7]], noise: [0.4, 0.05] },
  land: { length: 0.3, notes: [[0, 140, 60, 0.06, 0.9]], noise: [0.4, 0.04] },
  point: { length: 0.3, notes: [[0, 784, 784, 0.05, 0.28], [0.05, 1175, 1175, 0.1, 0.28]] },
  hat: { length: 0.7, notes: [[0, 523, 523, 0.1, 0.3], [0.09, 659, 659, 0.1, 0.3], [0.18, 1047, 1047, 0.22, 0.35]] },
  horn: { length: 0.9, notes: [[0, 311, 311, 0.3, 0.5], [0, 392, 392, 0.3, 0.45], [0, 156, 156, 0.3, 0.4]] },
  crack: { length: 0.9, notes: [[0, 160, 50, 0.12, 0.9], [0.12, 220, 60, 0.1, 0.7], [0.26, 130, 40, 0.14, 0.8]], noise: [1.2, 0.2] },
  motor: { length: 0.22, notes: [[0, 62, 50, 0.07, 0.7], [0.1, 58, 48, 0.06, 0.6]] },
  sweat: { length: 0.12, notes: [[0, 1250, 1100, 0.025, 0.18]] },
  toot: { length: 0.42, notes: [[0, 349, 349, 0.16, 0.4], [0, 440, 440, 0.16, 0.35], [0, 174, 174, 0.16, 0.35]] },
  gust: { length: 0.8, notes: [[0, 520, 180, 0.16, 0.14]], noise: [0.7, 0.24] },
  creak: { length: 0.42, notes: [[0, 190, 330, 0.3, 0.2], [0.02, 283, 520, 0.34, 0.12], [0.12, 240, 610, 0.3, 0.1]], noise: [0.25, 0.3] },
  step: { length: 0.22, notes: [[0, 700, 700, 0.05, 0.3], [0, 1400, 1400, 0.03, 0.12], [0.05, 880, 880, 0.07, 0.25]] },
  king: { length: 0.8, notes: [[0, 659, 659, 0.08, 0.3], [0.08, 988, 988, 0.08, 0.3], [0.16, 1319, 1319, 0.3, 0.4], [0.16, 1976, 1976, 0.2, 0.15]] },
  quack: { length: 0.24, notes: [[0, 640, 420, 0.07, 0.45], [0.01, 980, 640, 0.05, 0.3]], noise: [0.3, 0.05] },
  photo: { length: 0.3, notes: [[0, 2400, 1800, 0.01, 0.4], [0.09, 1500, 900, 0.015, 0.4]], noise: [0.9, 0.025] },
  sit: { length: 0.3, notes: [[0, 180, 90, 0.05, 0.7], [0.08, 660, 660, 0.05, 0.22], [0.14, 990, 990, 0.08, 0.22]], noise: [0.3, 0.03] },
  yank: { length: 0.6, notes: [[0, 240, 80, 0.06, 0.9], [0.04, 480, 1400, 0.16, 0.3], [0.1, 784, 784, 0.07, 0.25], [0.18, 1175, 1175, 0.12, 0.25]], noise: [0.7, 0.04] },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;

function render(t: Tone, rate: number): Float32Array<ArrayBuffer> {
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
let ready: Partial<Record<ToneName, AudioBuffer[]>> = {};
export function initTones(): void { ready = Object.fromEntries(Object.entries(TONES).map(([k, t]) => [k, makeSounds((rate) => render(t, rate), 2)])); }
/** `speed` above 1 is higher and shorter. */
export function tone(name: ToneName, gain = 1, speed = 1): void { const s = ready[name]; if (s?.length && gain > 0.02) playSound(s, gain, speed); }
