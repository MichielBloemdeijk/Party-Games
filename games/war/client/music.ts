import { audioState, speaker, volume } from "../../../core/client/audio.ts";

type Voice = "keys" | "bass" | "pluck";
type Note = { at: number; pitch: number; duration: number; voice: Voice };
type Part = "map" | "rush" | "victory";

// Two bars in C. The same leap up from G starts both the question and its answer.
const hook = [[0, 67], [0.75, 72], [1.5, 76], [2.5, 74], [3, 72], [4, 69], [4.75, 72], [5.5, 79], [6.5, 76], [7, 74]];
const answer = [[8, 67], [8.75, 72], [9.5, 76], [10, 79], [10.5, 81], [11.5, 79], [12, 76], [12.5, 74], [13, 72], [14, 67], [14.5, 72], [15, 79]];

/** Times are in beats on paper, seconds on the audio clock. Leave the last second to the bell. */
export function score(part: Part): Note[] {
  const rush = part === "rush", beat = 60 / (rush ? 120 : 90), notes: Note[] = [];
  const add = (voice: Voice, length: number, line: number[][]) => {
    for (const [at, pitch] of line) notes.push({ at: at * beat, pitch, duration: length * beat, voice });
  };
  if (part === "victory") {
    // The map's opening leap resolves on a high C, with both hands together.
    add("keys", 0.82, [...hook.slice(0, 3), [2.25, 79], [3, 76], [3.5, 79]]);
    add("bass", 1.55, [[0, 48], [2, 43]]);
    add("pluck", 0.36, [[1.75, 72], [2.5, 74], [3.25, 76]]);
    add("keys", 2.4, [[4, 76], [4, 79], [4, 84]]);
    add("bass", 2.4, [[4, 48]]);
    return notes.sort((a, b) => a.at - b.at);
  }
  add("keys", 0.94, rush ? [...hook, ...answer] : [...hook, [8, 72]]);
  add("bass", 1.8, [[0, 48], [2, 43], [4, 41], [6, 43]]);
  if (rush) {
    add("bass", 0.92, [[8, 45], [9, 52], [10, 41], [11, 48], [12, 43], [13, 50], [14, 48], [15, 36]]);
    add("pluck", 0.42, [[0.5, 64], [1.5, 67], [2.5, 62], [3.5, 67], [4.5, 60], [5.5, 65], [6.5, 62], [7.5, 67],
      [8.5, 64], [9.5, 69], [10.5, 65], [11.5, 69], [12.5, 67], [13.5, 71], [14.5, 64]]);
  } else add("bass", 2, [[8, 48]]);
  return notes.sort((a, b) => a.at - b.at);
}
const parts = { map: score("map"), rush: score("rush"), victory: score("victory") };
const replies = [72, 76, 79, 81, 84, 79, 76, 74];

/** One warm, rounded attack per key. A little second harmonic keeps the bass audible on phones. */
function strike(out: GainNode, at: number, pitch: number, length: number, voice: Voice): void {
  const c = out.context, hz = 440 * 2 ** ((pitch - 69) / 12);
  const gain = c.createGain(), peak = voice === "keys" ? 0.078 : voice === "bass" ? 0.06 : 0.034;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + (voice === "bass" ? 0.022 : 0.007));
  gain.gain.exponentialRampToValueAtTime(peak * 0.47, at + length * 0.28);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(out);
  const play = (frequency: number, to: AudioNode) => {
    const o = c.createOscillator();
    o.frequency.value = frequency;
    o.connect(to);
    o.start(at);
    o.stop(at + length);
  };
  play(hz, gain);
  const overtone = c.createGain();
  overtone.gain.value = voice === "bass" ? 0.55 : 0.19;
  overtone.connect(gain);
  play(hz * (voice === "keys" ? 2.006 : 2), overtone);
}

/** Schedule just ahead of the picture. A late phone skips missed notes instead of playing a burst. */
export class MapMusic {
  private part?: Part;
  private start?: number;
  private index = 0;
  private clock = -1;
  private reply = 0;
  private out?: GainNode;
  private level = 0;

  quiet(): void {
    if (!this.out) return;
    this.out.gain.setTargetAtTime(0, this.out.context.currentTime, 0.008);
    this.out = undefined;
  }

  update(choosing: boolean, clock: number, audible: boolean, won = false): void {
    const part = won ? "victory" : !choosing ? undefined : clock >= 0 && clock <= 10 ? "rush" : "map";
    if (this.part !== part) {
      this.quiet();
      this.part = part;
      this.index = this.reply = 0;
      this.start = undefined;
    }
    if (!part || !audible || volume.value <= 0 || audioState() !== "running") { this.quiet(); return; }
    if (this.level !== volume.value) this.quiet();
    if (!this.out) {
      const s = speaker(0, "music");
      if (!s) return;
      this.out = s.c.createGain();
      this.out.connect(s.to);
      this.level = volume.value;
    }
    const now = this.out.context.currentTime;
    // The first double ring gets a second alone. The server may skip seconds after sleep.
    const downbeat = now + clock - 9;
    if (this.start === undefined) this.start = part === "rush" ? downbeat : now + 0.08;
    else if (part === "rush" && clock !== this.clock && Math.abs(this.start - downbeat) > 0.2) this.start = downbeat;
    this.clock = clock;
    const line = parts[part];
    while (this.index < line.length && this.start + line[this.index].at <= now + 0.16) {
      const { at, pitch, duration, voice } = line[this.index++], time = this.start + at;
      if (time >= now - 0.05) strike(this.out, Math.max(time, now), pitch, duration, voice);
    }
  }

  /** Friends and bots answer the tune, even if a long discussion outlasts the opening bars. */
  ready(): void {
    if (this.out && this.part === "map") strike(this.out, this.out.context.currentTime, replies[this.reply++ % replies.length], 0.28, "pluck");
  }
}
