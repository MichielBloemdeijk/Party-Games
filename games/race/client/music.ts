import { speaker } from "../../../core/client/audio.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import type { RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { lapsOf } from "./hud/times.ts";
import { DAY, DAY_BANDS } from "./music/day.ts";
import { MAKE, MAKE_BANDS } from "./music/make.ts";
import { SHRUNK, SHRUNK_BANDS, SPECIALS } from "./music/shrunk.ts";
import { WILD, WILD_BANDS } from "./music/wild.ts";
import { arrange, type Band, type Drum, type Note, type Piece, type Sound, type Tune } from "./music/writer.ts";

// All music, written out as notes. A cup has a tune, and each of its tracks a band that plays it. A few tracks have a tune of their own. All of that is in music/.
// Every moment has its own way: calm when you look around, with drums when you race, faster in the last lap, and a real ending for the podium.

export type Mood = "calm" | "lights" | "race" | "last" | "sprint" | "after" | "end";
const BPM: Record<Mood, number> = { calm: 100, lights: 100, race: 132, last: 150, sprint: 168, after: 100, end: 116 };

/** What every track plays: the tune of its cup, or one of its own. */
const all = (tune: Tune, bands: Record<string, Band>): Record<string, [Tune, Band]> => Object.fromEntries(Object.entries(bands).map(([track, band]) => [track, [tune, band]]));
export const SONGS: Record<string, [Tune, Band]> = { ...all(DAY, DAY_BANDS), ...all(WILD, WILD_BANDS), ...all(SHRUNK, SHRUNK_BANDS), ...SPECIALS, ...all(MAKE, MAKE_BANDS) };

/** Writes out one piece. A track without music of its own, such as one from the console, borrows that of the city by night. */
export function write(track: string, mood: Mood): Piece { const [tune, band] = SONGS[track] ?? SONGS.harbour; return arrange(tune, band, mood, BPM[mood]); }

/** What a drum is made of: a bit of noise through a filter, a tone that falls, or both. */
const NOISE: Partial<Record<Drum, { type: BiquadFilterType; at: number; q: number; gain: number; attack: number; long: number }>> = {
  hat: { type: "highpass", at: 7200, q: 0.6, gain: 0.032, attack: 0.002, long: 0.045 }, snare: { type: "bandpass", at: 1900, q: 0.6, gain: 0.17, attack: 0.002, long: 0.15 }, clap: { type: "bandpass", at: 1300, q: 1.1, gain: 0.22, attack: 0.002, long: 0.13 },
  shaker: { type: "bandpass", at: 6000, q: 0.8, gain: 0.03, attack: 0.022, long: 0.07 }, brush: { type: "bandpass", at: 3000, q: 0.5, gain: 0.07, attack: 0.008, long: 0.09 }, splash: { type: "highpass", at: 5200, q: 0.4, gain: 0.03, attack: 0.004, long: 1.1 },
  sleigh: { type: "highpass", at: 8200, q: 1, gain: 0.02, attack: 0.006, long: 0.08 },
};
const FALL: Partial<Record<Drum, { from: number; to: number; gain: number; long: number }>> = {
  kick: { from: 150, to: 48, gain: 0.24, long: 0.2 }, snare: { from: 260, to: 170, gain: 0.07, long: 0.09 }, tom: { from: 170, to: 82, gain: 0.2, long: 0.22 }, rim: { from: 900, to: 620, gain: 0.05, long: 0.04 },
  conga: { from: 230, to: 165, gain: 0.17, long: 0.2 }, bongo: { from: 420, to: 330, gain: 0.11, long: 0.11 }, bubble: { from: 380, to: 950, gain: 0.06, long: 0.1 },
};
/** Seconds that a piece waits, because a jingle or the lights go first. */
const WAIT: Record<Mood, number> = { calm: 0.5, lights: 0.1, race: 0.45, last: 1.3, sprint: 0.16, after: 2, end: 0.4 }, LOUD: Record<Mood, number> = { calm: 1.5, lights: 0.8, race: 0.62, last: 0.7, sprint: 0.7, after: 1, end: 2.1 }, AHEAD = 0.25;

/** What this moment sounds like. */
export function moodOf(s: RaceState, me: string, content: Content): Mood | null {
  const p = s.players.get(me);
  if (s.phase === "results") return "end"; if (s.phase === "countdown") return s.lights > 0 ? "lights" : "calm"; if (s.phase !== "playing") return null;
  if (s.stage === "table" || s.stage === "intro") return "calm"; if (s.stage === "lights") return "lights"; if (p?.time) return "after";
  // Even a single lap can end in a sprint to catch the flag.
  if (p?.inGame && s.stage === "flag" && s.left <= 10) return "sprint";
  const laps = lapsOf(s, content);
  return p?.inGame && laps > 1 && p.lap >= laps ? "last" : "race";
}

/** How the pitch of a note moves, in cents: a slide to where it belongs, and then it starts to tremble. */
function wobble(n: Note, vibrato: number, cents: number): Float32Array<ArrayBuffer> {
  const count = Math.ceil(n.long * 80) + 2, out = new Float32Array(count);
  for (let i = 0; i < count; i++) { const t = (i / (count - 1)) * n.long; out[i] = cents + (n.bend ?? 0) * Math.exp(-t / 0.028) + vibrato * Math.min(1, Math.max(0, (t - 0.2) / 0.3)) * Math.sin(t * 34); }
  return out;
}

export class RaceMusic {
  constructor() { roundMusic.own(() => this.quiet(0.012)); }
  private mood: Mood | null = null; private key = ""; private piece: Piece | null = null; private pieces = new Map<string, Piece>(); private out: { bus: GainNode; fader: GainNode; nodes: AudioNode[] } | null = null; private start = 0; private i = 0; private waves = new Map<Sound, PeriodicWave>(); private noise: AudioBuffer | null = null;

  quiet(fade: number): void { const o = this.out; if (!o) return; o.fader.gain.cancelScheduledValues(0); o.fader.gain.setTargetAtTime(0, o.fader.context.currentTime, fade); setTimeout(() => { for (const n of o.nodes) n.disconnect(); }, fade * 8000); this.out = null; }

  /** Call every frame. */
  update(track: string, mood: Mood | null, audible: boolean): void {
    const fresh = mood !== this.mood, key = `${track} ${mood}`;
    if (key !== this.key) { this.quiet(mood === "race" || mood === "sprint" ? 0.08 : 0.3); this.mood = mood; this.key = key; this.piece = null; if (mood) { this.piece = this.pieces.get(key) ?? write(track, mood); this.pieces.set(key, this.piece); } }
    if (!mood || !this.piece) return; const s = audible && roundMusic.allowed() ? speaker(0, "music") : null; if (!s) { this.quiet(0.05); return; }
    const { c } = s, now = c.currentTime; if (!this.out) { this.open(c, s.to, LOUD[mood]); this.start = now + (fresh || mood === "end" ? WAIT[mood] : 0.3); this.i = 0; }
    const { notes, length, from } = this.piece;
    for (;;) { if (this.i >= notes.length) { this.start += length - from; this.i = notes.findIndex((n) => n.at >= from - 1e-6); } const n = notes[this.i], at = this.start + n.at; if (at > now + AHEAD) return; this.i++; if (at >= now - 0.03) this.strike(c, n, Math.max(at, now)); }
  }

  private open(c: AudioContext, to: AudioNode, loud: number): void {
    const bus = c.createGain(), fader = c.createGain(), delay = c.createDelay(1), back = c.createGain(), wet = c.createGain(); delay.delayTime.value = 0.23; back.gain.value = 0.32; wet.gain.value = 0.2; fader.gain.value = loud;
    bus.connect(fader).connect(to); bus.connect(delay).connect(wet).connect(fader); delay.connect(back).connect(delay); this.out = { bus, fader, nodes: [bus, fader, delay, back, wet] };
    if (!this.noise || this.noise.sampleRate !== c.sampleRate) { this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  }

  private strike(c: AudioContext, n: Note, at: number): void {
    const out = this.out!.bus, g = c.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0, at); g.connect(out);
    const hiss = NOISE[n.voice as Drum], fall = FALL[n.voice as Drum];
    if (hiss) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; f.type = hiss.type; f.frequency.value = hiss.at; f.Q.value = hiss.q; s.connect(f).connect(g);
      g.gain.linearRampToValueAtTime(hiss.gain * n.loud, at + hiss.attack); let t = at;
      // A clap is a few hands, never quite together.
      if (n.voice === "clap") for (let i = 0; i < 2; i++) { t += 0.011; g.gain.linearRampToValueAtTime(hiss.gain * n.loud * 0.25, t - 0.001); g.gain.linearRampToValueAtTime(hiss.gain * n.loud, t); }
      g.gain.exponentialRampToValueAtTime(0.0006, at + hiss.long); s.start(at, Math.random() * Math.max(0, 0.98 - hiss.long), hiss.long + 0.02); s.onended = () => g.disconnect();
    }
    if (fall) {
      const o = c.createOscillator(), k = c.createGain(); k.gain.value = 0; o.frequency.setValueAtTime(fall.from, at); o.frequency.exponentialRampToValueAtTime(fall.to, at + 0.07); k.gain.setValueAtTime(fall.gain * n.loud, at); k.gain.exponentialRampToValueAtTime(0.0008, at + fall.long); o.connect(k).connect(out); o.start(at); o.stop(at + 0.24); o.onended = () => { k.disconnect(); if (!hiss) g.disconnect(); };
    }
    if (hiss || fall) return;
    const v = n.by; if (!v) return; const end = at + n.long, peak = v.gain * n.loud, a = Math.min(v.attack, n.long * 0.4); let w = this.waves.get(v); if (!w) this.waves.set(v, (w = c.createPeriodicWave(new Float32Array(v.tones.length + 1), new Float32Array([0, ...v.tones]))));
    g.gain.linearRampToValueAtTime(peak, at + a); if (v.hold) { g.gain.setValueAtTime(peak, Math.max(at + a, end - 0.2)); g.gain.linearRampToValueAtTime(0, end); } else { g.gain.exponentialRampToValueAtTime(peak * 0.12, end); g.gain.linearRampToValueAtTime(0, end + 0.03); }
    let to: AudioNode = g; if (v.bite) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.5; f.frequency.setValueAtTime(v.bite[0], at); f.frequency.exponentialRampToValueAtTime(v.bite[1], at + Math.min(0.3, n.long)); f.connect(g); to = f; }
    for (const cents of v.wide ? [-v.wide, v.wide] : [0]) { const o = c.createOscillator(); o.setPeriodicWave(w); o.frequency.value = 440 * 2 ** ((n.pitch - 69) / 12); if (n.bend || (v.vibrato && n.long > 0.35)) o.detune.setValueCurveAtTime(wobble(n, v.vibrato ?? 0, cents), at, n.long); else o.detune.value = cents; o.connect(to); o.start(at); o.stop(end + 0.04); o.onended = () => g.disconnect(); }
  }
}
