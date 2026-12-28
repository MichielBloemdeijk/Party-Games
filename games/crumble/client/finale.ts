import { speaker, volume } from "../../../core/client/audio.ts";

// The last half minute has music of its own: a drum and a bass that climb, and in the last ten seconds a heart.

let noise: AudioBuffer | null = null;
function tone(type: OscillatorType, from: number, to: number, time: number, gain: number, at: number, cut = 0): void {
  const s = volume.value > 0 ? speaker() : null; if (!s) return;
  const { c, to: end } = s, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + time * 0.7);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + time);
  if (cut) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 5; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(90, cut * 0.3), t + time); o.connect(f).connect(g).connect(end); } else o.connect(g).connect(end);
  o.start(t); o.stop(t + time + 0.02);
}
function hat(gain: number, at: number, time = 0.04): void {
  const s = volume.value > 0 ? speaker() : null; if (!s) return;
  const { c, to } = s, t = c.currentTime + at, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  if (!noise) { noise = c.createBuffer(1, c.sampleRate >> 1, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  b.buffer = noise; f.type = "highpass"; f.frequency.value = 7000; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0006, t + time); b.connect(f).connect(g).connect(to); b.start(t, Math.random() * 0.3); b.stop(t + time + 0.02);
}
/** Two bars of bass, in half steps from E. It climbs in the last ten seconds. */
const BASS = [0, 0, 7, 0, 3, 3, 5, 7], LOW = 41.2;
export class Finale {
  private last = -1;
  /** Call it every frame with the seconds that are left, or null when it is not the finale. */
  update(left: number | null): void {
    if (left === null) { this.last = -1; return; }
    // Two beats a second, and every beat has four steps.
    const step = Math.floor((60 - left) * 8); if (step === this.last || left <= 0) return; this.last = step;
    const end = left <= 10, beat = step % 4 === 0, bar = Math.floor(step / 4) % 8, up = end ? Math.floor(10 - left) * 0.5 : 0, f = LOW * 2 ** ((BASS[bar] + up) / 12);
    if (beat) { tone("sine", 150, 44, 0.26, 0.5, 0); if (bar % 2) hat(0.16, 0, 0.12); }
    if (step % 2 === 0) { tone("sawtooth", f * 2, f * 2, 0.2, 0.17, 0, end ? 1500 : 700); hat(end ? 0.09 : 0.05, 0.0625 * 0); }
    if (end) { hat(0.05, 0); if (step % 8 === 0 || step % 8 === 2) tone("sine", step % 8 ? 74 : 92, 38, 0.3, 0.8, 0); if (left < 5 && step % 2 === 0) tone("square", f * 8, f * 8, 0.09, 0.045, 0); }
  }
}
