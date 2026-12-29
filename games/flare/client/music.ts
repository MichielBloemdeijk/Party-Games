import { urgency } from "../../../core/client/round-score.ts";
import { audioState, speaker, volume } from "../../../core/client/audio.ts";

// Every skin plays the same tune with its own scale, height, instruments and patterns.
// One theme that travels through the whole match. The beat goes on from planning to film and back, and only the instruments change.

export type PieceId = "voyage" | "danger" | "end";
export type Voice = "lead" | "star" | "pad" | "bass" | "pulse" | "drum";
/** What sounds now: a piece, and whether there is a film, which has a drum instead of the tune. */
export interface Scene { piece: PieceId; film: boolean }
/** Times are in seconds from the start of the piece, pitches in half steps (69 is A). `first` is where a line of the tune begins. */
export interface Note { at: number; pitch: number; duration: number; voice: Voice; loud: number; first?: boolean }
/** `doors` are the moments where the piece can begin again after a silence. */
export interface Score { notes: Note[]; length: number; doors: number[] }

/** The seven steps of a scale, in half steps from the keynote. */
const SCALES = {
  dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
export type Scale = keyof typeof SCALES;

// Melodies as [beat, step of the scale, beats it lasts], in bars of four beats. Step 7 is the keynote an octave up.
export type Line = [at: number, step: number, long: number][];
/** What you recognise: two leaps up into the open, one after the other, and a slow fall back. */
export const HOOK: Line = [[0, 0, 1.5], [1.5, 4, 0.5], [2, 8, 1.5], [3.5, 7, 0.5], [4, 6, 1], [5, 4, 1], [6, 5, 2]];
const THEME: Line = [...HOOK,
  [8, 2, 1.5], [9.5, 4, 0.5], [10, 9, 1.5], [11.5, 8, 0.5], [12, 7, 1], [13, 6, 1], [14, 4, 2],
  ...HOOK.map(([at, step, long]): Line[number] => [at + 16, step, long]),
  [24, 10, 1.5], [25.5, 9, 0.5], [26, 8, 1], [27, 7, 1], [28, 8, 3]];
/** Long notes over other chords, for in between. */
const SONG: Line = [[0, 4, 3], [3, 5, 1], [4, 6, 2], [6, 8, 2], [8, 7, 3], [11, 5, 1], [12, 4, 3.5], [16, 9, 3], [19, 8, 1], [20, 8, 2], [22, 6, 2], [24, 7, 2], [26, 10, 2], [28, 8, 3.5]];
/** Rounds take minutes, so the tune is away for a third of the time. */
const FORM: { line: Line; roots: number[] }[] = [
  { line: THEME, roots: [0, 3, 2, 4, 0, 3, 3, 4] }, { line: [], roots: [0, 0, 3, 3] },
  { line: SONG, roots: [2, 6, 3, 0, 2, 6, 3, 4] }, { line: [], roots: [0, 0, 5, 4] },
];

/** How a piece keeps time. Patterns are for one bar: [beat, which note of the chord, beats it lasts]. */
export interface Way { bpm: number; scale: Scale; star: Line; bass: Line; pulse: Line; drum: number[] }
/** How one skin plays the tune. */
export interface Style {
  /** The keynote of every voice, in half steps. 57 is the A below the middle C. */
  lead: number; star: number; pad: number; bass: number;
  /** Where the second half of a beat falls: 0.5 is straight, 0.66 dances. */ swing: number;
  /** The chords under the four parts of the form, as steps of the scale. Without these they are those of space. */ roots?: number[][];
  ways: Record<Exclude<PieceId, "end">, Way>;
  ending: Scale;
  band: Record<Voice, Sound>;
  /** Seconds between echoes, how much comes back, and how loud. */ echo: { time: number; again: number; loud: number };
}
const WAYS: Style["ways"] = {
  voyage: {
    bpm: 84, scale: "dorian", star: [[0.5, 0, 0.5], [1, 1, 0.5], [1.5, 2, 0.5], [2.5, 1, 0.5], [3, 2, 0.5], [3.5, 3, 0.5]],
    bass: [[0, 0, 3.8]], pulse: [[0, 0, 0.45], [1, 0, 0.45], [1.5, 0, 0.45], [2, 1, 0.45], [3, 0, 0.45], [3.5, 0, 0.45]], drum: [0, 2],
  },
  // Suns reach further now: faster, darker, and a bass that keeps knocking while you think.
  danger: {
    bpm: 100, scale: "minor", star: [[0, 3, 0.5], [0.5, 2, 0.5], [1, 1, 0.5], [1.5, 0, 0.5], [2, 3, 0.5], [2.5, 2, 0.5], [3, 1, 0.5], [3.5, 0, 0.5]],
    bass: [[0, 0, 1.4], [1.5, 0, 0.9], [2.5, 0, 0.5], [3, 1, 0.9]], pulse: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b): Line[number] => [b, b === 3 ? 1 : 0, 0.4]), drum: [0, 1.5, 2, 3],
  },
};

const pitchOf = (scale: Scale, step: number) => 12 * Math.floor(step / 7) + SCALES[scale][((step % 7) + 7) % 7];
/** Steps from the keynote: itself, the fifth, and the third and the fifth above that. The higher chords start below, so that they all stay close together. */
const low = (root: number) => (root > 3 ? root - 7 : root), inChord = (root: number, n: number) => low(root) + [0, 4, 9, 11][n];

/** Writes out one piece. It starts and ends on the beat, so it can go round. */
export function score(id: PieceId, style: Style = SPACE): Score {
  const { lead: LEAD, star: STAR, pad: PAD, bass: BASS, swing, ending } = style;
  const notes: Note[] = [], doors: number[] = [];
  const late = (b: number) => { const f = b % 1; return b - f + (f < 0.5 ? f * 2 * swing : swing + (f - 0.5) * 2 * (1 - swing)); };
  const write = (beat: number) => (voice: Voice, at: number, pitch: number, long: number, loud = 1, first?: boolean) => { notes.push({ at: late(at) * beat, pitch, duration: (late(at + long) - late(at)) * beat, voice, loud, ...(first ? { first } : {}) }); };
  const done = (length: number): Score => ({ notes: notes.sort((a, b) => a.at - b.at), length, doors });
  if (id === "end") {
    // The same two leaps in major. The second one gets to the top and stays there.
    const beat = 60 / 92, add = write(beat);
    for (const [at, step, long] of [[0, 0, 1.5], [1.5, 4, 0.5], [2, 8, 1], [3, 9, 1], [4, 11, 4]] as Line) add("lead", at, LEAD + pitchOf(ending, step), long);
    for (const [at, root, long] of [[0, 0, 2], [2, 4, 2], [4, 0, 4]] as Line) {
      add("bass", at, BASS + pitchOf(ending, inChord(root, 0)), long);
      for (const n of [0, 1, 2]) add("pad", at, PAD + pitchOf(ending, inChord(root, n)), long);
    }
    for (let i = 0; i < 6; i++) add("star", 4.5 + i * 0.5, STAR + pitchOf(ending, inChord(0, i % 4)), 0.5);
    return done(8 * beat);
  }
  const way = style.ways[id], beat = 60 / way.bpm, add = write(beat);
  let bar = 0;
  for (const [part, { line, roots: usual }] of FORM.entries()) {
    const roots = style.roots?.[part] ?? usual;
    const from = bar * 4;
    doors.push(from * beat);
    line.forEach(([at, step, long]) => add("lead", from + at, LEAD + pitchOf(way.scale, step), long, 1, at % 16 === 0));
    for (const root of roots) {
      const at = bar++ * 4, tone = (n: number) => pitchOf(way.scale, inChord(root, n));
      // Under the leaps the chords stay open: a third would rub against the top note.
      for (const up of line === THEME ? [0, 4, 7] : [0, 4, 9]) add("pad", at, PAD + pitchOf(way.scale, low(root) + up), 4);
      for (const [b, n, long] of way.star) add("star", at + b, STAR + tone(n), long, line.length ? 0.7 : 1);
      for (const [b, n, long] of way.bass) add("bass", at + b, BASS + tone(n), long);
      for (const [b, n, long] of way.pulse) add("pulse", at + b, BASS + tone(n), long, b ? 0.75 : 1);
      for (const b of way.drum) add("drum", at + b, 36, 0.5, b ? 0.65 : 1);
    }
  }
  return done(bar * 4 * beat);
}

/** One instrument: how loud each overtone is, how loud all of it is, and how it starts and dies out. */
export interface Sound { tones: number[]; gain: number; attack: number; /** Stays loud until the end, like a horn. Otherwise it dies out, like a string. */ hold?: boolean; /** Glides down this much, for a drum. */ drop?: number }
const BAND: Record<Voice, Sound> = {
  lead: { tones: [1, 0.45, 0.3, 0.12, 0.05], gain: 0.062, attack: 0.06, hold: true },
  star: { tones: [1, 0, 0.12, 0, 0.04], gain: 0.02, attack: 0.004 },
  pad: { tones: [1, 0.3, 0.12, 0.05], gain: 0.018, attack: 0.3, hold: true },
  bass: { tones: [1, 0.5, 0.25, 0.1], gain: 0.05, attack: 0.03, hold: true },
  pulse: { tones: [1, 0.8, 0.5, 0.3, 0.15], gain: 0.05, attack: 0.006 },
  drum: { tones: [1, 0.15], gain: 0.12, attack: 0.004, drop: 3 },
};
export const SPACE: Style = { lead: 57, star: 69, pad: 57, bass: 45, swing: 0.5, ways: WAYS, ending: "major", band: BAND, echo: { time: 0.36, again: 0.4, loud: 0.3 } };

const waves = new WeakMap<Sound, PeriodicWave>();
/** All overtones in one wave, so that a note needs only one oscillator. */
function waveOf(c: BaseAudioContext, s: Sound): PeriodicWave {
  let w = waves.get(s);
  if (!w) waves.set(s, w = c.createPeriodicWave(new Float32Array(s.tones.length + 1), new Float32Array([0, ...s.tones])));
  return w;
}
export function strike(out: AudioNode, at: number, n: Note, style: Style = SPACE): void {
  const c = out.context, s = style.band[n.voice], o = c.createOscillator(), g = c.createGain(), hz = 440 * 2 ** ((n.pitch - 69) / 12), end = at + n.duration, peak = s.gain * n.loud, attack = Math.min(s.attack, n.duration * 0.4);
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
/** Everything goes through one fader, with an echo as wide as space. */
export function mixer(c: BaseAudioContext, to: AudioNode, { echo: ECHO }: Style = SPACE): { out: GainNode; fader: GainNode; nodes: AudioNode[] } {
  const fader = c.createGain(), out = c.createGain(), delay = c.createDelay(1), back = c.createGain(), wet = c.createGain();
  delay.delayTime.value = ECHO.time; back.gain.value = ECHO.again; wet.gain.value = ECHO.loud;
  out.connect(fader).connect(to);
  out.connect(delay).connect(wet).connect(fader);
  delay.connect(back).connect(delay);
  return { out, fader, nodes: [fader, out, delay, back, wet] };
}

/** What the match is doing. */
export interface Moment {
  phase: string; round: number; /** The last round, or 0 when there is none. */ last: number;
  /** The part of the film that plays, or nothing. */ film: string;
  /** The end is still being told. */ telling: boolean;
  /** Where a campaign is, or nothing. */ stage: string;
}
/** What this moment sounds like, or null for silence. */
export function sceneOf(m: Moment): Scene | null {
  if (m.phase !== "countdown" && m.phase !== "playing" && m.phase !== "results") return null;
  if (m.stage) {
    if (m.stage === "bell" || m.stage === "play") return null;
    return m.stage === "over" ? { piece: "end", film: false } : m.stage === "finale" ? { piece: "danger", film: true } : { piece: "voyage", film: false };
  }
  const piece = m.last > 0 && m.round > (m.last * 2) / 3 ? "danger" : "voyage";
  // The galaxy holds its breath while a sun bursts.
  if (m.film) return m.film === "burst" ? null : { piece, film: true };
  if (m.phase === "results") return m.telling ? null : { piece: "end", film: false };
  return { piece, film: false };
}
/** The film's rhythm section joins the plan without restarting the tune. */
export function plays(voice: Voice, { piece, film }: Scene, left = 0): boolean {
  if (piece === "end") return true;
  if (voice === "lead") return !film && urgency(left) < 2;
  if (voice === "pulse") return film || urgency(left) > 0;
  if (voice === "drum") return film || urgency(left) === 2;
  return true;
}

/** The campaign finale already has drums. Lift its pulse above the bass as time runs out. */
export function finaleNote(n: Note, scene: Scene, left: number): Note {
  const up = scene.film && scene.piece === "danger" && n.voice === "pulse" ? urgency(left) : 0;
  return up ? { ...n, pitch: n.pitch + up * 12 } : n;
}

/** Notes are planned this far ahead, so that a slow picture does not make them late. */
const AHEAD = 0.25;
/** Seconds of silence before a piece, so that the sound of a win goes first. */
const WAIT: Record<PieceId, number> = { voyage: 0.6, danger: 0.6, end: 1.1 };

/** Plans the notes just before they sound. After a pause it skips what was missed. */
export class FlareMusic {
  private id: PieceId | null = null;
  private piece: Score | null = null;
  private readonly pieces = new Map<PieceId, Score>();
  /** What plays now: another skin starts the piece again. */
  private style: Style = SPACE;
  wear(style: Style): void { if (style === this.style) return; this.quiet(0.12); this.style = style; this.pieces.clear(); this.id = null; }
  private mix: ReturnType<typeof mixer> | null = null;
  private start = 0;
  private index = 0;
  /** In the middle of a tune. After a film it waits for the start of a line. */
  private singing = false;

  /** Fades out what sounds now, and what was already planned with it. */
  quiet(fade = 0.012): void {
    if (!this.mix) return;
    const { fader, nodes } = this.mix;
    fader.gain.setTargetAtTime(0, fader.context.currentTime, fade);
    setTimeout(() => { for (const n of nodes) n.disconnect(); }, fade * 8000);
    this.mix = null;
  }

  /** Call every frame. */
  update(scene: Scene | null, audible: boolean, left = 0): void {
    if (!scene) { this.quiet(0.12); if (this.id === "end") this.id = null; return; }
    const { piece: id } = scene, fresh = this.id !== id;
    if (fresh) {
      this.quiet(0.12);
      this.id = id; this.index = 0;
      let piece = this.pieces.get(id);
      if (!piece) this.pieces.set(id, piece = score(id, this.style));
      this.piece = piece;
    }
    if (!this.piece) return;
    const s = audible && volume.value > 0 && audioState() === "running" ? speaker(0, "music") : null;
    // An ending that was missed does not come later.
    if (!s) { this.quiet(); if (id === "end") this.piece = null; return; }
    const { notes, length, doors } = this.piece, now = s.c.currentTime;
    if (!this.mix) {
      // Go on with the next part, and not somewhere in the middle of a bar.
      const was = notes[this.index]?.at ?? length, door = this.index ? doors.find((d) => d >= was) ?? 0 : 0;
      this.mix = mixer(s.c, s.to, this.style);
      this.start = now + WAIT[id] - door; this.index = notes.findIndex((n) => n.at >= door); this.singing = false;
    }
    for (;;) {
      if (this.index === notes.length) { if (id === "end") return; this.start += length; this.index = 0; }
      const n = notes[this.index], at = this.start + n.at;
      if (at > now + AHEAD) return;
      this.index++;
      const on = plays(n.voice, scene, left);
      if (n.voice === "lead" && id !== "end") { this.singing = on && (this.singing || !!n.first); if (!this.singing) continue; }
      if (on && at >= now - 0.03) strike(this.mix.out, Math.max(at, now), finaleNote(n, scene, left), this.style);
    }
  }
}
