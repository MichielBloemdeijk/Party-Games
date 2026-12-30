import { speaker } from "../../../core/client/audio.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import type { RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { lapsOf } from "./hud/times.ts";

// One tune for the whole game, written out as notes. Every track plays it in its own key and scale, and every moment in its own way:
// calm when you look around, with drums when you race, faster in the last lap, and a real ending for the podium.

export type Mood = "calm" | "lights" | "race" | "last" | "sprint" | "after" | "end";
type Voice = "lead" | "answer" | "pad" | "pluck" | "bass" | "kick" | "snare" | "hat";
interface Note { at: number; pitch: number; long: number; voice: Voice; loud: number }
interface Piece { notes: Note[]; length: number; /** Where it begins again. */ from: number }

const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10] };
interface Way { key: number; scale: keyof typeof SCALES; roots: number[]; /** Where the second half of a beat falls. */ swing: number }
/**
 * One Day: a bright morning, a lazy noon, the dusty canyon and the city by night. Wild: clear air in the mountains, a dance in the jungle, deep and rolling,
 * and trouble below the volcano. Shrunk: the music of a shop, a club, something for in the bath and a lullaby. Make-Believe: the merry-go-round of the
 * funfair, a silent film, somebody who sneaks on big feet, and something grand for the Moon.
 */
const WAYS: Record<string, Way> = {
  airport: { key: 46, scale: "major", roots: [0, 4, 5, 3, 0, 4, 3, 4], swing: 0.5 },
  siesta: { key: 42, scale: "major", roots: [0, 3, 0, 4, 0, 3, 1, 4], swing: 0.64 },
  canyon: { key: 40, scale: "dorian", roots: [0, 0, 3, 6, 0, 3, 6, 4], swing: 0.58 },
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
const line = (s: string): [at: number, step: number, long: number][] => {
  const out: [number, number, number][] = []; [...s.replaceAll(" ", "")].forEach((c, i) => { if (c === "-") return; if (c === ".") { const last = out.at(-1); if (last && last[0] + last[2] === i) last[2]++; } else out.push([i, c === "b" ? 11 : +c, 1]); }); return out;
};
const BPM: Record<Mood, number> = { calm: 100, lights: 100, race: 132, last: 150, sprint: 168, after: 100, end: 116 };

/** Writes out one piece. */
export function write(track: string, mood: Mood): Piece {
  const W = WAYS[track] ?? WAYS.harbour, scale = SCALES[W.scale], half = 30 / BPM[mood], notes: Note[] = [], up = mood === "last" || mood === "sprint" ? 2 : 0, loud = mood === "race" || mood === "last" || mood === "sprint";
  const pitch = (step: number) => W.key + up + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7], time = (e: number) => { const pair = Math.floor(e / 2), r = e - pair * 2; return (pair * 2 + (r < 1 ? r * 2 * W.swing : 2 * W.swing + (r - 1) * 2 * (1 - W.swing))) * half; };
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

/** One instrument: how loud every overtone is, how loud all of it is, how it starts, and whether it holds. */
interface Sound { tones: number[]; gain: number; attack: number; hold?: boolean; /** Two of them, a bit apart. */ wide?: number }
const BAND: Record<Exclude<Voice, "kick" | "snare" | "hat">, Sound> = {
  lead: { tones: [1, 0.5, 0.33, 0.24, 0.14, 0.1], gain: 0.062, attack: 0.008, wide: 7 }, answer: { tones: [1, 0.05, 0.2, 0, 0.06], gain: 0.075, attack: 0.006 }, pad: { tones: [1, 0.35, 0.16, 0.08], gain: 0.016, attack: 0.16, hold: true, wide: 5 },
  pluck: { tones: [1, 0.2, 0.3, 0.05], gain: 0.03, attack: 0.004 }, bass: { tones: [1, 0.7, 0.4, 0.22, 0.12], gain: 0.105, attack: 0.008 },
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
    const out = this.out!.bus, g = c.createGain(); g.gain.setValueAtTime(0, at); g.connect(out);
    if (n.voice === "hat" || n.voice === "snare") {
      const hat = n.voice === "hat", long = hat ? 0.045 : 0.15, s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; f.type = hat ? "highpass" : "bandpass"; f.frequency.value = hat ? 7200 : 1900; f.Q.value = 0.6; s.connect(f).connect(g);
      g.gain.linearRampToValueAtTime((hat ? 0.032 : 0.17) * n.loud, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0006, at + long); s.start(at, Math.random() * 0.7, long + 0.02); s.onended = () => g.disconnect(); if (hat) return;
    }
    if (n.voice === "kick" || n.voice === "snare") {
      const o = c.createOscillator(), k = c.createGain(), kick = n.voice === "kick"; o.frequency.setValueAtTime(kick ? 150 : 260, at); o.frequency.exponentialRampToValueAtTime(kick ? 48 : 170, at + 0.07); k.gain.setValueAtTime((kick ? 0.24 : 0.07) * n.loud, at); k.gain.exponentialRampToValueAtTime(0.0008, at + (kick ? 0.2 : 0.09)); o.connect(k).connect(out); o.start(at); o.stop(at + 0.24); o.onended = () => { k.disconnect(); if (kick) g.disconnect(); }; return;
    }
    const v = BAND[n.voice as keyof typeof BAND], end = at + n.long, peak = v.gain * n.loud, a = Math.min(v.attack, n.long * 0.4); let w = this.waves.get(v); if (!w) this.waves.set(v, (w = c.createPeriodicWave(new Float32Array(v.tones.length + 1), new Float32Array([0, ...v.tones]))));
    g.gain.linearRampToValueAtTime(peak, at + a); if (v.hold) { g.gain.setValueAtTime(peak, Math.max(at + a, end - 0.2)); g.gain.linearRampToValueAtTime(0, end); } else { g.gain.exponentialRampToValueAtTime(peak * 0.12, end); g.gain.linearRampToValueAtTime(0, end + 0.03); }
    for (const cents of v.wide ? [-v.wide, v.wide] : [0]) { const o = c.createOscillator(); o.setPeriodicWave(w); o.frequency.value = 440 * 2 ** ((n.pitch - 69) / 12); o.detune.value = cents; o.connect(g); o.start(at); o.stop(end + 0.04); o.onended = () => g.disconnect(); }
  }
}
