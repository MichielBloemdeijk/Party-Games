import { makeSounds, playSound } from "../../../core/client/audio.ts";

/** Notes as [start, pitch from, pitch to, how fast it dies out, level], and an optional burst of noise. */
interface Tone { length: number; notes: [number, number, number, number, number][]; noise?: [level: number, decay: number] }
export const TONES = {
  grab: { length: 0.14, notes: [[0, 240, 420, 0.03, 0.4]], noise: [0.18, 0.015] },
  heavy: { length: 0.4, notes: [[0, 95, 70, 0.09, 0.8], [0.02, 180, 230, 0.12, 0.25]], noise: [0.3, 0.05] },
  drop: { length: 0.2, notes: [[0, 190, 80, 0.04, 0.6]], noise: [0.3, 0.02] },
  bump: { length: 0.3, notes: [[0, 130, 55, 0.06, 1]], noise: [0.7, 0.03] },
  // Glass, and a piano that everybody hears
  glass: { length: 0.6, notes: [[0, 2600, 2500, 0.05, 0.3], [0.04, 3400, 3300, 0.07, 0.22], [0.09, 2100, 2050, 0.06, 0.25], [0.15, 4100, 4000, 0.05, 0.14]], noise: [0.6, 0.05] },
  piano: { length: 1.5, notes: [[0, 131, 131, 0.5, 0.36], [0, 139, 139, 0.5, 0.32], [0.01, 185, 185, 0.45, 0.28], [0.02, 294, 294, 0.4, 0.25], [0.03, 415, 415, 0.35, 0.21]], noise: [0.35, 0.03] },
  honk: { length: 0.42, notes: [[0, 350, 330, 0.07, 0.6], [0, 705, 660, 0.06, 0.45], [0, 1060, 990, 0.05, 0.25], [0.16, 390, 340, 0.08, 0.6], [0.16, 785, 680, 0.07, 0.4]] },
  cash: { length: 0.7, notes: [[0, 1319, 1319, 0.07, 0.35], [0.08, 1568, 1568, 0.07, 0.35], [0.16, 2093, 2093, 0.2, 0.4], [0.16, 2637, 2637, 0.16, 0.2]], noise: [0.1, 0.01] },
  lock: { length: 0.35, notes: [[0, 900, 850, 0.02, 0.4], [0.1, 1300, 1250, 0.02, 0.4], [0.19, 1760, 1760, 0.08, 0.35]], noise: [0.2, 0.006] },
  ram: { length: 0.4, notes: [[0, 110, 60, 0.07, 1]], noise: [0.9, 0.05] },
  whistle: { length: 0.42, notes: [[0, 1900, 2350, 0.09, 0.4], [0.17, 2400, 1700, 0.11, 0.42]] },
  horn: { length: 0.55, notes: [[0, 392, 392, 0.2, 0.5], [0, 494, 494, 0.2, 0.45], [0, 784, 784, 0.12, 0.15]] },
  huh: { length: 0.3, notes: [[0, 210, 360, 0.09, 0.55], [0, 420, 720, 0.07, 0.2]] },
  hey: { length: 0.42, notes: [[0, 620, 480, 0.05, 0.5], [0.13, 760, 520, 0.12, 0.6], [0.13, 1140, 780, 0.08, 0.25]] },
  cuffs: { length: 0.3, notes: [[0, 2300, 2200, 0.02, 0.4], [0.08, 2700, 2600, 0.03, 0.4], [0.02, 300, 120, 0.09, 0.5]], noise: [0.2, 0.01] },
  free: { length: 0.35, notes: [[0, 523, 523, 0.05, 0.4], [0.08, 784, 784, 0.12, 0.4]] },
  wriggle: { length: 0.09, notes: [[0, 1600, 1900, 0.02, 0.25]] },
  camera: { length: 0.5, notes: [[0, 1480, 1480, 0.05, 0.35], [0.14, 1480, 1480, 0.05, 0.35], [0.28, 1480, 1480, 0.07, 0.35]] },
  phone: { length: 0.9, notes: [[0, 1175, 1175, 0.05, 0.3], [0.06, 1397, 1397, 0.05, 0.3], [0.12, 1175, 1175, 0.05, 0.3], [0.18, 1397, 1397, 0.05, 0.3], [0.5, 1175, 1175, 0.05, 0.3], [0.56, 1397, 1397, 0.05, 0.3], [0.62, 1175, 1175, 0.05, 0.3]] },
  dark: { length: 0.8, notes: [[0, 440, 40, 0.18, 0.7]], noise: [0.25, 0.03] },
  alarm: { length: 1.9, notes: [[0, 880, 660, 0.2, 0.55], [0.45, 880, 660, 0.2, 0.55], [0.9, 880, 660, 0.2, 0.55], [1.35, 880, 660, 0.25, 0.55]] },
  sit: { length: 0.25, notes: [[0, 170, 110, 0.05, 0.7], [0.08, 660, 880, 0.05, 0.25]], noise: [0.35, 0.02] },
  pull: { length: 0.35, notes: [[0, 260, 900, 0.07, 0.5], [0.12, 150, 70, 0.07, 0.7]], noise: [0.3, 0.04] },
  shove: { length: 0.24, notes: [[0, 260, 80, 0.05, 0.8]], noise: [0.5, 0.03] },
  bonk: { length: 0.5, notes: [[0, 520, 230, 0.05, 0.7], [0.07, 1040, 980, 0.13, 0.25], [0.12, 1320, 1250, 0.13, 0.2]], noise: [0.35, 0.02] },
  throw: { length: 0.16, notes: [[0, 320, 640, 0.04, 0.2]], noise: [0.3, 0.05] },
  heave: { length: 0.35, notes: [[0, 150, 250, 0.09, 0.6]], noise: [0.25, 0.07] },
  splash: { length: 0.5, notes: [[0, 500, 180, 0.05, 0.3], [0.09, 800, 300, 0.04, 0.2]], noise: [0.9, 0.12] },
  engine: { length: 1.7, notes: [[0, 60, 150, 0.6, 0.45], [0, 121, 300, 0.55, 0.25], [0.05, 900, 1150, 0.12, 0.12]], noise: [0.25, 0.3] },
  bin: { length: 0.8, notes: [[0, 330, 310, 0.12, 0.6], [0.02, 790, 760, 0.1, 0.35], [0.22, 350, 320, 0.09, 0.35], [0.4, 340, 320, 0.08, 0.2]], noise: [0.6, 0.04] },
  fall: { length: 0.6, notes: [[0, 760, 160, 0.16, 0.5], [0.25, 110, 60, 0.07, 0.9]], noise: [0.2, 0.05] },
  // A laser, a heavy door that turns and lets the gold shine, all doors of a car at once, and a crowd that holds its breath
  zap: { length: 0.55, notes: [[0, 1900, 240, 0.09, 0.45], [0, 2850, 360, 0.07, 0.25], [0.18, 1560, 1560, 0.05, 0.3], [0.3, 1560, 1560, 0.06, 0.3]], noise: [0.3, 0.04] },
  vault: { length: 2.2, notes: [[0, 70, 48, 0.25, 1], [0.05, 820, 780, 0.02, 0.4], [0.14, 900, 860, 0.02, 0.4], [0.23, 980, 940, 0.02, 0.4], [0.34, 58, 40, 0.4, 0.9], [0.62, 784, 784, 0.3, 0.26], [0.72, 988, 988, 0.3, 0.24], [0.82, 1175, 1175, 0.3, 0.24], [0.92, 1568, 1568, 0.45, 0.3]], noise: [0.7, 0.09] },
  slam: { length: 0.8, notes: [[0, 120, 50, 0.08, 1], [0.11, 105, 45, 0.08, 1], [0.24, 90, 38, 0.12, 1]], noise: [0.9, 0.05] },
  gasp: { length: 1.3, notes: [[0, 90, 190, 0.5, 0.4], [0, 220, 440, 0.4, 0.16], [0, 331, 662, 0.4, 0.12], [0.1, 62, 60, 0.06, 0.9], [0.55, 60, 58, 0.06, 0.9]], noise: [0.3, 0.3] },
  tick: { length: 0.1, notes: [[0, 1100, 1100, 0.03, 0.4]] },
  tally: { length: 1.4, notes: [[0, 523, 523, 0.12, 0.4], [0.13, 659, 659, 0.12, 0.4], [0.26, 784, 784, 0.12, 0.4], [0.39, 1047, 1047, 0.45, 0.45], [0.39, 1319, 1319, 0.4, 0.25]] },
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
let ready: Record<ToneName, AudioBuffer[]> | null = null;
export function initTones(): void { ready ??= Object.fromEntries(Object.entries(TONES).map(([k, t]) => [k, makeSounds((rate) => render(t, rate), 2)])) as Record<ToneName, AudioBuffer[]>; }
export function tone(name: ToneName, gain = 1): void { const s = ready?.[name]; if (s?.length && gain > 0.03) playSound(s, gain); }
