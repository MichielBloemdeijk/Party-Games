import { makeSounds, playSound } from "../../../core/client/audio.ts";

/** Notes as [start, pitch from, pitch to, how fast it dies out, level], and an optional burst of noise. */
interface Tone { length: number; notes: [number, number, number, number, number][]; noise?: [level: number, decay: number] }
const TONES = {
  step: { length: 0.1, notes: [[0, 150, 80, 0.025, 0.4]], noise: [0.3, 0.02] },
  good: { length: 0.16, notes: [[0, 660, 660, 0.04, 0.22], [0.03, 990, 990, 0.05, 0.2]] },
  together: { length: 0.4, notes: [[0, 523, 523, 0.09, 0.3], [0.05, 659, 659, 0.09, 0.3], [0.1, 784, 784, 0.12, 0.3]] },
  push: { length: 0.22, notes: [[0, 260, 90, 0.05, 0.6]], noise: [0.5, 0.03] },
  trip: { length: 0.5, notes: [[0, 900, 220, 0.12, 0.4]], noise: [0.2, 0.05] },
  thud: { length: 0.4, notes: [[0, 130, 45, 0.09, 1]], noise: [0.7, 0.05] },
  up: { length: 0.35, notes: [[0, 330, 520, 0.08, 0.4], [0.1, 520, 700, 0.1, 0.35]] },
  arm: { length: 0.3, notes: [[0, 440, 440, 0.06, 0.35], [0.08, 554, 554, 0.1, 0.35]] },
  loose: { length: 0.25, notes: [[0, 440, 330, 0.06, 0.35]] },
  lift: { length: 0.5, notes: [[0, 180, 420, 0.18, 0.5]] },
  take: { length: 0.3, notes: [[0, 880, 880, 0.05, 0.25], [0.06, 1320, 1320, 0.09, 0.25]] },
  drink: { length: 0.6, notes: [[0, 260, 420, 0.05, 0.4], [0.15, 280, 450, 0.05, 0.4], [0.3, 300, 500, 0.05, 0.4]] },
  splash: { length: 0.8, notes: [[0, 300, 90, 0.08, 0.5]], noise: [1.1, 0.16] },
  slip: { length: 0.5, notes: [[0, 500, 1500, 0.14, 0.4]] },
  hole: { length: 0.4, notes: [[0, 200, 60, 0.07, 0.8]], noise: [0.5, 0.03] },
  bark: { length: 0.4, notes: [[0, 420, 230, 0.05, 0.7], [0.16, 440, 220, 0.05, 0.6]], noise: [0.35, 0.05] },
  bite: { length: 0.4, notes: [[0, 170, 130, 0.12, 0.6], [0.06, 210, 150, 0.1, 0.4]], noise: [0.4, 0.08] },
  yelp: { length: 0.4, notes: [[0, 900, 1500, 0.06, 0.4], [0.12, 1200, 700, 0.07, 0.35]] },
  caw: { length: 0.45, notes: [[0, 720, 520, 0.07, 0.4], [0.02, 1090, 760, 0.06, 0.2], [0.2, 700, 480, 0.08, 0.35]], noise: [0.3, 0.09] },
  moo: { length: 1.1, notes: [[0, 150, 105, 0.4, 0.6], [0, 226, 158, 0.35, 0.3]] },
  five: { length: 0.3, notes: [[0, 1200, 500, 0.02, 0.4]], noise: [0.8, 0.02] },
  horn: { length: 0.9, notes: [[0, 311, 311, 0.3, 0.5], [0, 392, 392, 0.3, 0.45], [0, 156, 156, 0.3, 0.4]] },
  card: { length: 0.6, notes: [[0, 1400, 1400, 0.06, 0.3], [0.12, 1400, 1400, 0.06, 0.3], [0.24, 1050, 1050, 0.14, 0.35]] },
  heart: { length: 0.6, notes: [[0, 784, 784, 0.12, 0.28], [0.1, 988, 988, 0.12, 0.28], [0.2, 1319, 1319, 0.18, 0.26]] },
  snake: { length: 0.9, notes: [[0, 370, 349, 0.2, 0.4], [0.22, 330, 220, 0.3, 0.45]], noise: [0.25, 0.3] },
  door: { length: 0.9, notes: [[0.34, 110, 60, 0.07, 0.8]], noise: [1.1, 0.24] },
  out: { length: 1.2, notes: [[0, 392, 392, 0.14, 0.4], [0.2, 370, 370, 0.14, 0.4], [0.4, 349, 349, 0.14, 0.4], [0.6, 330, 247, 0.4, 0.45]] },
  news: { length: 0.8, notes: [[0, 523, 523, 0.12, 0.3], [0.13, 784, 784, 0.25, 0.3]] },
  bad: { length: 0.9, notes: [[0, 233, 233, 0.2, 0.45], [0.18, 196, 175, 0.35, 0.5]] },
  gate: { length: 0.6, notes: [[0, 600, 600, 0.05, 0.3], [0.1, 800, 800, 0.05, 0.3], [0.2, 1000, 1000, 0.12, 0.3]] },
  key: { length: 0.6, notes: [[0, 262, 262, 0.18, 0.4], [0, 524, 524, 0.12, 0.2]] },
  piano: { length: 2.2, notes: [[0, 65, 63, 0.7, 0.7], [0.02, 139, 138, 0.6, 0.4], [0.03, 185, 185, 0.6, 0.35], [0.05, 311, 311, 0.6, 0.3], [0.08, 466, 466, 0.5, 0.25], [0.1, 698, 698, 0.4, 0.2]], noise: [0.8, 0.12] },
  gust: { length: 1.6, notes: [], noise: [0.5, 0.6] },
  motor: { length: 0.22, notes: [[0, 62, 50, 0.07, 0.7], [0.1, 58, 48, 0.06, 0.6]] },
  tink: { length: 0.3, notes: [[0, 2600, 2600, 0.02, 0.12], [0.03, 3400, 3400, 0.04, 0.08], [0.05, 120, 120, 0.12, 0.12]] },
  bells: { length: 3.2, notes: Array.from({ length: 11 }, (_, i): [number, number, number, number, number] => [i * 0.29, i % 2 ? 880 : 1046, i % 2 ? 880 : 1046, 0.12, 0.34]) },
  train: { length: 4.4, notes: [[0, 370, 370, 0.5, 0.3], [0, 466, 466, 0.5, 0.3], [0, 554, 554, 0.5, 0.25], ...Array.from({ length: 22 }, (_, i): [number, number, number, number, number] => [0.7 + i * 0.16, 90, 50, 0.05, 0.6])], noise: [0.7, 1.9] },
  ring: { length: 0.7, notes: [[0, 2093, 2093, 0.07, 0.3], [0.12, 2093, 2093, 0.07, 0.3], [0.32, 2093, 2093, 0.12, 0.3]] },
  open: { length: 0.4, notes: [[0.05, 220, 520, 0.07, 0.3]], noise: [0.6, 0.06] },
  eat: { length: 0.7, notes: [[0, 180, 110, 0.04, 0.5], [0.18, 190, 110, 0.04, 0.5], [0.36, 170, 100, 0.05, 0.5]], noise: [0.3, 0.2] },
  cricket: { length: 0.5, notes: Array.from({ length: 5 }, (_, i): [number, number, number, number, number] => [i * 0.055, 4300, 4300, 0.014, 0.09]) },
  owl: { length: 1.3, notes: [[0, 392, 370, 0.16, 0.22], [0.42, 392, 370, 0.08, 0.18], [0.58, 400, 350, 0.3, 0.22]] },
  bird: { length: 0.6, notes: [[0, 2400, 3300, 0.05, 0.12], [0.12, 3100, 2500, 0.05, 0.1], [0.26, 2700, 3600, 0.06, 0.12]] },
  hiss: { length: 0.9, notes: [], noise: [0.55, 0.22] },
  low: { length: 0.3, notes: [[0, 98, 98, 0.12, 0.6]] },
  high: { length: 0.3, notes: [[0, 147, 147, 0.1, 0.5], [0, 294, 294, 0.07, 0.2]] },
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
export function tone(name: ToneName, gain = 1): void { const s = ready[name]; if (s?.length && gain > 0.02) playSound(s, gain); }
