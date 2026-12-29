/** A short sound in seconds and Hz. Decay is the time to drop to 37% of the starting level. */
export interface Cue {
  length: number;
  notes: [at: number, from: number, to: number, decay: number, level: number, voice?: Voice][];
  /** A puff of air or grit. It can start later than the notes. */
  noise?: [level: number, decay: number, from?: number, to?: number, at?: number];
  /** Loose pieces, each with a different size and time of landing. */
  scatter?: [count: number, span: number, pitch: number, level: number, voice: Voice];
}
type Voice = "wood" | "metal" | "rubber" | "glass" | "reed" | "soft";
// Ratio and strength of the two loudest overtones. The higher one dies out first.
const PARTS: Record<Voice, [number, number, number, number]> = {
  wood: [2.77, 0.58, 5.41, 0.32],
  metal: [1.52, 0.54, 3.86, 0.42],
  rubber: [2, 0.34, 3, 0.16],
  glass: [2.69, 0.32, 4.12, 0.14],
  reed: [2, 0.56, 3, 0.4],
  soft: [2, 0.2, 3, 0],
};

/** Bake the layers into one mono sample. A hit always uses one audio source, even with lots of debris. */
export function renderCue(cue: Cue, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(cue.length * rate)), turn = 2 * Math.PI / rate;
  function note(at: number, from: number, to: number, decay: number, level: number, voice: Voice = "soft"): void {
    const start = Math.round(at * rate), end = Math.min(out.length, start + Math.ceil(7 * decay * rate));
    const [a, u, b, v] = PARTS[voice], highest = Math.max(from, to), second = a * highest < rate * 0.48 ? u : 0, third = b * highest < rate * 0.48 ? v : 0;
    const fall = Math.exp(-1 / (rate * decay)), attack = rate * Math.min(0.004, decay * 0.09);
    let phase = 0, env = 1;
    for (let i = start; i < end; i++, env *= fall) {
      // A stretched band overshoots, then settles on its resting pitch.
      const bend = voice === "rubber" ? 1 + 0.3 * env * Math.sin((i - start) * turn * 11) : 1;
      phase += turn * (to + (from - to) * env) * bend;
      let wave = Math.sin(phase);
      if (second) wave += Math.sin(phase * a) * second * env;
      if (third) wave += Math.sin(phase * b) * third * env * env;
      out[i] += wave * level * env * Math.min(1, (i - start) / attack);
    }
  }
  for (const n of cue.notes) note(...n);
  if (cue.scatter) {
    const [count, span, pitch, level, voice] = cue.scatter;
    for (let i = 0; i < count; i++) {
      const t = (i + Math.random()) / count, hz = pitch * (0.65 + Math.random() * 0.95);
      const at = 0.014 + span * t, hit = level * (1 - 0.72 * t);
      note(at, hz, hz * 0.96, (voice === "glass" ? 0.026 : 0.008) * (0.7 + Math.random()), hit, voice);
      // A tiny scrape as each fragment skids. Give splinters more grit than ringing glass.
      const start = Math.round(at * rate), end = Math.min(out.length, start + Math.ceil(rate * 0.011));
      const grit = hit * (voice === "wood" ? 1.8 : 0.65);
      let low = 0;
      for (let j = start; j < end; j++) {
        low += (Math.random() * 2 - 1 - low) * 0.41;
        out[j] += low * grit * (end - j) / (end - start);
      }
    }
  }
  if (cue.noise) {
    const [level, decay, from = 3600, to = 650, at = 0] = cue.noise;
    const start = Math.round(at * rate), end = Math.min(out.length, start + Math.ceil(7 * decay * rate)), fall = Math.exp(-1 / (rate * decay));
    let low = 0, softer = 0, env = 1;
    for (let i = start; i < end; i++, env *= fall) {
      const k = 1 - Math.exp(-turn * (to + (from - to) * env));
      low += (Math.random() * 2 - 1 - low) * k;
      softer += (low - softer) * k;
      out[i] += softer / Math.sqrt(k) * level * env * Math.min(1, (i - start) / (rate * 0.0015));
    }
  }
  const fade = Math.min(out.length, Math.ceil(rate * 0.015));
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}

/** One per set of recordings. A volley landing together should sound like one hit.
 * A much louder hit (usually your own) can still cut through a quieter one. */
export class Variations {
  private at = -Infinity;
  private loudest = 0;
  private index = -1;
  pick(time: number, gain: number, count: number): number {
    if (time - this.at < 0.032 && gain <= this.loudest * 1.35) return -1;
    this.at = time;
    this.loudest = gain;
    // Draw any version except the one that just played.
    if (count === 1) return 0;
    this.index = this.index < 0 ? Math.floor(Math.random() * count) : (this.index + 1 + Math.floor(Math.random() * (count - 1))) % count;
    return this.index;
  }
}
