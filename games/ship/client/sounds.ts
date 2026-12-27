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
