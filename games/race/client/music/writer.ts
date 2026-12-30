import type { Mood } from "../music.ts";

// Writes out the music of a cup. A cup has one tune, and every track of that cup has a band of its own to play it: other instruments, another bass and other
// drums. All of that is data, see day.ts. The tracks of a cup without a tune still share the old one, in music.ts.

export type Drum = "kick" | "snare" | "hat" | "clap" | "shaker" | "brush" | "rim" | "tom" | "splash" | "sleigh" | "conga" | "bongo" | "bubble";
export type Voice = "lead" | "answer" | "pad" | "pluck" | "bass" | Drum;
export interface Note { at: number; pitch: number; long: number; voice: Voice; loud: number; /** Its own instrument, instead of the one that belongs to the voice. */ by?: Sound; /** Cents away from the pitch where it begins, before it slides there. */ bend?: number }
export interface Piece { notes: Note[]; length: number; /** Where it begins again. */ from: number }
export const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] };

/** One instrument: how loud every overtone is, how loud all of it is, how it starts, and whether it holds. */
export interface Sound {
  tones: number[]; gain: number; attack: number; hold?: boolean; /** Two of them, a bit apart. */ wide?: number;
  /** Seconds that a string or a bell rings, however short the note is. */ ring?: number;
  /** How far a long note trembles, in cents. */ vibrato?: number;
  /** Every note begins this many cents off. */ slide?: number; /** A note slides here from the one before it. */ glide?: boolean;
  /** A string that starts bright and gets dull: from one frequency to the other. */ bite?: [from: number, to: number];
  /** Long notes are struck again and again, like on a mandolin. */ tremolo?: boolean;
}

/**
 * The parts of a piece. In the race: `o` is sparse, `a` has the whole tune, `b` the second half, `c` is the break and `r` brings the tune back. Away from the race: `q` has no
 * tune, `s` and `t` have a soft one. `f` is the end on the podium.
 */
type Part = "o" | "a" | "b" | "c" | "r" | "q" | "s" | "t" | "f";
/** Eight bars of eight eighths, or of six for a waltz. A digit is a step of the scale (a to f go on after 9), a point holds what sounds, and a line is silence. */
export interface Tune { o: string; a: string; b: string; /** The last bar when it comes back. */ close: string; /** Fills the holes of the tune. */ reply: string; /** The tune in the sprint to the flag. */ dash: string; /** Three bars. */ end: string; roots: { a: number[]; b: number[]; end: number[] }; /** How many eighths a bar has, 8 when it does not say. */ bar?: number; /** Another order of the parts. */ form?: Partial<Record<Mood, Part[]>> }
interface Sing { in: string; by: Sound; /** Of the tune, or a line of its own. */ play?: "reply" | "a" | "b"; octave: number; loud?: number }
/**
 * Something that goes on underneath, in bars of sixteen sixteenths (twelve for a waltz). For drums and strums a digit says how loud. For a bass it is the step above the root of the chord (7 is
 * the octave), and for picking the tone of the chord. Several bars take turns.
 */
interface Layer { in: string; by: Sound | Drum; as?: "strum" | "pick" | "bass" | "hold"; play?: string; /** Only for the last bar of a part. */ last?: string; /** The lowest note that it may play. */ low?: number; loud?: number; /** Only when it gets fast: in the last lap and the sprint. */ late?: true }
export interface Band {
  key: number; scale: keyof typeof SCALES; swing: number; /** 1 is as fast as the old tune. */ tempo: number;
  /** Makes all tracks equally loud: away from the race, and in it. */ level: [calm: number, race: number];
  /** Other chords under the tune. */ roots?: { a?: number[]; b?: number[] }; /** The break is of the track alone. */ solo: { tune: string; roots: number[] };
  sings: Sing[]; layers: Layer[];
}

/** What to play in every mood. */
const FORM: Record<Mood, Part[]> = { calm: ["q", "s", "q", "t"], lights: ["q"], race: ["o", "a", "b", "c", "r"], last: ["a", "b", "c", "r"], sprint: ["r"], after: ["q", "s", "q", "t"], end: ["s", "t"] };

/** Reads a line of notes. */
export const line = (s: string): [at: number, step: number, long: number][] => {
  const out: [number, number, number][] = []; [...s.replaceAll(" ", "")].forEach((c, i) => { if (c === "-") return; if (c === ".") { const last = out.at(-1); if (last && last[0] + last[2] === i) last[2]++; } else out.push([i, parseInt(c, 16), 1]); }); return out;
};
/** When an eighth sounds, in seconds. With swing the second half of a beat comes late. */
export const clock = (half: number, swing: number) => (e: number): number => { const pair = Math.floor(e / 2), r = e - pair * 2; return (pair * 2 + (r < 1 ? r * 2 * swing : 2 * swing + (r - 1) * 2 * (1 - swing))) * half; };

export function arrange(tune: Tune, band: Band, mood: Mood, bpm: number): Piece {
  const fast = mood === "last" || mood === "sprint", race = fast || mood === "race", key = band.key + (fast ? 2 : 0), scale = SCALES[band.scale], time = clock(30 / (bpm * band.tempo), band.swing), bar = tune.bar ?? 8, level = band.level[race ? 1 : 0] * (mood === "end" ? 0.88 : 1), notes: Note[] = [];
  const pitch = (step: number) => key + 12 * Math.floor(step / 7) + scale[((step % 7) + 7) % 7];
  /** The same note, in the octave that starts at `low`. */
  const near = (p: number, low: number) => low + ((((p - low) % 12) + 12) % 12);
  const add = (voice: Voice, by: Sound | undefined, at: number, p: number, long: number, loud: number, more?: Partial<Note>) => {
    const n: Note = { at: time(at), pitch: p, long: by?.ring ?? time(at + long) - time(at), voice, loud: loud * level, ...more };
    if (by) { n.by = by; if (by.slide) n.bend = by.slide; } if (more?.bend) n.bend = more.bend; notes.push(n);
  };
  const sing = (s: string, from: number, by: Sound, voice: Voice, octave: number, loud: number) => {
    let before: [number, number, number] | undefined;
    const all = line(s); all.forEach((now, k) => {
      const [at, step, long] = now, p = pitch(step) + 12 * octave, next = all[k + 1]?.[0] ?? at + long + 8;
      if (by.tremolo && long > 1) for (let i = 0; i < long * 2; i++) add(voice, by, from + at + i / 2, p, 0.5, loud * (i ? (i % 2 ? 0.5 : 0.62) : 1));
      else add(voice, by, from + at, p, long * 0.96, loud, by.glide && before && before[0] + before[2] === at ? { bend: 100 * (pitch(before[1]) + 12 * octave - p) } : undefined);
      // A string that rings stops when the finger moves to the next note.
      if (by.ring && !by.tremolo) { const n = notes.at(-1)!; n.long = Math.min(n.long, time(from + next) - n.at + 0.03); }
      before = now;
    });
  };
  const play = (part: Part, from: number, roots: number[]) => roots.forEach((root, b) => {
    const at = from + b * bar;
    for (const l of band.layers) {
      if (!l.in.includes(part) || (l.late && !fast)) continue; const loud = l.loud ?? 1, bars = l.play?.split(" ") ?? [];
      const steps = line(l.last !== undefined && b === roots.length - 1 ? l.last : bars[b % bars.length] ?? "");
      if (typeof l.by === "string") { for (const [e, n] of steps) add(l.by, undefined, at + e / 2, 50, 0.5, (loud * n) / 9); continue; }
      const low = l.low ?? 57, by = l.by, tones = [0, 2, 4].map((n) => near(pitch(root + n), low)).sort((a, b) => a - b);
      if (l.as === "hold") for (const p of tones) add("pad", by, at, p, bar - 0.1, loud);
      // A hand goes over the strings, down on the beat and up after it.
      else if (l.as === "strum") for (const [e, n, long] of steps) tones.forEach((p, i) => { add("pluck", by, at + e / 2, p, long / 2, (loud * n) / 9); notes.at(-1)!.at += 0.011 * (e % 4 === 2 ? 2 - i : i); });
      else if (l.as === "pick") for (const [e, n, long] of steps) add("pluck", by, at + e / 2, tones[n % 3] + 12 * Math.floor(n / 3), long / 2, loud * (e % 4 ? 0.75 : 1));
      else { const shift = near(pitch(root), low) - pitch(root); for (const [e, n, long] of steps) add("bass", by, at + e / 2, pitch(root + n) + shift, (long / 2) * 0.94, loud * (e % 4 ? 0.78 : 1)); }
    }
  });
  const roots = { a: band.roots?.a ?? tune.roots.a, b: band.roots?.b ?? tune.roots.b, c: band.solo.roots };
  const start = mood === "end" ? 4 * bar : 0, form = tune.form?.[mood] ?? FORM[mood];
  // The tune climbs to the top and stays there. Then a small round of it, for as long as people look.
  if (mood === "end") { play("f", 0, tune.roots.end); for (const s of band.sings) if (s.in.includes("f")) sing(tune.end, 0, s.by, s.play ? "answer" : "lead", s.octave, s.loud ?? 1); }
  form.forEach((part, f) => {
    const at = start + f * 8 * bar, dash = mood === "sprint", kind = part === "b" || part === "t" ? "b" : part === "c" ? "c" : "a", back = part === "r" && !dash;
    play(part, at, back ? [...roots.a.slice(0, 7), 0] : roots[kind]);
    let first = true;
    for (const s of band.sings) {
      if (!s.in.includes(part)) continue;
      const own = kind === "b" ? tune.b : part === "c" ? band.solo.tune : part === "o" ? tune.o : dash ? tune.dash : back ? tune.a.split(" ").slice(0, 7).join(" ") + tune.close : tune.a;
      const words = s.play === "reply" ? (dash ? "" : tune.reply) : own; sing(words, at, s.by, first && race && part !== "o" ? "lead" : "answer", s.octave, s.loud ?? 1); first = false;
    }
  });
  notes.sort((a, b) => a.at - b.at); return { notes, length: time(start + form.length * 8 * bar), from: time(start) };
}
