import { BLASTS, renderBlast, type BlastName } from "./blast.ts";
import { gunKind, type GunLook } from "./look.ts";

/** All sounds are synthesized: so there are no audio files to load. */
let ctx: AudioContext | null = null;
/** Everything goes through `bus`, which adds bite, brightness and volume. */
let master: GainNode, bus: GainNode, loud: GainNode, punchy: GainNode, room: GainNode;
let noise: AudioBuffer;
/** A few versions of each heavy sound, so that repeated shots do not sound like copies. */
const blasts = {} as Record<BlastName, AudioBuffer[]>;
export const volume = { value: 0.5 };

/** Browsers keep audio paused until the first key press or click. */
export function unlockAudio(): void {
  if (ctx && ctx.state !== "running") void ctx.resume();
}

/** "running" once sound can be heard. */
export const audioState = () => ctx?.state ?? "off";

/** Opening the audio device can block for a second, so do it while loading. */
export function initAudio(): void {
  const c = (ctx = new AudioContext());
  master = c.createGain();
  const squash = c.createDynamicsCompressor();
  master.connect(squash).connect(c.destination);
  bus = c.createGain();
  bus.gain.value = 1.5;
  const bite = c.createWaveShaper(), low = c.createBiquadFilter(), high = c.createBiquadFilter(), fit = c.createGain(), limit = c.createWaveShaper();
  // Gentle overdrive gives deep tones overtones, so that small speakers can play them too.
  bite.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2) / Math.tanh(2));
  bite.oversample = "2x";
  low.type = "highpass"; low.frequency.value = 45;
  high.type = "highshelf"; high.frequency.value = 2200; high.gain.value = 5;
  // Rounds off only what is too loud at that instant. A compressor would also push down the sounds that follow.
  fit.gain.value = 1 / 6;
  limit.curve = Float32Array.from({ length: 6145 }, (_, i) => { const x = (i / 3072 - 1) * 6, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); });
  fit.connect(limit).connect(c.destination);
  loud = c.createGain();
  bus.connect(bite).connect(low).connect(high).connect(loud).connect(fit);
  const buffer = (seconds: number, make: (i: number, d: Float32Array) => number) => {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = make(i, d);
    return b;
  };
  punchy = c.createGain();
  punchy.connect(fit);
  for (const name of Object.keys(BLASTS) as BlastName[]) blasts[name] = [0, 1, 2].map(() => {
    const d = renderBlast(BLASTS[name], c.sampleRate), b = c.createBuffer(1, d.length, c.sampleRate);
    b.copyToChannel(d, 0);
    return b;
  });
  noise = buffer(1, () => Math.random() * 2 - 1);
  // A short room echo gives the modern sounds some depth.
  const echo = c.createConvolver();
  echo.buffer = buffer(0.7, (i) => (Math.random() * 2 - 1) * Math.exp((-i / c.sampleRate) * 9));
  room = c.createGain();
  room.gain.value = 0.22;
  room.connect(echo).connect(bus);
}

function envelope(t: number, time: number, gain: number, attack: number, wet: boolean): GainNode {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(attack ? 0.0001 : gain, t);
  if (attack) g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + time);
  g.connect(bus);
  if (wet) g.connect(room);
  return g;
}

// ---------------------------------------------------------------- modern: layered, with body and air

function tone(type: OscillatorType, from: number, to: number, time: number, gain: number, at = 0, attack = 0): void {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  o.connect(envelope(t, time, gain, attack, true));
  o.start(t); o.stop(t + time);
}
function air(from: number, to: number, time: number, gain: number, type: BiquadFilterType = "lowpass", at = 0, attack = 0, q = 0.8): void {
  const t = ctx!.currentTime + at, s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter();
  s.buffer = noise;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  s.connect(f).connect(envelope(t, time, gain, attack, true));
  s.start(t, Math.random() * 0.3); s.stop(t + time);
}

/** The minigun fires all the time, so it has to be quieter than single shots. */
const LEVEL = { blaster: 0.7, minigun: 0.4, sniper: 0.95, shotgun: 0.9, launcher: 0.8 };

/** Plays one of the computed heavy sounds. `speed` changes pitch and length together. */
function blast(name: BlastName, gain: number, speed = 1): void {
  const s = ctx!.createBufferSource(), g = ctx!.createGain(), all = blasts[name];
  s.buffer = all[Math.floor(Math.random() * all.length)];
  s.playbackRate.value = speed * (0.95 + Math.random() * 0.1);
  g.gain.value = gain;
  s.connect(g).connect(punchy);
  s.start();
}

/** The sharp first instant of a sound. */
const snap = (gain: number, from = 3000): void => air(from, from * 1.5, 0.022, gain, "highpass");

function modern(sound: Sound, n: number, p: number, w?: GunLook): void {
  const v = 0.95 + Math.random() * 0.1;
  switch (sound) {
    case "shot": { const kind = gunKind(w); blast(kind, LEVEL[kind] * n); if (kind === "shotgun") air(3200, 2200, 0.05, 0.25 * n, "bandpass", 0.3, 0, 4); break; }
    case "hit": blast("hit", Math.min(1, 0.4 + p * 0.17) * n, 1.15 - p * 0.1); break;
    case "boom": blast("boom", n, 1.1 - p * 0.08); break;
    case "dash": blast("dash", 0.62 * n); break;
    case "throw": air(1200, 3800, 0.15, 0.42 * n, "bandpass", 0, 0.02, 1.4); tone("triangle", 380, 700, 0.12, 0.08 * n); break;
    case "boo": tone("triangle", 300 * v, 560, 0.16, 0.3 * n, 0, 0.03); tone("triangle", 560 * v, 190, 0.5, 0.34 * n, 0.14, 0.02); tone("sawtooth", 575 * v, 195, 0.45, 0.07 * n, 0.14, 0.02); air(900, 2400, 0.5, 0.16 * n, "bandpass", 0, 0.12); break;
    case "wall": snap(0.12 * n); tone("triangle", 220, 660, 0.2, 0.24 * n, 0, 0.01); tone("triangle", 880, 1320, 0.26, 0.13 * n, 0.05, 0.02); air(3500, 9000, 0.18, 0.1 * n, "highpass"); break;
    case "chip": tone("triangle", 2400 * v, 1600, 0.06, 0.16 * n); snap(0.14 * n, 4000); break;
    case "break": snap(0.25 * n); air(9000, 1500, 0.32, 0.28 * n); for (let i = 0; i < 7; i++) tone("triangle", 1900 + Math.random() * 3000, 1500, 0.13, 0.06 * n, i * 0.03 + Math.random() * 0.03); break;
    case "smash": snap(0.3 * n, 2000); air(2600 * v, 350, 0.28, 0.5 * n, "bandpass", 0, 0, 0.8); tone("triangle", 190 * v, 60, 0.18, 0.4 * n); for (let i = 0; i < 5; i++) tone("square", (240 + Math.random() * 420) * v, 150, 0.05, 0.07 * n, 0.03 + i * 0.035 + Math.random() * 0.03); break;
    case "fall": tone("triangle", 880, 110, 0.9, 0.25 * n); air(900, 3600, 0.8, 0.18 * n, "bandpass", 0, 0.25); break;
    case "ko": [587, 880, 1175].forEach((f, i) => { tone("triangle", f, f, 0.35, 0.22, i * 0.07); tone("triangle", f * 2, f * 2, 0.25, 0.09, i * 0.07); }); break;
    case "earned": [1175, 1568, 2349].forEach((f, i) => { tone("triangle", f, f, 0.4, 0.12, i * 0.08, 0.005); tone("sine", f * 2, f * 2, 0.3, 0.04, i * 0.08, 0.005); }); break;
    case "win": [392, 494, 587, 784, 988].forEach((f, i) => { tone("triangle", f, f, 0.7, 0.15, i * 0.1, 0.01); tone("triangle", f * 2, f * 2, 0.5, 0.06, i * 0.1, 0.01); tone("sine", f / 2, f / 2, 0.7, 0.08, i * 0.1, 0.01); }); break;
  }
}

/** For tests: how many sounds were really started. */
export const played = { count: 0 };

export type Sound = "shot" | "hit" | "boom" | "dash" | "wall" | "break" | "smash" | "chip" | "fall" | "throw" | "boo" | "win" | "ko" | "earned";
/** `near` is 0..1, `power` scales heavier hits and shots. */
export function play(sound: Sound, near = 1, power = 1, weapon?: GunLook): void {
  if (!ctx || ctx.state !== "running" || near < 0.03) return;
  played.count++;
  master.gain.value = volume.value;
  loud.gain.value = volume.value * 1.1;
  punchy.gain.value = volume.value * 1.3;
  modern(sound, near, Math.min(3, power), weapon);
}

/** For sounds that are made somewhere else: where they go, from the left (-1) to the right (1). Null as long as nothing can be heard. */
export function speaker(pan = 0): { c: AudioContext; to: AudioNode } | null {
  if (!ctx || ctx.state !== "running" || speaker.volume <= 0) return null;
  const p = ctx.createStereoPanner(), g = ctx.createGain();
  p.pan.value = Math.max(-1, Math.min(1, pan)); g.gain.value = speaker.volume * 1.4;
  p.connect(g).connect(ctx.destination);
  return { c: ctx, to: p };
}
/** The volume of those, which goes on when `volume` is turned off. */
speaker.volume = 0.5;

/** Sounds that another game computes itself: a few versions, so that repeats do not sound like copies. */
export const makeSounds = (render: (rate: number) => Float32Array<ArrayBuffer>, versions: number): AudioBuffer[] => ctx ? Array.from({ length: versions }, () => {
  const d = render(ctx!.sampleRate), b = ctx!.createBuffer(1, d.length, ctx!.sampleRate);
  b.copyToChannel(d, 0);
  return b;
}) : [];
export function playSound(versions: AudioBuffer[], gain: number, speed = 1): void {
  if (!ctx || ctx.state !== "running" || gain < 0.02 || !versions.length) return;
  played.count++;
  punchy.gain.value = volume.value * 1.3;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = versions[Math.floor(Math.random() * versions.length)];
  s.playbackRate.value = speed * (0.93 + Math.random() * 0.14);
  g.gain.value = gain;
  s.connect(g).connect(punchy);
  s.start();
}
