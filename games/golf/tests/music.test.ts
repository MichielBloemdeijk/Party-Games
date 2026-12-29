import { beforeEach, expect, test, vi } from "vitest";
import { GolfMusic, TUNES, barOf, keyOf, sceneOf, seedOf, tempoOf, tuneOf, type Note, type Part, type Scene } from "../client/music.ts";
import { STAGE, type GolfState } from "../schema.ts";
import { GolfSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";

/** A mixer that only writes down what it has to play. */
const desk = vi.hoisted(() => {
  const struck: { at: number; hz: number }[] = [], c: any = { currentTime: 0, sampleRate: 8000 };
  const param = () => { const p: any = { value: 0 }; for (const k of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime"]) p[k] = (v: number) => { p.value = v; return p; }; return p; };
  const node = (more = {}) => { const n: any = { context: c, gain: param(), delayTime: param(), frequency: param(), connect: (to: unknown) => to, disconnect() {}, stop() {}, start() {}, ...more }; return n; };
  c.createGain = c.createDelay = c.createBufferSource = () => node();
  c.createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
  c.createPeriodicWave = () => ({});
  c.createOscillator = () => { const o = node({ setPeriodicWave() {}, start: (at: number) => struck.push({ at, hz: o.frequency.value }) }); return o; };
  return { struck, c, volume: { value: 0.5 }, state: "running", to: node() };
});
vi.mock("../../../core/client/audio.ts", () => ({ volume: desk.volume, audioState: () => desk.state, speaker: () => ({ c: desk.c, to: desk.to }) }));
beforeEach(() => { desk.struck.length = 0; desk.c.currentTime = 0; desk.state = "running"; desk.volume.value = 0.5; });

const scene = (part: Part, more: Partial<Scene> = {}): Scene => ({ part, hole: 0, last: false, up: part === "rush" || part === "squeeze", seed: 0, ...more });
const PARTS: Part[] = ["card", "look", "play", "rush", "squeeze", "over", "end"], SEEDS = Array.from({ length: 108 }, (_, i) => i);
const SCENES = PARTS.flatMap((part) => [scene(part), scene(part, { hole: 1 }), scene(part, { hole: 2, last: true })]);
/** Every bar that a hole of a minute can reach, for every tune, rhythm and order of singers. */
const everyBar = (f: (notes: Note[], s: Scene, bar: number) => void) => { for (const seed of SEEDS) for (const s of SCENES) for (let bar = s.part === "rush" ? -1 : 0; bar < 34; bar++) f(barOf({ ...s, seed }, bar), { ...s, seed }, bar); };
const TUNED = (n: Note) => !["drum", "block", "shaker"].includes(n.voice);
/** Plays for so many seconds, sixty pictures a second. */
const play = (m: GolfMusic, s: Scene | null, seconds: number, audible = true) => { for (let i = 0; i < seconds * 60; i++) { m.update(s, audible); desk.c.currentTime += 1 / 60; } };

test("every line of a tune is four whole bars", () => {
  for (const { a, b, under } of TUNES) for (const [i, line] of [a, b].entries()) {
    expect(line.length).toBe(4); expect(under[i].length).toBe(4);
    for (const bar of line) { expect(bar.split(" ").length, bar).toBe(8); expect(bar).toMatch(/^(~?\d|[.-])( (~?\d|[.-]))*$/); }
    // Most of the time nobody sings, so that you hear the balls.
    expect(line.join(" ").split(" ").filter((q) => q !== ".").length).toBeLessThanOrEqual(16);
  }
});

test("everything is in the key of the hole, and easy on ears and phones", () => {
  everyBar((notes, s, bar) => {
    const key = keyOf(s), where = `${s.part} of seed ${s.seed}, hole ${s.hole}, bar ${bar}`;
    for (const n of notes) {
      // A call of expect for each of so many notes takes longer than everything else.
      if (!(n.at >= 0 && n.at < 4 && n.long > 0.05)) expect.fail(`${n.voice} at ${n.at}, ${n.long} long, at ${where}`);
      if (!TUNED(n)) continue;
      if (![0, 2, 4, 5, 7, 9, 11].includes((n.pitch - key + 120) % 12)) expect.fail(`${n.voice} ${n.pitch} at ${where}`);
      if (n.pitch < (n.voice === "bass" ? 45 : 55) || n.pitch > (n.voice === "whistle" ? 93 : 84)) expect.fail(`${n.voice} ${n.pitch} at ${where}`);
      if (notes.filter((o) => o.at <= n.at + 1e-9 && o.at + o.long > n.at + 1e-9).length > 8) expect.fail(`too many at ${where}`);
    }
    // Neighbours on the piano never sound together for long.
    for (const [i, a] of notes.entries()) for (const b of notes.slice(i + 1)) if (TUNED(a) && TUNED(b) && Math.abs(a.pitch - b.pitch) === 1 && Math.min(a.at + a.long, b.at + b.long) - Math.max(a.at, b.at) > 0.75) expect.fail(`${a.voice} ${a.pitch} and ${b.voice} ${b.pitch} at ${where}`);
  });
});

test("a hole gets faster, higher and fuller until the last seconds", () => {
  const busy = (s: Scene) => { let n = 0; for (let bar = 0; bar < 20; bar++) n += barOf(s, bar).length; return n; };
  for (const seed of SEEDS) for (const more of [{}, { hole: 2, last: true }]) {
    const [look, calm, rush] = (["look", "play", "rush"] as const).map((part) => scene(part, { ...more, seed }));
    for (const f of [tempoOf, busy]) { expect(f(calm)).toBeGreaterThan(f(look)); expect(f(rush)).toBeGreaterThan(f(calm)); }
    expect(keyOf(rush)).toBe(keyOf(calm) + 2);
  }
  // The last hole has more of everything.
  for (const part of ["play", "rush"] as const) for (const f of [tempoOf, busy, keyOf]) expect(f(scene(part, { hole: 2, last: true }))).toBeGreaterThan(f(scene(part, { hole: 1 })));
  // While the clock ticks there are no drums.
  for (let bar = 0; bar < 4; bar++) expect(barOf(scene("squeeze"), bar).every(TUNED)).toBe(true);
});

test("the holes of a match sound different, and so do matches", () => {
  const start = (s: Scene) => JSON.stringify([0, 1, 2, 3].map((bar) => barOf(s, bar)));
  for (const seed of SEEDS) expect(new Set([0, 1, 2].map((hole) => tuneOf(scene("play", { seed, hole })))).size).toBe(3);
  expect(new Set(SEEDS.map((seed) => start(scene("play", { seed })))).size).toBeGreaterThan(50);
  // Within a hole the same four bars do not come back soon.
  const long = Array.from({ length: 30 }, (_, bar) => JSON.stringify(barOf(scene("play"), bar)));
  for (let bar = 0; bar < 26; bar++) expect(long.slice(bar, bar + 4)).not.toEqual(long.slice(bar + 4, bar + 8));
});

test("the music follows a real match", () => {
  const sim = new GolfSim({ rng: rngFrom(3) }), s = sim.state, seen: string[] = [];
  for (const id of ["ann", "bob", "cat", "dan"]) sim.addPlayer(id, id, true);
  sim.startMatch();
  for (let i = 0; i < 60 * 240 && (s.phase as string) !== "results"; i++) {
    sim.tick(1 / 60);
    const at = sceneOf(s as GolfState, [...s.players.values()].some((p) => p.came === 1), 1), says = at ? `${at.part}${at.hole + 1}` : "-";
    if (seen.at(-1) !== says) seen.push(says);
    if (at) expect(at.last).toBe(s.hole === 2);
  }
  const all = seen.join(" ");
  expect(all).toMatch(/^card1 - play1 .*over1 look2 play2 .*over2 look3 play3 .*over3 end3$/);
  expect(all).toContain("rush");
  expect(sceneOf({ phase: "lobby", timer: 0, stage: 0, left: 0, hole: 0, course: "a,b,c" }, false, 1)).toBe(null);
  const last = (left: number, first: boolean) => sceneOf({ phase: "playing", timer: 9, stage: STAGE.play, left, hole: 0, course: "a,b,c" }, first, 1)?.part;
  expect([last(40, false), last(19, true), last(5, true), last(5, false)]).toEqual(["play", "rush", "squeeze", "squeeze"]);
});

test("every device picks the same tunes, and every match others", () => {
  const spot = (x: number) => ({ x, y: 2, inGame: true });
  expect(seedOf([["ann", spot(1)], ["bob", spot(3)]])).toBe(seedOf([["bob", spot(3)], ["ann", spot(1)], ["cat", { ...spot(5), inGame: false }]]));
  const first = new Set(Array.from({ length: 60 }, (_, i) => seedOf([["ann", spot(i)], ["bob", spot(i + 2)]]) % 6));
  expect(first.size).toBe(6);
});

test("a new part begins on the next beat, without a hole or a double beat", () => {
  const m = new GolfMusic();
  play(m, scene("play"), 7.13); const from = desk.c.currentTime, old = 60 / tempoOf(scene("play"));
  play(m, scene("rush"), 6);
  const at = desk.struck.map((n) => n.at), after = at.find((t) => t > from + 0.01)!;
  expect(after - from).toBeLessThan(0.25 + old + 0.05);
  // The notes stay in order of time, and never come late.
  for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(-60 / 116);
  const gaps = [...at].sort((a, b) => a - b).filter((t) => t > from - 1); for (let i = 1; i < gaps.length; i++) expect(gaps[i] - gaps[i - 1]).toBeLessThan(0.6);
  // Every beat of the bass is on the grid of the new tempo.
  const beat = 60 / tempoOf(scene("rush")), bass = desk.struck.filter((n) => n.at > from + 1.5 && n.hz < 200).map((n) => n.at);
  expect(bass.length).toBeGreaterThan(8);
  for (const t of bass) { const off = (((t - bass[0]) / beat) % 1 + 1) % 1; expect(Math.min(Math.abs(off), Math.abs(off - 1), Math.abs(off - 0.6), Math.abs(off - 0.4))).toBeLessThan(0.01); }
});

test("it is silent when it should be", () => {
  const m = new GolfMusic(), count = (f: () => void) => { desk.struck.length = 0; f(); return desk.struck.length; };
  expect(count(() => play(m, null, 2))).toBe(0);
  expect(count(() => play(m, scene("play"), 2, false))).toBe(0);
  desk.state = "suspended"; expect(count(() => play(m, scene("play"), 2))).toBe(0); desk.state = "running";
  desk.volume.value = 0; expect(count(() => play(m, scene("play"), 2))).toBe(0); desk.volume.value = 0.5;
  // Back again it goes on, but an ending that was missed does not come later.
  expect(count(() => play(m, scene("play"), 3))).toBeGreaterThan(5);
  expect(count(() => play(m, scene("end"), 1, false))).toBe(0);
  expect(count(() => play(m, scene("end"), 6))).toBe(0);
});

test("the ending waits for the fanfare, comes once and is short", () => {
  const m = new GolfMusic(); play(m, scene("over", { hole: 2, last: true }), 2.8); desk.struck.length = 0;
  const from = desk.c.currentTime; play(m, scene("end", { hole: 2, last: true }), 20);
  expect(desk.struck[0].at - from).toBeGreaterThan(2.6);
  expect(desk.struck.at(-1)!.at - from).toBeLessThan(7.5);
});

test("after a slow picture it goes on, without catching up", () => {
  const m = new GolfMusic(); play(m, scene("rush"), 4); desk.struck.length = 0;
  desk.c.currentTime += 3; const now = desk.c.currentTime; m.update(scene("rush"), true);
  expect(desk.struck.every((n) => n.at >= now)).toBe(true);
  expect(desk.struck.length).toBeLessThan(20);
});
