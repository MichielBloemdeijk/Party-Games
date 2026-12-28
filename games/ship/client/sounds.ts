import { volume } from "../../../core/client/audio.ts";

// Everything here is a clean tone, so it needs no samples. The heavier sounds come from core/client/audio.ts.
let ctx: AudioContext | null = null;
/** Browsers only allow sound after a tap, a click or a key. */
export function initNotes(): void {
  ctx = new AudioContext();
  for (const type of ["pointerdown", "keydown", "pointerup"]) addEventListener(type, () => { if (ctx?.state === "suspended") void ctx.resume(); });
}
/** One note, that may slide to another pitch. */
export function note(hz: number, time = 0.15, type: OscillatorType = "sine", to = hz, near = 1): void {
  if (!ctx || ctx.state !== "running" || near < 0.05) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime, loud = volume.value * near * (type === "sine" ? 0.22 : type === "triangle" ? 0.2 : 0.07);
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  if (to !== hz) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(loud, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0004, t + time);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + time + 0.02);
}
/** A row of notes, for something good. */
export const tune = (list: number[], step = 0.09, type: OscillatorType = "triangle"): void => list.forEach((hz, i) => setTimeout(() => note(hz, step * 2.6, type), i * step * 1000));
/** The hum of the engines, from 0 (off) to 1. */
let hum: { o: OscillatorNode; g: GainNode } | null = null;
export function engines(level: number): void {
  if (!ctx || ctx.state !== "running") return;
  if (!hum) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = "sawtooth"; o.frequency.value = 46; f.type = "lowpass"; f.frequency.value = 190; g.gain.value = 0;
    o.connect(f).connect(g).connect(ctx.destination);
    o.start();
    hum = { o, g };
  }
  hum.g.gain.setTargetAtTime(level * volume.value * 0.16, ctx.currentTime, 0.12);
  hum.o.frequency.setTargetAtTime(44 + level * 14, ctx.currentTime, 0.2);
}

/** Noise through a filter, for everything that rustles, thumps and tears. */
let hiss: AudioBuffer | null = null;
export function rustle(time: number, from: number, to: number, loud = 0.3, q = 0.8, wait = 0): void {
  if (!ctx || ctx.state !== "running" || loud < 0.01) return;
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + wait;
  s.buffer = hiss; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * volume.value, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + time);
  s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.5, time + 0.05);
}
/** How loud something is at this distance. */
const loud = (far: number) => 1 / (1 + (far / 4) ** 2);
/** A sticker lands: a flat hand on a wall. A big one is deeper. */
export function slap(far = 0, half = 0.3): void { const k = loud(far), hz = 150 / (0.6 + half); note(hz, 0.16, "sine", hz * 0.38, k * 1.6); rustle(0.07, 2600, 700, 0.55 * k); rustle(0.16, 420, 160, 0.5 * k, 1.2); }
/** A sticker comes off. */
export function unpeel(far = 0, half = 0.3): void { const k = loud(far); rustle(0.34, 900, 3600 / (0.7 + half), 0.34 * k, 2.4); for (let i = 0; i < 5; i++) rustle(0.03, 2400 + i * 300, 1800, 0.3 * k, 4, 0.05 + i * 0.055); note(420, 0.12, "sine", 900, k * 0.6); }
/** Something is put down: it bounces once, on wood, felt or metal. */
export function plop(far = 0, size = 1): void { const k = loud(far), hz = 210 / Math.sqrt(size); note(hz, 0.11, "triangle", hz * 0.55, k * 1.3); rustle(0.06, 900, 300, 0.4 * k); setTimeout(() => note(hz * 1.4, 0.07, "triangle", hz, k * 0.6), 110); }
/** The round menu opens and closes, and something in it is picked. */
export const popUp = (): void => { note(300, 0.1, "sine", 720); setTimeout(() => note(620, 0.12, "sine", 1100), 55); rustle(0.12, 700, 2400, 0.16); };
export const popDown = (): void => { note(760, 0.12, "sine", 280); rustle(0.1, 2000, 500, 0.12); };
export const tick = (hz = 880): void => note(hz, 0.05, "sine", hz * 1.25, 0.8);
/** A page of the sticker book turns. */
export const leaf = (): void => rustle(0.16, 1400, 3800, 0.24, 0.7);
