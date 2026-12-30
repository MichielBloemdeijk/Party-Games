import { speaker } from "../../../core/client/audio.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import type { RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { lapsOf } from "./hud/times.ts";
import { DAY, DAY_BANDS } from "./music/day.ts";
import { MAKE, MAKE_BANDS } from "./music/make.ts";
import { SHRUNK, SHRUNK_BANDS, SPECIALS } from "./music/shrunk.ts";
import { WILD, WILD_BANDS } from "./music/wild.ts";
import { arrange, clock, line, SCALES, type Band, type Drum, type Note, type Piece, type Sound, type Tune, type Voice } from "./music/writer.ts";

// All music, written out as notes. A cup has a tune, and each of its tracks a band that plays it (see music/). The cups that have none yet share the old tune, and then
// every track plays that in its own key and scale. Every moment has its own way:
// calm when you look around, with drums when you race, faster in the last lap, and a real ending for the podium.

export type Mood = "calm" | "lights" | "race" | "last" | "sprint" | "after" | "end";
interface Way { key: number; scale: keyof typeof SCALES; roots: number[]; /** Where the second half of a beat falls. */ swing: number }
/**
 * Wild: clear air in the mountains, a dance in the jungle, deep and rolling,
 * and trouble below the volcano. Shrunk: the music of a shop, a club, something for in the bath and a lullaby. Make-Believe: the merry-go-round of the
 * funfair, a silent film, somebody who sneaks on big feet, and something grand for the Moon.
 */
const WAYS: Record<string, Way> = {
  harbour: { key: 45, scale: "minor", roots: [0, 5, 2, 6, 0, 5, 3, 4], swing: 0.5 },
  snow: { key: 48, scale: "lydian", roots: [0, 1, 5, 4, 0, 1, 2, 4], swing: 0.5 },
  jungle: { key: 41, scale: "mixolydian", roots: [0, 6, 3, 0, 0, 6, 3, 4], swing: 0.62 },
  deep: { key: 38, scale: "dorian", roots: [0, 3, 0, 6, 0, 3, 2, 6], swing: 0.5 },
  volcano: { key: 42, scale: "phrygian", roots: [0, 5, 1, 6, 0, 1, 5, 2], swing: 0.5 },
  aisle: { key: 47, scale: "major", roots: [0, 5, 1, 4, 0, 5, 1, 4], swing: 0.56 },
  house: { key: 43, scale: "dorian", roots: [0, 0, 6, 3, 0, 0, 2, 3], swing: 0.5 },
  bath: { key: 44, scale: "major", roots: [0, 2, 3, 4, 0, 2, 3, 0], swing: 0.62 },
  nap: { key: 45, scale: "minor", roots: [0, 3, 5, 4, 0, 3, 6, 4], swing: 0.56 },
  funfair: { key: 43, scale: "major", roots: [0, 5, 3, 4, 0, 5, 1, 4], swing: 0.6 },
  popup: { key: 48, scale: "major", roots: [0, 3, 4, 0, 5, 3, 4, 4], swing: 0.6 },
  soup: { key: 39, scale: "minor", roots: [0, 5, 0, 4, 0, 5, 3, 4], swing: 0.66 },
  moon: { key: 37, scale: "minor", roots: [0, 5, 2, 6, 3, 5, 6, 4], swing: 0.5 },
};

// Eight bars of eight eighths. A digit is a step of the scale, a point holds what sounds, and a line is silence.
const TUNE = "4.47.64. 5.42..4- 3.35.42. 1.24..-- 4.47.89. 8.75..45 7.54.23. 4...--4-", SONG = "7....... 5...7... 9....... 8...6... 7....... 9...8... 7...5... 4.......", HOOK = "4.47.89. b...----";
// The two leaps of the hook answer each other faster once the flag is out.
const SPRINT = "4.47.89. 7.64..47 5.57.98. 7..4--42 4.78.97. 5.54.24. 47.89.87 7...----";
const BPM: Record<Mood, number> = { calm: 100, lights: 100, race: 132, last: 150, sprint: 168, after: 100, end: 116 };

/** What every track plays: the tune of its cup, or one of its own. */
const all = (tune: Tune, bands: Record<string, Band>): Record<string, [Tune, Band]> => Object.fromEntries(Object.entries(bands).map(([track, band]) => [track, [tune, band]]));
export const SONGS: Record<string, [Tune, Band]> = { ...all(DAY, DAY_BANDS), ...all(WILD, WILD_BANDS), ...all(SHRUNK, SHRUNK_BANDS), ...SPECIALS, ...all(MAKE, MAKE_BANDS) };

/** Writes out one piece. */
export function write(track: string, mood: Mood): Piece {
  const own = SONGS[track]; if (own) return arrange(own[0], own[1], mood, BPM[mood]);
  const W = WAYS[track] ?? WAYS.harbour, scale = SCALES[W.scale], half = 30 / BPM[mood], notes: Note[] = [], up = mood === "last" || mood === "sprint" ? 2 : 0, loud = mood === "race" || mood === "last" || mood === "sprint";
  const pitch = (step: number) => W.key + up + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7], time = clock(half, W.swing);
  const add = (voice: Voice, at: number, p: number, long: number, l = 1) => notes.push({ at: time(at), pitch: p, long: time(at + long) - time(at), voice, loud: l });
  const sing = (s: string, from: number, voice: Voice, octave: number, l = 1) => { for (const [at, step, long] of line(s)) add(voice, from + at, pitch(step) + 12 * octave, long * 0.96, l); };
  const chord = (root: number) => [0, 2, 4].map((n) => { const p = pitch(root + n) + 12; return p > W.key + up + 23 ? p - 12 : p; });
  if (mood === "end") {
    // The hook climbs to the top and stays there. Then a small round of it, for as long as people look.
    sing(HOOK, 0, "lead", 2, 1.1); for (const [at, root, long] of [[0, 0, 4], [4, 4, 4], [8, 0, 8]] as const) { add("bass", at, pitch(root) - 12, long); for (const p of chord(root)) add("pad", at, p, long, 1.6); add("kick", at, 36, 1); add("snare", at + 2, 50, 1); }
    for (const e of [6, 7, 7.5]) add("snare", e, 50, 0.5, 0.7);
  }
  const tune = mood === "sprint" ? SPRINT : TUNE;
  const start = mood === "end" ? 16 : 0, form = mood === "sprint" ? ["tune+"] : loud ? ["tune", "song", "groove", "tune+", "groove", "song"] : mood === "lights" ? ["pulse"] : mood === "end" ? ["soft", "answer"] : ["pulse", "soft", "pulse", "answer"];
  form.forEach((part, f) => W.roots.forEach((root, b) => {
    const at = start + f * 64 + b * 8, C = chord(root);
    if (b === 0) { if (part.startsWith("tune")) { sing(tune, at, "lead", 2); if (part === "tune+") sing(tune, at, "answer", 3, 0.4); } if (part === "song") sing(SONG, at, "lead", 2, 0.75); if (part === "soft") sing(tune, at, "answer", 2, 0.75); if (part === "answer") sing(SONG, at, "answer", 1, 0.9); }
    if (!loud) {
      for (const p of C) add("pad", at, p, 7.9); add("bass", at, pitch(root) - (root > 4 ? 24 : 12), 5.5, 0.75);
      [0, 2, 1, 2, 0, 2, 1, 2].forEach((n, e) => add("pluck", at + e, C[n] + 12, 0.9, e % 4 ? 0.6 : 0.9));
      if (mood === "end") { add("kick", at, 36, 1, 0.8); add("snare", at + 4, 50, 1, 0.4); }
      return;
    }
    // The bass gallops, and leaves room on the first beat for the drum.
    const low = pitch(root) - (root > 4 ? 12 : 0); for (const [e, o, l] of [[0, 0, 0.9], [1, 12, 0.45], [2, 0, 0.45], [2.5, 0, 0.45], [3, 12, 0.7], [4, 0, 0.9], [5, 12, 0.45], [6, 0, 0.45], [6.5, 0, 0.45], [7, b % 4 === 3 ? 7 : 12, 0.7]] as const) add("bass", at + e, low + o - 12, l, o ? 0.7 : 1);
    for (const e of part === "groove" ? [0, 1.5, 3, 4, 5.5, 7] : [1, 3, 5, 7]) for (const p of C) add("pluck", at + e, p + 12, 0.42, 0.62);
    if (part !== "groove") for (const p of C) add("pad", at, p, 7.9, 0.5);
    for (const e of [0, 2, 4, 6]) add("kick", at + e, 36, 1, e % 4 ? 0.85 : 1); for (const e of b === 7 ? [2, 5, 6, 6.5, 7, 7.5] : [2, 6]) add("snare", at + e, 50, 0.5, e % 1 || e === 5 || e === 7 ? 0.6 : 1);
    for (let e = 0; e < 8; e += mood === "last" || mood === "sprint" ? 0.5 : 1) add("hat", at + e, 80, 0.4, e % 2 === 1 ? 1 : 0.5);
  }));
  notes.sort((a, b) => a.at - b.at); return { notes, length: time(start + form.length * 64), from: time(start) };
}

const BAND: Record<Exclude<Voice, Drum>, Sound> = {
  lead: { tones: [1, 0.5, 0.33, 0.24, 0.14, 0.1], gain: 0.062, attack: 0.008, wide: 7 }, answer: { tones: [1, 0.05, 0.2, 0, 0.06], gain: 0.075, attack: 0.006 }, pad: { tones: [1, 0.35, 0.16, 0.08], gain: 0.016, attack: 0.16, hold: true, wide: 5 },
  pluck: { tones: [1, 0.2, 0.3, 0.05], gain: 0.03, attack: 0.004 }, bass: { tones: [1, 0.7, 0.4, 0.22, 0.12], gain: 0.105, attack: 0.008 },
};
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
    const v = n.by ?? BAND[n.voice as keyof typeof BAND], end = at + n.long, peak = v.gain * n.loud, a = Math.min(v.attack, n.long * 0.4); let w = this.waves.get(v); if (!w) this.waves.set(v, (w = c.createPeriodicWave(new Float32Array(v.tones.length + 1), new Float32Array([0, ...v.tones]))));
    g.gain.linearRampToValueAtTime(peak, at + a); if (v.hold) { g.gain.setValueAtTime(peak, Math.max(at + a, end - 0.2)); g.gain.linearRampToValueAtTime(0, end); } else { g.gain.exponentialRampToValueAtTime(peak * 0.12, end); g.gain.linearRampToValueAtTime(0, end + 0.03); }
    let to: AudioNode = g; if (v.bite) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.5; f.frequency.setValueAtTime(v.bite[0], at); f.frequency.exponentialRampToValueAtTime(v.bite[1], at + Math.min(0.3, n.long)); f.connect(g); to = f; }
    for (const cents of v.wide ? [-v.wide, v.wide] : [0]) { const o = c.createOscillator(); o.setPeriodicWave(w); o.frequency.value = 440 * 2 ** ((n.pitch - 69) / 12); if (n.bend || (v.vibrato && n.long > 0.35)) o.detune.setValueCurveAtTime(wobble(n, v.vibrato ?? 0, cents), at, n.long); else o.detune.value = cents; o.connect(to); o.start(at); o.stop(end + 0.04); o.onended = () => g.disconnect(); }
  }
}
