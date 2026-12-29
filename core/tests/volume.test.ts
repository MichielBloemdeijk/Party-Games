import { afterEach, beforeEach, expect, test, vi } from "vitest";

/** Enough of a mixer to follow which faders a sound passes. */
class Node {
  gain = { value: 1, setTargetAtTime: (v: number) => { this.gain.value = v; } };
  pan = { value: 0 }; frequency = { value: 0 }; to: Node[] = []; context = { currentTime: 0 }; curve = null;
  connect(n: Node): Node { this.to.push(n); return n; }
  disconnect(): void { this.to = []; }
}
const made = new Set<Node>();
class Mixer {
  currentTime = 0; sampleRate = 100; state = "running"; destination = new Node();
  createGain = () => new Node(); createWaveShaper = () => new Node(); createStereoPanner = () => { const n = new Node(); made.add(n); return n; }; createBiquadFilter = () => new Node(); createConvolver = () => new Node();
  createBuffer = (_n: number, length: number) => ({ duration: length / 100, getChannelData: () => new Float32Array(length), copyToChannel: () => {} });
}
let store: Record<string, string>, page: EventTarget;
/** A page opens: everything reads the settings of this device again. */
async function open() {
  vi.resetModules();
  const [audio, levels, { tune }] = [await import("../client/audio.ts"), await import("../client/levels.ts"), await import("../client/menu-sounds.ts")];
  audio.initAudio();
  audio.volume.value = audio.speaker.volume = 0.5;
  /** How loud something comes out, without the headroom of the mixer that everything shares. */
  const heard = (n: Node): number => n.gain.value * (n.to[0] ? heard(n.to[0]) : 1);
  return { ...audio, ...levels, tune, effects: (pan = 0) => heard(audio.speaker(pan)!.to as never) * 6, music: () => heard(audio.speaker(0, "music")!.to as never) * 6 };
}
beforeEach(() => {
  store = {}; page = new EventTarget();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("AudioContext", Mixer);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("nothing changes for whoever leaves the sliders alone", async () => {
  const a = await open();
  expect([a.levelOf("effects"), a.levelOf("music"), a.tune.shown()]).toEqual([1, 1, 1]);
  expect(a.effects()).toBeCloseTo(0.7);
  expect(a.music()).toBeCloseTo(0.7);
});

/** Every fader and panner on the way from here to the ear. */
const way = (n: Node): Node[] => [n, ...(n.to[0] ? way(n.to[0]) : [])];
test("music and effects share one center, so a stereo motor makes neither louder than the other", async () => {
  const a = await open(), ways = [a.speaker()!, a.speaker(0, "music")!].map((s) => way(s.to as never));
  // Each has a fader of its own, and after that everything is the same.
  expect(ways[0][0]).not.toBe(ways[1][0]);
  expect(ways[0].slice(1).map((n, i) => n === ways[1][i + 1])).toEqual(ways[0].slice(1).map(() => true));
  expect(ways[1]).toHaveLength(ways[0].length);
  const center = (n: Node) => made.has(n);
  expect(ways.map((w) => w.filter(center).length)).toEqual([1, 1]);
  // From the side there is one panner too: its own.
  const side = way(a.speaker(-1)!.to as never);
  expect([side.filter(center).length, side.includes(ways[0].find(center)!)]).toEqual([1, false]);
});

test("your own level multiplies the one of the host, and each slider leaves the other alone", async () => {
  const a = await open();
  a.setLevel("effects", 0.5);
  expect([a.effects(), a.effects(-1), a.music()].map((n) => +n.toFixed(3))).toEqual([0.35, 0.35, 0.7]);
  a.setLevel("music", 0.2);
  a.speaker.volume = 1;
  expect([a.effects(), a.music()].map((n) => +n.toFixed(3))).toEqual([0.7, 0.28]);
  // Games ask this to see whether a rule wants silence, so it stays the volume of the host.
  expect(a.volume.value).toBe(0.5);
});

test("silence on purpose stays silent, whatever somebody chose", async () => {
  const a = await open();
  a.speaker.volume = a.volume.value = 0;
  for (const level of [0, 0.4, 1]) {
    a.setLevel("effects", level); a.setLevel("music", level);
    expect([a.volume.value, a.speaker(), a.speaker(0, "music")]).toEqual([0, null, null]);
  }
  a.speaker.volume = 0.5;
  expect(a.music()).toBeCloseTo(0.7);
});

test("no effects still leaves the music, and the other way around", async () => {
  const a = await open();
  a.setLevel("effects", 0);
  expect([a.effects(), +a.music().toFixed(3)]).toEqual([0, 0.7]);
  a.setLevel("effects", 1); a.setLevel("music", 0);
  expect([+a.effects().toFixed(3), a.music()]).toEqual([0.7, 0]);
});

test("the levels are remembered, and nonsense counts as normal", async () => {
  const a = await open();
  a.setLevel("effects", 0.35); a.setLevel("music", 0);
  const b = await open();
  expect([b.levelOf("effects"), b.levelOf("music")]).toEqual([0.35, 0]);
  expect(b.effects()).toBeCloseTo(0.245);
  store["volume-effects"] = "loud"; store["volume-music"] = "-20";
  const c = await open();
  expect([c.levelOf("effects"), c.levelOf("music")]).toEqual([1, 1]);
  c.setLevel("effects", 7); c.setLevel("music", NaN);
  expect([c.levelOf("effects"), c.levelOf("music")]).toEqual([1, 0]);
});

test("without storage the sliders work until the page closes", async () => {
  const no = () => { throw new Error("private"); };
  vi.stubGlobal("localStorage", { getItem: no, setItem: no });
  const a = await open();
  a.setLevel("effects", 0.5); a.slideMusic(0);
  expect(a.effects()).toBeCloseTo(0.35);
  a.tune.toggle();
  expect(a.tune.shown()).toBe(1);
});

test("the music switch and the slider agree", async () => {
  vi.useFakeTimers();
  const a = await open(), { tune } = a;
  a.slideMusic(0.6); vi.advanceTimersByTime(1500);
  expect(tune.toggle()).toBe(false);
  expect(tune.shown()).toBe(0);
  expect(tune.toggle()).toBe(true);
  expect(tune.shown()).toBe(0.6);
  // In small steps down to nothing, as with a controller. The switch says off, and brings back what it was.
  for (const level of [0.4, 0.2, 0]) a.slideMusic(level);
  expect(tune.shown()).toBe(0);
  const b = await open(), later = b.tune;
  expect(later.shown()).toBe(0);
  expect(later.toggle()).toBe(true);
  expect(later.shown()).toBe(0.6);
  // Up from off turns it on.
  later.toggle(); b.slideMusic(0.05);
  expect([later.on, later.shown(), store.tune]).toEqual([true, 0.05, "on"]);
});

test("music off means no music at all, also not the one of a law", async () => {
  const a = await open();
  a.tune.toggle();
  expect([a.music(), +a.effects().toFixed(3)]).toEqual([0, 0.7]);
  expect((await open()).music()).toBe(0);
  a.tune.toggle();
  expect(a.music()).toBeCloseTo(0.7);
  a.tune.toggle(); a.slideMusic(0.5);
  expect(a.music()).toBeCloseTo(0.35);
});

test("the tune of the menu stops and starts with the switch, wherever that changes", async () => {
  const { tune, slideMusic } = await open();
  tune.play();
  expect(tune.timer).toBeTruthy();
  tune.toggle();
  expect(tune.timer).toBe(0);
  slideMusic(0.3);
  expect(tune.timer).toBeTruthy();
  store.tune = "off"; page.dispatchEvent(Object.assign(new Event("storage"), { key: "tune" }));
  expect(tune.timer).toBe(0);
  store.tune = "on"; page.dispatchEvent(Object.assign(new Event("storage"), { key: "tune" }));
  expect(tune.timer).toBeTruthy();
  tune.stop();
});

test("music comes back at the last level that stayed for a moment", async () => {
  vi.useFakeTimers();
  const a = await open(), keys = (...levels: number[]) => { for (const l of levels) { a.slideMusic(l); vi.advanceTimersByTime(200); } }, pause = () => vi.advanceTimersByTime(1500);
  // Off with the button, and then up a little and down again.
  keys(0.6); pause();
  a.tune.toggle(); keys(0.05, 0); pause();
  expect(a.tune.toggle()).toBe(true);
  expect(a.tune.shown()).toBe(0.6);
  // A pause at 40 without leaving the slider.
  keys(1); pause(); keys(0.8, 0.6, 0.4); pause(); keys(0.35, 0.2, 0.05, 0);
  expect(a.tune.toggle()).toBe(true);
  expect(a.tune.shown()).toBe(0.4);
  // No pause on the way: from where it began.
  keys(0.35, 0.2, 0); pause();
  const later = await open();
  later.tune.toggle();
  expect(later.tune.shown()).toBe(0.4);
});

test("another tab or a round in a frame changes it here at once", async () => {
  const a = await open(), seen = vi.fn();
  a.onLevels(seen);
  const tell = (key: string, value: string) => { store[key] = value; page.dispatchEvent(Object.assign(new Event("storage"), { key })); };
  tell("name", "Ann");
  expect(seen).not.toHaveBeenCalled();
  tell("volume-effects", "50");
  expect(a.effects()).toBeCloseTo(0.35);
  tell("tune", "off");
  expect([a.tune.shown(), a.music()]).toEqual([0, 0]);
  tell("tune", "on"); tell("volume-music", "50");
  expect(a.music()).toBeCloseTo(0.35);
});
