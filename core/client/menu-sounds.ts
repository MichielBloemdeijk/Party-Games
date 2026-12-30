import { openAudio, speaker, unlockAudio, volume } from "./audio.ts";
import { heard, musicOn, onLevels, switchMusic } from "./levels.ts";

// Everything you hear in the title, the menu and the lobby: soft wood, air, paint, and a tune that everybody dances to.

const out = () => volume.value > 0 ? speaker() : null;
/** A tap can unlock the same mixer that the game prepared while loading. */
export function wake(): void {
  try { openAudio(); unlockAudio(); } catch { /* no sound on this device */ }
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
let lastLanding = -1;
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
  land(hard = 1): void {
    // When the whole group arrives in one frame it should sound like one landing.
    const s = out(); if (!s || s.c.currentTime - lastLanding < 0.045 || hard <= 0) return;
    lastLanding = s.c.currentTime;
    tone({ from: 160, to: 50, time: 0.24, gain: 0.5 * hard });
    air(700, 200, 0.12, 0.22 * hard);
    tone({ type: "triangle", from: 587, to: 880, time: 0.16, gain: 0.12, at: 0.06 });
  },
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
/** Semitones above C3. A little wooden mallet calls, then another one answers. */
const hz = (n: number) => 130.81 * 2 ** (n / 12);
const CHORDS = [
  [0, 4, 7, 9], [-3, 0, 4, 7], [-7, 0, 5, 9], [-5, 2, 5, 11],
  [0, 4, 7, 12], [-3, 4, 7, 12], [-7, 0, 5, 9], [-5, 2, 5, 11],
];
const MELODY = [
  [19, -1, -1, 24, 28, -1, 26, -1], [24, -1, -1, 19, 21, -1, -1, -1],
  [-1, 17, 21, -1, 24, -1, -1, 21], [19, -1, 14, -1, -1, -1, -1, -1],
  [19, -1, -1, 24, 28, -1, 31, -1], [28, 26, 24, -1, -1, 21, -1, -1],
  [17, -1, -1, 21, 19, -1, 17, -1], [14, -1, 19, -1, -1, -1, 23, -1],
];
/** The music of the menus. Everything that dances follows `beat`. */
export const tune = {
  get on(): boolean { return musicOn(); },
  set on(on: boolean) { switchMusic(on); },
  loud: 0, want: 0, start: 0, next: 0, timer: 0,
  bpm: 112, mix: null as GainNode | null,
  beat(): number | null {
    const now = this.mix?.context.currentTime ?? 0;
    return this.start && now > this.start ? ((now - this.start) * this.bpm) / 60 : null;
  },
  play(loud = 1): void {
    this.want = loud;
    if (this.on && !this.timer) this.timer = window.setInterval(() => this.step(), 90);
  },
  /** Fade the notes already scheduled. A new play starts on a fresh downbeat. */
  fade(seconds: number): void {
    if (this.mix) this.mix.gain.setTargetAtTime(0, this.mix.context.currentTime, seconds);
    this.mix = null; this.start = this.loud = 0;
  },
  stop(): void {
    clearInterval(this.timer);
    this.timer = this.want = 0;
    this.fade(0.055);
  },
  /** How loud the music is for you, from 0 to 1: nothing while the switch is off. The switch and the slider both show this. */
  shown(): number { return heard("music"); },
  /** The switch, for all music. It is on again at the level from before. */
  toggle(): boolean {
    return (this.on = !this.shown());
  },
  /** The switch can also change with the slider, in another tab, or in a round in a frame. */
  follow(): void {
    if (this.on) { if (this.want) this.play(this.want); }
    else if (this.timer) { clearInterval(this.timer); this.timer = 0; this.fade(0.012); }
  },
  step(): void {
    const s = volume.value > 0 ? speaker(0, "music") : null;
    if (!s || document.hidden || !this.on || !this.want) { this.fade(0.012); return; }
    const { c } = s, half = 30 / this.bpm;
    if (!this.mix) {
      this.start = c.currentTime + 0.08; this.next = 0;
      this.mix = c.createGain(); this.mix.gain.value = 0; this.mix.connect(s.to);
    }
    if (this.loud !== this.want) {
      this.loud = this.want;
      this.mix.gain.setTargetAtTime(this.loud * 0.58, c.currentTime, 0.09);
    }
    // Behind after a pause: go on from here.
    if (this.start + this.next * half < c.currentTime) this.next = Math.ceil((c.currentTime - this.start) / half);
    while (this.start + this.next * half < c.currentTime + 0.3) {
      this.eighth(this.next, this.start + this.next * half, { c, to: this.mix });
      this.next++;
    }
  },
  eighth(i: number, t: number, s: { c: AudioContext; to: AudioNode }): void {
    const bar = Math.floor(i / 8) % 8, k = i % 8, ch = CHORDS[bar], turn = Math.floor(i / 64) % 3;
    // Swap the two voices on the repeat, then let the rhythm section play alone.
    const at = t + (k % 2 ? 0.028 : 0), sparse = turn === 2 && bar < 6;
    if (k === 0 || (!sparse && k === 4)) tone({ from: 155, to: 51, time: 0.26, gain: 0.53 }, s, t);
    if (!sparse && k % 4 === 2) air(1700, 950, 0.12, 0.29, 0, 0.85, "bandpass", 0.003, s, t);
    if (k === 3 || (!sparse && k === 7)) air(5800, 4500, 0.085, 0.065, 0, 0.7, "highpass", 0.004, s, at);
    if (k === 0 || k === 5 || (!sparse && k === 3 && bar % 2)) {
      const f = hz(ch[0] + (k === 0 ? 0 : k === 5 ? 7 : 12));
      tone({ type: "triangle", from: f, time: k === 0 ? 0.58 : 0.32, gain: 0.42 }, s, at);
      tone({ from: f * 2, time: 0.19, gain: 0.1 }, s, at);
    }
    if (k === 1 || (k === 6 && !sparse)) for (const n of ch.slice(1)) {
      tone({ type: "triangle", from: hz(n + 12), time: sparse ? 0.68 : 0.38, gain: 0.085 }, s, at);
    }
    const n = MELODY[bar][k];
    if (n >= 0 && !sparse) {
      const reply = (bar + turn) % 2, f = hz(n - reply * 12);
      const ring = MELODY[bar][k + 1] === -1 ? 0.84 : 0.46;
      tone({ from: f, time: ring, gain: reply ? 0.26 : 0.22 }, s, at);
      tone({ from: f * 3.01, time: 0.11, gain: 0.05 }, s, at);
    }
  },
};
document.addEventListener("visibilitychange", () => { if (document.hidden) tune.fade(0.012); });
onLevels(() => tune.follow());
