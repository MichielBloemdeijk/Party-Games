import { makeSounds, playSound } from "../../../core/client/audio.ts";

/** One sound: gliding tones with an optional layer of noise. Change a number to change the sound. */
export interface Tone {
  length: number;
  /** Start in seconds, pitch from-to in Hz, how fast it dies out, and level. */
  notes: [at: number, from: number, to: number, decay: number, level: number][];
  /** Level, how fast it dies out, and brightness from-to in Hz. */
  noise?: [level: number, decay: number, from: number, to: number];
}
export const TONES = {
  select: { length: 0.12, notes: [[0, 660, 700, 0.04, 0.35]] },
  move: { length: 0.5, notes: [[0, 170, 330, 0.16, 0.4]], noise: [0.5, 0.14, 500, 2600] },
  build: { length: 0.5, notes: [[0, 294, 294, 0.1, 0.35], [0.08, 440, 440, 0.12, 0.35], [0.16, 587, 590, 0.14, 0.3]], noise: [0.2, 0.03, 3000, 900] },
  take: { length: 0.35, notes: [[0, 392, 392, 0.07, 0.3], [0.06, 523, 523, 0.1, 0.3]] },
  boom: { length: 1, notes: [[0, 120, 34, 0.24, 1]], noise: [1.5, 0.2, 2600, 160] },
  salvage: { length: 0.4, notes: [[0, 880, 890, 0.06, 0.25], [0.07, 1175, 1180, 0.1, 0.25]] },
  turn: { length: 0.9, notes: [[0, 392, 392, 0.22, 0.35], [0.12, 587, 587, 0.26, 0.35], [0.12, 294, 294, 0.3, 0.2]] },
  flare: { length: 2.2, notes: [[0, 60, 190, 0.7, 0.8], [0.3, 90, 40, 0.8, 0.7]], noise: [1.6, 0.75, 300, 3400] },
  fall: { length: 2, notes: [[0, 220, 50, 0.6, 0.9], [0.15, 165, 38, 0.7, 0.8]], noise: [1.4, 0.5, 1800, 90] },
  clash: { length: 0.7, notes: [[0, 320, 90, 0.12, 0.6], [0.02, 487, 140, 0.1, 0.4]], noise: [1.1, 0.12, 5200, 500] },
  reveal: { length: 1, notes: [[0, 196, 392, 0.3, 0.35], [0.1, 294, 588, 0.3, 0.3]], noise: [0.5, 0.3, 400, 3000] },
  jump: { length: 1, notes: [[0, 90, 640, 0.22, 0.4], [0.05, 135, 960, 0.2, 0.2]], noise: [0.9, 0.22, 300, 5200] },
  laser: { length: 0.22, notes: [[0, 1500, 240, 0.05, 0.4], [0, 2250, 330, 0.04, 0.15]], noise: [0.25, 0.03, 6000, 1500] },
  shield: { length: 0.7, notes: [[0, 480, 700, 0.16, 0.3], [0.02, 727, 1050, 0.13, 0.25], [0.04, 1180, 1400, 0.1, 0.12]] },
  charge: { length: 1.9, notes: [[0, 40, 260, 1.5, 0.35], [0.1, 60, 392, 1.4, 0.25]], noise: [0.5, 1.3, 200, 3000] },
  blast: { length: 3.2, notes: [[0, 150, 26, 0.5, 1.2], [0.02, 75, 20, 0.9, 1]], noise: [2.4, 0.62, 5200, 70] },
  card: { length: 0.4, notes: [[0, 523, 530, 0.06, 0.25], [0.05, 784, 790, 0.08, 0.25], [0.1, 1047, 1050, 0.12, 0.25]], noise: [0.3, 0.03, 4000, 1500] },
  bell: { length: 2.4, notes: [[0, 523, 520, 0.7, 0.5], [0, 1318, 1312, 0.5, 0.25], [0, 2093, 2080, 0.3, 0.12], [0.5, 523, 520, 0.8, 0.5], [0.5, 1318, 1312, 0.5, 0.25]] },
  law: { length: 0.8, notes: [[0, 90, 60, 0.12, 1], [0.22, 90, 60, 0.12, 1]], noise: [0.9, 0.03, 2500, 400] },
  deal: { length: 0.5, notes: [[0, 880, 890, 0.06, 0.25], [0.07, 1175, 1180, 0.1, 0.25]] },
  /** One system lost. It is played higher every time. */
  count: { length: 0.3, notes: [[0, 392, 370, 0.09, 0.5], [0.01, 784, 740, 0.06, 0.25]], noise: [0.3, 0.02, 3000, 800] },
  tick: { length: 0.08, notes: [[0, 990, 980, 0.02, 0.25]] },
  no: { length: 0.2, notes: [[0, 180, 140, 0.07, 0.4]] },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;

export function renderTone(s: Tone, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(s.length * rate));
  for (const [at, from, to, decay, level] of s.notes) {
    let phase = 0;
    for (let i = Math.floor(at * rate); i < out.length; i++) {
      const t = i / rate - at;
      phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / decay))) / rate;
      out[i] += (Math.sin(phase) + 0.25 * Math.sin(phase * 2.01) + 0.1 * Math.sin(phase * 3)) * level * Math.min(1, t / 0.006) * Math.exp(-t / decay);
    }
  }
  if (s.noise) {
    const [level, decay, from, to] = s.noise;
    let a = 0, b = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate, k = 1 - Math.exp((-2 * Math.PI * (from + (to - from) * Math.min(1, t / (decay * 2)))) / rate);
      a += (Math.random() * 2 - 1 - a) * k; b += (a - b) * k;
      out[i] += (b / Math.sqrt(k)) * level * Math.min(1, t / 0.01) * Math.exp(-t / decay);
    }
  }
  // Ends silently, without a click.
  const fade = Math.min(out.length, Math.floor(rate * 0.02));
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}
const ready = {} as Record<ToneName, AudioBuffer[]>;
export function initTones(): void { for (const k of Object.keys(TONES) as ToneName[]) ready[k] = makeSounds((rate) => renderTone(TONES[k], rate), 2); }
export const tone = (name: ToneName, gain = 0.5, speed = 1): void => { if (ready[name]) playSound(ready[name], gain, speed); };
