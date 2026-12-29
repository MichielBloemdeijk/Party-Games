import * as THREE from "three";
import { audioState, speaker } from "../../../core/client/audio.ts";
import type { Country } from "../country.ts";
import type { Player, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { fade, loopOf, type Sheet } from "./synth.ts";
import { ear, horns, loud, say, thunder } from "./sounds.ts";
import { Radio } from "./radio.ts";
import type { Driver, Trucks } from "./trucks.ts";

/** What the page knows and the picture does not: how hard you push, and if there is something to hear at all. */
export const foot = { gas: 0, on: false };
/** Top speeds of the gears, in metres per second. */
const GEARS = [4.5, 9, 14, 19, 24.5, 32];

/** One big diesel: six blows in every turn, none like another, and a rattle on top. `n` blows in a second. */
function diesel(s: Sheet, n: number, hard: number): void {
  // What still sounds at the end goes on at the start, so that the loop never clicks.
  const { d, rate } = s, round = d.length, all = Math.round((round / rate) * n), each = Array.from({ length: 6 }, () => 0.75 + Math.random() * 0.5);
  for (let i = 0; i < all; i++) {
    const from = Math.floor((i / n) * rate), k = each[i % 6], long = Math.floor(rate * 0.09);
    for (let j = 0; j < long; j++) { const t = j / rate, at = Math.min(1, t / 0.0015); d[(from + j) % round] += k * at * (Math.sin(t * 6.283 * 68) * Math.exp(-t * 46) * 0.9 + Math.sin(t * 6.283 * 131 + 0.6) * Math.exp(-t * 62) * 0.7 + Math.sin(t * 6.283 * 247) * Math.exp(-t * 95) * (0.3 + hard * 0.35) + Math.sin(t * 6.283 * 521) * Math.exp(-t * 170) * (0.12 + hard * 0.22) + (Math.random() - 0.5) * Math.exp(-t * 260) * (0.5 + hard * 0.3)); }
  }
  s.bite(0.9 + hard * 0.8);
}
interface Loop { src: AudioBufferSourceNode; gain: GainNode }
/** The motor, tyres and wind of one truck. The nodes stay, only the numbers move. */
class Motor {
  private low: Loop; private high: Loop; private turbo: Loop; private road: Loop; private cut: BiquadFilterNode; private pan: StereoPannerNode; private out: GainNode;
  id = ""; private turns = 0.8; private gear = 0; private calm = 0; private shift = 0; private boost = 0; private still = 0; private was = 0; private off = true;
  constructor(private c: AudioContext, to: AudioNode, b: Bank) {
    this.out = c.createGain(); this.out.gain.value = 0; this.pan = c.createStereoPanner(); this.cut = c.createBiquadFilter(); this.cut.type = "lowpass"; this.cut.Q.value = 0.7; this.cut.frequency.value = 500; this.out.connect(this.pan).connect(to);
    const loop = (buffer: AudioBuffer, into: AudioNode): Loop => { const src = c.createBufferSource(), gain = c.createGain(); src.buffer = buffer; src.loop = true; gain.gain.value = 0; src.connect(gain).connect(into); src.start(0, Math.random() * buffer.duration); return { src, gain }; };
    this.cut.connect(this.out); this.low = loop(b.low, this.cut); this.high = loop(b.high, this.cut); this.turbo = loop(b.turbo, this.out); this.road = loop(b.road, this.out);
  }
  /** `level` is how much of it you hear, 0 to 1. */
  run(d: Driver, p: Player, gas: number, level: number, pan: number, own: boolean, dirt: boolean, dt: number): void {
    const now = this.c.currentTime, v = Math.abs(d.seen.v), set = (q: AudioParam, x: number, slow = 0.06) => q.setTargetAtTime(x, now, slow);
    if (level < 0.01) { if (!this.off) { set(this.out.gain, 0, 0.12); this.off = true; } return; }
    this.off = false;
    // Up when it screams, down when it falls asleep. In between there is a moment without power.
    const top = GEARS[this.gear], under = this.gear ? GEARS[this.gear - 1] : 0; this.shift = Math.max(0, this.shift - dt);
    if (this.shift <= 0) { if (v > top * 0.97 && this.gear < 5) { this.gear++; this.shift = 0.24; if (own) say("shift", 0.5); } else if (v < under * 0.74 && this.gear) { this.gear--; this.shift = 0.1; } }
    const burn = p.burn, push = gas > 0 && this.shift <= 0 ? 1 : 0, k = Math.min(1.1, v / GEARS[this.gear]), goal = 0.72 + k * 0.95 + (push && v < 2 ? 0.35 : 0) + (burn ? 0.4 : 0) - (this.shift > 0 ? 0.15 : 0);
    this.turns += (goal - this.turns) * (1 - Math.exp(-dt * (goal > this.turns ? 5.5 : 7)));
    // At full speed there is nothing left to ask of it, so it sings softer and your ears get some rest.
    this.calm += ((this.gear > 3 && k > 0.8 && !burn ? 1 : 0) - this.calm) * (1 - Math.exp(-dt * 0.6));
    const old = this.boost; this.boost += (Math.max(push * (0.35 + k * 0.65) * (1 - this.calm * 0.65), burn ? 1 : 0) - this.boost) * (1 - Math.exp(-dt * (push ? 1.8 : 6)));
    if (own && !push && old > 0.62 && this.was > 0.62) { this.was = 0; say("blow", 0.5); } this.was = push ? this.boost : this.was;
    // Air out of the brakes, when it really stands
    if (v < 0.3) { if (this.still >= 0 && (this.still += dt) > 0.25) { this.still = -1; say("hiss", level * (own ? 0.75 : 0.5), pan); } } else if (v > 2.5) this.still = 0;
    const big = p.gear === "engine" ? 0.82 : 1, wild = p.gear === "engine" ? 1.35 : 1, T = this.turns * big * BODY[d.kind], load = push ? 1 : 0.42;
    set(this.low.src.playbackRate, T * 1.05); set(this.high.src.playbackRate, T * 0.92); set(this.low.gain.gain, (1.1 - Math.min(0.75, k * 0.6)) * (0.5 + load * 0.4) * wild); set(this.high.gain.gain, (0.15 + k * 0.6 + (burn ? 0.45 : 0)) * load * wild);
    set(this.cut.frequency, (own ? 420 : 520) + k * 500 + push * 700 + (burn ? 1500 : 0) + this.boost * 500);
    set(this.turbo.src.playbackRate, 0.55 + this.boost * 0.9 + k * 0.25); set(this.turbo.gain.gain, this.boost * this.boost * 0.045);
    set(this.road.src.playbackRate, 0.6 + v / 26); set(this.road.gain.gain, Math.min(1, v / 26) ** 1.5 * (dirt ? 0.5 : 0.2));
    set(this.out.gain, level * (1 - this.calm * 0.25) * loud(), 0.08); set(this.pan.pan, pan, 0.08);
  }
  hush(): void { if (!this.off) { this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.1); this.off = true; } }
  stop(): void {
    this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.043);
    for (const loop of [this.low, this.high, this.road, this.turbo]) loop.src.stop(this.c.currentTime + 0.31);
  }
}
const BODY: Record<string, number> = { snout: 0.94, brick: 1.04, bubble: 1.16, tusk: 0.84, loaf: 1.1 };
interface Bank { low: AudioBuffer; high: AudioBuffer; turbo: AudioBuffer; road: AudioBuffer; rain: AudioBuffer; wind: AudioBuffer; fuse: AudioBuffer }
/** Everything that goes on: motors, tyres, rain, wind, whoever snores or plays the piano, and the radio. */
export class Cabin {
  readonly radio = new Radio();
  private bank: Bank | null = null; private motors: Motor[] = []; private rain: Loop | null = null; private wind: Loop | null = null; private fuse: Loop | null = null;
  private right = new THREE.Vector3(); private at = new THREE.Vector3(); private t = 0; private clocks = new Map<string, number>(); private beep = 0; private squeal = 0; private creak = 0; private storm = 5; private tune = 0; private beats = new Map<string, number>();
  /** Set this to hear thunder with the lightning. Without it, thunder comes by itself. */
  flash: (() => number) | null = null; private flashed = false;

  /** Keep the recordings between drives. Only connect loops while somebody plays. */
  private prepare(): boolean {
    if (this.bank) return true;
    const low = loopOf(1, (q) => diesel(q, 24, 0), 0), high = loopOf(1, (q) => diesel(q, 48, 1), 0), turbo = loopOf(1.5, (q) => q.tone(0, 2, 1460, 0.4, Math.sin).tone(0, 2, 2204, 0.2, Math.sin).air(0, 2, 1200, 3600, 0.5)), road = loopOf(2, (q) => q.air(0, 3, 60, 420, (t) => 0.75 + 0.25 * Math.sin(t * 6.283 * 4)).air(0, 3, 500, 1500, 0.22)), rain = loopOf(2.5, (q) => { q.air(0, 3, 700, 5200, 0.2); for (let i = 0; i < 210; i++) q.tone(Math.random() * 2.5, 0.03, 900 + Math.random() * 2600, fade(0.1 + Math.random() * 0.22, 0.006), Math.sin); }), wind = loopOf(4, (q) => q.air(0, 5, (t) => 240 + 90 * Math.sin(t * 1.57), (t) => 620 + 240 * Math.sin(t * 1.57), 0.8)), fuse = loopOf(1.3, (q) => q.air(0, 2, 2600, 8000, () => 0.35 + Math.random() * 0.25));
    if (!low || !high || !turbo || !road || !rain || !wind || !fuse) return false;
    this.bank = { low, high, turbo, road, rain, wind, fuse };
    return true;
  }
  private open(): boolean {
    const s = speaker();
    if (!s || !loud() || !this.prepare() || !foot.on) {
      if (this.motors.length) {
        for (const motor of this.motors) motor.stop();
        this.motors = [];
        for (const loop of [this.rain, this.wind, this.fuse]) if (loop) {
          const now = loop.src.context.currentTime;
          loop.gain.gain.setTargetAtTime(0, now, 0.043);
          loop.src.stop(now + 0.31);
        }
        this.rain = this.wind = this.fuse = null;
      }
      return false;
    }
    if (this.motors.length) return true;
    this.motors = [0, 1, 2].map(() => new Motor(s.c, s.to, this.bank!));
    const loop = (buffer: AudioBuffer): Loop => { const src = s.c.createBufferSource(), gain = s.c.createGain(); src.buffer = buffer; src.loop = true; gain.gain.value = 0; src.connect(gain).connect(s.to); src.start(); return { src, gain }; };
    this.rain = loop(this.bank!.rain); this.wind = loop(this.bank!.wind); this.fuse = loop(this.bank!.fuse);
    return true;
  }
  /** Something that happens again and again: true when it is time. */
  private every(key: string, seconds: number): boolean { const at = this.clocks.get(key) ?? 0; if (this.t < at) return false; this.clocks.set(key, this.t + seconds); return true; }

  update(state: TruckState, content: Content, C: Country, trucks: Trucks, camera: THREE.Camera, me: string, dt: number): void {
    this.t += dt; { const p = state.players.get(me), t = state.trailers.get(p?.trailer ?? ""); this.radio.update(state, foot.on && p?.inGame ? 1 : 0, !!t && content.loads[t.kind]?.looks === "gold", (p?.goose ?? 0) > 0, dt); }
    if (audioState() !== "running" || !this.open()) return;
    const c = speaker()?.c; if (!c) return;
    const now = c.currentTime, self = state.players.get(me), mine = trucks.drivers.get(me), on = foot.on && !!self?.inGame && !!mine, at = mine?.seen ?? { x: camera.position.x, y: camera.position.z };
    this.right.setFromMatrixColumn(camera.matrixWorld, 0); ear.x = at.x; ear.y = at.y; ear.rx = this.right.x; ear.ry = this.right.z;
    for (const [id, d] of trucks.drivers) { const q = state.players.get(id); if (q) horns.set(id, { body: d.kind, ship: q.gear === "horn", color: q.color ?? 0 }); }
    const side = (x: number, y: number) => { const dx = x - ear.x, dy = y - ear.y, far = Math.hypot(dx, dy); return Math.max(-0.75, Math.min(0.75, ((dx * this.right.x + dy * this.right.z) / Math.max(8, far)) * Math.min(1, far / 12))); };
    // Your own motor, and the two that are closest
    if (on) this.motors[0].run(mine!, self!, foot.gas, 0.37, 0, true, this.dirt(C, mine!), dt); else this.motors[0].hush();
    const near = [...trucks.drivers].filter(([id, d]) => id !== me && state.players.get(id)?.inGame && Math.hypot(d.seen.x - ear.x, d.seen.y - ear.y) < 62).sort((a, b) => Math.hypot(a[1].seen.x - ear.x, a[1].seen.y - ear.y) - Math.hypot(b[1].seen.x - ear.x, b[1].seen.y - ear.y)).slice(0, 2);
    // Who keeps a voice keeps the same one.
    for (const m of [this.motors[1], this.motors[2]]) if (!near.some(([id]) => id === m.id)) m.id = "";
    for (const [id] of near) if (!this.motors.slice(1).some((m) => m.id === id)) { const free = this.motors.slice(1).find((m) => !m.id); if (free) free.id = id; }
    for (const m of [this.motors[1], this.motors[2]]) { const n = near.find(([id]) => id === m.id); if (!n || !foot.on) { m.hush(); continue; } const s = n[1].seen, k = 1 - Math.hypot(s.x - ear.x, s.y - ear.y) / 62; m.run(n[1], state.players.get(n[0])!, n[1].pull > 0.4 || Math.abs(s.v) > 12 ? 1 : 0, k * k * 0.2, side(s.x, s.y), false, this.dirt(C, n[1]), dt); }
    if (on) this.own(mine!, self!, dt);
    this.weather(state, now, foot.on, mine?.seen.v ?? 0, dt);
    if (foot.on) this.loads(state, content, trucks, ear, side, me, now); else this.fuse!.gain.gain.setTargetAtTime(0, now, 0.1);
  }
  private dirt(C: Country, d: Driver): boolean { const g = C.ground(d.seen.x, d.seen.y); return !g.hard || (g.road >= 0 && g.depot < 0 && C.roads[g.road].kind === "dirt"); }
  private own(d: Driver, p: Player, dt: number): void {
    const v = d.seen.v;
    this.beep = v < -0.6 ? this.beep - dt : 0.15; if (this.beep < 0) { this.beep = 0.72; say("beep", 0.2); }
    // Brakes that sing, and only when it is serious
    this.squeal -= dt; if (d.pull < -8 && v > 3 && this.squeal < 0) { this.squeal = 0.55; say("squeal", 0.34, 0, 0.9 + Math.random() * 0.2); }
    if (Math.abs(p.u) > 1.8 && Math.abs(v) > 5 && this.every("skid", 0.32)) say("skid", 0.34, 0, 0.9 + Math.random() * 0.25);
    this.creak -= dt; const moves = Math.abs(d.lean.v) + Math.abs(p.swayV ?? 0) * 0.12; if (p.tow && moves > 0.32 && this.creak < 0) { this.creak = 0.5 + Math.random() * 0.7; say("creak", Math.min(0.42, moves * 0.35), 0, 0.75 + Math.random() * 0.5); }
  }
  private weather(state: TruckState, now: number, on: boolean, v: number, dt: number): void {
    const wet = state.weather === "storm" && on ? 1 : 0, k = loud();
    this.rain!.gain.gain.setTargetAtTime(wet * 0.3 * k, now, 0.6); this.wind!.gain.gain.setTargetAtTime(on ? (wet * (0.09 + Math.abs(state.wind) * 0.05) + Math.min(1, Math.abs(v) / 30) ** 2 * 0.07) * k : 0, now, 0.4); this.wind!.src.playbackRate.setTargetAtTime(0.8 + Math.abs(v) / 50, now, 0.3);
    if (!wet) return;
    if (this.flash) { const f = this.flash() > 0.95; if (f && !this.flashed) setTimeout(() => { if (foot.on) thunder(0.5 + Math.random() * 0.4); }, 350 + Math.random() * 1400); this.flashed = f; }
    else if ((this.storm -= dt) < 0) { this.storm = 9 + Math.random() * 12; thunder(0.4 + Math.random() * 0.5); }
  }
  /** Loads are somebody, so they make noise. */
  private loads(state: TruckState, content: Content, trucks: Trucks, ear: { x: number; y: number }, side: (x: number, y: number) => number, me: string, now: number): void {
    let hiss = 0;
    const list = [...trucks.mems].filter(([, m]) => m.seen > trucks.time - 0.2).map(([id, m]) => { this.at.setFromMatrixPosition(m.at); return { id, m, far: Math.hypot(this.at.x - ear.x, this.at.z - ear.y), x: this.at.x, y: this.at.z }; }).filter((q) => q.far < 45).sort((a, b) => a.far - b.far).slice(0, 4);
    for (const { id, m, far, x, y } of list) {
      const t = state.trailers.get(id), K = t && content.loads[t.kind]; if (!t || !K) continue;
      const own = t.by === me, level = own ? 1 : (1 - far / 45) ** 2 * 0.55, pan = own ? 0 : side(x, y), sway = Math.abs(state.players.get(t.by)?.sway ?? 0);
      if (level < 0.03) continue;
      if (K.looks === "giraffe") {
        if (t.awake > 0) { if (this.every(id, 0.62)) say(["bleat", "bleat2"][Math.floor(Math.random() * 2)] as "bleat", 0.62 * level, pan, 0.9 + Math.random() * 0.3); }
        // In step with its belly
        else if (t.mood < 0.6) { const breath = Math.floor((trucks.time * 1.9 + m.seed) / (Math.PI * 2)); if (this.beats.get(id) !== breath) { this.beats.set(id, breath); say("snore", 0.36 * level, pan, 0.92 + Math.random() * 0.12); } }
        else if (this.every(id, 1.5)) say("mumble", 0.4 * level, pan);
      } else if (K.looks === "piano") {
        const beat = Math.floor(m.spin / Math.PI); if (this.beats.get(id) === beat) continue; this.beats.set(id, beat); if (!t.by || Math.abs(m.v) < 1) continue;
        // A rag, as fast as you drive. When you brake, everything goes wrong.
        const wrong = m.pull < -4 && Math.abs(m.v) > 6, n = this.tune++ % RAG.length, h = wrong ? Math.floor(Math.random() * 14) - 7 : RAG[n]; if (h > -90) say("key", 0.4 * level, pan, 2 ** ((h + (wrong ? Math.random() : 0)) / 12)); if (n % 2 === 0) say("keylow", 0.3 * level, pan, 2 ** ((n % 4 ? 7 : [0, 0, 5, 7][Math.floor(n / 8) % 4]) / 12));
      } else if (K.looks === "jelly") { if (sway > 0.5 && this.every(id, 0.42)) say("wobble", Math.min(0.55, sway * 0.4) * level, pan, 0.8 + Math.random() * 0.5); }
      else if (K.looks === "soup") { if (sway > 0.45 && this.every(id, 0.55)) say("slosh", Math.min(0.6, sway * 0.45) * level, pan, 0.8 + Math.random() * 0.4); if (sway > 0.8 && this.every(`${id}b`, 0.7)) say("cluck", 0.42 * level, pan, 0.95 + Math.random() * 0.25); }
      else if (K.looks === "wheel") { if (Math.abs(m.v) > 4 && this.every(id, Math.max(0.16, 2.6 / Math.abs(m.v)))) say("thud", 0.2 * level, pan, 0.85 + Math.random() * 0.2); if (sway > 0.7 && this.every(`${id}b`, 2 + Math.random() * 3)) say("squeak", 0.15 * level, pan, 0.95 + Math.random() * 0.2); }
      else if (K.looks === "rockets") hiss = Math.max(hiss, t.by ? level : level * 0.3);
      else if (K.looks === "gold") { if (this.every(id, 1.05)) say("disco", 0.32 * level, pan); }
    }
    this.fuse!.gain.gain.setTargetAtTime(hiss * 0.045 * loud(), now, 0.15);
  }
}
/** The tune of the sheep, in half steps. -99 is a rest. */
const RAG = [4, 7, 12, 9, 7, -99, 4, 5, 7, 12, -99, 16, 14, 12, 9, 7, 5, 9, 12, 14, 12, -99, 9, 8, 7, 11, 14, 17, 16, 14, 12, -99];
