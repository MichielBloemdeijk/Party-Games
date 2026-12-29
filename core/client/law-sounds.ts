import { speaker } from "./audio.ts";

// The sounds of the laws. They have their own way out, because a silent movie turns all others off.

type Wave = OscillatorType;
/** One note: a tone that slides from one pitch to another and dies out. */
function note(pan: number, wave: Wave, from: number, to: number, time: number, gain: number, at = 0, track?: AudioNode): void {
  const s = speaker(pan); if (!s) return;
  const { c, to: out } = s, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = wave; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + time);
  o.connect(g).connect(track ?? out); o.start(t); o.stop(t + time + 0.02);
}
let hiss: AudioBuffer | null = null;
function noise(pan: number, from: number, to: number, time: number, gain: number, at = 0, type: BiquadFilterType = "bandpass", attack = 0.006, track?: AudioNode): void {
  const s = speaker(pan); if (!s) return;
  const { c, to: out } = s, t = c.currentTime + at, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  if (!hiss) { hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  b.buffer = hiss; f.type = type; f.Q.value = 0.9; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + time);
  b.connect(f).connect(g).connect(track ?? out); b.start(t, Math.random() * 0.4); b.stop(t + time + 0.02);
}

/** Two tones that don't fit together: that is what makes it a cowbell. */
export function cowbell(pan: number, gain: number): void {
  const k = 0.97 + Math.random() * 0.06;
  for (const [at, v] of [[0, 1], [0.13, 0.7]] as const) { note(pan, "square", 562 * k, 548 * k, 0.32, 0.16 * gain * v, at); note(pan, "square", 845 * k, 830 * k, 0.24, 0.12 * gain * v, at); noise(pan, 2600, 1800, 0.03, 0.2 * gain * v, at); }
}
export const tick = (last = false): void => { note(0, "square", last ? 990 : 660, last ? 990 : 660, 0.09, 0.14); };
export const whoosh = (): void => { noise(0, 300, 3200, 0.35, 0.5); note(0, "sine", 240, 960, 0.28, 0.25); note(0, "sine", 960, 320, 0.3, 0.2, 0.16); };
/** A record that is stopped with a hand. */
export const scratch = (): void => { noise(0, 2400, 260, 0.28, 0.7); note(0, "sawtooth", 520, 60, 0.4, 0.22); };
/** Two quick notes in the key of the music as it starts again. */
export const resume = (): void => { note(0, "triangle", 784, 784, 0.1, 0.32); note(0, "triangle", 1046, 1046, 0.24, 0.32, 0.08); };
export const boing = (pan = 0): void => { note(pan, "triangle", 160, 620, 0.16, 0.4); note(pan, "triangle", 620, 210, 0.3, 0.3, 0.14); };
export const ahh = (pan = 0, gain = 1): void => { for (const [at, f] of [[0, 330], [0.45, 410]] as const) { note(pan, "sawtooth", f, f * 1.25, 0.3, 0.1 * gain, at); noise(pan, 900, 1500, 0.3, 0.12 * gain, at, "bandpass", 0.12); } };
export const sneeze = (pan = 0, gain = 1): void => { noise(pan, 5200, 900, 0.34, 0.9 * gain); note(pan, "sawtooth", 620, 130, 0.22, 0.25 * gain, 0.02); };
export const horn = (): void => { for (const at of [0, 0.42]) for (const f of [233, 294, 349]) note(0, "sawtooth", f, f * 0.99, at ? 0.9 : 0.34, 0.13, at); };
export const pie = (): void => { noise(0, 900, 180, 0.3, 0.9, 0, "lowpass"); note(0, "sine", 300, 70, 0.2, 0.4); noise(0, 500, 300, 0.5, 0.15, 0.2); };
export const slip = (pan = 0): void => { note(pan, "sine", 420, 1500, 0.3, 0.3); note(pan, "triangle", 190, 60, 0.25, 0.4, 0.34); };
/** The sad end of a line on a trombone, for devices that can't talk. */
export const wah = (): void => { [311, 294, 277, 247].forEach((f, i) => note(0, "sawtooth", f, f * (i === 3 ? 0.9 : 0.98), i === 3 ? 0.7 : 0.26, 0.12, i * 0.27)); };
/** Chords of a piano in an old cinema. */
export const chord = (bad = false): void => { (bad ? [131, 156, 185, 220] : [131, 165, 196, 262]).forEach((f, i) => { note(0, "triangle", f, f, 0.9, 0.17, i * 0.02); note(0, "square", f * 2, f * 2, 0.4, 0.02, i * 0.02); }); };

/** A silly little march that goes on until it is told to stop. */
const MELODY = [0, 4, 7, 4, 9, 7, 4, 0, 2, 5, 9, 5, 11, 7, 5, 2, 0, 4, 7, 12, 11, 9, 7, 4, 5, 9, 7, 5, 4, 2, 0, -1], BASS = [0, 7, 0, 7, 5, 9, 7, 2];
export class Music {
  private next = 0;
  private step = 0;
  private march?: GainNode;
  /** Call every frame. */
  play(on: boolean): void {
    const s = on ? speaker(0, "music") : null;
    if (!s) {
      // Freeze cuts the queued notes too, leaving the record scratch audible.
      if (this.march) this.march.gain.setTargetAtTime(0, this.march.context.currentTime, 0.004);
      this.march = undefined;
      return;
    }
    const now = s.c.currentTime, beat = 0.17;
    if (!this.march) {
      this.march = s.c.createGain();
      this.march.connect(s.to);
      this.next = now + 0.05; this.step = 0;
    }
    if (this.next < now - 0.3) this.next = now + 0.02;
    for (; this.next < now + 0.12; this.next += beat, this.step++) {
      const at = Math.max(0, this.next - now), n = MELODY[this.step % MELODY.length];
      note(0, "square", 523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.12, 0.05, at, this.march);
      if (this.step % 2 === 0) note(0, "triangle", 131 * 2 ** (BASS[(this.step / 2) % BASS.length] / 12), 128, 0.16, 0.2, at, this.march);
      else noise(0, 6000, 5000, 0.04, 0.09, at, "highpass", 0.006, this.march);
    }
  }
}
