import { speaker, volume } from "./audio.ts";
import { save, saved } from "./player.ts";

// Everything you hear in the title, the menu and the lobby: soft wood, air, paint, and a tune that everybody dances to.

let own: AudioContext | null = null, bus: GainNode | null = null;
/** The sound of the game when it has that open, otherwise one of our own. Null as long as nobody has touched the page. */
function out(): { c: AudioContext; to: AudioNode } | null {
  if (volume.value <= 0) return null;
  const s = speaker(); if (s) return s;
  if (!own || own.state !== "running") return null;
  return { c: own, to: bus! };
}
/** Call it when somebody touches or presses something: only then a browser lets you make a sound. */
export function wake(): void {
  try {
    if (!own) { own = new AudioContext(); bus = own.createGain(); bus.gain.value = 0.7; const soft = own.createDynamicsCompressor(); bus.connect(soft).connect(own.destination); }
    if (own.state !== "running") void own.resume();
  } catch { /* no sound on this device */ }
}
interface Tone { type?: OscillatorType; from: number; to?: number; time: number; gain: number; at?: number; attack?: number; dull?: number }
function tone(o: Tone, s = out(), t0 = 0): void {
  if (!s) return;
  const { c, to } = s, t = t0 || c.currentTime + (o.at ?? 0), v = c.createOscillator(), g = c.createGain();
  v.type = o.type ?? "sine"; v.frequency.setValueAtTime(o.from, t); if (o.to) v.frequency.exponentialRampToValueAtTime(o.to, t + o.time * 0.85);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.006)); g.gain.exponentialRampToValueAtTime(0.0005, t + o.time);
  if (o.dull) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.dull; v.connect(f).connect(g); } else v.connect(g);
  g.connect(to); v.start(t); v.stop(t + o.time + 0.02);
}
const hiss = new WeakMap<AudioContext, AudioBuffer>();
function air(from: number, to: number, time: number, gain: number, at = 0, q = 0.9, type: BiquadFilterType = "bandpass", attack = 0.01, s = out(), t0 = 0): void {
  if (!s) return;
  const { c, to: end } = s, t = t0 || c.currentTime + at, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  let n = hiss.get(c); if (!n) { hiss.set(c, (n = c.createBuffer(1, c.sampleRate, c.sampleRate))); const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  b.buffer = n; b.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + time);
  b.connect(f).connect(g).connect(end); b.start(t, Math.random() * 0.5); b.stop(t + time + 0.02);
}
const NOTES = [392, 440, 523, 587, 659, 784];
export const menuSounds = {
  /** The choice under your finger changes. */
  hover(i = 0): void { const f = NOTES[((i % 6) + 6) % 6]; tone({ type: "triangle", from: f, time: 0.09, gain: 0.16 }); tone({ from: f * 2, time: 0.05, gain: 0.07 }); },
  press(): void { tone({ type: "triangle", from: 330, to: 660, time: 0.12, gain: 0.3 }); tone({ from: 990, time: 0.2, gain: 0.12, at: 0.05 }); air(1500, 3000, 0.06, 0.16); },
  back(): void { tone({ type: "triangle", from: 520, to: 260, time: 0.14, gain: 0.26 }); air(1600, 500, 0.1, 0.12); },
  /** The planet rolls. */
  roll(): void { air(180, 1100, 0.62, 0.34, 0, 0.8, "bandpass", 0.2); tone({ from: 70, to: 130, time: 0.5, gain: 0.3, attack: 0.12 }); },
  /** A letter of the name lands. `k` counts them. */
  thump(k: number, last = false): void { tone({ from: last ? 150 : 190 - k * 4, to: 42, time: last ? 0.6 : 0.3, gain: last ? 0.95 : 0.6 }); air(900, 220, last ? 0.4 : 0.14, last ? 0.5 : 0.28, 0, 0.7); if (last) for (const f of [262, 392, 523]) tone({ type: "triangle", from: f, time: 1.1, gain: 0.13, at: 0.05 }); },
  /** Somebody lands on the floor of the lobby. */
  land(hard = 1): void { tone({ from: 160, to: 50, time: 0.24, gain: 0.5 * hard }); air(700, 200, 0.12, 0.22 * hard); tone({ type: "triangle", from: 587, to: 880, time: 0.16, gain: 0.12, at: 0.06 }); },
  start(): void { ([[0, 392], [0.09, 523], [0.18, 659], [0.27, 784], [0.42, 1047]] as const).forEach(([at, f]) => { tone({ type: "sawtooth", from: f, time: at > 0.4 ? 0.9 : 0.13, gain: 0.15, at, dull: 3200 }); tone({ type: "triangle", from: f, time: at > 0.4 ? 1.1 : 0.16, gain: 0.26, at }); tone({ type: "triangle", from: f * 0.75, time: at > 0.4 ? 1 : 0.13, gain: 0.13, at }); }); tone({ from: 170, to: 44, time: 0.5, gain: 0.8, at: 0.42 }); air(700, 6500, 0.7, 0.24, 0.4); },
  paint(): void { air(500, 1800, 0.16, 0.4, 0, 1.6); tone({ from: 240, to: 520, time: 0.12, gain: 0.3 }); tone({ from: 420, to: 180, time: 0.16, gain: 0.22, at: 0.1 }); },
  wear(k = 0): void { const f = NOTES[((k % 6) + 6) % 6]; tone({ type: "triangle", from: f, to: f * 1.5, time: 0.13, gain: 0.24 }); air(2400, 900, 0.12, 0.22); },
  ready(): void { for (const [at, f] of [[0, 523], [0.08, 659], [0.16, 988]] as const) tone({ type: "triangle", from: f, time: 0.24, gain: 0.24, at }); },
  unready(): void { tone({ type: "triangle", from: 520, to: 330, time: 0.2, gain: 0.2 }); },
  boing(): void { tone({ from: 190, to: 520, time: 0.2, gain: 0.34 }); tone({ type: "triangle", from: 380, to: 1040, time: 0.16, gain: 0.1 }); },
  bump(): void { tone({ from: 260, to: 90, time: 0.16, gain: 0.5 }); air(1400, 400, 0.07, 0.3); },
  launch(): void { air(140, 2600, 1.1, 0.7, 0, 0.6, "bandpass", 0.25); tone({ type: "sawtooth", from: 55, to: 220, time: 1.0, gain: 0.22, attack: 0.15, dull: 700 }); },
};

// ---------------------------------------------------------------- the tune
/** Eight bars of four beats, over and over. Numbers are steps above A2, in halves. */
const CHORDS = [[-2, 5, 9, 14], [-7, 3, 7, 12], [-4, 5, 8, 12], [-5, 4, 7, 14]], BASS = [0, -1, 0, 12, -1, 0, 7, 0], LEAD = [[21, -1, 24, -1, 26, 24, -1, 21, -1, 19, -1, 21, -1, -1, -1, -1], [22, -1, 24, -1, 27, 24, -1, 22, 19, -1, -1, 17, -1, -1, 19, -1]];
const hz = (n: number) => 110 * 2 ** (n / 12);
/** The music of the menus. Everything that dances follows `beat`. */
export const tune = {
  on: saved("tune") !== "off", loud: 0, want: 0, start: 0, next: 0, timer: 0,
  bpm: 112,
  /** Beats since the start, or null while it is quiet. */
  beat(): number | null { const s = out(); return s && this.timer && this.start && s.c.currentTime > this.start ? ((s.c.currentTime - this.start) * this.bpm) / 60 : null; },
  play(loud = 1): void { this.want = loud; if (!this.timer) this.timer = window.setInterval(() => this.step(), 90); },
  stop(): void { this.want = 0; },
  toggle(): boolean { this.on = !this.on; save("tune", this.on ? "on" : "off"); return this.on; },
  step(): void {
    const s = out(); if (!s || document.hidden) { this.start = 0; return; }
    const { c } = s, half = 30 / this.bpm;
    if (!this.start || c !== this.ctx) { this.ctx = c; this.start = c.currentTime + 0.08; this.next = 0; this.mix = c.createGain(); this.mix.gain.value = 0; this.mix.connect(c.destination); }
    const want = this.on ? this.want * 0.32 * (speaker() ? speaker.volume * 2 : 1) : 0; this.mix!.gain.setTargetAtTime(want, c.currentTime, want > this.loud ? 0.5 : 0.18); this.loud = want;
    if (!want) { this.next = Math.max(this.next, Math.ceil((c.currentTime - this.start) / half)); if (!this.want) { clearInterval(this.timer); this.timer = 0; this.start = 0; } return; }
    // Behind after a pause: go on from here.
    if (this.start + this.next * half < c.currentTime) this.next = Math.ceil((c.currentTime - this.start) / half);
    while (this.start + this.next * half < c.currentTime + 0.3) { this.eighth(this.next, this.start + this.next * half, { c, to: this.mix! }); this.next++; }
  },
  ctx: null as AudioContext | null, mix: null as GainNode | null,
  eighth(i: number, t: number, s: { c: AudioContext; to: AudioNode }): void {
    const bar = Math.floor(i / 8), k = i % 8, ch = CHORDS[bar % 4], round = Math.floor(bar / 8) % 3, sw = k % 2 ? 0.028 : 0, b = BASS[k];
    if (k % 4 === 0 || k === 5) tone({ from: 130, to: 42, time: 0.2, gain: k === 5 ? 0.4 : 0.8 }, s, t + (k === 5 ? sw : 0));
    if (k % 4 === 2) { air(1900, 1200, 0.1, 0.42, 0, 0.8, "bandpass", 0.003, s, t); air(3800, 3000, 0.05, 0.2, 0, 1, "bandpass", 0.002, s, t + 0.012); }
    air(8200, 7600, k % 2 ? 0.07 : 0.03, k % 2 ? 0.14 : 0.08, 0, 0.7, "highpass", 0.002, s, t + sw);
    if (b >= 0) { const f = hz(ch[0] + b - 12); tone({ type: "sawtooth", from: f, time: 0.2, gain: 0.34, dull: 480 }, s, t + sw); tone({ from: f, time: 0.22, gain: 0.42 }, s, t + sw); }
    if ([1, 4, 7].includes(k)) for (const n of ch.slice(1)) tone({ type: "triangle", from: hz(n + 12), time: 0.17, gain: 0.115 }, s, t + sw);
    if (round) { const n = LEAD[(bar >> 1) % 2][(bar % 2) * 8 + k]; if (n >= 0) { const f = hz(n + (round === 2 ? 12 : 0) - (bar % 4 === 1 ? 2 : 0)); tone({ from: f, time: 0.3, gain: 0.26 }, s, t + sw); tone({ from: f * 4, time: 0.06, gain: 0.08 }, s, t + sw); } }
  },
};
