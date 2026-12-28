import { makeSounds, playSound, speaker, volume } from "../../../core/client/audio.ts";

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
  choose: { length: 0.4, notes: [[0, 392, 392, 0.08, 0.3], [0.07, 587, 590, 0.12, 0.35]] },
  ready: { length: 0.2, notes: [[0, 784, 780, 0.05, 0.16]] },
  bell: { length: 2.4, notes: [[0, 523, 520, 0.7, 0.5], [0, 1318, 1312, 0.5, 0.25], [0, 2093, 2080, 0.3, 0.12], [0.5, 523, 520, 0.8, 0.5], [0.5, 1318, 1312, 0.5, 0.25]] },
  tick: { length: 0.08, notes: [[0, 990, 980, 0.02, 0.25]] },
  reveal: { length: 1, notes: [[0, 196, 392, 0.3, 0.35], [0.1, 294, 588, 0.3, 0.3]], noise: [0.5, 0.3, 400, 3000] },
  take: { length: 0.9, notes: [[0, 392, 392, 0.1, 0.35], [0.1, 523, 523, 0.12, 0.35], [0.2, 784, 784, 0.2, 0.35]] },
  law: { length: 0.8, notes: [[0, 90, 60, 0.12, 1], [0.22, 90, 60, 0.12, 1]], noise: [0.9, 0.03, 2500, 400] },
  build: { length: 0.5, notes: [[0, 294, 294, 0.1, 0.35], [0.08, 440, 440, 0.12, 0.35], [0.16, 587, 590, 0.14, 0.3]], noise: [0.2, 0.03, 3000, 900] },
  deal: { length: 0.5, notes: [[0, 880, 890, 0.06, 0.25], [0.07, 1175, 1180, 0.1, 0.25]] },
  dart: { length: 0.18, notes: [[0, 660, 1320, 0.05, 0.32]] },
  tank: { length: 0.32, notes: [[0, 155, 73, 0.08, 0.55], [0.09, 220, 110, 0.06, 0.35]], noise: [0.2, 0.04, 1300, 200] },
  bomber: { length: 0.42, notes: [[0, 392, 196, 0.13, 0.3], [0.05, 494, 247, 0.13, 0.23]] },
  send: { length: 0.5, notes: [[0, 170, 330, 0.16, 0.4]], noise: [0.5, 0.14, 500, 2600] },
  // The map's G to C, then a short fall. Keep it high enough for a phone speaker.
  alarm: { length: 0.76, notes: [[0, 784, 784, 0.085, 0.48], [0, 392, 392, 0.1, 0.28], [0.14, 1046, 1046, 0.09, 0.42], [0.14, 523, 523, 0.12, 0.28], [0.32, 932, 587, 0.105, 0.43]] },
  hole: { length: 2, notes: [[0, 220, 50, 0.6, 0.9], [0.15, 165, 38, 0.7, 0.8]], noise: [1.4, 0.5, 1800, 90] },
  // One planet goes down: a low knock that a phone can play too, and stones.
  gulp: { length: 0.9, notes: [[0, 210, 52, 0.16, 0.9], [0.05, 120, 44, 0.22, 0.6]], noise: [0.7, 0.16, 1400, 120] },
  // Paper, for windows and cards.
  card: { length: 0.16, notes: [[0.02, 520, 610, 0.03, 0.08]], noise: [0.55, 0.035, 5200, 1500] },
  learn: { length: 1.1, notes: [[0, 523, 523, 0.12, 0.26], [0.07, 659, 659, 0.12, 0.26], [0.14, 784, 784, 0.14, 0.26], [0.21, 1046, 1050, 0.3, 0.3], [0.24, 2093, 2093, 0.25, 0.1]], noise: [0.12, 0.3, 5000, 8000] },
  gamble: { length: 0.75, notes: [[0, 440, 440, 0.03, 0.3], [0.09, 494, 494, 0.03, 0.3], [0.18, 440, 440, 0.03, 0.3], [0.27, 523, 523, 0.03, 0.3], [0.38, 659, 700, 0.16, 0.34]], noise: [0.18, 0.05, 3000, 1500] },
  coin: { length: 0.4, notes: [[0, 1568, 1568, 0.04, 0.2], [0.06, 2093, 2093, 0.13, 0.22]] },
  vote: { length: 0.35, notes: [[0, 196, 150, 0.05, 0.6], [0.02, 98, 80, 0.08, 0.5]], noise: [0.5, 0.02, 1800, 500] },
  treasure: { length: 1.2, notes: [[0, 392, 392, 0.1, 0.3], [0.1, 523, 523, 0.1, 0.3], [0.2, 659, 659, 0.1, 0.3], [0.3, 1046, 1046, 0.35, 0.34], [0.3, 784, 784, 0.35, 0.24]] },
  wonder: { length: 2.2, notes: [[0, 262, 262, 0.3, 0.35], [0, 392, 392, 0.3, 0.3], [0.24, 330, 330, 0.3, 0.32], [0.24, 523, 523, 0.3, 0.3], [0.5, 523, 523, 0.7, 0.34], [0.5, 784, 784, 0.7, 0.3], [0.5, 1046, 1046, 0.6, 0.22]], noise: [0.35, 0.6, 1500, 6000] },
  won: { length: 1.3, notes: [[0, 523, 523, 0.1, 0.34], [0.12, 659, 659, 0.1, 0.34], [0.24, 784, 784, 0.12, 0.34], [0.38, 1046, 1046, 0.4, 0.36], [0.38, 659, 659, 0.4, 0.24], [0.38, 262, 262, 0.35, 0.26]], noise: [0.12, 0.3, 4000, 8000] },
  lost: { length: 1.2, notes: [[0, 392, 392, 0.13, 0.36], [0.2, 370, 370, 0.13, 0.36], [0.4, 349, 330, 0.45, 0.38], [0.4, 175, 165, 0.45, 0.3]] },
  crash: { length: 1.1, notes: [[0, 170, 45, 0.22, 0.8], [0.3, 880, 300, 0.09, 0.16], [0.42, 700, 240, 0.08, 0.13]], noise: [1.1, 0.24, 2600, 160] },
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
export function tone(name: ToneName, gain = 0.5): void {
  if (!ready[name] || volume.value <= 0) return;
  // The effects player varies the pitch. Keep the two chimes that overlap the tune in key.
  if (name !== "bell" && name !== "choose") return playSound(ready[name], gain);
  const s = speaker();
  if (!s) return;
  const source = s.c.createBufferSource(), level = s.c.createGain();
  source.buffer = ready[name][0];
  level.gain.value = gain * 0.85;
  source.connect(level).connect(s.to);
  source.start();
}
