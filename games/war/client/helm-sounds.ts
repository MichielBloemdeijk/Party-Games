import { makeSounds, playSound, speaker, volume } from "../../../core/client/audio.ts";
import { renderTone, type Tone } from "./sounds.ts";

/** Everything you hear while you fly. The engine goes on all the time, and gets higher when you go faster. */
const TONES = {
  honk: { length: 0.55, notes: [[0, 311, 311, 0.3, 0.42], [0, 392, 392, 0.3, 0.34], [0.2, 311, 311, 0.2, 0.42], [0.2, 392, 392, 0.2, 0.34]] },
  horn1: { length: 0.7, notes: [[0, 620, 330, 0.09, 0.4], [0, 930, 480, 0.07, 0.2], [0.19, 640, 300, 0.13, 0.42], [0.19, 950, 450, 0.1, 0.2]], noise: [0.16, 0.12, 1300, 700] },
  horn2: { length: 1, notes: [[0, 392, 392, 0.09, 0.3], [0.13, 523, 523, 0.09, 0.3], [0.26, 659, 659, 0.09, 0.3], [0.39, 784, 786, 0.42, 0.34], [0.39, 523, 524, 0.42, 0.2]] },
  horn3: { length: 1.7, notes: [[0, 98, 96, 0.95, 0.6], [0, 147, 145, 0.95, 0.4], [0, 196, 193, 0.8, 0.24]], noise: [0.25, 0.9, 500, 260] },
  boost: { length: 0.9, notes: [[0, 90, 260, 0.3, 0.35]], noise: [0.9, 0.3, 300, 3800] },
  dust: { length: 0.35, notes: [[0, 1568, 1570, 0.09, 0.16], [0.05, 2093, 2093, 0.1, 0.13]] },
  stamp: { length: 0.8, notes: [[0, 120, 62, 0.12, 0.7], [0.05, 523, 523, 0.16, 0.24], [0.13, 659, 659, 0.16, 0.24], [0.21, 1046, 1048, 0.3, 0.26]], noise: [0.5, 0.05, 1600, 200] },
  arc: { length: 1, notes: [[0, 1046, 1046, 0.1, 0.2], [0.07, 1318, 1318, 0.1, 0.2], [0.14, 1568, 1568, 0.12, 0.2], [0.21, 2093, 2096, 0.4, 0.2]] },
  five: { length: 0.5, notes: [[0, 880, 880, 0.05, 0.3], [0.05, 1318, 1320, 0.2, 0.26]], noise: [0.9, 0.05, 3800, 700] },
  open: { length: 0.3, notes: [[0, 523, 523, 0.06, 0.2], [0.06, 784, 786, 0.09, 0.2]] },
  bump: { length: 0.3, notes: [[0, 190, 80, 0.07, 0.6]], noise: [0.35, 0.04, 1200, 300] },
  roll: { length: 0.6, notes: [[0, 330, 990, 0.2, 0.18]], noise: [0.4, 0.2, 900, 3000] },
  lane: { length: 1, notes: [[0, 262, 524, 0.3, 0.16], [0.08, 392, 784, 0.3, 0.14]], noise: [0.35, 0.3, 700, 4200] },
  whale: { length: 3.4, notes: [[0, 170, 330, 0.9, 0.36], [0.9, 330, 210, 0.8, 0.34], [2, 250, 420, 0.7, 0.3]] },
  dock: { length: 1.1, notes: [[0, 392, 392, 0.12, 0.3], [0.12, 587, 587, 0.16, 0.3], [0.26, 784, 786, 0.3, 0.3]], noise: [0.3, 0.3, 2200, 300] },
  hole: { length: 1.8, notes: [[0, 330, 40, 0.5, 0.7], [0.9, 80, 700, 0.3, 0.4]], noise: [0.8, 0.5, 1500, 200] },
  find: { length: 0.9, notes: [[0, 523, 523, 0.1, 0.26], [0.1, 659, 659, 0.1, 0.26], [0.2, 784, 784, 0.12, 0.26], [0.3, 1046, 1048, 0.28, 0.28]] },
} satisfies Record<string, Tone>;
export type HelmTone = keyof typeof TONES;
const ready = {} as Record<HelmTone, AudioBuffer[]>;
export function helmTone(name: HelmTone, gain = 0.5, speed = 1): void {
  if (volume.value <= 0 || gain < 0.02) return;
  playSound(ready[name] ??= makeSounds((rate) => renderTone(TONES[name], rate), 1), gain, speed);
}

export class Engine {
  private on: { level: GainNode; low: OscillatorNode; high: OscillatorNode; wind: BiquadFilterNode; air: GainNode; stop: () => void } | null = null;
  set(running: boolean, speed: number, boost: boolean): void {
    if (!running) { this.on?.stop(); this.on = null; return; }
    const s = speaker(); if (!s || s.c.state !== "running" || document.hidden) return;
    const c = s.c;
    if (!this.on) {
      const level = c.createGain(), low = c.createOscillator(), high = c.createOscillator(), soft = c.createBiquadFilter(), wind = c.createBiquadFilter(), air = c.createGain(), noise = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0), part = c.createGain();
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      low.type = "triangle"; high.type = "sawtooth"; soft.type = "lowpass"; soft.frequency.value = 420; wind.type = "bandpass"; wind.Q.value = 0.7; part.gain.value = 0.16; level.gain.value = 0; air.gain.value = 0; noise.buffer = b; noise.loop = true;
      low.connect(soft); high.connect(part).connect(soft); soft.connect(level); noise.connect(wind).connect(air).connect(level); level.connect(s.to);
      for (const o of [low, high, noise]) o.start();
      this.on = { level, low, high, wind, air, stop: () => { level.gain.setTargetAtTime(0, c.currentTime, 0.12); setTimeout(() => { for (const o of [low, high, noise]) o.stop(); level.disconnect(); }, 600); } };
    }
    const o = this.on, t = c.currentTime, f = 52 + speed * 1.9;
    o.low.frequency.setTargetAtTime(f, t, 0.12); o.high.frequency.setTargetAtTime(f * 1.505, t, 0.12); o.wind.frequency.setTargetAtTime(300 + speed * 55, t, 0.15);
    o.level.gain.setTargetAtTime(volume.value * (0.05 + Math.min(0.09, speed * 0.002)), t, 0.15); o.air.gain.setTargetAtTime(boost ? 0.9 : speed * 0.012, t, 0.15);
  }
}
