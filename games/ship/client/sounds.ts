import { effect, prepareEffects, speaker, volume } from "../../../core/client/audio.ts";
import type { Cue } from "../../../core/client/cue.ts";
import type { Kind } from "../../../core/client/levels.ts";

/** The mixer that all games share, or null while nothing may be heard. It already follows the volume. */
const out = (kind?: Kind) => (volume.value > 0 ? speaker(0, kind) : null);
/** One note, that may slide to another pitch. As part of music it follows the Music slider. */
export function note(hz: number, time = 0.15, type: OscillatorType = "sine", to = hz, near = 1, kind?: Kind): void {
  const s = near < 0.05 ? null : out(kind); if (!s) return;
  const { c, to: end } = s, o = c.createOscillator(), g = c.createGain(), t = c.currentTime, loud = near * (type === "sine" ? 0.32 : type === "triangle" ? 0.29 : 0.1);
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  if (to !== hz) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0004, t + time);
  o.connect(g).connect(end);
  o.start(t);
  o.stop(t + time + 0.02);
}
/** A row of notes, for something good. */
export const tune = (list: number[], step = 0.09, type: OscillatorType = "triangle"): void => list.forEach((hz, i) => setTimeout(() => note(hz, step * 2.6, type), i * step * 1000));
/** The hum of the engines, from 0 (off) to 1. */
let hum: { o: OscillatorNode; g: GainNode } | null = null;
export function engines(level: number): void {
  const s = level > 0 ? out() : null;
  if (!s) {
    if (hum) {
      const t = hum.g.context.currentTime;
      hum.g.gain.setTargetAtTime(0, t, 0.047);
      hum.o.stop(t + 0.32);
      hum = null;
    }
    return;
  }
  const { c } = s;
  if (!hum) {
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = "sawtooth"; o.frequency.value = 46; f.type = "lowpass"; f.frequency.value = 190; g.gain.value = 0;
    o.connect(f).connect(g).connect(s.to);
    o.start();
    hum = { o, g };
  }
  hum.g.gain.setTargetAtTime(level * 0.17, c.currentTime, 0.12);
  hum.o.frequency.setTargetAtTime(44 + level * 14, c.currentTime, 0.2);
}

/** Noise through a filter, for everything that rustles, thumps and tears. */
let hiss: AudioBuffer | null = null;
export function rustle(time: number, from: number, to: number, loud = 0.3, q = 0.8, wait = 0): void {
  const o = loud < 0.01 ? null : out(); if (!o) return;
  const { c, to: end } = o;
  if (!hiss) { hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + wait;
  s.buffer = hiss; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * 1.4, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + time);
  s.connect(f).connect(g).connect(end); s.start(t, Math.random() * 0.5, time + 0.05);
}
/** How loud something is at this distance. */
const loud = (far: number) => 1 / (1 + (far / 4) ** 2);
const CABIN = {
  slap: { length: 0.19, notes: [[0, 174, 65, 0.039, 0.63], [0.017, 315, 175, 0.026, 0.24, "rubber"]], noise: [0.84, 0.022, 3700, 590] },
  peel: { length: 0.37, notes: [[0.013, 290, 830, 0.062, 0.19], [0.205, 530, 975, 0.055, 0.19, "rubber"]], noise: [0.57, 0.147, 850, 4300], scatter: [13, 0.216, 1450, 0.15, "wood"] },
  place: { length: 0.32, notes: [[0, 225, 125, 0.041, 0.54, "wood"], [0.09, 318, 243, 0.031, 0.28, "wood"], [0.15, 412, 330, 0.018, 0.14, "wood"]], noise: [0.47, 0.02, 1550, 340] },
  open: { length: 0.23, notes: [[0, 318, 535, 0.036, 0.26], [0.055, 622, 1020, 0.045, 0.28, "glass"]], noise: [0.19, 0.026, 400, 2000] },
  close: { length: 0.17, notes: [[0, 744, 262, 0.036, 0.29], [0.048, 348, 182, 0.032, 0.19, "wood"]] },
  page: { length: 0.21, notes: [[0.087, 543, 254, 0.017, 0.14, "wood"]], noise: [0.43, 0.066, 1400, 4400] },
} satisfies Record<string, Cue>;
export const initTones = (): void => prepareEffects(CABIN);

/** A larger sticker is deeper, and the glue lets go more slowly. */
export function slap(far = 0, half = 0.3): void { effect(CABIN.slap, loud(far), 0.9 / (0.6 + half)); }
export function unpeel(far = 0, half = 0.3): void { effect(CABIN.peel, loud(far), 1 / (0.7 + half)); }
/** One wooden knock and two diminishing bounces. */
export function plop(far = 0, size = 1): void { effect(CABIN.place, 0.79 * loud(far), 1 / Math.sqrt(size)); }
export const popUp = (): void => effect(CABIN.open, 0.91);
export const popDown = (): void => effect(CABIN.close, 0.84);
export const tick = (hz = 880): void => note(hz, 0.05, "sine", hz * 1.25, 0.8);
export const leaf = (): void => effect(CABIN.page, 0.8);
