import { speaker, volume } from "./audio.ts";
import { graphics } from "./device.ts";
import { tune } from "./menu-sounds.ts";
import { practising } from "./practice.ts";
import { Conductor, score, type Note, type Theme } from "./round-score.ts";
import { lawsNow } from "./session.ts";

const PARTS = {
  bass: [1, 0.65, 0.28, 0.16, 0.08],
  keys: [1, 0.38, 0.11, 0.05],
  wood: [1, 0.06, 0.09, 0.28, 0.02, 0.03],
  pluck: [1, 0.54, 0.34, 0.1, 0.07, 0.08, 0.02],
};
const waves = new Map<string, PeriodicWave>();
let air: AudioBuffer | undefined;

function strike(out: GainNode, n: Note, at: number): void {
  const { voice, pitch, gain, duration } = n, c = out.context, g = c.createGain(), end = at + duration;
  const drum = voice === "kick" || voice === "clap" || voice === "shake";
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + (drum ? 0.002 : 0.007));
  g.gain.exponentialRampToValueAtTime(gain * (drum ? 0.28 : 0.55), at + duration * 0.34);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  g.connect(out);
  if (voice === "clap" || voice === "shake") {
    if (!air) {
      air = c.createBuffer(1, Math.ceil(c.sampleRate * 0.25), c.sampleRate);
      const data = air.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter();
    s.buffer = air;
    f.type = voice === "clap" ? "bandpass" : "highpass";
    f.frequency.value = voice === "clap" ? 1600 : 6800;
    s.connect(f).connect(g); s.start(at, Math.random() * 0.09, duration);
    return;
  }
  const o = c.createOscillator();
  if (voice === "kick") {
    o.frequency.setValueAtTime(168, at);
    o.frequency.exponentialRampToValueAtTime(52, at + duration * 0.32);
    o.frequency.exponentialRampToValueAtTime(42, end);
  } else {
    let wave = waves.get(voice);
    if (!wave) {
      const parts = PARTS[voice];
      wave = c.createPeriodicWave(new Float32Array(parts.length + 1), Float32Array.from([0, ...parts]));
      waves.set(voice, wave);
    }
    o.setPeriodicWave(wave);
    o.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
  }
  o.connect(g); o.start(at); o.stop(end);
}

const conductor = new Conductor();
let bus: GainNode | null = null, notes: Note[] = [], playing: Theme | null = null, length = 0;
function fade(): void {
  if (bus) bus.gain.setTargetAtTime(0, bus.context.currentTime, 0.014);
  bus = null;
}
function stop(): void { fade(); conductor.reset(); }
let hush: (() => void) | null = null;
const quiet = () => { stop(); hush?.(); };
document.addEventListener("visibilitychange", () => { if (document.hidden) quiet(); });
addEventListener("pagehide", quiet);
addEventListener("blur", quiet);

/** One game per page. A game with its own band still uses the same music switch. */
export const roundMusic = {
  own(quietly: () => void): void { quiet(); hush = quietly; },
  allowed(): boolean {
    return tune.on && volume.value > 0 && !document.hidden && document.hasFocus() && !document.body.classList.contains("in-menu")
      && !practising() && !lawsNow().some((l) => l.law === "statues");
  },
  update(left: number | null, theme: Theme = "swing", from = 30): void {
    if (hush) return;
    if (left === null || !(left > 0 && left <= from) || !this.allowed()) return stop();
    const s = speaker(0, "music");
    if (!s) return stop();
    if (playing !== theme || from !== length) {
      stop();
      playing = theme; length = from;
      notes = score(theme, graphics === "low", from);
    }
    conductor.update(s.c.currentTime, left, notes, fade, (note, at) => {
      if (!bus) {
        bus = s.c.createGain();
        bus.gain.value = 0;
        bus.gain.setTargetAtTime(1, s.c.currentTime, 0.09);
        bus.connect(s.to);
      }
      strike(bus, note, at);
    });
  },
};
