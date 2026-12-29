import { urgency } from "../../../core/client/round-score.ts";
import { audioState, speaker, volume } from "../../../core/client/audio.ts";
import { heldByWall } from "../events.ts";
import type { Rules, SkinId } from "../spec.ts";

// One theme for the whole game. Every skin plays the same tune with its own scale, height, instruments and way of keeping time.

export type Mood = "calm" | "fight" | "last" | "end";
export type Voice = "lead" | "extra" | "chord" | "bass" | "drum";
/** Times are in seconds from the start of the piece, pitches in half steps (69 is A). */
export interface Note { at: number; pitch: number; duration: number; voice: Voice; loud: number }
export interface Score { notes: Note[]; length: number }

/** The seven steps of a scale, in half steps from the keynote. */
const SCALES = {
  dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
type Scale = keyof typeof SCALES;

// Melodies as [beat, step of the scale, beats it lasts], in bars of four beats. Step 7 is the keynote an octave up.
type Line = [at: number, step: number, long: number][];
/** What you recognise: a little knock on one note, a leap up, and back down. */
export const HOOK: Line = [[0, 4, 0.75], [0.75, 3, 0.25], [1, 4, 0.5], [1.5, 7, 1], [2.5, 6, 0.5], [3, 4, 1], [4, 5, 0.75], [4.75, 4, 0.25], [5, 2, 0.5], [5.5, 4, 1.5]];
const THEME: Line = [...HOOK,
  [8, 3, 0.75], [8.75, 2, 0.25], [9, 3, 0.5], [9.5, 5, 1], [10.5, 4, 0.5], [11, 2, 1], [12, 1, 0.75], [12.75, 2, 0.25], [13, 1, 0.5], [13.5, 4, 1.5],
  ...HOOK.slice(0, 6).map(([at, step, long]): Line[number] => [at + 16, step, long]), [20, 5, 0.75], [20.75, 6, 0.25], [21, 7, 0.5], [21.5, 8, 1.5],
  [24, 9, 0.75], [24.75, 8, 0.25], [25, 7, 0.5], [25.5, 5, 1], [26.5, 4, 0.5], [27, 2, 1], [28, 3, 0.5], [28.5, 1, 0.5], [29, 0, 2.5]];
/** Long notes, for in between. */
const SONG: Line = [[0, 2, 3], [3, 1, 1], [4, 4, 3.5], [8, 5, 3], [11, 3, 1], [12, 1, 3.5], [16, 2, 2], [18, 4, 2], [20, 7, 3], [23, 5, 1], [24, 5, 2], [26, 3, 2], [28, 4, 3.5]];
/** Only the accompaniment, with the start of the hook far away. */
const REST: Line = HOOK.slice(0, 6).map(([at, step, long]) => [at + 16, step, long]);

type Part = "theme" | "song" | "rest" | "again";
/** Eight bars each. Long matches need room to breathe, so the tune is often away. */
const FORM: Record<Exclude<Mood, "end">, Part[]> = {
  calm: ["theme", "rest", "song", "again", "rest"],
  fight: ["theme", "song", "rest", "again"],
  last: ["theme", "rest", "again", "song"],
};

/** How one skin plays one mood. Patterns are for one bar: [beat, which note of the chord, beats it lasts]. */
interface Way {
  bpm: number; scale: Scale;
  /** The step of the scale under every bar. */
  theme: number[]; song: number[]; rest: number[];
  chord: Line; bass: Line; drum: number[];
}
interface Style {
  /** The keynote of every voice. */
  lead: number; chord: number; bass: number;
  /** How far the tune moves when it comes back, in half steps. */
  again: number;
  /** Where the second half of a beat falls. */
  swing: number;
  /** Something small around a long note of the tune: [beats later, steps up, beats it lasts]. */
  extra: Line;
  moods: Record<Exclude<Mood, "end">, Way>;
  ending: Scale;
}
const STYLES: Record<SkinId, Style> = {
  // A work song: low, straight, open fifths and a hammer on the beat.
  dwarves: {
    lead: 50, chord: 50, bass: 38, again: 12, swing: 0.5, extra: [[0, -7, 0.5]], ending: "major",
    moods: {
      calm: {
        bpm: 84, scale: "dorian", theme: [0, 0, 3, 4, 0, 3, 0, 0], song: [0, 2, 3, 4, 0, 0, 3, 4], rest: [0, 0, 3, 3, 0, 0, 6, 4],
        chord: [[0, 0, 3.8], [0, 1, 3.8]], bass: [[0, 0, 1.5], [2, 0, 0.75], [3, 1, 0.75]], drum: [],
      },
      fight: {
        bpm: 112, scale: "dorian", theme: [0, 0, 3, 4, 0, 3, 0, 0], song: [0, 2, 3, 4, 0, 0, 3, 4], rest: [0, 0, 3, 3, 0, 0, 6, 4],
        chord: [[1, 0, 0.4], [1, 1, 0.4], [3, 0, 0.4], [3, 1, 0.4]], bass: [[0, 0, 0.9], [1, 0, 0.45], [1.5, 0, 0.45], [2, 1, 0.9], [3, 0, 0.45], [3.5, 0, 0.45]], drum: [0, 2],
      },
      last: {
        bpm: 126, scale: "minor", theme: [0, 3, 5, 4, 0, 6, 5, 0], song: [0, 2, 5, 4, 0, 5, 3, 4], rest: [0, 0, 5, 5, 0, 0, 3, 4],
        chord: [[0, 0, 0.4], [0, 1, 0.4], [1.5, 0, 0.4], [1.5, 1, 0.4], [3, 0, 0.4], [3, 1, 0.4]],
        bass: [[0, 0, 0.45], [0.5, 0, 0.45], [1, 0, 0.45], [1.5, 0, 0.45], [2, 0, 0.45], [2.5, 0, 0.45], [3, 1, 0.45], [3.5, 1, 0.45]], drum: [0, 1, 2, 3],
      },
    },
  },
  // Weightless: slow swells, a bright raised fourth, and small notes that go round and round.
  astronauts: {
    lead: 62, chord: 62, bass: 38, again: -12, swing: 0.5, extra: [[0.5, 7, 0.5]], ending: "lydian",
    moods: {
      calm: {
        bpm: 76, scale: "lydian", theme: [0, 5, 1, 4, 0, 1, 5, 0], song: [5, 2, 1, 4, 0, 5, 1, 4], rest: [0, 0, 1, 1, 5, 5, 1, 4],
        chord: [[0, 0, 4], [0, 1, 4], [0, 2, 4]], bass: [[0, 0, 3.8]], drum: [],
      },
      fight: {
        bpm: 106, scale: "lydian", theme: [0, 5, 1, 4, 0, 1, 5, 0], song: [5, 2, 1, 4, 0, 5, 1, 4], rest: [0, 0, 1, 1, 5, 5, 1, 4],
        chord: [[0, 0, 0.5], [0.5, 1, 0.5], [1, 2, 0.5], [1.5, 1, 0.5], [2, 0, 0.5], [2.5, 1, 0.5], [3, 2, 0.5], [3.5, 1, 0.5]], bass: [[0, 0, 1.4], [1.5, 0, 0.9], [2.5, 1, 1.4]], drum: [0, 2.5],
      },
      last: {
        bpm: 120, scale: "dorian", theme: [0, 0, 3, 4, 0, 3, 0, 0], song: [0, 2, 3, 4, 0, 0, 3, 4], rest: [0, 0, 3, 3, 0, 0, 6, 4],
        chord: [[0, 0, 0.5], [0.5, 1, 0.5], [1, 2, 0.5], [1.5, 0, 0.5], [2, 1, 0.5], [2.5, 2, 0.5], [3, 0, 0.5], [3.5, 1, 0.5]],
        bass: [[0, 0, 0.45], [0.5, 0, 0.45], [1.5, 0, 0.45], [2, 0, 0.45], [3, 0, 0.45], [3.5, 1, 0.45]], drum: [0, 1.5, 3],
      },
    },
  },
  // A music box of ice, with the waddle of a penguin: high, in major, and the second half of every beat comes late.
  penguins: {
    lead: 74, chord: 62, bass: 50, again: -12, swing: 0.64, extra: [[0.5, 2, 0.25], [0.75, 4, 0.25]], ending: "major",
    moods: {
      calm: {
        bpm: 92, scale: "major", theme: [0, 5, 3, 4, 0, 1, 5, 0], song: [5, 2, 3, 1, 0, 5, 3, 4], rest: [0, 0, 3, 3, 5, 5, 1, 4],
        chord: [[0, 0, 1], [1, 1, 1], [2, 2, 1], [3, 1, 1]], bass: [[0, 0, 1.8], [2, 1, 1.8]], drum: [],
      },
      fight: {
        bpm: 120, scale: "major", theme: [0, 5, 3, 4, 0, 1, 5, 0], song: [5, 2, 3, 1, 0, 5, 3, 4], rest: [0, 0, 3, 3, 5, 5, 1, 4],
        chord: [[1, 1, 0.45], [1, 2, 0.45], [1.5, 0, 0.45], [3, 1, 0.45], [3, 2, 0.45], [3.5, 0, 0.45]], bass: [[0, 0, 0.9], [2, 1, 0.9]], drum: [0, 2],
      },
      last: {
        bpm: 132, scale: "harmonic", theme: [0, 3, 5, 4, 0, 3, 5, 0], song: [0, 0, 5, 4, 0, 5, 3, 4], rest: [0, 0, 5, 5, 0, 0, 3, 4],
        chord: [[0, 2, 0.45], [0.5, 1, 0.45], [1, 0, 0.45], [1.5, 1, 0.45], [2, 2, 0.45], [2.5, 1, 0.45], [3, 0, 0.45], [3.5, 1, 0.45]], bass: [[0, 0, 0.9], [1, 0, 0.9], [2, 0, 0.9], [3, 1, 0.9]], drum: [0, 1, 2, 3],
      },
    },
  },
};

const pitchOf = (scale: Scale, step: number) => 12 * Math.floor(step / 7) + SCALES[scale][((step % 7) + 7) % 7];
/** Keynote, fifth and the third above that. The higher chords start below, so that they all stay close together. */
const inChord = (root: number, n: number) => (root > 3 ? root - 7 : root) + [0, 4, 9][n];

/** Writes out one piece. It starts and ends on the beat, so it can go round. */
export function score(skin: SkinId, mood: Mood): Score {
  const S = STYLES[skin], way = S.moods[mood === "end" ? "fight" : mood], beat = 60 / way.bpm, notes: Note[] = [];
  const time = (b: number) => { const f = b % 1; return (b - f + (f < 0.5 ? f * 2 * S.swing : S.swing + (f - 0.5) * 2 * (1 - S.swing))) * beat; };
  const add = (voice: Voice, at: number, pitch: number, long: number, loud = 1) => { const t = time(at); notes.push({ at: t, pitch, duration: time(at + long) - t, voice, loud }); };
  const sing = (line: Line, from: number, scale: Scale, up = 0, loud = 1) => {
    for (const [at, step, long] of line) {
      add("lead", from + at, S.lead + up + pitchOf(scale, step), long, loud);
      if (long >= 1) for (const [later, steps, short] of S.extra) add("extra", from + at + later, S.lead + up + pitchOf(scale, step + steps), short, loud);
    }
  };
  if (mood === "end") {
    // The hook once more. This time it climbs on and stays up there.
    sing([...HOOK.slice(0, 4), [2.5, 8, 0.5], [3, 9, 0.75], [3.75, 8, 0.25], [4, 7, 4]], 0, S.ending);
    for (const [at, root, long] of [[0, 0, 2], [2, 4, 2], [4, 0, 4]]) {
      add("bass", at, S.bass + pitchOf(S.ending, inChord(root, 0)), long);
      for (const n of [0, 1, 2]) add("chord", at, S.chord + pitchOf(S.ending, inChord(root, n)), long);
    }
    return { notes: notes.sort((a, b) => a.at - b.at), length: 8 * beat };
  }
  FORM[mood].forEach((part, p) => {
    const from = p * 32, roots = way[part === "again" ? "theme" : part];
    if (part === "rest") sing(REST, from, way.scale, S.again, 0.5);
    else sing(part === "song" ? SONG : THEME, from, way.scale, part === "again" ? S.again : 0);
    roots.forEach((root, bar) => {
      const at = from + bar * 4;
      for (const voice of ["chord", "bass"] as const) for (const [b, n, long] of way[voice]) add(voice, at + b, S[voice] + pitchOf(way.scale, inChord(root, n)), long);
      for (const b of way.drum) add("drum", at + b, 38, 0.5, b ? 0.7 : 1);
    });
  });
  return { notes: notes.sort((a, b) => a.at - b.at), length: FORM[mood].length * 32 * beat };
}

/** One instrument: how loud each overtone is, how loud all of it is, and how it starts and dies out. */
interface Sound { tones: number[]; gain: number; attack: number; /** Stays loud until the end, like a horn. Otherwise it dies out, like a string. */ hold?: boolean; /** Glides down this much, for a drum. */ drop?: number }
interface Band { voices: Record<Voice, Sound>; /** Seconds between echoes, how much comes back, and how loud. */ echo: [time: number, again: number, loud: number] }
const BANDS: Record<SkinId, Band> = {
  dwarves: {
    voices: {
      lead: { tones: [1, 0.7, 0.45, 0.25, 0.12], gain: 0.12, attack: 0.012 },
      extra: { tones: [1, 0, 0.35, 0, 0.15], gain: 0.05, attack: 0.004 },
      chord: { tones: [1, 0.4, 0.2, 0.06], gain: 0.028, attack: 0.09, hold: true },
      bass: { tones: [1, 0.7, 0.35, 0.12], gain: 0.09, attack: 0.012 },
      drum: { tones: [1, 0.2], gain: 0.11, attack: 0.004, drop: 2.6 },
    },
    echo: [0.19, 0.25, 0.16],
  },
  astronauts: {
    voices: {
      lead: { tones: [1, 0, 0.18, 0, 0.05], gain: 0.06, attack: 0.05, hold: true },
      extra: { tones: [1], gain: 0.018, attack: 0.03 },
      chord: { tones: [1, 0.25, 0.1], gain: 0.017, attack: 0.12, hold: true },
      bass: { tones: [1, 0.5, 0.25, 0.12, 0.06], gain: 0.04, attack: 0.03, hold: true },
      drum: { tones: [1], gain: 0.1, attack: 0.006, drop: 3.4 },
    },
    echo: [0.42, 0.42, 0.34],
  },
  penguins: {
    voices: {
      lead: { tones: [1, 0.06, 0, 0.16], gain: 0.085, attack: 0.003 },
      extra: { tones: [1, 0, 0.1], gain: 0.018, attack: 0.003 },
      chord: { tones: [1, 0.1, 0, 0.1], gain: 0.05, attack: 0.004 },
      bass: { tones: [1, 0.45, 0.12], gain: 0.1, attack: 0.008 },
      drum: { tones: [1, 0.3], gain: 0.09, attack: 0.003, drop: 1.8 },
    },
    echo: [0.27, 0.3, 0.22],
  },
};

const waves = new WeakMap<Sound, PeriodicWave>();
/** All overtones in one wave, so that a note needs only one oscillator. */
function waveOf(c: BaseAudioContext, s: Sound): PeriodicWave {
  let w = waves.get(s);
  if (!w) waves.set(s, w = c.createPeriodicWave(new Float32Array(s.tones.length + 1), new Float32Array([0, ...s.tones])));
  return w;
}
function strike(out: AudioNode, s: Sound, at: number, n: Note, level: number): void {
  const c = out.context, o = c.createOscillator(), g = c.createGain(), hz = 440 * 2 ** ((n.pitch - 69) / 12), end = at + n.duration, peak = s.gain * level * n.loud, attack = Math.min(s.attack, n.duration * 0.4);
  o.setPeriodicWave(waveOf(c, s));
  o.frequency.setValueAtTime(hz * (s.drop ?? 1), at);
  if (s.drop) o.frequency.exponentialRampToValueAtTime(hz, at + 0.07);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  if (s.hold) { g.gain.setValueAtTime(peak, Math.max(at + attack, end - 0.12)); g.gain.linearRampToValueAtTime(0, end); }
  else { g.gain.exponentialRampToValueAtTime(peak * 0.07, end - Math.min(0.06, n.duration * 0.2)); g.gain.linearRampToValueAtTime(0, end); }
  o.connect(g).connect(out);
  o.onended = () => g.disconnect();
  o.start(at); o.stop(end);
}

/** Seconds of silence before the wall falls, so that you hear it groan. */
const HUSH = 8;
/** What this moment sounds like, or null when the music should be silent. */
export function moodOf(s: { phase: string; timer: number; open: boolean; safe: number }, prepare: number, R: Rules): Mood | null {
  if (s.phase === "results") return "end";
  if (s.phase === "countdown") return "calm";
  if (s.phase !== "playing" || heldByWall(s, prepare, R)) return null;
  return s.safe < 1 ? "last" : s.open ? "fight" : prepare - s.timer < HUSH ? null : "calm";
}
/** Seconds that a piece waits, because the horn of the last stand and the sound of a win go first. */
const WAIT: Record<Mood, number> = { calm: 0.7, fight: 0.15, last: 2.8, end: 1.3 };
/** A fight is louder by itself, so the music may be too. */
const LEVEL: Record<Mood, number> = { calm: 0.9, fight: 1, last: 1.1, end: 1.1 };
/** Notes are planned this far ahead, so that a slow picture does not make them late. */
const AHEAD = 0.25;

/** Plans the notes just before they sound. After a pause it skips what was missed. */
export class BreachMusic {
  private skin?: SkinId;
  private mood: Mood | null = null;
  private piece: Score | null = null;
  private readonly pieces = new Map<string, Score>();
  private out?: GainNode;
  private fader?: GainNode;
  private nodes: AudioNode[] = [];
  private start = 0;
  private index = 0;

  /** Fades out what sounds now, and what was already planned with it. */
  quiet(fade = 0.012): void {
    const { fader, nodes } = this;
    if (!fader) return;
    fader.gain.setTargetAtTime(0, fader.context.currentTime, fade);
    setTimeout(() => { for (const n of nodes) n.disconnect(); }, fade * 8000);
    this.fader = this.out = undefined;
  }

  /** Call every frame. */
  update(skin: SkinId, mood: Mood | null, audible: boolean, left = 0): void {
    const fresh = this.mood !== mood;
    if (fresh || this.skin !== skin) {
      this.quiet(mood ? 0.09 : 0.15);
      // An ending that has begun does not begin again in another skin.
      this.piece = mood && (fresh || mood !== "end") ? this.write(skin, mood) : null;
      this.skin = skin; this.mood = mood;
    }
    if (!mood || !this.piece) return;
    const s = audible && volume.value > 0 && audioState() === "running" ? speaker(0, "music") : null;
    if (!s) { this.quiet(); if (mood === "end") this.piece = null; return; }
    const now = s.c.currentTime;
    if (!this.out) { this.open(s.c, s.to, BANDS[skin]); this.start = now + (fresh ? WAIT[mood] : 0.3); this.index = 0; }
    const { notes, length } = this.piece;
    for (;;) {
      if (this.index === notes.length) { if (mood === "end") return; this.start += length; this.index = 0; }
      const n = notes[this.index], at = this.start + n.at;
      if (at > now + AHEAD) return;
      this.index++;
      if (at < now - 0.03) continue;
      const voices = BANDS[skin].voices, when = Math.max(at, now);
      strike(this.out!, voices[n.voice], when, n, LEVEL[mood]);
      // The drum answers itself before the cave falls. Then the bass doubles an octave up.
      if ((mood === "last" || mood === "fight") && urgency(left)) {
        if (n.voice === "drum") strike(this.out!, voices.drum, when + n.duration, { ...n, pitch: n.pitch + 7 }, 0.74);
        if (n.voice === "bass" && urgency(left) === 2) strike(this.out!, voices.extra, when, { ...n, pitch: n.pitch + 12, duration: Math.min(n.duration, 0.17) }, 1);
      }
    }
  }

  private write(skin: SkinId, mood: Mood): Score {
    const key = `${skin} ${mood}`;
    let piece = this.pieces.get(key);
    if (!piece) this.pieces.set(key, piece = score(skin, mood));
    return piece;
  }

  /** Everything goes through one fader, and an echo as large as the place. */
  private open(c: AudioContext, to: AudioNode, { echo: [time, again, loud] }: Band): void {
    const fader = c.createGain(), out = c.createGain(), delay = c.createDelay(1), back = c.createGain(), wet = c.createGain();
    delay.delayTime.value = time; back.gain.value = again; wet.gain.value = loud;
    out.connect(fader).connect(to);
    out.connect(delay).connect(wet).connect(fader);
    delay.connect(back).connect(delay);
    this.out = out; this.fader = fader; this.nodes = [fader, out, delay, back, wet];
  }
}
