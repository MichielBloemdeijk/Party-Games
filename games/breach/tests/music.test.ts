import { expect, test } from "vitest";
import { HOOK, moodOf, score, type Mood, type Note } from "../client/music.ts";
import { defaultContent } from "../library.ts";
import { SKIN_IDS, type SkinId } from "../spec.ts";

const MOODS = ["calm", "fight", "last", "end"] as const, LOOPS = MOODS.slice(0, 3);
const ALL = SKIN_IDS.flatMap((skin) => MOODS.map((mood) => [skin, mood] as const));
const lead = (skin: SkinId, mood: Mood) => score(skin, mood).notes.filter((n) => n.voice === "lead");
const opening = (skin: SkinId, mood: Mood) => lead(skin, mood).slice(0, HOOK.length);
/** Up, down or the same, from each note to the next. */
const shape = (notes: Note[]) => notes.slice(1).map((n, i) => Math.sign(n.pitch - notes[i].pitch));
const together = (a: Note, b: Note) => Math.min(a.at + a.duration, b.at + b.duration) - Math.max(a.at, b.at);

test("every skin opens every part of a match with the same hook", () => {
  for (const skin of SKIN_IDS) for (const mood of LOOPS) {
    const notes = opening(skin, mood), up = notes[0].pitch;
    expect(shape(notes)).toEqual(shape(HOOK.map(([at, pitch]) => ({ at, pitch }) as Note)));
    // The leap is what you remember, so it is a fourth or a fifth everywhere.
    expect([5, 7]).toContain(notes[3].pitch - up);
    // The first notes of the bars are on the same beats, only swing moves what is in between.
    const beat = notes[5].at / 3;
    HOOK.forEach(([at], i) => { if (at % 1 === 0) expect(notes[i].at / beat).toBeCloseTo(at); else expect(Math.abs(notes[i].at / beat - at)).toBeLessThan(0.2); });
  }
  for (const skin of SKIN_IDS) expect(lead(skin, "end").slice(0, 4).map((n) => n.pitch - lead(skin, "end")[0].pitch)[3]).toBe(5);
});

test("the skins differ in scale, height and tempo", () => {
  const tunes = SKIN_IDS.map((skin) => { const notes = opening(skin, "calm"); return { first: notes[0].pitch, steps: notes.map((n) => n.pitch - notes[0].pitch).join(), pace: notes[5].at }; });
  for (const key of ["first", "steps", "pace"] as const) expect(new Set(tunes.map((t) => t[key])).size, key).toBe(3);
});

test.each(SKIN_IDS)("the music of %s gets faster and fuller until the last stand", (skin) => {
  const [calm, fight, last] = LOOPS.map((mood) => { const { notes, length } = score(skin, mood); return { pace: 1 / opening(skin, mood)[5].at, busy: notes.length / length, drums: notes.filter((n) => n.voice === "drum").length / length }; });
  expect(calm.drums).toBe(0);
  for (const key of ["pace", "busy", "drums"] as const) { expect(fight[key]).toBeGreaterThan(calm[key]); expect(last[key]).toBeGreaterThan(fight[key]); }
});

test.each(ALL)("the piece of %s for %s goes round without a gap or an overlap", (skin, mood) => {
  const { notes, length } = score(skin, mood), beat = opening(skin, mood)[5].at / 3;
  expect(notes[0].at).toBe(0);
  expect(notes.every((n, i) => !i || n.at >= notes[i - 1].at)).toBe(true);
  expect(Math.max(...notes.map((n) => n.at + n.duration))).toBeLessThanOrEqual(length + 1e-9);
  // Whole bars, and the bass plays right up to the last one.
  expect((length / beat) % 4).toBeCloseTo(0);
  expect(notes.some((n) => n.voice === "bass" && n.at >= length - 4 * beat - 1e-9)).toBe(true);
  if (mood !== "end") expect(length).toBeGreaterThan(55);
  // The tune is one voice, and it is away for a while in every round.
  const tune = lead(skin, mood);
  tune.slice(1).forEach((n, i) => expect(n.at - tune[i].at - tune[i].duration).toBeGreaterThan(-1e-9));
  if (mood !== "end") expect(Math.max(...tune.slice(1).map((n, i) => n.at - tune[i].at - tune[i].duration))).toBeGreaterThan(6);
});

test.each(ALL)("%s stay easy on ears and laptops during %s", (skin, mood) => {
  const { notes } = score(skin, mood);
  for (const n of notes) {
    expect(n.pitch).toBeGreaterThanOrEqual(33);
    expect(n.pitch).toBeLessThanOrEqual(n.voice === "extra" ? 96 : 91);
    expect(n.duration).toBeGreaterThan(0.05);
  }
  for (const n of notes) expect(notes.filter((o) => o.at <= n.at && o.at + o.duration > n.at + 1e-9).length).toBeLessThanOrEqual(8);
  // Neighbours on the piano never sound together for long.
  const long = notes.filter((n) => n.voice !== "drum" && n.duration > 0.6);
  for (const [i, a] of long.entries()) for (const b of long.slice(i + 1)) if (together(a, b) > 0.6) expect([1, 11], `${a.pitch} and ${b.pitch} at ${b.at}`).not.toContain(Math.abs(a.pitch - b.pitch) % 12);
});

test("the music follows the match", () => {
  const R = defaultContent().world.main, at = (timer: number, more = {}) => moodOf({ phase: "playing", timer, open: timer >= 100, safe: 1, ...more }, 100, R);
  expect(moodOf({ phase: "lobby", timer: 0, open: false, safe: 1 }, 100, R)).toBe(null);
  expect(moodOf({ phase: "countdown", timer: 3, open: false, safe: 1 }, 100, R)).toBe("calm");
  expect(at(50)).toBe("calm");
  // Silence for the wall: while it groans, and while it falls.
  expect([at(95), at(99.5), at(100.5)]).toEqual([null, null, null]);
  expect(at(110)).toBe("fight");
  expect(at(170, { safe: 0.99 })).toBe("last");
  expect(at(170, { phase: "results", safe: 0.4 })).toBe("end");
});
