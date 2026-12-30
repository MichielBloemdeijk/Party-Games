import { BLASTS, renderBlast, type BlastName } from "./blast.ts";
import { renderCue, type Cue, Variations } from "./cue.ts";
import { heard as wanted, onLevels, type Kind } from "./levels.ts";
import { gunKind, type GunLook } from "./look.ts";

/** All sounds are synthesized: so there are no audio files to load. */
let ctx: AudioContext | null = null;
let mix: GainNode, voices: GainNode, sides: GainNode, ways: Record<Kind, { c: AudioContext; to: GainNode }>;
let bus: GainNode, loud: GainNode, punchy: GainNode, room: GainNode;
let noise: AudioBuffer, impulse: AudioBuffer, echo: ConvolverNode;
let echoUntil = 0;
/** A few versions of each heavy sound, so that repeated shots do not sound like copies. */
const blasts = {} as Record<BlastName, AudioBuffer[]>;
// Move the faders even for notes already queued, with a short ramp to avoid clicks.
let effectsLevel = 0.5, voiceLevel = 0.5;
/** How loud each fader is: what the host chose, times what somebody chose on this device. Nothing else needs to know about the second. */
const faders = {
  loud: () => effectsLevel * wanted("effects") * 1.1,
  punchy: () => effectsLevel * wanted("effects") * 1.3,
  voices: () => voiceLevel * 1.4,
  effects: () => wanted("effects"),
  music: () => wanted("music"),
};
function fade(): void {
  const move = (g: GainNode | undefined, level: number) => g?.gain.setTargetAtTime(level, g.context.currentTime, 0.006);
  move(loud, faders.loud()); move(punchy, faders.punchy()); move(voices, faders.voices());
  move(sides, faders.effects()); move(ways?.effects.to, faders.effects()); move(ways?.music.to, faders.music());
}
onLevels(fade);
/** The volume that the host chose, and 0 while a rule wants silence. */
export const volume = {
  get value(): number { return effectsLevel; },
  set value(level: number) { effectsLevel = level; fade(); },
};

/** Browsers keep audio paused until the first key press or click. */
export function unlockAudio(): void {
  if (ctx && !document.hidden && ctx.state !== "running") void ctx.resume();
}

/** "running" once sound can be heard. */
export const audioState = () => ctx?.state ?? "off";

/** The title only needs the mixer. Games add the heavier effects during loading. */
export function openAudio(): void {
  if (ctx) return;
  const c = (ctx = new AudioContext()), limit = c.createWaveShaper();
  mix = c.createGain();
  // Rounds off only what is too loud at that instant. A compressor would also push down the sounds that follow.
  // It stops well below 1, because between two samples the wave can still go higher.
  mix.gain.value = document.hidden ? 0 : 1 / 6;
  limit.curve = Float32Array.from({ length: 6145 }, (_, i) => { const x = (i / 3072 - 1) * 6, a = Math.abs(x); return Math.sign(x) * (a < 0.55 ? a : 0.55 + 0.29 * Math.tanh((a - 0.55) / 0.29)); });
  mix.connect(limit).connect(c.destination);
  // Share the center channel. Reading the beat must not build audio nodes every frame.
  voices = c.createGain();
  voices.gain.value = faders.voices();
  voices.connect(mix);
  const center = c.createStereoPanner();
  center.connect(voices);
  // Your own faders come before the one center. It plays mono softer than stereo, so music with a center of its own would be softer than next to a stereo motor.
  const own = (level: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = level; g.connect(to); return g; };
  ways = { effects: { c, to: own(faders.effects(), center) }, music: { c, to: own(faders.music(), center) } };
  // Effects from the left or right have a panner already.
  sides = own(faders.effects(), voices);
  // The network goes on behind another tab, so without this the game would keep making noise there.
  let slept = false;
  const visibility = () => {
    mix.gain.setTargetAtTime(document.hidden ? 0 : 1 / 6, c.currentTime, 0.012);
    if (document.hidden) {
      // A long alarm should not continue where it left off after a tab switch.
      for (const source of playing) source.stop(c.currentTime + 0.07);
      setTimeout(() => {
        if (!document.hidden || c.state !== "running") return;
        // The echo also freezes on suspend. Empty it after the fade, while the tab is silent.
        if (echoUntil > c.currentTime) resetEcho(c);
        slept = true; void c.suspend();
      }, 80);
    } else if (slept) { slept = false; void c.resume(); }
  };
  document.addEventListener("visibilitychange", visibility);
  if (document.hidden) visibility();
}

/** Opening the audio device can block for a second, so do it while loading. */
export function initAudio(): void {
  openAudio();
  const c = ctx!;
  bus = c.createGain();
  bus.gain.value = 1.5;
  const bite = c.createWaveShaper(), low = c.createBiquadFilter(), high = c.createBiquadFilter();
  // Gentle overdrive gives deep tones overtones, so that small speakers can play them too.
  bite.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2) / Math.tanh(2));
  bite.oversample = "2x";
  low.type = "highpass"; low.frequency.value = 45;
  high.type = "highshelf"; high.frequency.value = 2200; high.gain.value = 5;
  loud = c.createGain();
  loud.gain.value = faders.loud();
  bus.connect(bite).connect(low).connect(high).connect(loud).connect(mix);
  const buffer = (seconds: number, make: (i: number, d: Float32Array) => number) => {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = make(i, d);
    return b;
  };
  punchy = c.createGain();
  punchy.gain.value = faders.punchy();
  punchy.connect(mix);
  for (const name of Object.keys(BLASTS) as BlastName[]) blasts[name] = [0, 1, 2].map(() => {
    const d = renderBlast(BLASTS[name], c.sampleRate), b = c.createBuffer(1, d.length, c.sampleRate);
    b.copyToChannel(d, 0);
    return b;
  });
  noise = buffer(1, () => Math.random() * 2 - 1);
  // A short room echo gives the modern sounds some depth.
  impulse = buffer(0.7, (i) => (Math.random() * 2 - 1) * Math.exp((-i / c.sampleRate) * 9));
  room = c.createGain();
  room.gain.value = 0.22;
  resetEcho(c);
}

function resetEcho(c: AudioContext): void {
  if (echo) { room.disconnect(); echo.disconnect(); }
  echo = c.createConvolver();
  echo.buffer = impulse;
  room.connect(echo).connect(bus);
  echoUntil = 0;
}

const playing = new Set<AudioScheduledSourceNode>();
function track(source: AudioScheduledSourceNode): void {
  playing.add(source);
  source.onended = () => playing.delete(source);
}

function envelope(t: number, time: number, gain: number, attack: number, wet: boolean): GainNode {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(attack ? 0.0001 : gain, t);
  if (attack) g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + time);
  g.connect(bus);
  if (wet) {
    g.connect(room);
    echoUntil = Math.max(echoUntil, t + time + impulse.duration);
  }
  return g;
}

// ---------------------------------------------------------------- modern: layered, with body and air

function tone(type: OscillatorType, from: number, to: number, time: number, gain: number, at = 0, attack = 0): void {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
  o.connect(envelope(t, time, gain, attack, true));
  o.start(t); o.stop(t + time); track(o);
}
function air(from: number, to: number, time: number, gain: number, type: BiquadFilterType = "lowpass", at = 0, attack = 0, q = 0.8): void {
  const t = ctx!.currentTime + at, s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter();
  s.buffer = noise;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + time);
  s.connect(f).connect(envelope(t, time, gain, attack, true));
  s.start(t, Math.random() * 0.3); s.stop(t + time); track(s);
}

/** The minigun fires all the time, so it has to be quieter than single shots. */
const LEVEL = { blaster: 0.55, minigun: 0.32, sniper: 0.73, shotgun: 0.65, launcher: 0.6 };

/** Plays one of the computed heavy sounds. `speed` changes pitch and length together. */
function blast(name: BlastName, gain: number, speed = 1): boolean {
  return sample(blasts[name], gain, speed, 0.05);
}

/** The sharp first instant of a sound. */
const snap = (gain: number, from = 3000): void => air(from, from * 1.5, 0.022, gain, "highpass");

function modern(sound: Sound, n: number, p: number, w?: GunLook): boolean {
  const v = 0.95 + Math.random() * 0.1;
  switch (sound) {
    case "shot": { const kind = gunKind(w); if (!blast(kind, LEVEL[kind] * n)) return false; if (kind === "shotgun") air(3200, 2200, 0.05, 0.25 * n, "bandpass", 0.3, 0, 4); break; }
    case "hit": return blast("hit", Math.min(1, 0.4 + p * 0.17) * n, 1.15 - p * 0.1);
    case "boom": return blast("boom", 0.6 * n, 1.1 - p * 0.08);
    case "dash": return blast("dash", 0.62 * n);
    case "throw": air(1200, 3800, 0.15, 0.42 * n, "bandpass", 0, 0.02, 1.4); tone("triangle", 380, 700, 0.12, 0.08 * n); break;
    case "boo": tone("triangle", 300 * v, 560, 0.16, 0.3 * n, 0, 0.03); tone("triangle", 560 * v, 190, 0.5, 0.34 * n, 0.14, 0.02); tone("sawtooth", 575 * v, 195, 0.45, 0.07 * n, 0.14, 0.02); air(900, 2400, 0.5, 0.16 * n, "bandpass", 0, 0.12); break;
    case "wall": snap(0.12 * n); tone("triangle", 220, 660, 0.2, 0.24 * n, 0, 0.01); tone("triangle", 880, 1320, 0.26, 0.13 * n, 0.05, 0.02); air(3500, 9000, 0.18, 0.1 * n, "highpass"); break;
    case "chip": tone("triangle", 2400 * v, 1600, 0.06, 0.16 * n); snap(0.14 * n, 4000); break;
    case "break": snap(0.25 * n); air(9000, 1500, 0.32, 0.28 * n); for (let i = 0; i < 7; i++) tone("triangle", 1900 + Math.random() * 3000, 1500, 0.13, 0.06 * n, i * 0.03 + Math.random() * 0.03); break;
    case "smash": snap(0.3 * n, 2000); air(2600 * v, 350, 0.28, 0.5 * n, "bandpass", 0, 0, 0.8); tone("triangle", 190 * v, 60, 0.18, 0.4 * n); for (let i = 0; i < 5; i++) tone("square", (240 + Math.random() * 420) * v, 150, 0.05, 0.07 * n, 0.03 + i * 0.035 + Math.random() * 0.03); break;
    case "fall": tone("triangle", 880, 110, 0.9, 0.25 * n); air(900, 3600, 0.8, 0.18 * n, "bandpass", 0, 0.25); break;
    case "ko": [587, 880, 1175].forEach((f, i) => { tone("triangle", f, f, 0.35, 0.22 * n, i * 0.07); tone("triangle", f * 2, f * 2, 0.25, 0.09 * n, i * 0.07); }); break;
    // The way down of the one above: it is you who goes.
    case "down": tone("sine", 150, 45, 0.3, 0.45 * n); [587, 440, 294].forEach((f, i) => { tone("triangle", f, f * 0.97, i === 2 ? 0.4 : 0.2, 0.26 * n, i * 0.08, 0.005); tone("triangle", f * 2, f * 1.94, 0.16, 0.08 * n, i * 0.08, 0.005); }); break;
    case "earned": [1175, 1568, 2349].forEach((f, i) => { tone("triangle", f, f, 0.4, 0.12 * n, i * 0.08, 0.005); tone("sine", f * 2, f * 2, 0.3, 0.04 * n, i * 0.08, 0.005); }); break;
    case "win": [392, 494, 587, 784, 988].forEach((f, i) => { tone("triangle", f, f, 0.68, 0.1 * n, i * 0.1, 0.01); tone("sine", f * 2, f * 2, 0.42, 0.028 * n, i * 0.1, 0.01); tone("sine", f / 2, f / 2, 0.7, 0.065 * n, i * 0.1, 0.01); }); break;
  }
  return true;
}

/** For tests: how many sounds were really started. */
export const played = { count: 0 };

export type Sound = "shot" | "hit" | "boom" | "dash" | "wall" | "break" | "smash" | "chip" | "fall" | "throw" | "boo" | "win" | "ko" | "down" | "earned";
/** How much noise others made just now. It halves in a quarter of a second. */
let crowd = 0, heard = 0;
/** The busier it is, the softer the things that happen to others. What you do yourself, at 1, always sounds the same. `play` does this already. */
export function crowded(near: number): number {
  if (near >= 0.9 || !ctx || document.hidden) return near;
  const now = ctx.currentTime;
  crowd = crowd * 0.5 ** ((now - heard) / 0.25) + near; heard = now;
  return near / Math.max(1, crowd) ** 0.7;
}
/** `near` is 0..1, `power` scales heavier hits and shots. */
export function play(sound: Sound, near = 1, power = 1, weapon?: GunLook): void {
  if (!bus || ctx?.state !== "running" || document.hidden || volume.value <= 0 || near < 0.03) return;
  if (modern(sound, crowded(near), Math.min(3, power), weapon)) played.count++;
}

/** For sounds that are made somewhere else: where they go, from the left (-1) to the right (1). Null as long as nothing can be heard. Music says so, and then follows the Music slider. It always comes from the middle. */
function channel(pan = 0, kind: Kind = "effects"): { c: AudioContext; to: AudioNode } | null {
  if (ctx?.state !== "running" || document.hidden || voiceLevel <= 0) return null;
  if (kind === "music" || !pan) return ways[kind];
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(sides);
  return { c: ctx, to: p };
}
/** A silent movie can turn down game effects and still play its own soundtrack. */
export const speaker = Object.defineProperty(channel, "volume", {
  get: () => voiceLevel,
  set(level: number) { voiceLevel = level; fade(); },
}) as typeof channel & { volume: number };

/** Sounds that another game computes itself: a few versions, so that repeats do not sound like copies. */
export const makeSounds = (render: (rate: number) => Float32Array<ArrayBuffer>, versions: number): AudioBuffer[] => ctx ? Array.from({ length: versions }, () => {
  const d = render(ctx!.sampleRate), b = ctx!.createBuffer(1, d.length, ctx!.sampleRate), end = Math.min(d.length, Math.floor(ctx!.sampleRate * 0.008));
  // A fraction of a millisecond softens the first sample of raw noise without blunting the hit.
  const attack = Math.min(d.length, Math.ceil(ctx!.sampleRate * 0.0006));
  for (let i = 0; i < attack; i++) d[i] *= i / attack;
  // A sound that stops halfway ends with a click.
  for (let i = 0; i < end; i++) d[d.length - 1 - i] *= i / end;
  b.copyToChannel(d, 0);
  return b;
}) : [];

const variations = new WeakMap<AudioBuffer[], Variations>();
function sample(versions: AudioBuffer[], gain: number, speed: number, spread: number, pan = 0): boolean {
  const c = ctx!;
  let choices = variations.get(versions);
  if (!choices) variations.set(versions, choices = new Variations());
  const index = choices.pick(c.currentTime, gain, versions.length);
  if (index < 0) return false;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = versions[index];
  s.playbackRate.value = speed * (1 + (Math.random() * 2 - 1) * spread);
  s.connect(g);
  if (pan) {
    // Match the centre level of a mono source routed directly to the effects bus.
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.gain.value = gain * Math.SQRT2;
    g.connect(p).connect(punchy);
  } else {
    g.gain.value = gain;
    g.connect(punchy);
  }
  s.start(); track(s);
  return true;
}

/** Pass zero spread for a musical cue that must stay in tune. */
export function playSound(versions: AudioBuffer[], gain: number, speed = 1, spread = 0.035, pan = 0): void {
  if (!punchy || ctx?.state !== "running" || document.hidden || volume.value <= 0 || gain < 0.02 || !versions.length) return;
  if (sample(versions, gain, speed, spread, pan)) played.count++;
}

const made = new WeakMap<Cue, AudioBuffer[]>();
/** Supply the same cue objects on every call. Build frequent effects during loading. */
function samplesOf(cue: Cue): AudioBuffer[] {
  let versions = made.get(cue);
  if (!versions) {
    versions = makeSounds((rate) => renderCue(cue, rate), cue.noise || cue.scatter ? 2 : 1);
    made.set(cue, versions);
  }
  return versions;
}
export function prepareEffects(cues: Record<string, Cue>): void {
  if (ctx) for (const cue of Object.values(cues)) samplesOf(cue);
}
export function effect(cue: Cue, gain = 1, speed = 1, spread = 0.035): void {
  if (!punchy || ctx?.state !== "running" || document.hidden || volume.value <= 0 || gain < 0.02) return;
  if (sample(samplesOf(cue), gain, speed, spread)) played.count++;
}
