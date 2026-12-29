import { playSound, volume } from "../../../core/client/audio.ts";
import type { Fx } from "../schema.ts";
import { foot } from "./motor.ts";
import { brass, fade, fifth, note, reed, sine, sounds, type Sheet } from "./synth.ts";

/** 0 when somebody turned all sound off. The slider itself is behind `speaker`. */
export const loud = (): number => (volume.value > 0 ? 1 : 0);
type Make = (s: Sheet, n: number) => void;
const chord = (s: Sheet, at: number, long: number, pitches: number[], level: number, wave = brass, bend = 0) => { for (const p of pitches) s.tone(at, long, (t) => note(p) * (1 - bend * Math.exp(-t * 26)), (t) => level * Math.min(1, t / 0.02) * Math.min(1, (long - t) / 0.06), wave); };
/** Every sound: how long, how to make it, and how many versions. */
export const ALL = {
  // Iron on iron, and then the lock
  hitch: [0.58, (s, n) => {
    // The tongue slides in. Two steel teeth pass, then the pin drops home.
    s.tone(0, 0.33, (t) => 64 + 106 * Math.exp(-t * 26), fade(0.94, 0.052)).air(0, 0.18, 220, 2200, fade(0.89, 0.029));
    for (const at of [0.046, 0.094]) s.tone(at, 0.072, 521 + n * 42, fade(0.27, 0.015), reed).air(at, 0.03, 1400, 3800, fade(0.68, 0.009));
    s.tone(0.152, 0.23, 228, fade(0.56, 0.034), reed).tone(0.156, 0.29, 695 + n * 27, fade(0.31, 0.053), sine).tone(0.18, 0.21, 1047, fade(0.19, 0.034), sine).air(0.15, 0.08, 620, 4200, fade(0.85, 0.015));
  }, 3],
  drop: [0.6, (s) => s.tone(0, 0.2, (t) => 130 + 260 * Math.exp(-t * 20), fade(0.5, 0.03)).air(0, 0.08, 800, 5000, fade(0.5, 0.012)).tone(0.12, 0.4, (t) => 48 + 60 * Math.exp(-t * 22), fade(1, 0.06)).air(0.12, 0.3, 80, 900, fade(0.7, 0.04)).tone(0.3, 0.2, 240, fade(0.2, 0.02), reed)],
  bump: [0.55, (s, n) => s.tone(0, 0.5, (t) => 46 + (80 + n * 12) * Math.exp(-t * 26), fade(1, 0.055)).air(0, 0.35, 90, 1500, fade(1.1, 0.03)).tone(0.01, 0.3, 233 + n * 31, fade(0.32, 0.035), fifth).tone(0.015, 0.3, 367 + n * 40, fade(0.22, 0.03), fifth).air(0.04 + n * 0.02, 0.2, 1800, 7000, fade(0.3, 0.03)), 3],
  crash: [1.1, (s, n) => { s.tone(0, 0.7, (t) => 38 + 95 * Math.exp(-t * 20), fade(1.2, 0.08)).air(0, 0.6, 70, 2400, fade(1.5, 0.05)).tone(0, 0.6, 187 + n * 20, fade(0.4, 0.07), fifth).tone(0.02, 0.6, 311 + n * 24, fade(0.32, 0.06), fifth); for (let i = 0; i < 8; i++) s.tone(0.09 + Math.random() * 0.6, 0.14, 700 + Math.random() * 2600, fade(0.14, 0.02), reed); s.bite(1.2); }, 3],
  boink: [0.5, (s) => s.tone(0, 0.45, (t) => 230 + 420 * (1 - Math.exp(-t * 12)) + 60 * Math.sin(t * 95) * Math.exp(-t * 8), fade(0.8, 0.09)).tone(0, 0.2, (t) => 520 + 700 * (1 - Math.exp(-t * 14)), fade(0.25, 0.05)).air(0, 0.05, 300, 2500, fade(0.4, 0.01))],
  shave: [0.45, (s) => s.air(0, 0.32, (t) => 500 + t * 2600, (t) => 1500 + t * 6000, (t) => 0.8 * Math.sin(Math.min(1, t / 0.32) * Math.PI)).tone(0.12, 0.3, 1568, fade(0.24, 0.06), sine).tone(0.17, 0.26, 2093, fade(0.24, 0.06), sine)],
  cash: [0.9, (s) => { for (const [at, p] of [[0, 784], [0.07, 988], [0.15, 1319]] as const) s.tone(at, 0.6, p, fade(0.4, 0.07)).tone(at, 0.4, p * 2.76, fade(0.084, 0.03), sine); s.air(0.02, 0.05, 3000, 9000, 0.3).air(0.15, 0.05, 3000, 9000, 0.4); }],
  perfect: [1.7, (s) => { [67, 71, 74, 79].forEach((p, i) => chord(s, i * 0.1, i === 3 ? 0.95 : 0.12, i === 3 ? [67, 74, 79, 83, 86] : [p, p - 12], i === 3 ? 0.13 : 0.24, brass, 0.05)); for (let i = 0; i < 9; i++) s.tone(0.45 + i * 0.07, 0.4, note(91 + [0, 4, 7, 12][i % 4]), fade(0.07, 0.07), sine); }],
  steal: [0.95, (s) => { chord(s, 0, 0.14, [60, 63], 0.24, brass, 0.06); chord(s, 0.16, 0.14, [59, 62], 0.24, brass, 0.06); s.tone(0.32, 0.6, (t) => note(58 - t * 7 + 0.35 * Math.sin(t * 40)), (t) => 0.4 * Math.min(1, (0.6 - t) * 5), brass).tone(0.32, 0.6, (t) => note(46 - t * 7), 0.24, brass); }],
  splash: [1.1, (s) => { s.air(0, 0.9, 200, (t) => 5200 * Math.exp(-t * 3) + 500, fade(1.3, 0.12)).tone(0, 0.3, (t) => 50 + 90 * Math.exp(-t * 16), fade(0.8, 0.05)); for (let i = 0; i < 9; i++) { const p = 320 + Math.random() * 700; s.tone(0.12 + Math.random() * 0.75, 0.09, (t) => p * (1 + t * 9), fade(0.22, 0.025), sine); } }],
  back: [0.6, (s) => { [60, 67, 72].forEach((p, i) => s.tone(i * 0.09, 0.3, note(p), fade(0.35, 0.06))); }],
  bang: [1.3, (s) => { s.tone(0, 0.16, (t) => 1500 - t * 5200, 0.22).air(0.13, 0.9, 60, (t) => 6000 * Math.exp(-t * 9) + 300, fade(1.4, 0.09)).tone(0.13, 0.6, (t) => 40 + 80 * Math.exp(-t * 15), fade(1.2, 0.1)); for (let i = 0; i < 16; i++) s.air(0.3 + Math.random() * 0.8, 0.03, 2500, 9000, fade(0.7, 0.006)); s.bite(1.1); }, 2],
  piano: [1.6, (s) => { for (const p of [36, 37, 42, 47, 54, 55, 61]) s.tone(0, 1.5, note(p), fade(0.2, 0.28), reed); s.air(0, 0.1, 100, 1800, fade(0.6, 0.015)); }],
  coin: [0.32, (s) => s.tone(0, 0.1, 784, fade(0.36, 0.024)).tone(0.04, 0.25, 1175, fade(0.31, 0.044)).tone(0.04, 0.14, 2937, fade(0.11, 0.022), sine).air(0, 0.021, 1300, 3600, 0.23)],
  // A splat, pieces that come down, and somebody who slides off the trailer
  burst: [1.5, (s) => { s.air(0, 0.5, 150, (t) => 7000 * Math.exp(-t * 7) + 400, fade(1.5, 0.07)).tone(0, 0.35, (t) => 60 + 260 * Math.exp(-t * 18), fade(1, 0.06)); for (let i = 0; i < 9; i++) { const p = 180 + Math.random() * 420; s.tone(0.12 + Math.random() * 0.6, 0.1, (t) => p * (1 + t * 8), fade(0.3, 0.03), sine); } s.tone(0.42, 0.75, (t) => 1500 * Math.exp(-t * 2.3) + 60 * Math.sin(t * 44), (t) => 0.34 * Math.min(1, t * 20, (0.75 - t) * 7), sine).tone(1.2, 0.22, (t) => 70 + 130 * Math.exp(-t * 30), fade(0.9, 0.05)).air(1.2, 0.12, 200, 1800, fade(0.6, 0.02)); }],
  gold: [2, (s) => { [67, 71, 74, 79].forEach((p, i) => chord(s, i * 0.12, i === 3 ? 1.1 : 0.14, i === 3 ? [62, 67, 71, 74, 79] : [p, p - 5], i === 3 ? 0.14 : 0.22, brass, 0.05)); for (let i = 0; i < 16; i++) s.tone(0.5 + i * 0.07, 0.3, note(86 + [0, 5, 9, 12, 17][(i * 2) % 5]), fade(0.06, 0.05), sine); }],
  whistle: [0.9, (s) => s.tone(0, 0.16, (t) => 2300 + 70 * Math.sin(t * 190), 0.36, sine).tone(0.24, 0.55, (t) => 2350 + 80 * Math.sin(t * 190), (t) => 0.42 * Math.min(1, (0.55 - t) * 6), sine).air(0, 0.75, 1800, 3400, (t) => (t < 0.16 || t > 0.24 ? 0.16 : 0))],
  bell: [1.1, (s) => { for (const at of [0, 0.13, 0.26, 0.52, 0.65, 0.78]) s.tone(at, 0.3, 1865, fade(0.34, 0.05)).tone(at, 0.22, 2794, fade(0.16, 0.04), sine).air(at, 0.02, 3000, 9000, 0.2); }],
  buy: [0.45, (s) => s.air(0, 0.03, 1500, 7000, 0.5).tone(0.02, 0.3, 988, fade(0.36, 0.05)).tone(0.1, 0.3, 1319, fade(0.36, 0.07))],
  beep: [0.34, (s) => s.tone(0, 0.21, 784, (t) => 0.32 * Math.min(1, (0.21 - t) * 16), (p) => Math.sin(p) + 0.18 * Math.sin(p * 3))],
  tumble: [0.5, (s) => s.tone(0, 0.4, (t) => 90 + 190 * Math.exp(-t * 14), fade(0.7, 0.05)).tone(0.12, 0.3, (t) => 70 + 150 * Math.exp(-t * 16), fade(0.6, 0.05)).air(0, 0.2, 200, 1500, fade(0.6, 0.03)), 2],
  // The truck itself
  shift: [0.3, (s) => s.air(0, 0.2, 1200, 6500, fade(0.4, 0.03)).tone(0.02, 0.1, 150, fade(0.5, 0.018)), 2],
  blow: [0.7, (s) => s.air(0, 0.6, (t) => 1500 - t * 900, (t) => 6000 - t * 5000, (t) => 0.5 * Math.exp(-t * 6) * (0.65 + 0.35 * Math.sin(t * 6.283 * 24)))],
  hiss: [1, (s) => s.air(0, 0.07, 1500, 9000, 0.9).air(0.05, 0.9, 1800, 8000, (t) => 0.6 * Math.exp(-t * 4.2))],
  squeal: [0.7, (s, n) => s.tone(0, 0.62, (t) => 828 + n * 90 + 28 * Math.sin(t * 60) - t * 240, (t) => 0.22 * Math.min(1, t * 12, (0.62 - t) * 9), sine).air(0, 0.6, 700, 3000, 0.2), 3],
  skid: [0.5, (s, n) => s.tone(0, 0.46, (t) => 610 + n * 90 + 25 * Math.sin(t * 160), (t) => 0.22 * Math.min(1, t * 14, (0.46 - t) * 8), reed).air(0, 0.46, 500, 2600, (t) => 0.55 * Math.min(1, t * 14, (0.46 - t) * 8)), 3],
  creak: [0.6, (s, n) => { let p = 0; for (let i = 0; i < 15 + n * 4; i++) { p += 0.012 + 0.022 * Math.abs(Math.sin(i * 0.31 + n)); if (p < 0.55) s.tone(p, 0.03, 340 + n * 80 + 130 * Math.sin(i * 0.33), fade(0.5, 0.005), reed); } }, 4],
  // Horns, one for every face
  snout: [0.95, (s) => chord(s, 0, 0.9, [50, 54, 57, 62], 0.24, brass, 0.04)],
  brick: [0.95, (s) => { chord(s, 0, 0.2, [57, 64], 0.36, brass, 0.03); chord(s, 0.24, 0.68, [62, 69], 0.36, brass, 0.03); }],
  bubble: [1.05, (s) => { const w = (t: number) => (t < 0.4 ? 210 + 330 * Math.sin((t / 0.4) * 1.57) : t < 0.5 ? 540 : 540 * Math.exp(-(t - 0.5) * 2.6)); s.tone(0, 1, w, (t) => 0.5 * Math.min(1, t * 10, (1 - t) * 5) * (0.75 + 0.25 * Math.sin(t * 6.283 * 38)), reed).tone(0, 1, (t) => w(t) * 2.01, 0.12, reed); }],
  tusk: [1.25, (s) => chord(s, 0, 1.2, [34, 41, 46], 0.42, brass, 0.03)],
  loaf: [1.05, (s) => { for (const [at, p] of [[0, 76], [0.26, 72]] as const) s.tone(at, 0.42, note(p), fade(0.55, 0.16), sine).tone(at, 0.42, note(p + 12), fade(0.12, 0.05), sine).air(at, 0.08, 900, 3500, 0.25); s.tone(0.6, 0.4, 2637, (t) => (Math.sin(t * 190) > 0 ? 0.24 : 0.05) * Math.exp(-t * 5), sine); }],
  ship: [2, (s) => { chord(s, 0, 1.9, [29, 36, 41], 0.5, brass, 0.02); s.air(0, 1.9, 60, 700, 0.35).bite(1.3); }],
  honk: [0.42, (s, n) => s.tone(0, 0.36, (t) => (395 + n * 30) * (1 + 0.22 * Math.sin(Math.min(1, t / 0.3) * 3.14)), (t) => 0.55 * Math.min(1, t * 30, (0.36 - t) * 9), (p) => reed(p) * (0.7 + 0.3 * Math.sin(p * 0.5))).air(0, 0.34, 900, 3600, 0.3).bite(1.4), 4],
  flap: [0.75, (s) => { for (let i = 0; i < 7; i++) s.air(i * 0.095, 0.085, 200, 1900, (t) => 0.75 * Math.sin((t / 0.085) * 3.14)); }, 2],
  // Somebody on the trailer
  snore: [2.5, (s) => s.tone(0, 1.1, (t) => 78 + 26 * t, (t) => 0.5 * Math.sin((t / 1.1) * 3.14) * (0.5 + 0.5 * Math.sin(t * 6.283 * 23)), reed).air(0, 1.1, 150, 1300, (t) => 0.8 * Math.sin((t / 1.1) * 3.14) * (0.45 + 0.55 * Math.max(0, Math.sin(t * 6.283 * 23)))).tone(1.35, 1.05, (t) => 760 - 330 * t + 22 * Math.sin(t * 38), (t) => 0.14 * Math.sin((t / 1.05) * 3.14), sine).air(1.35, 1.05, 600, 2400, (t) => 0.2 * Math.sin((t / 1.05) * 3.14)), 3],
  mumble: [1, (s) => s.tone(0, 0.8, (t) => 150 + 40 * Math.sin(t * 13), (t) => 0.4 * Math.max(0, Math.sin(t * 20)) * Math.min(1, (0.8 - t) * 4), reed)],
  bleat: [0.6, (s) => s.tone(0, 0.55, (t) => 430 + 130 * Math.sin(Math.min(1, t * 5) * 1.57) + 48 * Math.sin(t * 6.283 * 17), (t) => 0.55 * Math.min(1, t * 20, (0.55 - t) * 6), reed).bite(1.2)],
  bleat2: [0.6, (s) => s.tone(0, 0.55, (t) => 760 - 420 * t + 60 * Math.sin(t * 6.283 * 21), (t) => 0.5 * Math.min(1, t * 20, (0.55 - t) * 6), reed).bite(1.2)],
  wake: [1.3, (s) => s.tone(0, 0.2, (t) => 260 + 900 * t, 0.4, reed).tone(0.24, 0.85, (t) => 980 - 420 * t + 80 * Math.sin(t * 6.283 * 14), (t) => 0.62 * Math.min(1, t * 25, (0.85 - t) * 5), reed).tone(0.24, 0.8, (t) => 490 - 210 * t, 0.25, reed).bite(1.3)],
  key: [0.8, (s) => s.tone(0, 0.75, note(67), fade(0.5, 0.11), (p) => Math.sin(p) + 0.5 * Math.sin(p * 2) + 0.28 * Math.sin(p * 3) + 0.16 * Math.sin(p * 4)).tone(0, 0.7, note(67) * 1.006, fade(0.22, 0.1), reed).air(0, 0.012, 700, 4000, 0.4)],
  keylow: [0.6, (s) => s.tone(0, 0.5, note(43), fade(0.6, 0.08), reed).tone(0, 0.4, note(59), fade(0.24, 0.05), reed).tone(0, 0.4, note(62), fade(0.24, 0.05), reed)],
  wobble: [0.6, (s, n) => s.tone(0, 0.55, (t) => (150 + n * 35) * (1 + 0.4 * Math.sin(t * 6.283 * 7.5) * Math.exp(-t * 3)), fade(0.6, 0.13)).air(0, 0.1, 150, 900, fade(0.4, 0.02)), 3],
  slosh: [0.9, (s) => s.air(0, 0.8, (t) => 160 + 260 * Math.sin((t / 0.8) * 3.14), (t) => 500 + 1300 * Math.sin((t / 0.8) * 3.14), (t) => 0.8 * Math.sin((t / 0.8) * 3.14)).tone(0.2, 0.12, (t) => 240 + t * 2500, fade(0.2, 0.03), sine).tone(0.46, 0.12, (t) => 190 + t * 2300, fade(0.2, 0.03), sine), 3],
  cluck: [0.6, (s) => { for (const [at, p] of [[0, 520], [0.11, 480], [0.21, 505]] as const) s.tone(at, 0.07, (t) => p + t * 2200, 0.34, reed); s.tone(0.32, 0.24, (t) => 640 + 900 * Math.sin((t / 0.24) * 3.14), (t) => 0.42 * Math.min(1, (0.24 - t) * 14), reed); }, 2],
  thud: [0.2, (s) => s.tone(0, 0.18, (t) => 62 + 60 * Math.exp(-t * 40), fade(0.9, 0.03)).air(0, 0.06, 100, 800, 0.4)],
  squeak: [0.5, (s) => { for (let i = 0; i < 3; i++) s.tone(i * 0.13, 0.09, (t) => 1900 + 900 * Math.sin((t / 0.09) * 3.14), 0.3, sine); }, 2],
  disco: [1, (s) => { [0, 7, 12, 16].forEach((p, i) => s.tone(i * 0.13, 0.4, note(79 + p), fade(0.22, 0.06), sine).tone(i * 0.13, 0.2, note(91 + p), fade(0.06, 0.03), sine)); s.air(0.52, 0.08, 4000, 11000, fade(0.3, 0.02)); }],
  // At the dock: rubber and then iron, a door that rolls down, and a trailer that is pulled in
  dock: [0.7, (s) => s.tone(0, 0.3, (t) => 58 + 90 * Math.exp(-t * 26), fade(1.1, 0.05)).air(0, 0.14, 120, 1400, fade(0.9, 0.025)).tone(0.03, 0.35, (t) => 168 - 60 * t, fade(0.4, 0.05), reed).tone(0.16, 0.3, 287, fade(0.3, 0.04), fifth).air(0.2, 0.45, 2200, 9000, fade(0.32, 0.09))],
  door: [0.6, (s) => { for (let i = 0; i < 7; i++) s.air(i * 0.026, 0.024, 400, 3200, 0.4); s.tone(0.19, 0.35, (t) => 52 + 60 * Math.exp(-t * 30), fade(1, 0.05)).air(0.19, 0.2, 200, 3600, fade(0.9, 0.03)).tone(0.2, 0.3, 233, fade(0.25, 0.05), fifth); }],
  roll: [0.7, (s) => { s.air(0, 0.6, 90, (t) => 500 + t * 1500, (t) => 0.7 * Math.min(1, t * 6, (0.6 - t) * 9)); for (let i = 0; i < 6; i++) s.tone(0.5 * (1 - (1 - i / 6) ** 1.6), 0.05, 140 + i * 16, fade(0.4, 0.012), reed); }],
  // Whatever stands in the way
  wood: [0.4, (s, n) => { s.air(0, 0.2, 260, 2600, fade(1, 0.02)).tone(0, 0.2, 210 + n * 40, fade(0.7, 0.025), reed); for (let i = 0; i < 4; i++) s.tone(0.05 + i * 0.05, 0.06, 300 + Math.random() * 500, fade(0.4, 0.01), reed); }, 3],
  hay: [0.4, (s) => s.air(0, 0.35, 300, 3500, fade(0.8, 0.05)).tone(0, 0.2, (t) => 60 + 60 * Math.exp(-t * 20), fade(0.6, 0.04)), 2],
  metal: [0.8, (s, n) => { for (const [k, v] of [[1, 0.35], [1.51, 0.3], [2.34, 0.24], [3.77, 0.14]] as const) s.tone(0, 0.7, (330 + n * 70) * k, fade(v, 0.09), sine); s.air(0, 0.05, 600, 6000, fade(0.9, 0.01)).tone(0.2, 0.3, 520 + n * 90, fade(0.18, 0.05), sine); }, 3],
  rubber: [0.45, (s, n) => s.tone(0, 0.36, (t) => (190 + n * 50) * (1 + 0.8 * Math.exp(-t * 14)) + 30 * Math.sin(t * 90), fade(0.7, 0.06)).tone(0.17, 0.2, (t) => 330 + 900 * t, fade(0.24, 0.05)), 3],
  cow: [1.15, (s, n) => s.tone(0, 1.05, (t) => (142 + n * 22) * (1 + 0.16 * Math.sin(Math.min(1, t * 2.4) * 1.57) - 0.14 * Math.max(0, t - 0.7)), (t) => 0.62 * Math.min(1, t * 9, (1.05 - t) * 4), (p) => reed(p) * 0.8 + Math.sin(p * 6) * 0.16).bite(1.1), 2],
  tree: [0.5, (s) => s.air(0, 0.45, 900, 5200, (t) => 0.7 * Math.sin((t / 0.45) * 3.14) * (0.6 + 0.4 * Math.sin(t * 70))), 2],
  sheep: [0.75, (s) => s.tone(0, 0.65, (t) => 330 + 34 * Math.sin(t * 6.283 * 9), (t) => 0.5 * Math.min(1, t * 14, (0.65 - t) * 6), reed), 2],
  thunder: [4.2, (s) => { s.air(0, 0.25, 300, 5200, fade(1.3, 0.04)).air(0.02, 4, 26, (t) => 60 + 420 * Math.exp(-t * 1.4), (t) => 2.6 * Math.exp(-t * 0.95) * (0.62 + 0.38 * Math.sin(t * 9 + Math.sin(t * 23)))).tone(0, 3.2, (t) => 44 - t * 4, (t) => 0.5 * Math.exp(-t * 1.3) * (0.6 + 0.4 * Math.sin(t * 13)), sine).bite(1.2); }, 2],
  ding: [0.9, (s) => s.tone(0, 0.8, 1760, fade(0.4, 0.13), sine).tone(0, 0.5, 4400, fade(0.1, 0.05), sine)],
  flash: [0.4, (s) => s.air(0, 0.03, 2500, 9000, 0.9).tone(0.03, 0.3, (t) => 3200 + 5200 * t, fade(0.12, 0.08), sine)],
  hop: [0.8, (s) => { [72, 76, 79, 84].forEach((p, i) => s.tone(i * 0.075, 0.24, note(p), fade(0.34, 0.05))); s.tone(0.34, 0.22, (t) => 480 + 1100 * t, (t) => 0.3 * Math.min(1, (0.22 - t) * 12), reed); }],
} satisfies Record<string, [number, Make, number?]>;
export type SoundName = keyof typeof ALL;
const made = new Map<string, AudioBuffer[]>();
/** Computes everything once, a few at a time, so that the page does not stand still. */
export function initTones(): void {
  const list = Object.entries(ALL) as [SoundName, [number, Make, number?]][], next = () => { const end = performance.now() + 7; while (list.length && performance.now() < end) { const [k, [long, make, n]] = list.shift()!; made.set(k, sounds(long, (s, i) => { make(s, i); s.even(0.17); }, n ?? 1)); } if (list.length) setTimeout(next, 12); };
  next();
}
/** Plays something. `level` is 1 for what you do yourself, `pan` is -1 for left, and `speed` changes its pitch. */
export function say(k: SoundName, level = 1, pan = 0, speed = 1): void {
  const all = made.get(k);
  if (!all) return;
  // The stereo output here used to go through the quieter music channel.
  playSound(all, level * 0.55, k === "whistle" ? speed * 0.76 : speed, 0, pan);
}
export const thunder = (near: number): void => say("thunder", 0.35 + near * 0.6, Math.random() - 0.5, 0.8 + Math.random() * 0.35);
/** Something beside the road that a truck hit. `near` is 0 to 1. */
export function hearProp(kind: string, near: number): void { if (kind in ALL) say(kind as SoundName, near * (kind === "tree" ? 0.4 : 0.8), 0, 0.88 + Math.random() * 0.24); }

/** Which horn everybody has, and where they are. Set by whoever draws them. */
export const horns = new Map<string, { body: string; ship: boolean; color: number }>();
/** Where the ear is, and what is to the right of it. */
export const ear = { x: 0, y: 0, rx: 1, ry: 0 };
const side = (x: number, y: number): number => { const dx = x - ear.x, dy = y - ear.y, far = Math.hypot(dx, dy); return far < 3 ? 0 : Math.max(-0.7, Math.min(0.7, ((dx * ear.rx + dy * ear.ry) / far) * Math.min(1, far / 14))); };
/** Coins right after each other sound higher and higher. */
let row = 0, rowAt = 0;
const SOUND: Partial<Record<Fx["k"], [SoundName, number]>> = { hitch: ["hitch", 0.9], coin: ["coin", 0.55], cash: ["cash", 0.85], block: ["cash", 0.8], burst: ["burst", 1], fright: ["wobble", 1], rope: ["hitch", 0.9], out: ["honk", 0.8], shake: ["boink", 0.85], drop: ["drop", 0.8], unhook: ["drop", 0.9], boink: ["boink", 0.8], shave: ["shave", 0.65], steal: ["steal", 0.85], wake: ["wake", 0.95], tumble: ["tumble", 0.6], bang: ["bang", 1], splash: ["splash", 0.95], back: ["back", 0.6], buy: ["buy", 0.7], geese: ["flap", 0.9], shoo: ["flap", 0.6], goose: ["honk", 1], guest: ["hop", 0.8], tip: ["cash", 0.8], record: ["perfect", 0.8], flash: ["flash", 0.7] };
const ONLY_ME = new Set<Fx["k"]>(["shave", "back", "buy", "tip", "record", "coin", "cash"]);
/** What everybody hears, wherever they are, and what only belongs to whoever it is about. */
export function hear(f: Fx, me: string, far: number, chords: boolean): void {
  const near = Math.max(0, 1 - far / 90), mine = f.id === me || ("by" in f && f.by === me), pan = mine || !("x" in f) ? 0 : side(f.x, f.y), part = mine ? 1 : near * near * 0.6;
  if (f.k === "gold") return say("gold", 0.85);
  if (f.k === "order") return say("bell", 0.6);
  if (f.k === "shine") return f.id === me ? say("coin", 0.5, 0, 1.12) : undefined;
  if (f.k === "coin") { if (f.id !== me) return; const now = performance.now(); row = now - rowAt < 700 ? row + 1 : 0; rowAt = now; return say("coin", 0.5, 0, 0.94 + Math.min(8, row) * 0.06); }
  if (f.k === "stage") return say("whistle", 0.8);
  if (f.k === "paid") return near > 0 || f.id === me ? say(f.grade >= 90 ? "perfect" : "cash", f.id === me ? 0.95 : near * 0.35, pan) : undefined;
  if ((ONLY_ME.has(f.k) && f.id !== me) || part <= 0) return;
  if (f.k === "honk") {
    if (f.n === 1) return say("honk", 0.85 * part, pan, 0.9 + Math.random() * 0.25);
    const h = horns.get(f.id); return say(h?.ship ? "ship" : (h?.body ?? "snout") in ALL ? ((h?.ship ? "ship" : h?.body ?? "snout") as SoundName) : "snout", (h?.ship ? 1 : 0.8) * part, pan, 2 ** ((((h?.color ?? 0) * 5) % 7 - 3) / 12));
  }
  if (f.k === "bump" || f.k === "crash") { const hard = Math.min(1, 0.3 + f.n * 0.06); say(f.n > 9 ? "crash" : "bump", hard * part, pan, 0.9 + Math.random() * 0.2); if (chords) say("piano", near * 0.8, pan); return; }
  const t = SOUND[f.k]; if (t) say(t[0], t[1] * part, pan, 0.96 + Math.random() * 0.08);
  if (f.k === "geese") for (let i = 0; i < 3; i++) setTimeout(() => { if (foot.on) say("honk", 0.5 * part, pan, 0.85 + Math.random() * 0.45); }, 60 + i * 170);
}
/** What you hear after a load came in: which part of it, how far away, and whether it is yours. */
const DOCK: Record<string, [SoundName, number]> = { dock: ["dock", 0.9], door: ["door", 0.55], roll: ["roll", 0.4], boing: ["wobble", 0.7], hop: ["thud", 0.6], piano: ["piano", 0.75], rocket: ["shave", 0.6], puff: ["blow", 0.4] };
export function hearDock(what: string, x: number, y: number, mine: boolean): void { const s = DOCK[what], near = Math.max(0, 1 - Math.hypot(x - ear.x, y - ear.y) / 80); if (s) say(s[0], s[1] * (mine ? 1 : near * near * 0.6), mine ? 0 : side(x, y), 0.95 + Math.random() * 0.1); }
/** What your foot does. Everything that goes on, like motors and the radio, is in motor.ts. */
export class Engine { update(_v: number, gas: number, _burn: boolean, on: boolean, _dt: number): void { foot.gas = gas; foot.on = on; } }
