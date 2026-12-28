import { makeSounds, play, playSound, speaker } from "../../../core/client/audio.ts";
import type { Fx } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Seen } from "./seen.ts";

// The hum of your motor and the sounds of what happens. All of it is made here. Rough: agent B takes it from here.

type Kind = "beep" | "go" | "screech" | "kick" | "pad" | "coin" | "bump" | "surge";
export class Sounds {
  private made: Partial<Record<Kind, AudioBuffer[]>> = {};
  private motor: { a: OscillatorNode; b: OscillatorNode; n: AudioBufferSourceNode; low: BiquadFilterNode; wind: BiquadFilterNode; gain: GainNode; air: GainNode; slide: GainNode } | null = null;

  /** Call after initAudio. */
  make(): void {
    const tone = (f0: number, f1: number, long: number, shape: (x: number) => number, noise = 0) => (rate: number) => { const n = Math.floor(rate * long), d = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / n; ph += (f0 + (f1 - f0) * t) / rate; d[i] = (Math.sin(ph * 6.283) * 0.6 + Math.sin(ph * 12.566) * 0.2 + (Math.random() * 2 - 1) * noise) * shape(t); } return d; };
    const fall = (t: number) => Math.min(1, t * 60) * (1 - t) ** 1.6, flat = (t: number) => Math.min(1, t * 40) * Math.min(1, (1 - t) * 12);
    this.made = {
      beep: makeSounds(tone(440, 440, 0.22, flat), 1), go: makeSounds(tone(880, 880, 0.6, flat), 1), kick: makeSounds(tone(180, 720, 0.45, fall, 0.35), 2), pad: makeSounds(tone(320, 1250, 0.4, fall, 0.25), 2),
      coin: makeSounds(tone(990, 1480, 0.18, fall), 1), bump: makeSounds(tone(150, 60, 0.18, fall, 0.5), 3), surge: makeSounds(tone(200, 1700, 0.8, fall, 0.2), 1), screech: makeSounds(tone(700, 500, 0.2, fall, 0.6), 2),
    };
  }
  private say(k: Kind, gain: number, speed = 1): void { playSound(this.made[k] ?? [], gain, speed); }
  event(f: Fx, get: (id: string) => Seen | undefined, me: string): void {
    if (f.k === "light") return this.say("beep", 0.5);
    if (f.k === "go") return this.say("go", 0.55);
    if (!("id" in f)) return;
    const a = get(f.id), b = get(me), mine = f.id === me, near = mine ? 1 : a && b ? Math.max(0, 1 - Math.hypot(a.x - b.x, a.y - b.y) / 60) * 0.6 : 0;
    if (f.k === "wall") play("wall", near, 0.6 + f.p); else if (f.k === "bump") this.say("bump", Math.max(near, f.by === me ? 1 : 0) * (0.4 + f.p)); else if (f.k === "drift") { if (f.n) this.say("kick", near * 0.6, 0.8 + f.n * 0.2); }
    else if (f.k === "pad") this.say("pad", near * 0.6); else if (f.k === "surge") this.say("surge", near * 0.7); else if (f.k === "box") this.say("coin", near * 0.5); else if (f.k === "hit") play("boom", near, 1); else if (f.k === "saved") play("break", near); else if (f.k === "fall") play("fall", near);
    else if (f.k === "land") this.say("bump", near * (0.3 + f.p * 0.5), 0.7); else if (f.k === "trick" && mine) this.say("coin", 0.4, 1.4); else if (f.k === "finish" && mine) play("win");
  }
  /** Every frame: the motor of your own car. */
  update(o: Seen | undefined, content: Content, on: boolean): void {
    const out = speaker(); if (!out) return;
    const { c } = out;
    if (!this.motor) {
      const a = c.createOscillator(), b = c.createOscillator(), low = c.createBiquadFilter(), wind = c.createBiquadFilter(), gain = c.createGain(), air = c.createGain(), slide = c.createGain(), n = c.createBufferSource(), buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0), squeal = c.createBiquadFilter();
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = buf; n.loop = true; a.type = "sawtooth"; b.type = "triangle"; low.type = "lowpass"; low.frequency.value = 900; wind.type = "bandpass"; wind.Q.value = 0.5; squeal.type = "bandpass"; squeal.frequency.value = 1150; squeal.Q.value = 5;
      gain.gain.value = air.gain.value = slide.gain.value = 0;
      a.connect(low); b.connect(low); low.connect(gain).connect(out.to); n.connect(wind).connect(air).connect(out.to); n.connect(squeal).connect(slide).connect(out.to); a.start(); b.start(); n.start();
      this.motor = { a, b, n, low, wind, gain, air, slide };
    }
    const m = this.motor, t = c.currentTime, v = o ? o.speed / content.drive.main.top : 0, k = 0.05, push = o && (o.p.boosting || o.p.kick > 0) ? 1 : 0, live = on && o;
    m.a.frequency.setTargetAtTime(70 + v * 190 + push * 45, t, k); m.b.frequency.setTargetAtTime((70 + v * 190 + push * 45) * 3.01, t, k); m.low.frequency.setTargetAtTime(500 + v * 1300 + push * 1400, t, k);
    m.gain.gain.setTargetAtTime(live ? 0.045 + v * 0.03 + push * 0.02 : 0, t, 0.08); m.air.gain.setTargetAtTime(live ? v ** 2 * 0.09 + push * 0.05 : 0, t, 0.1); m.wind.frequency.setTargetAtTime(500 + v * 900, t, 0.1);
    m.slide.gain.setTargetAtTime(live && o.p.drift && o.up < 0.1 ? 0.13 : 0, t, 0.05);
  }
}
