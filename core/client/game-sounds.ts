import { speaker, volume } from "./audio.ts";

// The sounds of the screen on top of a game: the countdown, the clock, the finish. See game-hud.ts.

/** The countdown and the clock have to be heard over a fight. */
const LOUD = 1.3;
/** Where sound goes, or null while a law or a setting keeps the game quiet. */
const out = (pan = 0) => (volume.value > 0 ? speaker(pan) : null);
function note(type: OscillatorType, from: number, to: number, time: number, gain: number, at = 0, attack = 0.005, pan = 0): void {
  const s = out(pan); if (!s) return;
  const { c, to: end } = s, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time * 0.8);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * LOUD, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + time);
  o.connect(g).connect(end); o.start(t); o.stop(t + time + 0.02);
}
let hiss: AudioBuffer | null = null;
function air(from: number, to: number, time: number, gain: number, at = 0, type: BiquadFilterType = "bandpass", attack = 0.005, q = 0.9): void {
  const s = out(); if (!s) return;
  const { c, to: end } = s, t = c.currentTime + at, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  if (!hiss) { hiss = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  b.buffer = hiss; b.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * LOUD, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + time);
  b.connect(f).connect(g).connect(end); b.start(t, Math.random() * 0.5); b.stop(t + time + 0.02);
}
/** A drum: a low thump with a slap on top. */
const drum = (gain = 1, at = 0): void => { note("sine", 170, 46, 0.34, 0.75 * gain, at); air(1900, 500, 0.09, 0.4 * gain, at); };
/** A rounded horn with a quick swell into pitch. */
function brass(f: number, time: number, gain: number, at = 0): void {
  note("triangle", f * 0.988, f, time, gain * 0.86, at, 0.018);
  note("sine", f * 2, f * 2, time * 0.72, gain * 0.36, at, 0.012);
  note("triangle", f * 3, f * 3, time * 0.42, gain * 0.16, at, 0.009);
}

export const sounds = {
  /** The card flies in. */
  card(): void { air(260, 2600, 0.34, 0.5, 0, "bandpass", 0.12); drum(0.8, 0.2); brass(392, 0.16, 0.16, 0.22); brass(523, 0.3, 0.17, 0.34); },
  away(): void { air(2600, 300, 0.3, 0.4, 0, "bandpass", 0.05); },
  /** You are ready. */
  ready(): void { drum(0.5); note("triangle", 523, 523, 0.12, 0.22); note("triangle", 784, 784, 0.24, 0.22, 0.09); },
  /** You take that back. */
  unready(): void { note("triangle", 523, 392, 0.2, 0.18); },
  /** Practice: you did the one thing. */
  got(): void { drum(0.7); for (const [i, f] of [659, 784, 988, 1319].entries()) { note("triangle", f, f, 0.3, 0.2, i * 0.075); note("sine", f * 2, f * 2, 0.22, 0.07, i * 0.075); } air(5200, 8200, 0.4, 0.1, 0.22, "highpass", 0.04); },
  /** The small window grows into the match. */
  grow(): void { air(240, 3400, 0.55, 0.5, 0, "bandpass", 0.2); note("sine", 90, 240, 0.5, 0.3, 0, 0.1); },
  /** The best have just as many lives, so one mistake is enough now. */
  sudden(): void { drum(1.2); drum(1.2, 0.22); for (const [at, f] of [[0, 220], [0.22, 220], [0.44, 175]] as const) { brass(f, at === 0.44 ? 0.8 : 0.18, 0.22, at); brass(f * 1.5, at === 0.44 ? 0.8 : 0.18, 0.12, at); } },
  /** Three steps up to the chord on GO. */
  count(n: number): void {
    const f = n === 3 ? 392 : n === 2 ? 494 : 587;
    drum(0.9);
    brass(f, 0.26, 0.24);
    note("sine", f * 2, f * 2, 0.4, 0.09);
  },
  go(): void {
    drum(1.05); air(700, 5200, 0.5, 0.28, 0, "bandpass", 0.03);
    for (const [i, f] of [392, 494, 587, 784].entries()) brass(f, 0.74, 0.16, i * 0.016);
    note("sine", 1568, 1568, 0.5, 0.07, 0.065);
  },
  /** A wooden tick rising over the last ten seconds. */
  tick(left: number): void {
    const f = 620 + (10 - left) * 46;
    note("triangle", f * 1.08, f, 0.09, 0.3, 0, 0.003);
    note("sine", f * 2.5, f * 2.5, 0.055, 0.12, 0, 0.002);
    if (left <= 5) drum(0.48);
  },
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
  /** Two short whistles leave room for the result jingle. */
  finish(): void {
    for (const [at, time] of [[0, 0.12], [0.17, 0.38]] as const) {
      note("sine", 1640, 1568, time, 0.13, at, 0.01);
      note("sine", 1590, 1550, time, 0.065, at, 0.012);
      air(1800, 1550, time, 0.14, at, "bandpass", 0.01, 5);
    }
    drum(0.9); air(5500, 2800, 0.65, 0.13, 0.02, "highpass");
  },
  /** The winner gets the opening phrase of the menu song, all horns this time. */
  fanfare(): void {
    for (const [at, f] of [[0, 392], [0.15, 523], [0.25, 659]] as const) brass(f, 0.24, 0.28, at);
    for (const [i, f] of [392, 523, 659, 784].entries()) brass(f, 1.2, 0.17, 0.43 + i * 0.014);
    drum(0.95); drum(1, 0.43); air(5600, 3000, 0.94, 0.14, 0.43, "highpass");
  },
  /** A point lands, higher for every one after it. */
  coin(k: number, pan = 0): void { const f = 880 * 2 ** (Math.min(k, 14) / 12); note("square", f, f, 0.05, 0.05, 0, 0.003, pan); note("sine", f * 1.5, f * 1.5, 0.16, 0.12, 0.03, 0.003, pan); },
  /** Somebody goes past somebody. */
  pass(): void { air(400, 2400, 0.28, 0.35, 0, "bandpass", 0.08); note("triangle", 440, 880, 0.24, 0.2, 0.05); },
  /** A row of the order lands. */
  row(i: number): void { note("triangle", 520 + i * 60, 520 + i * 60, 0.1, 0.14); },
};
