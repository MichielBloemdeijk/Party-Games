import type * as THREE from "three";
import { crowded, makeSounds, play, playSound, speaker, volume } from "../../../core/client/audio.ts";
import { stageOf } from "../drive.ts";
import type { Fx } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Track } from "../track.ts";
import type { Cars } from "./cars/index.ts";
import type { Seen } from "./seen.ts";

// Everything you hear. An electric car has no roar: it sings. The tone goes up with your speed, and how hard it works makes it fuller.
// Below that you hear the road, the tyres and the wind, and all of it is made here.

type Kind = "beep" | "go" | "stage" | "kick" | "pad" | "surge" | "box" | "item" | "use" | "bump" | "scrape" | "land" | "wing" | "lap" | "best" | "last" | "pass" | "passed" | "back" | "trick" | "saved" | "finish";
const TAU = Math.PI * 2, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** How high every kind of car sings. */
const VOICE: Record<string, number> = { comet: 1, badger: 0.8, wasp: 1.2, otter: 0.9 };
/** Cars of others that you can hear at the same time. */
const OTHERS = 3;

/** What sounds as long as you drive. */
interface Bed {
  tones: OscillatorNode[]; low: BiquadFilterNode; hum: GainNode; body: GainNode; thin: GainNode; wind: BiquadFilterNode; air: GainNode; road: BiquadFilterNode; ground: GainNode; squeal: GainNode; bandA: BiquadFilterNode; bandB: BiquadFilterNode; rattle: OscillatorNode; kerb: GainNode; jet: GainNode; jetBand: BiquadFilterNode; jetTone: OscillatorNode; jetSing: GainNode; crowd: GainNode; charge: OscillatorNode; charging: GainNode;
  others: { id: string; tone: OscillatorNode; second: OscillatorNode; band: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; noise: GainNode; near: number }[];
}

export class Sounds {
  private made: Partial<Record<Kind, AudioBuffer[]>> = {}; private bed: Bed | null = null; private stage = 0; private wing = false; private t = 0; private last = 0; private cheer = 0; private gust = 0;
  private list: readonly Seen[] = []; private cars: Cars | null = null; private track: Track | null = null; private camera: THREE.Camera | null = null;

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
    this.made = {
      beep: makeSounds(sound(0.2, () => 523, flat, { parts: [1, 0.3, 0.12] }), 1), go: makeSounds(sound(0.7, () => 1046, (t) => flat(t) * (1 - t * 0.5), { parts: [1, 0.35, 0.15] }), 1),
      stage: makeSounds(notes(0.34, [[784, 0, 0.12], [1568, 0.03, 0.16, 0.5]]), 2), kick: makeSounds(sound(0.62, up(150, 620), swell, { parts: [0.7, 0.4, 0.2], noise: (t) => 1.1 * (1 - t), dull: (t) => 0.14 + 0.3 * Math.sin(t * Math.PI) }), 3),
      pad: makeSounds(sound(0.5, up(300, 1200), swell, { parts: [0.8, 0.3], noise: (t) => 0.8 * (1 - t), dull: () => 0.4 }), 2), surge: makeSounds(sound(1, (t) => 220 * 2 ** (Math.floor(t * 8) / 3) * (1 + 0.004 * Math.sin(t * 60)), (t) => Math.min(1, t * 30) * (1 - t) ** 0.9, { parts: [0.7, 0.35, 0.25], noise: (t) => 0.35 * t, dull: () => 0.5 }), 1),
      box: makeSounds(notes(0.4, [[988, 0, 0.09], [1319, 0.06, 0.12], [1976, 0.12, 0.14, 0.6]]), 1), item: makeSounds(notes(0.5, [[659, 0, 0.1], [880, 0.07, 0.1], [1319, 0.14, 0.2]]), 1), use: makeSounds(sound(0.34, up(420, 960), swell, { parts: [0.7, 0.3], noise: (t) => 0.7 * (1 - t), dull: () => 0.35 }), 2),
      // Light plastic and carbon, and nothing that sounds like a real crash.
      bump: makeSounds(sound(0.24, (t) => 170 - 90 * t, hit(2.6), { parts: [1, 0.5, 0.3], noise: (t) => 1.5 * (1 - t) ** 4, dull: () => 0.35 }), 4), scrape: makeSounds(sound(0.5, (t) => 90 - 30 * t, hit(1.7), { parts: [0.5], noise: (t) => 1.7 * (0.6 + 0.4 * Math.sin(t * 190)), dull: (t) => 0.42 - 0.25 * t }), 3),
      land: makeSounds(sound(0.42, (t) => 96 - 48 * t, hit(2.4), { parts: [1.2, 0.4], noise: (t) => 0.9 * (1 - t) ** 5, dull: () => 0.2 }), 3), wing: makeSounds(sound(0.26, (t) => 640 + 260 * t, hit(2.2), { parts: [0.25], noise: (t) => 0.9 * (1 - t), dull: (t) => 0.5 + 0.3 * t }), 2),
      lap: makeSounds(notes(0.7, [[784, 0, 0.16], [1175, 0.11, 0.3]]), 1), best: makeSounds(notes(0.9, [[784, 0, 0.12], [988, 0.08, 0.12], [1175, 0.16, 0.12], [1568, 0.24, 0.36]]), 1), last: makeSounds(notes(1.1, [[784, 0, 0.14], [784, 0.16, 0.14], [784, 0.32, 0.14], [1175, 0.48, 0.4]], [1, 0.5, 0.3, 0.15]), 1),
      pass: makeSounds(notes(0.32, [[660, 0, 0.08], [990, 0.06, 0.14]]), 1), passed: makeSounds(notes(0.32, [[520, 0, 0.08], [390, 0.07, 0.14]]), 1), back: makeSounds(notes(0.8, [[523, 0, 0.12], [659, 0.08, 0.12], [784, 0.16, 0.12], [1046, 0.24, 0.3]]), 1), trick: makeSounds(notes(0.5, [[1175, 0, 0.08], [1480, 0.06, 0.08], [1760, 0.12, 0.2]]), 1),
      saved: makeSounds(sound(0.36, (t) => 240 + 260 * Math.sin(t * 9) * (1 - t), hit(1.8), { parts: [1, 0.2], noise: (t) => 0.6 * (1 - t) ** 6, dull: () => 0.5 }), 2), finish: makeSounds(notes(1.8, [[523, 0, 0.2], [659, 0.12, 0.2], [784, 0.24, 0.2], [1046, 0.36, 0.7], [1319, 0.36, 0.7, 0.6], [784, 0.36, 0.7, 0.6]]), 1),
    };
  }
  private say(k: Kind, gain: number, speed = 1): void { playSound(this.made[k] ?? [], crowded(gain) * LEVEL[k], speed); }

  event(f: Fx, get: (id: string) => Seen | undefined, me: string): void {
    if (f.k === "light") return this.say("beep", 1, 1);
    if (f.k === "go") return this.say("go", 1);
    if (!("id" in f)) return;
    const a = get(f.id), b = get(me), mine = f.id === me, near = mine ? 1 : a && b ? clamp(1 - Math.hypot(a.x - b.x, a.y - b.y) / 55) ** 1.5 * 0.55 : 0;
    if (f.k === "last" || f.k === "finish") this.cheer = 1;
    if (near < 0.04 && !(f.k === "bump" && f.by === me) && !(f.k === "pass" && f.of === me)) return;
    switch (f.k) {
      case "wall": this.say("scrape", near * (0.35 + f.p * 0.65), 1.15 - f.p * 0.3); if (f.p > 0.3) this.say("bump", near * f.p, 0.8); break;
      case "bump": this.say("bump", Math.max(near, f.by === me ? 1 : 0) * (0.4 + f.p * 0.7), 1.1 - f.p * 0.25); break;
      case "drift": if (f.n) this.say("kick", near * (0.55 + f.n * 0.15), 0.8 + f.n * 0.14); break;
      case "land": this.say("land", near * (0.35 + f.p * 0.65), 1.1 - f.p * 0.2); break;
      case "pass": if (mine) this.say("pass", 1); else if (f.of === me) this.say("passed", 1); break;
      case "lap": if (mine) this.say(f.best ? "best" : "lap", 1); break;
      case "sector": if (mine && f.best === 2) this.say("stage", 0.6, 1.5); break;
      case "finish": if (mine) { this.say("finish", 1); if (f.n === 1) play("win"); } break;
      case "last": case "back": case "trick": case "box": case "item": if (mine) this.say(f.k, 1); break;
      case "pad": case "surge": case "use": case "saved": this.say(f.k, near); break;
      case "hit": play("boom", near * 0.8, 0.9); this.say("bump", near, 0.7); break;
      case "fall": play("fall", near); break;
    }
  }

  /** Who is where, for the cars of the others and the audience. Every frame, before `update`. */
  hear(list: readonly Seen[], cars: Cars, track: Track, camera: THREE.Camera): void { this.list = list; this.cars = cars; this.track = track; this.camera = camera; }

  private start(c: AudioContext, to: AudioNode): Bed {
    const gain = (into: AudioNode, value = 0) => { const g = c.createGain(); g.gain.value = value; g.connect(into); return g; }, filter = (type: BiquadFilterType, hz: number, q: number, into: AudioNode) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(into); return f; };
    const osc = (type: OscillatorType, into: AudioNode | AudioParam, hz = 100) => { const o = c.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(into as AudioNode); o.start(); return o; };
    const buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Two loops of another length, so that you never hear them repeat.
    const noise = (into: AudioNode[], speed: number) => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.playbackRate.value = speed; for (const x of into) n.connect(x); n.start(0, speed); };
    const hum = gain(to), low = filter("lowpass", 900, 0.6, hum), body = gain(to), thin = gain(to), air = gain(to), wind = filter("bandpass", 700, 0.5, air), ground = gain(to), road = filter("lowpass", 220, 0.7, ground), squeal = gain(to), bandA = filter("bandpass", 980, 7, squeal), bandB = filter("bandpass", 1420, 9, squeal), kerb = gain(to), chop = gain(kerb), thud = filter("lowpass", 300, 1.2, chop), jet = gain(to), jetBand = filter("bandpass", 900, 0.8, jet), jetSing = gain(to), crowd = gain(to), many = filter("bandpass", 900, 0.8, crowd), charging = gain(to);
    // The motor: a soft saw, the same an octave lower, and the thin whistle of the gears.
    const wave = c.createPeriodicWave(new Float32Array(7), Float32Array.from([0, 1, 0.42, 0.3, 0.12, 0.16, 0.06])), a = osc("sine", low), b = osc("triangle", body), e = osc("sine", thin); a.setPeriodicWave(wave);
    const rattle = osc("square", chop.gain, 20); chop.gain.value = 0.5; noise([wind, bandA, jetBand, many], 1); noise([road, bandB, thud], 0.83);
    const others = Array.from({ length: OTHERS }, () => { const pan = c.createStereoPanner(); pan.connect(to); const g = gain(pan), band = filter("bandpass", 700, 0.7, g), hiss = gain(band), tone = osc("sine", band), second = osc("triangle", band); tone.setPeriodicWave(wave); noise([hiss], 0.9 + Math.random() * 0.3); return { id: "", tone, second, band, gain: g, pan, noise: hiss, near: 0 }; });
    return { tones: [a, b, e], low, hum, body, thin, wind, air, road, ground, squeal, bandA, bandB, rattle, kerb, jet, jetBand, jetTone: osc("triangle", jetSing), jetSing, crowd, charge: osc("sine", charging), charging, others };
  }

  /** Every frame: your own car, the road, the wind, and who is near. */
  update(o: Seen | undefined, content: Content, on: boolean): void {
    const now = performance.now(); if (now - this.t < 24) return; const dt = Math.min(0.1, (now - this.t) / 1000); this.t = now;
    const out = volume.value > 0 ? speaker() : null; if (!out) return;
    const { c } = out, B = (this.bed ??= this.start(c, out.to)), t = c.currentTime, set = (p: AudioParam, v: number, k = 0.05) => p.setTargetAtTime(v, t, k), p = o?.p, R = content.drive.main;
    const live = on && o && p ? 1 : 0, v = o ? o.speed / R.top : 0, shown = o && this.cars?.get(o.id), air = o && o.up > 0.2 ? 1 : 0, push = p && (p.boosting || p.kick > 0) ? 1 : 0, spin = p && p.spin > 0 ? 1 : 0, slide = shown?.slide ?? 0, rough = shown?.rough ?? 0;
    // How hard the motor works: full when you speed up, nothing when you brake. Then it sings a bit lower and hollow, because it fills the battery.
    const gain = o ? (o.speed - this.last) / dt : 0; this.last = o?.speed ?? 0; const load = clamp(0.5 + gain * 0.035 + push * 0.35 - (1 - v) * 0.05 + air * 0.3), brake = clamp(-gain / 22);
    this.gust += ((Math.random() - 0.5) * 2 - this.gust) * 0.05; const pitch = (VOICE[p?.cls ?? ""] ?? 1) * (92 + 300 * v ** 0.92 + push * 34 + air * 22 - brake * 14) * (1 + this.gust * 0.004);
    set(B.tones[0].frequency, pitch, 0.04); set(B.tones[1].frequency, pitch * 0.5, 0.04); set(B.tones[2].frequency, pitch * 5.02, 0.04); set(B.low.frequency, 420 + 900 * v + 1500 * load * v, 0.06);
    set(B.hum.gain, live * (0.05 + 0.075 * load) * (1 - spin * 0.5), 0.07); set(B.body.gain, live * (0.07 + 0.08 * load), 0.07); set(B.thin.gain, live * v * (0.004 + 0.012 * load + brake * 0.01), 0.07);
    // In the slipstream of somebody it is quiet around you.
    const draft = p?.draft ?? 0; set(B.air.gain, live * (v * v * 0.17 + push * 0.05) * (1 - draft * 0.55) * (1 + this.gust * 0.15), 0.12); set(B.wind.frequency, (420 + v * 850 + push * 300) * (1 - draft * 0.35), 0.12);
    set(B.ground.gain, live * (1 - air) * (Math.min(1, v * 1.6) * 0.13 + rough * 0.3), 0.05); set(B.road.frequency, 130 + v * 190 + rough * 300, 0.08);
    // Tyres sing instead of scream, and only as loud as they slide.
    const screech = live * (1 - air) * clamp((slide - 0.12) * 1.3); set(B.squeal.gain, screech * 0.55 + live * spin * 0.45, 0.05); set(B.bandA.frequency, 820 + v * 260 + this.gust * 60 - spin * 150, 0.06); set(B.bandB.frequency, 1240 + v * 330 + this.gust * 90, 0.06);
    // Kerbs come by one after the other.
    const kerb = o && rough > 0.1 && shown ? rough : 0; set(B.kerb.gain, live * (1 - air) * kerb * 0.5, 0.03); set(B.rattle.frequency, clamp(o ? o.speed / 1.7 : 10, 6, 38), 0.05);
    set(B.jet.gain, live * push * 0.13, push ? 0.03 : 0.16); set(B.jetBand.frequency, 700 + push * 900, 0.2); set(B.jetTone.frequency, pitch * 1.5, 0.05); set(B.jetSing.gain, live * push * 0.035, 0.08);

    // The sparks of a drift: a tone that climbs with them, and a bell at every stage.
    const n = p && p.drift ? stageOf(R, p.spark) : 0; if (live && n > this.stage) this.say("stage", 0.8, [1, 1, 1.26, 1.5][n]); this.stage = n;
    set(B.charging.gain, live && p?.drift ? 0.012 + n * 0.011 : 0, 0.06); set(B.charge.frequency, 300 + (p ? Math.min(1, p.spark / Math.max(0.1, R.stage3)) : 0) * 420, 0.05);
    if (live && p && p.wing !== this.wing) { this.wing = p.wing; if (p.wing) this.say("wing", 0.8); }
    this.rivals(B, o, live, content, set);

    // People, near the start and wherever somebody just did something great.
    const L = this.track?.length ?? 1, s = p && p.path === 0 ? Math.min(((p.s % L) + L) % L, L - (((p.s % L) + L) % L)) : 999; this.cheer = Math.max(0, this.cheer - dt / 5);
    set(B.crowd.gain, (on ? 1 : 0) * (0.012 + 0.11 * clamp(1 - s / 130) + 0.12 * this.cheer) * (1 + this.gust * 0.5), 0.25);
  }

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
const LEVEL: Record<Kind, number> = { beep: 0.55, go: 0.6, stage: 0.4, kick: 0.55, pad: 0.5, surge: 0.5, box: 0.5, item: 0.42, use: 0.5, bump: 0.75, scrape: 0.55, land: 0.75, wing: 0.4, lap: 0.5, best: 0.55, last: 0.6, pass: 0.38, passed: 0.34, back: 0.4, trick: 0.42, saved: 0.7, finish: 0.65 };
