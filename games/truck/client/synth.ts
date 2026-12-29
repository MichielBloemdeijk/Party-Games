import { makeSounds, speaker } from "../../../core/client/audio.ts";

// Small tools to compute sounds. Everything is a list of samples between -1 and 1.

export type Wave = (phase: number) => number;
export const sine: Wave = (p) => Math.sin(p), soft: Wave = (p) => Math.sin(p) + 0.25 * Math.sin(p * 2) + 0.1 * Math.sin(p * 3);
/** A reed or a string: many overtones that get weaker. */
export const reed: Wave = (p) => Math.sin(p) * 0.6 + Math.sin(p * 2) * 0.42 + Math.sin(p * 3) * 0.36 + Math.sin(p * 4) * 0.2 + Math.sin(p * 5) * 0.16 + Math.sin(p * 7) * 0.08;
export const brass: Wave = (p) => Math.sin(p) * 0.5 + Math.sin(p * 2) * 0.5 + Math.sin(p * 3) * 0.42 + Math.sin(p * 4) * 0.33 + Math.sin(p * 5) * 0.22 + Math.sin(p * 6) * 0.15 + Math.sin(p * 8) * 0.07;
export const fifth: Wave = (p) => Math.sin(p) + Math.sin(p * 3) / 3 + Math.sin(p * 5) / 5 + Math.sin(p * 7) / 7;
export class Sheet {
  readonly d: Float32Array<ArrayBuffer>;
  constructor(readonly rate: number, seconds: number) { this.d = new Float32Array(Math.floor(rate * seconds)); }
  /** A tone. `pitch` and `loud` get the seconds since it began. */
  tone(at: number, long: number, pitch: number | ((t: number) => number), loud: number | ((t: number) => number), wave: Wave = soft): this {
    const { d, rate } = this, from = Math.floor(at * rate), n = Math.min(d.length - from, Math.floor(long * rate)); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / rate; ph += (Math.PI * 2 * (typeof pitch === "number" ? pitch : pitch(t))) / rate; d[from + i] += wave(ph) * (typeof loud === "number" ? loud : loud(t)) * Math.min(1, t / 0.004, (n - i) / (rate * 0.012)); }
    return this;
  }
  /** Noise between two pitches. */
  air(at: number, long: number, low: number | ((t: number) => number), high: number | ((t: number) => number), loud: number | ((t: number) => number)): this {
    const { d, rate } = this, from = Math.floor(at * rate), n = Math.min(d.length - from, Math.floor(long * rate)), w = (f: number) => 1 - Math.exp((-Math.PI * 2 * f) / rate); let a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) { const t = i / rate, x = Math.random() * 2 - 1, kh = w(typeof high === "number" ? high : high(t)), kl = w(typeof low === "number" ? low : low(t)); a += (x - a) * kh; b += (a - b) * kh; c += (b - c) * kl; d[from + i] += (b - c) * 2.2 * (typeof loud === "number" ? loud : loud(t)) * Math.min(1, t / 0.003, (n - i) / (rate * 0.01)); }
    return this;
  }
  /** Rounds off what is too loud, and gives it warmth. */
  bite(k = 1): this { for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k); return this; }
  /** Makes everything about equally loud for an ear, which cares less about deep notes and more about high ones. `level` is the average of the loudest fifth of a second. */
  even(level: number, most = 0.92): this {
    const { d, rate } = this, long = Math.floor(rate * 0.2), k = 1 - Math.exp((-Math.PI * 2 * 90) / rate), h = 1 - Math.exp((-Math.PI * 2 * 1500) / rate); let low = 0, mid = 0, sum = 0, best = 0, peak = 0; const w = new Float32Array(d.length);
    for (let i = 0; i < d.length; i++) { low += (d[i] - low) * k; const x = d[i] - low; mid += (x - mid) * h; const y = x + (x - mid) * 0.55; w[i] = y * y; sum += w[i] - (i >= long ? w[i - long] : 0); best = Math.max(best, sum / long); peak = Math.max(peak, Math.abs(d[i])); }
    const g = best > 0 ? Math.min(level / Math.sqrt(best), most / peak) : 0; for (let i = 0; i < d.length; i++) d[i] *= g; return this;
  }
  /** The loudest point becomes this. */
  top(level: number): this { let m = 0; for (const v of this.d) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < this.d.length; i++) this.d[i] *= level / m; return this; }
  end(): Float32Array<ArrayBuffer> { const n = Math.floor(this.rate * 0.01); for (let i = 0; i < n; i++) this.d[this.d.length - 1 - i] *= i / n; return this.d; }
}
/** Dies out: half of it is gone after `half` seconds. */
export const fade = (loud: number, half: number) => (t: number): number => loud * 0.5 ** (t / half);
export const note = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

/** A sound that goes on for ever. The end is mixed into the start, so that you do not hear where it begins again. */
export function loopOf(seconds: number, make: (s: Sheet) => void, blend = 0.12): AudioBuffer | null {
  const s = speaker(); if (!s) return null;
  const rate = s.c.sampleRate, sheet = new Sheet(rate, seconds + blend); make(sheet);
  const n = Math.floor(seconds * rate), k = sheet.d.length - n, d = sheet.d.slice(0, n) as Float32Array<ArrayBuffer>;
  for (let i = 0; i < k; i++) { const f = i / k; d[i] = sheet.d[i] * Math.sqrt(f) + sheet.d[n + i] * Math.sqrt(1 - f); }
  const b = s.c.createBuffer(1, n, rate); b.copyToChannel(d, 0); return b;
}
export const sounds = (seconds: number, make: (s: Sheet, n: number) => void, versions = 1): AudioBuffer[] => { let n = 0; return makeSounds((rate) => { const s = new Sheet(rate, seconds); make(s, n++); return s.end(); }, versions); };
