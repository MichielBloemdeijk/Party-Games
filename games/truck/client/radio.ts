import { urgency } from "../../../core/client/round-score.ts";
import { speaker } from "../../../core/client/audio.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import type { TruckState } from "../schema.ts";
import { brass, fade, note, reed, sine, soft, sounds, type Sheet } from "./synth.ts";

type Tool = "bass" | "banjo" | "box" | "keys" | "horn" | "whistle" | "twang" | "kick" | "snare" | "hat" | "clap" | "strings" | "static" | "dj";
/** Every instrument plays one note, and other notes are the same one, faster or slower. */
const AT = 60;
const TOOLS: Record<Tool, [number, (s: Sheet) => void]> = {
  bass: [0.7, (s) => s.tone(0, 0.65, note(AT - 24), fade(0.8, 0.13), soft).tone(0, 0.2, note(AT - 12), fade(0.25, 0.03), reed).air(0, 0.01, 300, 2000, 0.3)],
  banjo: [0.7, (s) => s.tone(0, 0.6, note(AT), fade(0.5, 0.055), reed).tone(0, 0.5, note(AT) * 2.003, fade(0.3, 0.04), reed).tone(0, 0.3, note(AT) * 3.01, fade(0.16, 0.025), sine).air(0, 0.008, 1500, 7000, 0.5)],
  box: [1.6, (s) => s.tone(0, 1.55, note(AT) * 0.997, (t) => 0.28 * Math.min(1, t * 26), reed).tone(0, 1.55, note(AT) * 1.004, (t) => 0.28 * Math.min(1, t * 26), reed).tone(0, 1.55, note(AT + 12), (t) => 0.12 * Math.min(1, t * 26), reed)],
  keys: [1.6, (s) => s.tone(0, 1.5, note(AT), fade(0.6, 0.3), sine).tone(0, 0.9, note(AT) * 2, fade(0.16, 0.16), sine).tone(0, 0.2, note(AT) * 7.02, fade(0.1, 0.03), sine)],
  horn: [1.4, (s) => s.tone(0, 1.35, (t) => note(AT) * (1 - 0.03 * Math.exp(-t * 40) + (t > 0.25 ? 0.006 * Math.sin(t * 34) : 0)), (t) => 0.4 * Math.min(1, t * 34) * (0.7 + 0.3 * Math.exp(-t * 6)), brass)],
  whistle: [1.4, (s) => s.tone(0, 1.35, (t) => note(AT + 12) * (1 - 0.05 * Math.exp(-t * 32) + (t > 0.16 ? 0.011 * Math.sin(t * 36) : 0)), (t) => 0.5 * Math.min(1, t * 22), sine).air(0, 1.35, 1400, 3600, 0.05)],
  twang: [1.5, (s) => s.tone(0, 1.4, (t) => note(AT - 12) * (1 + 0.012 * Math.exp(-t * 16)), (t) => 0.55 * 0.5 ** (t / 0.22) * (0.8 + 0.2 * Math.sin(t * 38)), reed).tone(0, 0.5, note(AT), fade(0.2, 0.08), reed)],
  kick: [0.35, (s) => s.tone(0, 0.32, (t) => 48 + 90 * Math.exp(-t * 34), fade(1, 0.055), sine)],
  snare: [0.3, (s) => s.air(0, 0.25, 900, 7000, fade(0.8, 0.032)).tone(0, 0.12, 196, fade(0.5, 0.025), sine)],
  hat: [0.12, (s) => s.air(0, 0.1, 5500, 12000, fade(0.8, 0.012))],
  clap: [0.3, (s) => { for (const at of [0, 0.011, 0.023]) s.air(at, 0.22, 900, 4200, fade(0.6, at > 0.02 ? 0.03 : 0.004)); }],
  strings: [2.2, (s) => { for (const k of [0.994, 1, 1.007]) s.tone(0, 2.1, note(AT) * k, (t) => 0.2 * Math.min(1, t * 9), reed); }],
  static: [0.5, (s) => s.air(0, 0.5, 700, 6000, () => 0.35 + 0.4 * Math.random()).tone(0, 0.5, (t) => 900 + 2400 * Math.abs(Math.sin(t * 9)), 0.1, sine)],
  // Somebody talks between two songs. You never quite hear what about.
  dj: [2.6, (s) => { let t = 0.05; while (t < 2.3) { const long = 0.08 + Math.random() * 0.13, p = 112 + Math.random() * 62, up = 0.8 + Math.random() * 0.7, k = 2 + Math.floor(Math.random() * 6); s.tone(t, long, (q) => p * (1 + (up - 1) * q * 3), (q) => 0.5 * Math.sin((q / long) * 3.14), (a) => reed(a) * 0.5 + Math.sin(a * k) * 0.5 + Math.sin(a * (k + 1)) * 0.3); t += long + (Math.random() < 0.18 ? 0.17 : 0.012); } }],
};
const LOUD: Record<Tool, number> = { bass: 0.8, banjo: 0.42, box: 0.24, keys: 0.36, horn: 0.34, whistle: 0.3, twang: 0.62, kick: 0.85, snare: 0.36, hat: 0.13, clap: 0.32, strings: 0.16, static: 0.3, dj: 0.42 };

/** A song: chords of a bar each (steps of the scale), melodies in eighths ("." is silence, "-" holds), and who plays along how. */
interface Song { bpm: number; key: number; scale: number[]; swing?: number; loud?: number; bars: string; lead: Tool; second: Tool; tune: string[]; band: "polka" | "grass" | "blues" | "west" | "disco" }
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10];
export const SONGS: Record<string, Song> = {
  // Day: windows down, elbow out
  crate: { bpm: 126, key: 55, scale: MAJOR, band: "polka", lead: "whistle", second: "box", bars: "1 1 4 1 1 1 5 5 1 1 4 1 4 5 1 1", tune: ["5 . 5 6 5 - 3 .", "5 . 5 6 5 - 3 .", "6 . 6 8 6 - 4 .", "5 - - - 3 4 5 .", "5 . 5 6 5 - 3 .", "5 . 8 . 7 - 6 .", "5 . 4 . 2 . 4 .", "5 - - - . . . .", "8 . 8 9 8 - 5 .", "8 . 8 9 8 - 5 .", "6 . 8 . 10 . 8 .", "9 - 8 - 5 - - .", "6 8 . 6 5 . 4 .", "5 6 5 4 2 . 7 .", "8 . 5 . 3 . 5 .", "8 - . 8 8 . . ."] },
  // The same road, one gear higher
  late: { bpm: 152, loud: 1.2, key: 57, scale: MAJOR, band: "grass", lead: "banjo", second: "whistle", bars: "1 1 4 1 1 1 5 5 6 4 1 5 6 4 5 1", tune: ["1 3 5 8 5 3 5 6", "8 6 5 3 1 2 3 5", "4 6 8 11 8 6 8 10", "8 5 3 5 1 2 3 .", "1 3 5 8 5 3 5 6", "8 10 8 6 5 3 1 3", "2 4 5 7 9 7 5 4", "5 - 7 - 9 - 7 .", "10 . 10 8 10 . 8 .", "11 . 11 10 8 . 6 .", "10 8 5 8 10 8 5 8", "9 7 5 7 9 11 9 7", "10 . 10 8 10 . 12 .", "11 10 8 6 4 6 8 10", "9 7 5 4 2 4 5 7", "8 . 8 5 8 . . ."] },
  // Night: nobody on the road but you and a giraffe
  owl: { bpm: 88, loud: 1.25, key: 53, scale: DORIAN, swing: 0.62, band: "blues", lead: "horn", second: "keys", bars: "1 4 1 1 4 4 1 1 5 4 1 5 1 4 1 1", tune: [". . 5 7 8 - 7 5", "6 - 4 - . . . .", ". . 5 7 8 - 10 9", "8 - - 5 - . . .", ". . 11 - 10 8 7 6", "8 - 6 - - . . .", ". 5 7 5 3 - 1 .", ". . . . . . 3 4", "5 - 5 7 9 - 7 .", "8 - 6 4 6 - . .", "5 . 3 . 1 - - .", ". . 2 . 5 . 7 .", ". . 8 7 8 - 5 3", "4 - 6 - 8 - - .", "7 5 3 1 - - - .", ". . . . . . . ."] },
  // Storm: two trucks at noon, one of them full of jelly
  duel: { bpm: 112, key: 52, scale: MINOR, band: "west", lead: "whistle", second: "twang", bars: "1 1 6 7 1 1 7 1 4 4 1 1 6 7 1 1", tune: ["1 - . 5 - 4 3 4", "5 - - - . . . .", "6 - . 8 - 7 6 5", "7 - - - 5 - - .", "1 - . 5 - 4 3 4", "5 - 8 - 10 - 9 8", "7 - 9 - 7 - 5 .", "8 - - - - . . .", "8 - . 8 11 - 10 9", "8 - 6 - 4 - . .", "5 - . 5 8 - 7 5", "3 - - - . . 1 3", "6 - 8 - 10 - 8 .", "9 - 7 - 11 - 9 .", "8 - - - - - 5 .", "8 - . . 1 . 1 ."] },
  // For whoever pulls the golden one
  ball: { bpm: 118, loud: 0.85, key: 57, scale: MINOR, band: "disco", lead: "strings", second: "horn", bars: "1 1 4 4 6 7 1 1 1 1 4 4 6 7 1 5", tune: ["8 - - 7 8 - 10 -", "9 8 7 - 5 - - .", "8 - - 7 8 - 11 -", "10 9 8 - 6 - - .", "10 - 8 - 6 - 8 -", "9 - 7 - 11 - 9 -", "8 - - - 12 - - -", "8 . 8 . 8 . . .", "12 - 10 - 8 - 7 8", "10 - 8 - 5 - - .", "11 - 10 - 8 - 6 8", "11 - - - 8 - - .", "13 - 12 - 10 - 8 -", "14 - 12 - 11 - 9 -", "15 - - - - - 12 -", "9 . 9 . 9 . 7 ."] },
};
const STAGE: Record<string, string[]> = { dusk: ["crate", "late"], rush: ["late", "crate"], night: ["owl", "duel"], storm: ["duel", "late"] };

/** The radio in your cab. It plays what fits the shift, and a goose behind the wheel keeps changing the station. */
export class Radio {
  constructor() { roundMusic.own(() => this.silence()); }
  /** What plays now. */
  song = ""; loud = 0.57;
  private tools: Partial<Record<Tool, AudioBuffer[]>> = {}; private box: GainNode | null = null; private bar = 0; private next = 0; private turn = 0; private stage = ""; private asked = ""; private bend = 0; private goose = 0;
  private silence(): void {
    // The rest of the bar is already scheduled. A new fader leaves it behind.
    if (!this.box) return;
    this.box.gain.setTargetAtTime(0, this.box.context.currentTime, 0.015);
    this.box = null;
    this.next = this.bar = 0; this.asked = "";
  }
  private open(): { c: AudioContext; to: GainNode } | null {
    const s = speaker(0, "music"); if (!s) return null;
    if (!this.box) {
      // It comes out of a small speaker in a door.
      const low = s.c.createBiquadFilter(), high = s.c.createBiquadFilter(), g = s.c.createGain(); low.type = "highpass"; low.frequency.value = 95; high.type = "lowpass"; high.frequency.value = 6200; g.gain.value = 0; g.connect(low).connect(high).connect(s.to); this.box = g;
    }
    return { c: s.c, to: this.box };
  }
  private hit(c: AudioContext, k: Tool, at: number, pitch = AT, long = 9, level = 1): void {
    const all = this.tools[k]; if (!all?.length || !this.box) return;
    const src = c.createBufferSource(), g = c.createGain(), v = LOUD[k] * level * (SONGS[this.song]?.loud ?? 1); src.buffer = all[Math.floor(Math.random() * all.length)]; src.playbackRate.value = 2 ** ((pitch - AT) / 12) * (1 - this.bend * 0.12);
    g.gain.setValueAtTime(v, at); if (long < 9) { g.gain.setValueAtTime(v, at + long * 0.8); g.gain.linearRampToValueAtTime(0, at + long); src.start(at); src.stop(at + long + 0.01); } else src.start(at);
    if (this.bend > 0.2) src.playbackRate.linearRampToValueAtTime(2 ** ((pitch - AT) / 12), at + 0.4);
    src.connect(g).connect(this.box);
  }
  /** A hard hit: the tape slips. */
  knock(hard: number): void { this.bend = Math.min(1, this.bend + hard); }
  /** Another song, with the noise in between. */
  skip(): void { this.turn++; this.asked = ""; }
  /** `on` is how much of it you hear. `gold`: you pull the golden one. `goose`: somebody else has the button. */
  update(state: TruckState, on: number, gold: boolean, goose: boolean, dt: number): void {
    // Prepare the instruments once, while there is still a start card or a lobby.
    if (!this.tools.bass && speaker()) {
      for (const [k, [long, make]] of Object.entries(TOOLS) as [Tool, [number, (s: Sheet) => void]][]) this.tools[k] = sounds(long, (q) => { make(q); q.top(0.8); }, k === "dj" ? 3 : 1);
    }
    this.bend = Math.max(0, this.bend - dt * 0.9);
    const s = on && this.loud > 0 && roundMusic.allowed() ? this.open() : null;
    if (!s) return this.silence();
    const now = s.c.currentTime;
    s.to.gain.setTargetAtTime(on * this.loud, now, 0.35);
    if (goose) { if ((this.goose -= dt) < 0) { this.goose = 1.1 + Math.random() * 0.9; this.turn += 1 + Math.floor(Math.random() * 3); this.asked = ""; } } else this.goose = 0.4;
    const rush = state.phase === "playing" && state.stage === "shift" ? urgency(state.clock) : 0;
    const stage = gold ? "gold" : (state.weather in STAGE ? state.weather : "dusk"); if (stage !== this.stage) { this.stage = stage; this.turn = 0; this.asked = ""; }
    const all = goose ? Object.keys(SONGS) : gold ? ["ball"] : STAGE[stage], name = all[this.turn % all.length];
    if (name !== this.asked) {
      this.asked = name; this.song = name; const at = Math.max(now + 0.03, goose ? now + 0.03 : this.next); this.hit(s.c, "static", at, AT + Math.random() * 6);
      if (!rush && !goose && this.next) { this.hit(s.c, "dj", at + 0.45); this.next = at + 3.2; } else this.next = at + 0.42;
      this.bar = goose ? Math.floor(Math.random() * 12) : 0;
    }
    if (this.next < now - 0.5) this.next = now + 0.05;
    const song = SONGS[this.song]; while (this.next < now + 0.3) { this.next += this.play(s.c, song, this.bar, this.next, rush); if (++this.bar >= song.tune.length * 2) { this.turn++; this.bar = 0; this.asked = all.length > 1 ? "" : this.asked; break; } }
  }
  private play(c: AudioContext, S: Song, bar: number, at: number, rush: number): number {
    const n = S.tune.length, b = bar % n, again = bar >= n, half = 30 / (S.bpm * (1 + rush * 0.09)), swing = S.swing ?? 0.5, when = (e: number) => at + (Math.floor(e / 2) * 2 + (e % 2 ? swing * 2 : 0)) * half, pitch = (step: number) => S.key + S.scale[(((step - 1) % 7) + 7) % 7] + 12 * Math.floor((step - 1) / 7), chord = Number(S.bars.split(" ")[b]), root = pitch(chord) - (chord > 4 ? 12 : 0), three = [pitch(chord), pitch(chord + 2), pitch(chord + 4)], hit = (k: Tool, e: number, p?: number, long?: number, level = 1) => this.hit(c, k, when(e), p, long, level), last = b % 8 === 7;
    // The second time another instrument has the tune, and the first one answers above it.
    const parts = S.tune[b].split(" "); parts.forEach((q, e) => { if (q === "." || q === "-") return; let long = 1; while (parts[e + long] === "-") long++; const p = pitch(Number(q)); hit(again ? S.second : S.lead, e, p, long * half * 0.95, 1); if (again && b >= 8) hit(S.lead, e, pitch(Number(q) + 2), long * half * 0.95, 0.6); });
    if (S.band === "polka" || S.band === "grass") {
      const low = [root, pitch(chord + 4) - 12]; [0, 4].forEach((e, i) => hit("bass", e, low[i] + (low[i] < 50 ? 12 : 0), half * 2.4)); if (last) { hit("bass", 6, root + 2 + (root < 50 ? 12 : 0), half); hit("bass", 7, root + 4 + (root < 50 ? 12 : 0), half); }
      for (const e of [2, 6]) { for (const p of three) hit(S.band === "polka" ? "box" : "banjo", e, p, half * 0.8, 0.8); hit("snare", e, AT, 9, 0.8); }
      hit("kick", 0); hit("kick", 4); for (let e = 0; e < 8; e++) hit("hat", e, AT, 9, e % 2 ? 1 : 0.5);
      if (S.band === "polka" && again) for (let e = 0; e < 8; e++) hit("banjo", e, three[[0, 1, 2, 1, 0, 2, 1, 2][e]] + (e === 5 ? 12 : 0), 9, 0.55);
      if (last) for (const e of [4, 5, 6, 7]) hit("snare", e, AT, 9, 0.35 + e * 0.07);
    } else if (S.band === "blues") {
      [root, three[1] - 12, three[2] - 12, three[2] - 10].forEach((p, i) => hit("bass", i * 2, p < 45 ? p + 12 : p, half * 1.8)); for (const e of [1, 4]) for (const p of [...three, pitch(chord + 6)]) hit("keys", e, p, 9, 0.5);
      for (const e of [0, 2, 3, 4, 6, 7]) hit("hat", e, AT - 4, 9, e % 2 ? 0.7 : 1.2); hit("snare", 2, AT, 9, 0.28); hit("snare", 6, AT, 9, 0.34); hit("kick", 0, AT, 9, 0.7); if (b % 2) hit("kick", 5, AT, 9, 0.4);
    } else if (S.band === "west") {
      for (const e of [0, 3, 4, 6, 7]) hit("bass", e, root + (e === 4 ? 7 : 0) + (root < 45 ? 12 : 0), half * 0.9, e % 2 ? 0.7 : 1); for (const e of [2, 6]) for (const p of three) hit("twang", e, p + 12, half * 1.4, 0.26);
      // Hooves
      for (const e of [0, 3, 4, 7]) hit("clap", e, AT + 14, 9, 0.35); hit("kick", 0); hit("kick", 4, AT, 9, 0.8); hit("snare", 2, AT, 9, 0.6); hit("snare", 6, AT, 9, 0.7); for (const p of three) if (again) hit("strings", 0, p, half * 7.6, 0.7);
    } else {
      for (let e = 0; e < 8; e++) hit("bass", e, root + (e % 2 ? 12 : 0), half * 0.8, 0.85); for (let e = 0; e < 8; e += 2) { hit("kick", e); hit("hat", e + 1, AT - 3, 9, 2); } hit("clap", 2); hit("clap", 6); for (const e of [1, 3, 5, 7]) for (const p of three) hit("keys", e, p + 12, half * 0.7, 0.4);
    }
    // Change tempo on bar lines so even a new station stays in time.
    if (rush) for (const e of rush === 1 ? [3, 7] : [1, 3, 5, 6, 7]) hit("clap", e, AT + 4, 9, 0.75);
    return 8 * half;
  }
}
