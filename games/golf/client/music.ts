import { audioState, speaker, volume } from "../../../core/client/audio.ts";
import { STAGE, type GolfState } from "../schema.ts";

// The music of a match, written beat by beat, because nobody knows how long a hole takes. A new part begins on the next beat.
// Every hole has its own tune, and one note higher than the hole before. Most of a bar is empty, for the putts and the splashes.

/** `card` before the match, `look` at a new hole, `play`, `rush` once the first one is in, `squeeze` in the last seconds, `over` between holes, and `end`. */
export type Part = "card" | "look" | "play" | "rush" | "squeeze" | "over" | "end";
export interface Scene { part: Part; hole: number; /** The hole that counts double. */ last: boolean; /** Somebody is in, so everything is a tone higher. */ up: boolean; /** The same on every device, and different in every match. */ seed: number }
export type Voice = "reed" | "mallet" | "whistle" | "chop" | "bass" | "horn" | "drum" | "block" | "shaker";
/** Times are in beats, pitches in half steps (69 is A). `slide` is how many half steps below it a note begins. */
export interface Note { at: number; pitch: number; long: number; voice: Voice; loud: number; slide: number }

// ---------------------------------------------------------------- what they play

/** Two lines of four bars. A bar has eight eighths with the steps of the scale: "." is silence, "-" holds on, and "~" slides into the note. */
interface Tune { a: string[]; b: string[]; /** The chord under every bar. */ under: [a: number[], b: number[]] }
export const TUNES: Tune[] = [
  { a: ["3 5 . 6 . 5 . .", "2 3 . 5 . . . .", "4 6 . 8 . 6 . .", "7 . 5 . . . . ."], b: ["8 . . 7 6 . . .", "6 . . 5 4 . . .", "2 3 4 . 6 . 4 .", "5 - - . . . . ."], under: [[1, 1, 4, 5], [6, 4, 2, 5]] },
  { a: ["1 . 3 . 5 . . .", ". 5 ~6 . 5 . . .", "1 . 3 . 6 . . .", ". 6 ~5 . 2 . . ."], b: ["~8 - . 5 . . . .", "~6 - . 4 . . . .", "3 . 5 . 3 . 1 .", "2 . . . 5 . . ."], under: [[1, 1, 4, 5], [1, 4, 1, 5]] },
  { a: ["8 . 5 . 3 . 6 .", "5 . . . . . . .", "9 . 6 . 4 . 7 .", "6 . . 5 . . . ."], b: [". 3 4 . 5 . 8 .", ". . . . 6 . . .", ". 2 3 . 4 . 7 .", "5 . . . . . . ."], under: [[1, 1, 2, 5], [1, 6, 5, 1]] },
  { a: ["~3 . . 5 . . 8 .", ". 7 . 6 . 5 . .", "~4 . . 6 . . 2 .", ". . 3 . 2 . . ."], b: ["5 . 5 . 5 6 . .", "8 . . . . . . .", "6 . 6 . 6 7 . .", "9 . . 7 . 5 . ."], under: [[1, 3, 2, 5], [1, 6, 4, 5]] },
  { a: ["1 . 5 5 . 3 . .", "6 . . 5 . . . .", "2 . 6 6 . 4 . .", "7 . . 5 . . . ."], b: ["8 7 . 6 . . 5 .", ". . 4 . . . . .", "6 5 . 4 . . 3 .", ". . 2 . . . . ."], under: [[1, 1, 2, 5], [4, 2, 4, 5]] },
  { a: [". 5 . 5 . 3 . .", "6 . 5 . . . . .", ". 4 . 4 . 2 . .", "5 . 2 . . . . ."], b: ["3 5 8 . . 7 . .", "6 . . . . . . .", "2 4 6 . . 5 . .", "7 . . 5 . . . ."], under: [[1, 1, 2, 5], [1, 4, 2, 5]] },
];
/** Who plays the tune. They take turns. */
const SINGERS: Voice[] = ["reed", "mallet", "whistle"];
/** Below the tune: where the bass plays which note of the chord, and where the chord is plucked. */
const GROOVES: { bass: [at: number, tone: number][]; chop: number[]; /** The bass of the rush. */ run: number[] }[] = [
  { bass: [[0, 0], [2, 2]], chop: [1, 3], run: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
  { bass: [[0, 0], [1.5, 2], [2, 0]], chop: [1, 3.5], run: [0, 0.5, 1.5, 2, 2.5, 3.5] },
  { bass: [[0, 0], [1, 1], [2, 2], [3.5, 1]], chop: [1.5, 3], run: [0, 1, 1.5, 2, 3, 3.5] },
];
/** A hole goes on with these until it is over. A rest is two bars without a tune, and a duet has two singers in turn. */
const FORM: Record<"play" | "rush", ("a" | "b" | "rest" | "duet")[]> = { play: ["a", "rest", "b", "duet", "rest", "b"], rush: ["a", "b", "duet", "b"] };
/** Three ways to say that a hole is over. */
const TAGS = ["5 4 3 . 5 . 1 .", "3 5 . 2 . . 1 .", "6 5 . 7 . . 8 ."];
const LOOK = ["1 . . 3 . . 5 .", "~6 . . . . . . ."];

/** The keynote of every hole. The last one ends in G, like the sound of a win, and the fanfare after that is in C. */
const KEYS = [60, 62, 63], LAST = 65, END = 60, UP = 2;
export const keyOf = ({ part, hole, last, up }: Scene): number => part === "end" ? END : (last ? LAST : KEYS[hole % KEYS.length]) + (up ? UP : 0);
export const tempoOf = ({ part, last }: Scene): number => (part === "card" || part === "look" || part === "end" ? 108 : part === "over" ? 116 : (part === "play" ? 116 : 128) + (last ? 6 : 0));
/** The tunes of a match are all different, as long as there are enough. */
export const tuneOf = ({ hole, seed }: Scene): number => { const n = TUNES.length, first = seed % n, step = Math.floor(seed / n) % 2 ? n - 1 : 1; return (first + hole * step) % n; };

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Step 1 is the keynote. */
const pitchOf = (step: number) => 12 * Math.floor((step - 1) / 7) + MAJOR[(((step - 1) % 7) + 7) % 7];
/** The second half of every beat comes late, like somebody who skips. */
const SWING = 0.6;
const late = (b: number): number => { const f = b - Math.floor(b); return Math.floor(b) + (f < 0.5 ? f * 2 * SWING : SWING + (f - 0.5) * 2 * (1 - SWING)); };

/** The notes of one bar of four beats. Bar -1 is what comes before the first one. */
export function barOf(scene: Scene, bar: number): Note[] {
  const { part, hole, last, seed } = scene, key = keyOf(scene), tune = TUNES[tuneOf(scene)], notes: Note[] = [];
  const add = (voice: Voice, at: number, pitch: number, long: number, loud = 1, slide = 0) => { const t = late(at); notes.push({ at: t, pitch, long: late(at + long) - t, voice, loud, slide }); };
  const sing = (line: string, voice: Voice, loud = 1) => line.split(" ").forEach((q, i, all) => {
    if (q === "." || q === "-") return;
    let held = 1; while (all[i + held] === "-") held++;
    // A short note leaves room behind it.
    const step = Number(q.replace("~", "")), long = held * 0.5 * (held > 1 ? 0.9 : 0.8), up = voice === "whistle" ? 12 : 0;
    add(voice, i / 2, key + up + pitchOf(step), long, loud, q.startsWith("~") ? 1.5 : 0);
    // The last hole gets a second voice below the first.
    if (last && (part === "play" || part === "rush")) add("horn", i / 2, key + pitchOf(step - 2), long, loud * 0.6);
  });
  /** A note of a chord in the bass: the keynote, the third or the fifth, never far below what a phone can play. */
  const low = (root: number, tone: number) => { const p = key - 12 + pitchOf(root + [0, 2, 4][tone]); return p > 56 ? p - 12 : p; };
  /** The chord as three strings close to each other, so that the hand hardly moves. */
  const chop = (at: number, root: number, loud = 1, long = 0.35) => { for (const tone of [0, 2, 4]) { let p = key + pitchOf(root + tone); while (p > 67) p -= 12; while (p < 56) p += 12; add("chop", at, p, long, loud); } };

  if (part === "end") {
    // The first bar of the last hole once more, and home.
    if (bar === 0) { sing(tune.a[0], "mallet"); add("bass", 0, low(1, 0), 0.8); chop(1, 1); add("bass", 2, low(4, 0), 0.8); chop(3, 4); }
    if (bar === 1) { sing("7 . 8 - . . 1 .", "mallet"); add("bass", 0, low(5, 0), 0.8); add("bass", 1, low(1, 0), 1.2); chop(1, 1, 1, 1.4); }
  } else if (part === "over") {
    if (bar === 0) { const tag = TAGS[(seed + hole) % TAGS.length], stop = tag.split(" ").findLastIndex((q) => q !== ".") / 2; sing(tag, "mallet"); add("bass", 0, low(5, 0), 0.8); add("bass", stop, low(1, 0), 0.8); chop(stop, 1); add("block", stop + 0.5, 86, 0.2); }
  } else if (part === "squeeze") {
    // The clock ticks out loud now. Only something that climbs is left.
    for (const half of [0, 1]) {
      const step = 5 + Math.min(4, bar * 2 + half);
      add("horn", half * 2, key + pitchOf(step), 1.9, 0.75); add("horn", half * 2, key + pitchOf(step + 2), 1.9, 0.65);
      add("bass", half * 2, low(5, 0), 1.4);
    }
  } else if (part === "card" || part === "look") {
    const at = bar % 4, root = [1, 4, 1, 5][at];
    if (at < 2) sing(LOOK[at], "mallet", 0.8);
    // A little of what is to come.
    if (at === 2 && part === "card") sing(tune.a[0], "whistle", 0.7);
    add("bass", 0, low(root, 0), 0.9, 0.9);
    chop(2.5, root, 0.6); if (at % 2) add("block", 3.5, 86, 0.2, 0.7);
  } else {
    const rush = part === "rush";
    // A run upwards, over the edge.
    if (bar < 0) { [5, 6, 7, 8].forEach((step, i) => notes.push({ at: 3 + i / 4, pitch: key + pitchOf(step), long: 0.22, voice: "mallet", loud: 0.7 + i * 0.1, slide: 0 })); return notes; }
    let left = bar, n = 0, sung = 0; const form = FORM[part], bars = (n: number) => (form[n % form.length] === "rest" ? 2 : 4);
    while (left >= bars(n)) { left -= bars(n); if (bars(n) > 2) sung++; n++; }
    const now = form[n % form.length], line = now === "b" ? 1 : 0, groove = GROOVES[(Math.floor(seed / 12) + hole) % GROOVES.length];
    const root = now === "rest" ? [1, 4][left] : tune.under[line][left], turn = Math.floor(seed / 36) + hole + sung + (now === "duet" ? left % 2 : 0);
    if (now !== "rest") sing((line ? tune.b : tune.a)[left], SINGERS[turn % SINGERS.length]);
    if (rush) for (const at of groove.run) add("bass", at, low(root, at % 2 === 1.5 ? 2 : 0), 0.35, at % 1 ? 0.6 : 0.9);
    else for (const [at, tone] of groove.bass) add("bass", at, low(root, tone), 0.45);
    for (const at of rush ? [1, 3] : groove.chop) chop(at, root, now === "rest" ? 1.1 : 0.9);
    if (rush || last) for (const at of rush ? [0, 1, 2, 3] : [0, 2]) add("drum", at, 40, 0.4, at ? 0.7 : 0.9);
    // A rush can last twenty seconds, so something is left for after the first line.
    if (rush && (last || bar > 3)) for (let i = 0; i < 8; i++) add("shaker", i / 2, 0, 0.12, i % 2 ? 1 : 0.5);
    if (!rush && (now === "rest" || left % 2)) add("block", now === "rest" && left ? 2.5 : 3.5, 86, 0.2);
  }
  return notes.sort((a, b) => a.at - b.at);
}

// ---------------------------------------------------------------- how it sounds

/** One instrument: how loud each overtone is, how loud all of it is, and how it starts and dies out. */
interface Sound { tones: number[]; gain: number; attack: number; /** Stays loud until the end, like a horn. Otherwise it dies out, like a string. */ hold?: boolean; /** Glides down this much, for a drum. */ drop?: number }
const BAND: Record<Exclude<Voice, "shaker">, Sound> = {
  reed: { tones: [1, 0.05, 0.5, 0.04, 0.24, 0, 0.1], gain: 0.075, attack: 0.014, hold: true },
  mallet: { tones: [1, 0.05, 0, 0.22, 0, 0, 0.05], gain: 0.13, attack: 0.003 },
  whistle: { tones: [1, 0.08, 0.03], gain: 0.045, attack: 0.025, hold: true },
  chop: { tones: [1, 0.6, 0.4, 0.22, 0.1], gain: 0.036, attack: 0.003 },
  bass: { tones: [1, 0.8, 0.45, 0.2, 0.08], gain: 0.11, attack: 0.006 },
  horn: { tones: [1, 0.4, 0.2, 0.08], gain: 0.045, attack: 0.03, hold: true },
  drum: { tones: [1, 0.3], gain: 0.12, attack: 0.003, drop: 3 },
  block: { tones: [1, 0, 0.4], gain: 0.05, attack: 0.002, drop: 1.25 },
};
const SHAKER = 0.03;
/** All of it: a little softer than the music of the other games, because here you listen for small sounds. */
const LEVEL = 1.2;

const waves = new WeakMap<Sound, PeriodicWave>();
/** All overtones in one wave, so that a note needs only one oscillator. */
function waveOf(c: BaseAudioContext, s: Sound): PeriodicWave {
  let w = waves.get(s);
  if (!w) waves.set(s, w = c.createPeriodicWave(new Float32Array(s.tones.length + 1), new Float32Array([0, ...s.tones])));
  return w;
}
let hiss: AudioBuffer | null = null;
/** Sharp noise, already without the low part, so that a shaker needs no filter. */
function hissOf(c: BaseAudioContext): AudioBuffer {
  if (hiss) return hiss;
  hiss = c.createBuffer(1, Math.floor(c.sampleRate * 0.3), c.sampleRate);
  const d = hiss.getChannelData(0); let was = 0;
  for (let i = 0; i < d.length; i++) { const x = Math.random() * 2 - 1; d[i] = (x - was) / 2; was = x; }
  return hiss;
}
function strike(out: AudioNode, at: number, n: Note, beat: number): void {
  const c = out.context, g = c.createGain(), long = n.long * beat, end = at + long;
  // It is 1 by itself, and a source can begin just before the first value that is planned. That clicks.
  g.gain.value = 0;
  if (n.voice === "shaker") {
    const b = c.createBufferSource();
    b.buffer = hissOf(c);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(SHAKER * n.loud, at + 0.004); g.gain.linearRampToValueAtTime(0, end);
    b.connect(g).connect(out); b.onended = () => g.disconnect();
    b.start(at, Math.random() * 0.2); b.stop(end);
    return;
  }
  const s = BAND[n.voice], o = c.createOscillator(), hz = 440 * 2 ** ((n.pitch - 69) / 12), peak = s.gain * n.loud, attack = Math.min(s.attack, long * 0.4);
  o.setPeriodicWave(waveOf(c, s));
  o.frequency.setValueAtTime(hz * (s.drop ?? 2 ** (-n.slide / 12)), at);
  if (s.drop || n.slide) o.frequency.exponentialRampToValueAtTime(hz, at + (s.drop ? 0.05 : 0.09));
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  if (s.hold) { g.gain.setValueAtTime(peak, Math.max(at + attack, end - 0.05)); g.gain.linearRampToValueAtTime(0, end); }
  else { g.gain.exponentialRampToValueAtTime(peak * 0.07, end - Math.min(0.05, long * 0.2)); g.gain.linearRampToValueAtTime(0, end); }
  o.connect(g).connect(out);
  o.onended = () => g.disconnect();
  o.start(at); o.stop(end);
}

// ---------------------------------------------------------------- when they play

/** The numbers 3, 2, 1 have sounds of their own. */
const COUNT = 3.2;
/** From here on the clock ticks and drums. */
const SQUEEZE = 5.5;
/** What a match sounds like now, or null when the music should be silent. */
export function sceneOf(s: Pick<GolfState, "phase" | "timer" | "stage" | "left" | "hole" | "course">, first: boolean, seed: number): Scene | null {
  const at = { hole: s.hole, last: s.hole >= s.course.split(",").length - 1, up: false, seed };
  if (s.phase === "results") return { ...at, part: "end" };
  if (s.phase === "countdown") return s.timer > COUNT ? { ...at, part: "card" } : null;
  if (s.phase !== "playing") return null;
  if (s.stage === STAGE.look) return s.hole ? { ...at, part: "look" } : null;
  if (s.stage === STAGE.place || s.stage === STAGE.show) return { ...at, part: "look" };
  if (s.stage === STAGE.over) return { ...at, part: "over", up: first };
  return { ...at, part: s.left < SQUEEZE ? "squeeze" : first ? "rush" : "play", up: first };
}
/** A number that every device finds by itself. Luck decides who stands where on the first hole, and everybody sees the same. */
export function seedOf(players: Iterable<[string, { x: number; y: number; inGame: boolean }]>): number {
  let h = 7;
  for (const text of [...players].filter(([, p]) => p.inGame).map(([id, p]) => `${id} ${p.x} ${p.y}`).sort()) for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  // The last digits of such a sum hardly change by themselves.
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0;
}

/** Beats are planned this far ahead, so that a slow picture does not make them late. */
const AHEAD = 0.25;
/** Seconds of silence before the first beat, because the card, the GO and the fanfare of the winner go first. */
const WAIT: Record<Part, number> = { card: 0.9, look: 0.15, play: 0.55, rush: 0.1, squeeze: 0.1, over: 0.2, end: 2.7 };
/** These come once, or not at all. */
const ONCE: Part[] = ["over", "end"];
interface Mixer { out: GainNode; fader: GainNode; nodes: AudioNode[] }

/** Plans the notes just before they sound. */
export class GolfMusic {
  private scene: Scene | null = null;
  private seed = 0;
  private phase = "";
  private mix: Mixer | null = null;
  /** When the next beat is, and which one of this part. */
  private next = 0;
  private beat = 0;
  private missed = false;

  /** Fades out what sounds now, and what was already planned with it. */
  quiet(fade = 0.012, at = 0): void {
    if (!this.mix) return;
    const { fader, nodes } = this.mix, now = fader.context.currentTime, from = Math.max(now, at);
    fader.gain.setTargetAtTime(0, from, fade);
    setTimeout(() => { for (const n of nodes) n.disconnect(); }, (from - now) * 1000 + fade * 8000);
    this.mix = null;
  }

  /** Call every frame. */
  follow(state: GolfState, audible: boolean): void {
    // Everybody stands still in the countdown, so that is when the match gets its number.
    if (state.phase !== this.phase) { if (state.phase === "countdown" || !this.phase || this.phase === "lobby") this.seed = seedOf(state.players); this.phase = state.phase; }
    this.update(sceneOf(state, [...state.players.values()].some((p) => p.came === 1), this.seed), audible);
  }

  update(scene: Scene | null, audible: boolean): void {
    const was = this.scene, fresh = !!scene && (!was || was.part !== scene.part || was.hole !== scene.hole || was.seed !== scene.seed);
    this.scene = scene;
    if (!scene) { this.quiet(0.12); return; }
    if (fresh) { this.missed = false; if (scene.part === "end") this.quiet(0.12); }
    const s = audible && volume.value > 0 && audioState() === "running" ? speaker(0, "music") : null;
    if (!s) { this.quiet(); this.missed = ONCE.includes(scene.part); return; }
    if (this.missed) return;
    const now = s.c.currentTime, first = scene.part === "rush" ? -1 : 0;
    if (!this.mix) {
      this.mix = this.open(s.c, s.to);
      this.next = now + (fresh ? WAIT[scene.part] : 0.3);
      // After a silence it goes on with a whole bar.
      this.beat = fresh ? first : Math.ceil(this.beat / 4) * 4;
    } else if (fresh) {
      this.beat = first;
      // Notes of the old key do not ring through the new one.
      if (was && keyOf(was) !== keyOf(scene)) { this.quiet(0.02, this.next); this.mix = this.open(s.c, s.to); }
    }
    const beat = 60 / tempoOf(scene);
    while (this.next < now - 0.03) { this.next += beat; this.beat++; }
    for (; this.next < now + AHEAD; this.next += beat, this.beat++) {
      const bar = Math.floor(this.beat / 4), from = this.beat - bar * 4;
      for (const n of barOf(scene, bar)) if (n.at >= from && n.at < from + 1) strike(this.mix!.out, Math.max(now, this.next + (n.at - from) * beat), n, beat);
    }
  }

  /** Everything goes through one fader, with a short echo as if there is a hedge around the course. */
  private open(c: AudioContext, to: AudioNode): Mixer {
    const fader = c.createGain(), out = c.createGain(), delay = c.createDelay(1), back = c.createGain(), wet = c.createGain();
    delay.delayTime.value = 0.23; back.gain.value = 0.2; wet.gain.value = 0.16;
    out.gain.value = LEVEL;
    out.connect(fader).connect(to);
    out.connect(delay).connect(wet).connect(fader);
    delay.connect(back).connect(delay);
    return { out, fader, nodes: [fader, out, delay, back, wet] };
  }
}
