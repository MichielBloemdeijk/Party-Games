import type * as THREE from "three";
import { crowded, makeSounds, play, playSound, speaker, volume } from "../../../core/client/audio.ts";
import { renderCue, type Cue } from "../../../core/client/cue.ts";
import { sounds as kit } from "../../../core/client/game-sounds.ts";
import { stageOf } from "../drive.ts";
import type { Fx, RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Track } from "../track.ts";
import type { Cars } from "./cars/index.ts";
import { RaceMusic, moodOf } from "./music.ts";
import type { Seen } from "./seen.ts";

// Everything you hear. An electric car has no roar: it sings. The tone goes up with your speed, and how hard it works makes it fuller.
// Below that you hear the road, the tyres and the wind, and all of it is made here.

type Kind = "beep" | "click" | "stage" | "kick" | "kick2" | "kick3" | "chirp" | "perfect" | "good" | "cough" | "siren" | "pop" | "wind" | "tick" | "splash" | "pad" | "surge" | "box" | "item" | "use" | "bump" | "scrape" | "land" | "wing" | "lap" | "best" | "last" | "pass" | "passed" | "back" | "trick" | "saved" | "finish" | "cell" | "shove" | "honk";
const TAU = Math.PI * 2, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** How high every kind of car sings. */
const VOICE: Record<string, number> = { comet: 1, badger: 0.8, wasp: 1.2, otter: 0.9 };
/** Who may speak when several things happen at once. */
const FIRST: Partial<Record<Kind, number>> = { finish: 6, last: 5, best: 4, lap: 3, pass: 2, passed: 2, back: 2, trick: 2, box: 1, item: 1 };
/** Cars of others that you can hear at the same time. */
const OTHERS = 3;

/** What sounds as long as you drive. */
interface Bed {
  stop(): void;
  tones: OscillatorNode[]; low: BiquadFilterNode; hum: GainNode; body: GainNode; thin: GainNode; wind: BiquadFilterNode; air: GainNode; road: BiquadFilterNode; ground: GainNode; squeal: GainNode; bandA: BiquadFilterNode; bandB: BiquadFilterNode; rattle: OscillatorNode; kerb: GainNode; jet: GainNode; jetBand: BiquadFilterNode; jetTone: OscillatorNode; jetSing: GainNode; crowd: GainNode; charge: OscillatorNode; charging: GainNode;
  others: { id: string; tone: OscillatorNode; second: OscillatorNode; band: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; noise: GainNode; near: number }[];
}

export class Sounds {
  private made: Partial<Record<Kind, AudioBuffer[]>> = {}; private bed: Bed | null = null; private stage = 0; private wing = false; private t = 0; private last = 0; private cheer = 0; private gust = 0;
  private list: readonly Seen[] = []; private cars: Cars | null = null; private track: Track | null = null; private camera: THREE.Camera | null = null;
  private state: RaceState | null = null; private me = ""; private content: Content | null = null; readonly music = new RaceMusic(); private spoke = 0; private rank = 0; private ticks = 99; private toy = 0; private siren = 0; private drifts = false; private fading = 1; private run = 0; private ran = 0;

  /** Call after initAudio. */
  make(): void {
    /** Adds up partials and noise. `f` gives the pitch at 0..1, `shape` how loud it is there. */
    const sound = (long: number, f: (t: number) => number, shape: (t: number) => number, o: { parts?: number[]; noise?: (t: number) => number; dull?: (t: number) => number } = {}) => (rate: number) => {
      const n = Math.floor(rate * long), d = new Float32Array(n), parts = o.parts ?? [1, 0.25], off = 1 + (Math.random() - 0.5) * 0.02; let ph = 0, low = 0;
      for (let i = 0; i < n; i++) { const t = i / n; ph += (f(t) * off) / rate; let v = 0; for (let k = 0; k < parts.length; k++) v += Math.sin(ph * TAU * (k + 1)) * parts[k]; low += (Math.random() * 2 - 1 - low) * (o.dull ? o.dull(t) : 1); d[i] = (v * 0.5 + low * (o.noise ? o.noise(t) : 0)) * shape(t); } return d;
    };
    /** Notes one after the other, each with its own start and length in seconds. */
    const notes = (long: number, list: [number, number, number, number?][], parts = [1, 0.35, 0.12]) => (rate: number) => { const n = Math.floor(rate * long), d = new Float32Array(n); for (const [hz, from, time, loud = 1] of list) { const a = Math.floor(from * rate); for (let i = a; i < n; i++) { const s = (i - a) / rate; if (s > time * 3) break; const e = Math.min(1, s * 220) * Math.exp((-s * 3) / time); for (let k = 0; k < parts.length; k++) d[i] += Math.sin(TAU * hz * (k + 1) * s) * parts[k] * e * 0.36 * loud; } } return d; };
    const hit = (p: number) => (t: number) => Math.min(1, t * 90) * (1 - t) ** p, flat = (t: number) => Math.min(1, t * 50) * Math.min(1, (1 - t) * 9), swell = (t: number) => Math.min(1, t * 9) * (1 - t) ** 1.5, up = (a: number, b: number) => (t: number) => a * (b / a) ** Math.min(1, t * 1.25);
    const impact = (cue: Cue, variants = 2) => makeSounds((rate) => renderCue(cue, rate), variants);
    this.made = {
      beep: makeSounds(sound(0.2, () => 523, flat, { parts: [1, 0.3, 0.12] }), 1),
      // The start: a chord that opens up for a good one, and a cough of the motor for whoever was too early.
      perfect: makeSounds(notes(1.3, [[392, 0, 0.3, 0.7], [494, 0.05, 0.3, 0.7], [587, 0.1, 0.35, 0.8], [784, 0.15, 0.5], [988, 0.2, 0.6, 0.9], [1568, 0.26, 0.6, 0.5]]), 1), good: makeSounds(notes(0.6, [[494, 0, 0.16, 0.8], [740, 0.06, 0.26]]), 1),
      cough: makeSounds(sound(0.95, (t) => 88 - 40 * t + 18 * Math.sin(t * 60), (t) => Math.max(0, Math.sin(Math.min(1, t * 1.08) ** 1.35 * Math.PI * 4)) ** 0.7 * (1 - t * 0.6), { parts: [1, 0.7, 0.5, 0.35], noise: () => 0.9, dull: () => 0.18 }), 2),
      click: impact({ length: 0.079, notes: [[0, 960, 820, 0.014, 0.43, "metal"], [0.021, 570, 460, 0.011, 0.26]], noise: [0.51, 0.008, 3200, 670] }), stage: makeSounds(notes(0.34, [[784, 0, 0.12], [1568, 0.03, 0.16, 0.5]]), 2),
      // Three ways to leave a drift: a short puff, a whoosh with a fifth in it, and a bang with a whole chord behind it.
      kick: impact({ length: 0.36, notes: [[0, 197, 80, 0.046, 0.59], [0.023, 220, 520, 0.072, 0.33]], noise: [0.94, 0.075, 900, 3800] }), kick2: makeSounds(sound(0.6, (t) => up(196, 784)(t) * (1 + 0.012 * Math.sin(t * 90)), swell, { parts: [0.7, 0.2, 0.6, 0.15], noise: (t) => 1 * (1 - t), dull: (t) => 0.14 + 0.3 * Math.sin(t * Math.PI) }), 2),
      kick3: makeSounds((rate) => { const a = sound(0.95, up(98, 588), (t) => Math.min(1, t * 24) * (1 - t) ** 1.3, { parts: [1, 0.6, 0.5, 0.4, 0.3], noise: (t) => 0.8 * (1 - t), dull: (t) => 0.1 + 0.5 * t })(rate), b = notes(0.95, [[587, 0.05, 0.3, 0.5], [740, 0.09, 0.3, 0.5], [880, 0.13, 0.34, 0.5], [1175, 0.17, 0.5, 0.6]])(rate); for (let i = 0; i < a.length; i++) a[i] += b[i] ?? 0; return a; }, 2),
      chirp: impact({ length: 0.185, notes: [[0, 840, 620, 0.046, 0.34], [0.016, 380, 250, 0.034, 0.26]], noise: [0.92, 0.051, 3800, 680] }),
      // The Safety Car, somebody else's Toy Car: two tones, a pop, and a spring that winds up.
      siren: makeSounds(sound(1.5, (t) => (Math.floor(t * 4) % 2 ? 494 : 659), (t) => Math.min(1, t * 30) * Math.min(1, (1 - t) * 6) * (0.75 + 0.25 * Math.cos(t * 4 * TAU)), { parts: [1, 0.5, 0.35, 0.2] }), 1), pop: makeSounds(sound(0.2, (t) => 260 + 700 * t, hit(2.2), { parts: [1.1, 0.3], noise: (t) => 1.2 * (1 - t) ** 8, dull: () => 0.8 }), 3),
      wind: makeSounds(sound(0.045, (t) => 1500 - 500 * t, hit(2), { parts: [0.6, 0.5, 0.3], noise: (t) => 0.7 * (1 - t), dull: () => 0.9 }), 4), tick: makeSounds(sound(0.13, (t) => 880 - 60 * t, hit(2.2), { parts: [1, 0.2, 0.3] }), 1),
      splash: impact({ length: 0.95, notes: [[0, 163, 62, 0.127, 0.88], [0.123, 350, 890, 0.068, 0.36], [0.244, 241, 411, 0.075, 0.39]], noise: [1.73, 0.188, 3400, 420], scatter: [11, 0.57, 530, 0.3, "rubber"] }),
      pad: makeSounds(sound(0.5, up(300, 1200), swell, { parts: [0.8, 0.3], noise: (t) => 0.8 * (1 - t), dull: () => 0.4 }), 2), surge: makeSounds(sound(1, (t) => 220 * 2 ** (Math.floor(t * 8) / 3) * (1 + 0.004 * Math.sin(t * 60)), (t) => Math.min(1, t * 30) * (1 - t) ** 0.9, { parts: [0.7, 0.35, 0.25], noise: (t) => 0.35 * t, dull: () => 0.5 }), 1),
      box: makeSounds(notes(0.4, [[988, 0, 0.09], [1319, 0.06, 0.12], [1976, 0.12, 0.14, 0.6]]), 1), item: makeSounds(notes(0.5, [[659, 0, 0.1], [880, 0.07, 0.1], [1319, 0.14, 0.2]]), 1), use: makeSounds(sound(0.34, up(420, 960), swell, { parts: [0.7, 0.3], noise: (t) => 0.7 * (1 - t), dull: () => 0.35 }), 2),
      // Light plastic and carbon, and nothing that sounds like a real crash.
      bump: impact({ length: 0.25, notes: [[0, 191, 75, 0.061, 0.86, "rubber"], [0.015, 370, 215, 0.024, 0.37, "wood"]], noise: [0.72, 0.021, 2500, 540] }), scrape: makeSounds(sound(0.5, (t) => 90 - 30 * t, hit(1.7), { parts: [0.5], noise: (t) => 1.7 * (0.6 + 0.4 * Math.sin(t * 190)), dull: (t) => 0.42 - 0.25 * t }), 3),
      land: impact({ length: 0.42, notes: [[0, 134, 54, 0.079, 0.94, "reed"], [0.024, 312, 127, 0.038, 0.28], [0.096, 174, 87, 0.06, 0.59, "rubber"]], noise: [0.77, 0.041, 1730, 370] }), wing: makeSounds(sound(0.26, (t) => 640 + 260 * t, hit(2.2), { parts: [0.25], noise: (t) => 0.9 * (1 - t), dull: (t) => 0.5 + 0.3 * t }), 2),
      lap: makeSounds(notes(0.7, [[784, 0, 0.16], [1175, 0.11, 0.3]]), 1), best: makeSounds(notes(0.9, [[784, 0, 0.12], [988, 0.08, 0.12], [1175, 0.16, 0.12], [1568, 0.24, 0.36]]), 1), last: makeSounds(notes(1.1, [[784, 0, 0.14], [784, 0.16, 0.14], [784, 0.32, 0.14], [1175, 0.48, 0.4]], [1, 0.5, 0.3, 0.15]), 1),
      pass: makeSounds(notes(0.32, [[660, 0, 0.08], [990, 0.06, 0.14]]), 1), passed: makeSounds(notes(0.32, [[520, 0, 0.08], [390, 0.07, 0.14]]), 1), back: makeSounds(notes(0.8, [[523, 0, 0.12], [659, 0.08, 0.12], [784, 0.16, 0.12], [1046, 0.24, 0.3]]), 1), trick: makeSounds(notes(0.5, [[1175, 0, 0.08], [1480, 0.06, 0.08], [1760, 0.12, 0.2]]), 1),
      cell: makeSounds(notes(0.16, [[1318, 0, 0.05], [1976, 0.025, 0.07, 0.6]]), 2), honk: makeSounds(sound(0.42, (t) => (t < 0.36 || t > 0.46 ? 392 : 380), (t) => (t > 0.36 && t < 0.46 ? 0 : Math.min(1, t * 60) * Math.min(1, (1 - t) * 14)), { parts: [0.7, 0.5, 0.45, 0.3, 0.2] }), 1),
      shove: makeSounds(sound(0.4, (t) => 130 - 60 * t + 500 * Math.max(0, t - 0.3), (t) => Math.min(1, t * 90) * (1 - t) ** 1.7, { parts: [1.1, 0.5, 0.3], noise: (t) => 1.8 * (1 - t) ** 3, dull: (t) => 0.4 - 0.2 * t }), 2),
      saved: makeSounds(sound(0.36, (t) => 240 + 260 * Math.sin(t * 9) * (1 - t), hit(1.8), { parts: [1, 0.2], noise: (t) => 0.6 * (1 - t) ** 6, dull: () => 0.5 }), 2), finish: makeSounds(notes(1.8, [[523, 0, 0.2], [659, 0.12, 0.2], [784, 0.24, 0.2], [1046, 0.36, 0.7], [1319, 0.36, 0.7, 0.6], [784, 0.36, 0.7, 0.6]]), 1),
    };
  }
  /** A little tune. Two at once is noise, so the most important one speaks. After your finish nothing else does. */
  private sing(k: Kind, gain: number): void { const now = performance.now(), n = FIRST[k] ?? 1; if ((now - this.spoke < 400 && n <= this.rank) || (this.rank === 6 && now - this.spoke < 4000)) return; this.spoke = now; this.rank = n; this.say(k, gain); }
  private say(k: Kind, gain: number, speed = 1): void { playSound(this.made[k] ?? [], crowded(gain) * LEVEL[k], speed, FIRST[k] || k === "perfect" || k === "good" ? 0 : 0.035); }

  event(f: Fx, get: (id: string) => Seen | undefined, me: string): void {
    if (f.k === "light") return this.say("beep", 1, 1);
    // In the first race the kit says GO. In the others this is the same sound.
    if (f.k === "go") { const s = this.state, first = s && s.race === 0 && (this.content?.modes[s.mode]?.countdown ?? 0) > 0; if (!first) kit.go(); return; }
    if (!("id" in f)) return;
    const a = get(f.id), b = get(me), mine = f.id === me, near = mine ? 1 : a && b ? clamp(1 - Math.hypot(a.x - b.x, a.y - b.y) / 55) ** 1.5 * 0.55 : 0;
    if (f.k === "last" || f.k === "finish") this.cheer = 1;
    if (near < 0.04 && !((f.k === "bump" || f.k === "shove" || f.k === "hit") && f.by === me) && !(f.k === "pass" && f.of === me)) return;
    switch (f.k) {
      case "wall": this.say("scrape", near * (0.35 + f.p * 0.65), 1.15 - f.p * 0.3); if (f.p > 0.3) this.say("bump", near * f.p, 0.8); break;
      case "bump": this.say("bump", Math.max(near, f.by === me ? 1 : 0) * (0.4 + f.p * 0.7), 1.1 - f.p * 0.25); break;
      case "shove": this.say("shove", f.by === me ? 1 : near); if (f.by === me) this.say("honk", 0.7, 1.1); break;
      case "cell": if (mine) { const now = performance.now(); this.run = now - this.ran < 900 ? Math.min(9, this.run + 1) : 0; this.ran = now; this.say("cell", 0.8, 2 ** ((this.run * 2) / 12)); } break;
      case "gold": if (mine) this.say("cell", 1, 1.5); this.say("kick", near * 0.6, 1.2); break;
      case "snap": this.say((["kick", "kick", "kick2", "kick3"] as const)[f.n], near * 0.9, 1.25); this.say("pad", near * 0.7, 1.1); break;
      case "alone": if (mine) this.say("item", 0.9, 1.2); break;
      case "drift": if (f.n) this.say((["kick", "kick", "kick2", "kick3"] as const)[f.n], near * (0.6 + f.n * 0.13)); break;
      case "start": if (mine) { if (f.t < 0) { this.say("cough", 1); this.say("bump", 0.8, 0.7); } else if (f.t < 0.22) this.say("perfect", 1); else this.say("good", 0.8); } break;
      case "safety": this.say("siren", mine ? 1 : 0.45); break;
      case "stopped": this.say("pop", near); break;
      case "land": this.say("land", near * (0.35 + f.p * 0.65), 1.1 - f.p * 0.2); break;
      case "pass": if (mine) this.sing("pass", 1); else if (f.of === me) this.sing("passed", 1); break;
      case "lap": if (mine) this.sing(f.best ? "best" : "lap", 1); break;
      case "sector": if (mine && f.best === 2) this.say("stage", 0.6, 1.5); break;
      case "finish": if (mine) { this.sing("finish", 1); if (f.n === 1) play("win", 0.8); } break;
      case "last": case "back": case "trick": case "box": case "item": if (mine) this.sing(f.k, 1); break;
      case "pad": case "surge": case "use": case "saved": this.say(f.k, near); break;
      case "hit": if (f.by === me && !mine) this.say("honk", 0.8); play("boom", near * 0.8, 0.9); this.say("bump", near, 0.7); break;
      case "fall": play("fall", near); break;
    }
  }

  /** Who is where, for the cars of the others and the audience. Every frame, before `update`. */
  hear(list: readonly Seen[], cars: Cars, track: Track, camera: THREE.Camera, state: RaceState | null = null, me = ""): void { this.state = state; this.me = me; this.list = list; this.cars = cars; this.track = track; this.camera = camera; }

  private start(c: AudioContext, out: AudioNode): Bed {
    const sources: AudioScheduledSourceNode[] = [], to = c.createGain();
    to.connect(out);
    const stop = () => {
      to.gain.setTargetAtTime(0, c.currentTime, 0.043);
      for (const source of sources) source.stop(c.currentTime + 0.31);
    };
    const gain = (into: AudioNode, value = 0) => { const g = c.createGain(); g.gain.value = value; g.connect(into); return g; }, filter = (type: BiquadFilterType, hz: number, q: number, into: AudioNode) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(into); return f; };
    const osc = (type: OscillatorType, into: AudioNode | AudioParam, hz = 100) => { const o = c.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(into as AudioNode); o.start(); sources.push(o); return o; };
    const buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Two loops of another length, so that you never hear them repeat.
    const noise = (into: AudioNode[], speed: number) => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.playbackRate.value = speed; for (const x of into) n.connect(x); n.start(0, speed); sources.push(n); };
    const hum = gain(to), low = filter("lowpass", 900, 0.6, hum), body = gain(to), thin = gain(to), air = gain(to), wind = filter("bandpass", 700, 0.5, air), ground = gain(to), road = filter("lowpass", 220, 0.7, ground), squeal = gain(to), bandA = filter("bandpass", 980, 7, squeal), bandB = filter("bandpass", 1420, 9, squeal), kerb = gain(to), chop = gain(kerb), thud = filter("lowpass", 300, 1.2, chop), jet = gain(to), jetBand = filter("bandpass", 900, 0.8, jet), jetSing = gain(to), crowd = gain(to), many = filter("bandpass", 900, 0.8, crowd), charging = gain(to);
    // The motor: a soft saw, the same an octave lower, and the thin whistle of the gears.
    const wave = c.createPeriodicWave(new Float32Array(7), Float32Array.from([0, 1, 0.42, 0.3, 0.12, 0.16, 0.06])), a = osc("sine", low), b = osc("triangle", body), e = osc("sine", thin); a.setPeriodicWave(wave);
    const rattle = osc("square", chop.gain, 20); chop.gain.value = 0.5; noise([wind, bandA, jetBand, many], 1); noise([road, bandB, thud], 0.83);
    const others = Array.from({ length: OTHERS }, () => { const pan = c.createStereoPanner(); pan.connect(to); const g = gain(pan), band = filter("bandpass", 700, 0.7, g), hiss = gain(band), tone = osc("sine", band), second = osc("triangle", band); tone.setPeriodicWave(wave); noise([hiss], 0.9 + Math.random() * 0.3); return { id: "", tone, second, band, gain: g, pan, noise: hiss, near: 0 }; });
    return { stop, tones: [a, b, e], low, hum, body, thin, wind, air, road, ground, squeal, bandA, bandB, rattle, kerb, jet, jetBand, jetTone: osc("triangle", jetSing), jetSing, crowd, charge: osc("sine", charging), charging, others };
  }

  /** Every frame: your own car, the road, the wind, and who is near. */
  update(o: Seen | undefined, content: Content, on: boolean): void {
    const now = performance.now(); if (now - this.t < 24) return; const dt = Math.min(0.1, (now - this.t) / 1000); this.t = now;
    this.content = content; const S = this.state; this.music.update(S?.track ?? "harbour", S ? moodOf(S, this.me, content) : null, !document.hidden);
    const out = volume.value > 0 && on && o && S?.phase !== "lobby" && S?.stage !== "table" ? speaker() : null;
    if (!out || (o?.p.time && this.fading <= 0)) {
      if (this.bed) { this.bed.stop(); this.bed = null; this.fading = 0; this.last = 0; this.stage = this.cheer = 0; this.drifts = this.wing = false; }
      return;
    }
    const { c } = out, B = (this.bed ??= this.start(c, out.to)), t = c.currentTime, set = (p: AudioParam, v: number, k = 0.05) => p.setTargetAtTime(v, t, k), p = o?.p, R = content.drive.main;
    // After your own finish the motor dies away. At a table or a view of the track it is not there at all, and never stops with a click.
    const wants = on && o && p && !p.time && S?.stage !== "table" ? 1 : 0; this.fading += clamp(wants - this.fading, p?.time ? -dt / 1.5 : -dt / 0.35, dt / 0.25);
    const live = o && p ? this.fading : 0, v = o ? o.speed / R.top : 0, shown = o && this.cars?.get(o.id), air = o && o.up > 0.2 ? 1 : 0, push = p && (p.boosting || p.kick > 0) ? 1 : 0, spin = p && p.spin > 0 ? 1 : 0, slide = shown?.slide ?? 0, rough = shown?.rough ?? 0;
    // How hard the motor works: full when you speed up, nothing when you brake. Then it sings a bit lower and hollow, because it fills the battery.
    const gain = o ? (o.speed - this.last) / dt : 0; this.last = o?.speed ?? 0; const load = clamp(0.5 + gain * 0.035 + push * 0.35 - (1 - v) * 0.05 + air * 0.3), brake = clamp(-gain / 22);
    const rev = S?.stage === "lights" ? S.lights : 0; this.gust += ((Math.random() - 0.5) * 2 - this.gust) * 0.05; const pitch = (VOICE[p?.cls ?? ""] ?? 1) * (92 + 300 * v ** 0.92 + push * 34 + rev * 24 + air * 22 - brake * 14) * (1 + this.gust * 0.004);
    set(B.tones[0].frequency, pitch, 0.04); set(B.tones[1].frequency, pitch * 0.5, 0.04); set(B.tones[2].frequency, pitch * 5.02, 0.04); set(B.low.frequency, 420 + 900 * v + 1500 * load * v, 0.06);
    set(B.hum.gain, live * (0.05 + 0.075 * load) * (1 - spin * 0.5), 0.07); set(B.body.gain, live * (0.07 + 0.08 * load), 0.07); set(B.thin.gain, live * v * (0.003 + 0.007 * load + brake * 0.007), 0.07);
    // In the slipstream of somebody it is quiet around you.
    const draft = p?.draft ?? 0; set(B.air.gain, live * (v * v * 0.17 + push * 0.05) * (1 - draft * 0.55) * (1 + this.gust * 0.15), 0.12); set(B.wind.frequency, (420 + v * 850 + push * 300) * (1 - draft * 0.35), 0.12);
    set(B.ground.gain, live * (1 - air) * (Math.min(1, v * 1.6) * 0.13 + rough * 0.3), 0.05); set(B.road.frequency, 130 + v * 190 + rough * 300, 0.08);
    // Tyres sing instead of scream, and only as loud as they slide.
    const screech = live * (1 - air) * clamp((slide - 0.12) * 1.3); set(B.squeal.gain, screech * 0.42 + live * spin * 0.36, 0.05); set(B.bandA.frequency, 820 + v * 260 + this.gust * 60 - spin * 150, 0.06); set(B.bandB.frequency, 1240 + v * 330 + this.gust * 90, 0.06);
    // Kerbs come by one after the other.
    const kerb = o && rough > 0.1 && shown ? rough : 0; set(B.kerb.gain, live * (1 - air) * kerb * 0.5, 0.03); set(B.rattle.frequency, clamp(o ? o.speed / 1.7 : 10, 6, 38), 0.05);
    set(B.jet.gain, live * push * 0.13, push ? 0.03 : 0.16); set(B.jetBand.frequency, 700 + push * 900, 0.2); set(B.jetTone.frequency, pitch * 1.5, 0.05); set(B.jetSing.gain, live * push * 0.035, 0.08);

    // The sparks of a drift: a tone that climbs with them, and a bell at every stage.
    const n = p && p.drift ? stageOf(R, p.spark) : 0; if (live && n > this.stage) { this.say("click", 1, 0.85 + n * 0.15); if (n > 1) this.say("stage", 0.8, n === 2 ? 1 : 1.335); } this.stage = n;
    const slides = !!p?.drift; if (live && slides && !this.drifts) this.say("chirp", 0.8); this.drifts = slides;
    if (o && p && live) this.warn(S, o, now, content);
    set(B.charging.gain, live && p?.drift ? 0.016 + n * 0.008 : 0, 0.06); set(B.charge.frequency, 294 * 2 ** ((p ? Math.min(1, p.spark / Math.max(0.1, R.stage3)) : 0) * 1.58), 0.05);
    if (live && p && p.wing !== this.wing) { this.wing = p.wing; if (p.wing) this.say("wing", 0.8); }
    this.rivals(B, o, live, content, set);

    // People, near the start and wherever somebody just did something great.
    const L = this.track?.length ?? 1, s = p && p.path === 0 ? Math.min(((p.s % L) + L) % L, L - (((p.s % L) + L) % L)) : 999; this.cheer = Math.max(0, this.cheer - dt / 5);
    set(B.crowd.gain, (document.hidden || !S || S.phase === "lobby" ? 0 : 1) * (0.012 + 0.11 * clamp(1 - s / 130) + 0.12 * this.cheer) * (1 + this.gust * 0.5), 0.25);
  }

  /** What you have to know without looking: the last seconds, and the Toy Car that is after you. */
  private warn(S: RaceState | null, o: Seen, now: number, content: Content): void {
    if (!S) return; const left = S.stage === "flag" ? Math.ceil(S.left) : 99; if (left < this.ticks && left <= 5 && left > 0) this.say("tick", 1, 1 + (5 - left) * 0.06); this.ticks = left;
    let d = Infinity; for (const t of S.things.values()) if (t.kind === "toy" && t.target === o.id) d = Math.min(d, Math.hypot(t.x - o.x, t.y - o.y));
    if (d < 70 && now > this.toy) { const near = 1 - d / 70; this.toy = now + 210 - 160 * near; this.say("wind", 0.35 + near * 0.65, 0.9 + near * 0.5); }
    // The Safety Car that waits for you says so again.
    if (S.safety > 0 && S.safetyFor === o.id) { if (this.siren && now > this.siren) { this.siren = now + 2600; this.say("siren", 0.4); } else this.siren ||= now + 2600; } else this.siren = 0;
  }

  /** A car that fell into the water. */
  splash(near: number): void { this.say("splash", near); }

  /** The nearest cars, left and right of you. Higher when they come, and lower when they go. */
  private rivals(B: Bed, me: Seen | undefined, live: number, content: Content, set: (p: AudioParam, v: number, k?: number) => void): void {
    const cam = this.camera, near = cam && me ? this.list.filter((o) => o !== me && o.p.back <= 0).map((o) => ({ o, d: Math.hypot(o.x - me.x, o.y - me.y) })).filter((x) => x.d < 48).sort((a, b) => a.d - b.d).slice(0, OTHERS) : [], ids = new Set(near.map((x) => x.o.id));
    // A voice stays with its car as long as it is near.
    for (const w of B.others) if (w.id && !ids.has(w.id)) { w.id = ""; set(w.gain.gain, 0, 0.08); }
    for (const { o, d } of near) {
      const w = B.others.find((x) => x.id === o.id) ?? B.others.find((x) => !x.id); if (!w || !cam || !me) continue; const fresh = w.id !== o.id; w.id = o.id;
      const dx = o.x - me.x, dy = o.y - me.y, e = cam.matrixWorld.elements, side = (dx * e[0] + dy * e[2]) / Math.max(4, d), away = ((o.vx - me.vx) * dx + (o.vy - me.vy) * dy) / Math.max(1, d), v = o.speed / content.drive.main.top, push = o.p.boosting || o.p.kick > 0 ? 1 : 0, k = fresh ? 0.01 : 0.06;
      const pitch = (VOICE[o.p.cls] ?? 1) * (92 + 300 * v ** 0.92 + push * 34) * clamp(1 - away / 90, 0.7, 1.4) * 1.12;
      set(w.tone.frequency, pitch, k); set(w.second.frequency, pitch * 0.5, k); set(w.band.frequency, 380 + 900 * v, 0.1); set(w.pan.pan, clamp(side, -1, 1) * 0.8, k); set(w.noise.gain, 0.35 + push * 0.8 + (o.p.drift ? 0.7 : 0), 0.08);
      set(w.gain.gain, live * 0.15 * clamp(1 - d / 48) ** 2 * clamp(v * 2), 0.07);
    }
  }
}
/** How loud each sound is next to the others. */
const LEVEL: Record<Kind, number> = { beep: 0.55, click: 0.4, stage: 0.36, kick: 0.5, kick2: 0.55, kick3: 0.6, chirp: 0.32, perfect: 0.55, good: 0.4, cough: 0.7, siren: 0.34, pop: 0.6, wind: 0.42, tick: 0.55, splash: 0.36, pad: 0.5, surge: 0.5, box: 0.5, item: 0.42, use: 0.5, bump: 0.75, scrape: 0.55, land: 0.75, wing: 0.4, lap: 0.5, best: 0.55, last: 0.6, pass: 0.38, passed: 0.34, back: 0.4, trick: 0.42, saved: 0.7, finish: 0.65, cell: 0.3, shove: 0.8, honk: 0.3 };
