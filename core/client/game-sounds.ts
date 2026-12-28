import { speaker, volume } from "./audio.ts";

// The sounds of the screen on top of a game: the countdown, the clock, the finish. See game-hud.ts.

/** Where sound goes, or null while a law or a setting keeps the game quiet. */
const out = (pan = 0) => (volume.value > 0 ? speaker(pan) : null);
function note(type: OscillatorType, from: number, to: number, time: number, gain: number, at = 0, attack = 0.005, pan = 0): void {
  const s = out(pan); if (!s) return;
  const { c, to: end } = s, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time * 0.8);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + time);
  o.connect(g).connect(end); o.start(t); o.stop(t + time + 0.02);
}
let hiss: AudioBuffer | null = null;
function air(from: number, to: number, time: number, gain: number, at = 0, type: BiquadFilterType = "bandpass", attack = 0.005, q = 0.9): void {
  const s = out(); if (!s) return;
  const { c, to: end } = s, t = c.currentTime + at, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  if (!hiss) { hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  b.buffer = hiss; b.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + time);
  b.connect(f).connect(g).connect(end); b.start(t, Math.random() * 0.5); b.stop(t + time + 0.02);
}
/** A drum: a low thump with a slap on top. */
const drum = (gain = 1, at = 0): void => { note("sine", 170, 46, 0.34, 0.75 * gain, at); air(1900, 500, 0.09, 0.4 * gain, at); };
/** A bright brass-like stab. */
const brass = (f: number, time: number, gain: number, at = 0): void => { note("sawtooth", f * 0.985, f, time, gain * 0.5, at, 0.02); note("square", f, f, time, gain * 0.28, at, 0.02); note("triangle", f * 2, f * 2, time * 0.8, gain * 0.4, at, 0.01); };

export const sounds = {
  /** The card flies in. */
  card(): void { air(260, 2600, 0.34, 0.5, 0, "bandpass", 0.12); drum(0.8, 0.2); brass(392, 0.16, 0.16, 0.22); brass(523, 0.3, 0.17, 0.34); },
  away(): void { air(2600, 300, 0.3, 0.4, 0, "bandpass", 0.05); },
  /** You are ready. */
  ready(): void { drum(0.5); note("triangle", 523, 523, 0.12, 0.22); note("triangle", 784, 784, 0.24, 0.22, 0.09); },
  /** The best have just as many lives, so one mistake is enough now. */
  sudden(): void { drum(1.2); drum(1.2, 0.22); for (const [at, f] of [[0, 220], [0.22, 220], [0.44, 175]] as const) { brass(f, at === 0.44 ? 0.8 : 0.18, 0.22, at); brass(f * 1.5, at === 0.44 ? 0.8 : 0.18, 0.12, at); } },
  /** 3, 2 and 1. */
  count(n: number): void { drum(1); const f = n === 1 ? 587 : 440; brass(f, 0.22, 0.2); note("sine", f * 2, f * 2, 0.4, 0.14); },
  go(): void { drum(1.2); air(700, 5200, 0.5, 0.35, 0, "bandpass", 0.03); for (const f of [587, 740, 880, 1175]) brass(f, 0.6, 0.13); note("sine", 2350, 2350, 0.5, 0.08, 0.05); },
  /** The clock in the last ten seconds, higher every time. */
  tick(left: number): void { const f = 620 + (10 - left) * 46; note("square", f, f, 0.07, 0.1); note("sine", f * 2, f * 2, 0.12, 0.12); if (left <= 5) drum(0.55); },
  /** Something good happened on the board. */
  up(): void { note("triangle", 700, 1050, 0.12, 0.2); note("triangle", 1050, 1400, 0.2, 0.17, 0.07); },
  /** A drum roll that grows, for so many seconds. */
  roll(time: number): void { const n = Math.round(time * 19); for (let i = 0; i < n; i++) { const g = 0.12 + 0.4 * (i / n) ** 2; note("sine", 150, 90, 0.07, g, (i / n) * time); air(2600, 1500, 0.05, g * 0.8, (i / n) * time); } },
  /** One rocket of fireworks. */
  burst(): void { air(5200, 260, 0.7, 0.26); note("sine", 110, 40, 0.3, 0.34); air(9000, 5000, 0.7, 0.07, 0.16, "highpass", 0.05); },
  stamp(): void { drum(0.9); air(3000, 700, 0.12, 0.3); },
  /** Somebody is out. `me` is worse. */
  out(me: boolean): void { drum(me ? 1.2 : 0.7); if (me) { brass(311, 0.24, 0.2, 0.05); brass(262, 0.3, 0.2, 0.25); note("sawtooth", 220, 110, 0.7, 0.18, 0.48, 0.02); } else note("square", 420, 160, 0.2, 0.12, 0.03); },
  versus(): void { drum(1); drum(1, 0.16); brass(196, 0.5, 0.2, 0.16); brass(294, 0.5, 0.16, 0.16); },
  /** Your own goal: you made it, or not. */
  duel(won: boolean): void { drum(1.1); if (won) for (const [i, f] of [523, 659, 784, 1047].entries()) note("triangle", f, f, 0.26, 0.2, 0.05 + i * 0.07); else { brass(294, 0.2, 0.15, 0.05); brass(233, 0.45, 0.15, 0.24); } },
  /** Two blows on a whistle, and a cymbal. */
  finish(): void { for (const [at, time] of [[0, 0.12], [0.17, 0.5]] as const) { note("square", 2380, 2320, time, 0.07, at, 0.01); note("sine", 2490, 2440, time, 0.16, at, 0.01); air(2400, 2500, time, 0.2, at, "bandpass", 0.01, 6); } drum(1.3); air(7000, 3500, 1.3, 0.3, 0.02, "highpass"); },
  /** Somebody wins. */
  fanfare(): void { ([[0, 523], [0.13, 523], [0.26, 523], [0.39, 784]] as const).forEach(([at, f]) => { brass(f, at === 0.39 ? 1.1 : 0.14, 0.2, at); brass(f * 0.75, at === 0.39 ? 1.1 : 0.14, 0.12, at); }); brass(1047, 1, 0.12, 0.42); drum(1.1); drum(1.2, 0.39); air(6000, 3000, 1.2, 0.22, 0.39, "highpass"); },
  /** A point lands, higher for every one after it. */
  coin(k: number, pan = 0): void { const f = 880 * 2 ** (Math.min(k, 14) / 12); note("square", f, f, 0.05, 0.05, 0, 0.003, pan); note("sine", f * 1.5, f * 1.5, 0.16, 0.12, 0.03, 0.003, pan); },
  /** Somebody goes past somebody. */
  pass(): void { air(400, 2400, 0.28, 0.35, 0, "bandpass", 0.08); note("triangle", 440, 880, 0.24, 0.2, 0.05); },
  /** A row of the order lands. */
  row(i: number): void { note("triangle", 520 + i * 60, 520 + i * 60, 0.1, 0.14); },
};
