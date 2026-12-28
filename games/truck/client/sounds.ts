import { audioState, makeSounds, playSound, speaker, volume } from "../../../core/client/audio.ts";
import type { Fx } from "../schema.ts";

/** Notes as [start, pitch from, pitch to, how fast it dies out, level], and an optional burst of noise. */
interface Tone { length: number; notes: [number, number, number, number, number][]; noise?: [level: number, decay: number] }
const TONES = {
  hitch: { length: 0.5, notes: [[0, 120, 60, 0.07, 1], [0.12, 420, 380, 0.03, 0.5], [0.19, 640, 600, 0.05, 0.4]], noise: [0.6, 0.04] },
  drop: { length: 0.4, notes: [[0, 380, 120, 0.05, 0.6], [0.1, 100, 55, 0.08, 0.8]], noise: [0.5, 0.05] },
  bump: { length: 0.4, notes: [[0, 130, 50, 0.08, 1]], noise: [0.8, 0.05] },
  boink: { length: 0.5, notes: [[0, 240, 720, 0.09, 0.7], [0.05, 480, 1300, 0.08, 0.3]], noise: [0.2, 0.02] },
  shave: { length: 0.4, notes: [[0, 900, 1900, 0.06, 0.3], [0.09, 1568, 1568, 0.1, 0.3]], noise: [0.2, 0.08] },
  honk: { length: 0.75, notes: [[0, 233, 230, 0.4, 0.5], [0, 294, 290, 0.4, 0.45], [0, 466, 460, 0.3, 0.3], [0, 588, 580, 0.3, 0.22], [0.02, 1172, 1160, 0.2, 0.1]] },
  cash: { length: 0.8, notes: [[0, 1319, 1319, 0.07, 0.35], [0.08, 1568, 1568, 0.07, 0.35], [0.16, 2093, 2093, 0.25, 0.4], [0.16, 2637, 2637, 0.2, 0.2]], noise: [0.12, 0.01] },
  perfect: { length: 1.5, notes: [[0, 523, 523, 0.12, 0.4], [0.1, 659, 659, 0.12, 0.4], [0.2, 784, 784, 0.12, 0.4], [0.3, 1047, 1047, 0.5, 0.45], [0.3, 1319, 1319, 0.45, 0.3], [0.3, 1568, 1568, 0.4, 0.2]], noise: [0.1, 0.02] },
  steal: { length: 0.8, notes: [[0, 392, 392, 0.1, 0.5], [0.12, 370, 370, 0.1, 0.5], [0.24, 330, 280, 0.25, 0.6], [0.24, 165, 140, 0.25, 0.4]] },
  wake: { length: 1, notes: [[0, 300, 620, 0.12, 0.5], [0.16, 640, 360, 0.2, 0.55], [0.16, 1280, 720, 0.15, 0.2], [0.5, 420, 640, 0.16, 0.45]] },
  tumble: { length: 0.4, notes: [[0, 300, 90, 0.06, 0.7], [0.08, 240, 70, 0.07, 0.6]], noise: [0.4, 0.04] },
  bang: { length: 1.1, notes: [[0, 1200, 300, 0.12, 0.3], [0.12, 90, 38, 0.2, 1]], noise: [0.9, 0.16] },
  splash: { length: 0.7, notes: [[0, 500, 180, 0.05, 0.3], [0.09, 800, 300, 0.05, 0.2]], noise: [1, 0.16] },
  back: { length: 0.5, notes: [[0, 392, 392, 0.06, 0.35], [0.09, 587, 587, 0.08, 0.35], [0.18, 880, 880, 0.12, 0.35]] },
  piano: { length: 1.3, notes: [[0, 131, 131, 0.5, 0.36], [0, 139, 139, 0.5, 0.32], [0.01, 185, 185, 0.45, 0.28], [0.02, 294, 294, 0.4, 0.25], [0.03, 415, 415, 0.35, 0.21]], noise: [0.35, 0.03] },
  gold: { length: 1.6, notes: [[0, 784, 784, 0.1, 0.35], [0.12, 988, 988, 0.1, 0.35], [0.24, 1175, 1175, 0.1, 0.35], [0.36, 1568, 1568, 0.6, 0.4], [0.36, 1976, 1976, 0.5, 0.22]] },
  whistle: { length: 0.8, notes: [[0, 1900, 2350, 0.09, 0.4], [0.17, 2400, 1700, 0.3, 0.42]] },
  buy: { length: 0.3, notes: [[0, 660, 660, 0.05, 0.4], [0.07, 990, 990, 0.1, 0.4]] },
  beep: { length: 0.16, notes: [[0, 1050, 1050, 0.08, 0.35]] },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;
function render(t: Tone, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(t.length * rate));
  for (const [at, from, to, decay, level] of t.notes) {
    let phase = 0;
    for (let i = Math.floor(at * rate); i < out.length; i++) { const s = i / rate - at; phase += (2 * Math.PI * (to + (from - to) * Math.exp(-s / decay))) / rate; out[i] += (Math.sin(phase) + 0.25 * Math.sin(phase * 2) + 0.1 * Math.sin(phase * 3)) * level * Math.min(1, s / 0.005) * Math.exp(-s / decay); }
  }
  if (t.noise) { let low = 0; for (let i = 0; i < out.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.4; out[i] += low * 1.7 * t.noise[0] * Math.exp(-i / rate / t.noise[1]); } }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]) * Math.min(1, (out.length - 1 - i) / (rate * 0.02));
  return out;
}
const made = new Map<ToneName, AudioBuffer[]>();
export function initTones(): void { for (const k of Object.keys(TONES) as ToneName[]) made.set(k, makeSounds((rate) => render(TONES[k], rate), 1)); }
export const tone = (k: ToneName, level = 1, speed = 1) => playSound(made.get(k) ?? [], level * 0.6, speed);

const SOUND: Partial<Record<Fx["k"], [ToneName, number]>> = { hitch: ["hitch", 1], drop: ["drop", 0.8], unhook: ["drop", 1], crash: ["bump", 0.9], bump: ["bump", 1], boink: ["boink", 0.8], shave: ["shave", 0.8], honk: ["honk", 1], steal: ["steal", 1], wake: ["wake", 1], tumble: ["tumble", 0.7], bang: ["bang", 1], splash: ["splash", 0.9], back: ["back", 0.7], buy: ["buy", 0.8] };
/** What everybody hears, wherever they are, and what only belongs to whoever it is about. */
export function hear(f: Fx, me: string, far: number, chords: boolean): void {
  const near = Math.max(0, 1 - far / 90);
  if (f.k === "gold") return tone("gold", 0.9);
  if (f.k === "stage") return tone("whistle", 0.9);
  if (f.k === "paid") return near > 0 || f.id === me ? tone(f.grade >= 90 ? "perfect" : "cash", f.id === me ? 1 : near * 0.4) : undefined;
  if ((f.k === "shave" || f.k === "back" || f.k === "buy") && f.id !== me) return;
  const t = SOUND[f.k];
  if (!t || near <= 0) return;
  const mine = f.id === me || ("by" in f && f.by === me), hard = f.k === "bump" || f.k === "crash" ? Math.min(1, 0.3 + f.n * 0.06) : 1;
  tone(t[0], t[1] * hard * (mine ? 1 : near * near * 0.6), f.k === "honk" ? 0.8 + (parseInt(f.id.slice(-3), 36) % 7) * 0.07 || 1 : 1);
  if (chords && (f.k === "bump" || f.k === "crash")) tone("piano", near * 0.8);
}

/** Your own engine, and the beep of going backwards. */
export class Engine {
  private made: { c: AudioContext; low: OscillatorNode; high: OscillatorNode; tone: BiquadFilterNode; gain: GainNode } | null = null;
  private beep = 0; private gear = 0;
  update(v: number, gas: number, burn: boolean, on: boolean, dt: number): void {
    if (audioState() !== "running") return;
    if (!this.made) {
      const s = speaker(); if (!s) return;
      const c = s.c, low = c.createOscillator(), high = c.createOscillator(), f = c.createBiquadFilter(), gain = c.createGain(), mix = c.createGain();
      low.type = "sawtooth"; high.type = "square"; mix.gain.value = 0.35; f.type = "lowpass"; gain.gain.value = 0; low.connect(f); high.connect(mix).connect(f); f.connect(gain).connect(s.to); low.start(); high.start();
      this.made = { c, low, high, tone: f, gain };
    }
    // Six gears: it climbs, drops and climbs again.
    const speed = Math.abs(v), gear = Math.min(5, Math.floor(speed / 5)), k = (speed - gear * 5) / 5, turns = 34 + k * 26 + gear * 4 + (gas > 0 ? 5 : 0) + (burn ? 14 : 0), m = this.made, now = m.c.currentTime;
    this.gear = gear;
    m.low.frequency.setTargetAtTime(turns, now, 0.06); m.high.frequency.setTargetAtTime(turns * 2.01, now, 0.06); m.tone.frequency.setTargetAtTime(170 + speed * 14 + (gas > 0 ? 160 : 0) + (burn ? 400 : 0), now, 0.08);
    m.gain.gain.setTargetAtTime(on ? volume.value * (0.05 + (gas > 0 ? 0.045 : 0) + (burn ? 0.03 : 0)) : 0, now, 0.1);
    this.beep = on && v < -0.6 ? this.beep - dt : 0.15;
    if (this.beep < 0) { this.beep = 0.62; tone("beep", 0.28); }
  }
}
