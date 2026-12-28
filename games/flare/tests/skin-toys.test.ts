import { expect, test } from "vitest";
import { HOOK, SPACE, plays, score, type Note, type PieceId, type Voice } from "../client/music.ts";
import { MUSIC } from "../client/skins/toys-music.ts";

// The rules of music.test.ts for space, for the music of the toy room.
const LOOPS = ["voyage", "danger"] as const, ALL: PieceId[] = [...LOOPS, "end"];
const of = (id: PieceId, voice: Voice) => score(id, MUSIC).notes.filter((n) => n.voice === voice);
const shape = (notes: { pitch: number }[]) => notes.slice(1).map((n, i) => Math.sign(n.pitch - notes[i].pitch));

test("it is the tune of the game, in another key and scale", () => {
  for (const id of LOOPS) expect(shape(of(id, "lead").slice(0, HOOK.length))).toEqual(shape(HOOK.map(([, pitch]) => ({ pitch }))));
  expect(score("danger", MUSIC).length).toBeLessThan(score("voyage", MUSIC).length);
  expect(MUSIC.lead).not.toBe(SPACE.lead);
  for (const id of LOOPS) expect(MUSIC.ways[id].scale).not.toBe(SPACE.ways[id].scale);
});

test.each(ALL)("%s goes round without a gap or an overlap", (id) => {
  const { notes, length, doors } = score(id, MUSIC), tune = of(id, "lead");
  expect(notes[0].at).toBe(0);
  expect(notes.every((n, i) => !i || n.at >= notes[i - 1].at)).toBe(true);
  expect(Math.max(...notes.map((n) => n.at + n.duration))).toBeLessThanOrEqual(length + 1e-9);
  tune.slice(1).forEach((n, i) => expect(n.at - tune[i].at - tune[i].duration).toBeGreaterThan(-1e-9));
  if (id === "end") return;
  expect(length).toBeGreaterThan(55);
  expect(doors[0]).toBe(0);
  for (const d of doors) for (const v of ["pad", "bass"] as const) expect(of(id, v).some((n) => n.at === d)).toBe(true);
  expect(tune.filter((n) => n.first).length).toBe(4);
  expect(tune[0].first).toBe(true);
});

test.each(ALL)("%s is easy on ears and laptops", (id) => {
  for (const film of [true, false]) {
    const notes = score(id, MUSIC).notes.filter((n) => plays(n.voice, { piece: id, film })), wrong = new Set<string>();
    for (const n of notes) {
      expect(n.pitch).toBeGreaterThanOrEqual(33);
      expect(n.pitch).toBeLessThanOrEqual(n.voice === "star" ? 96 : 84);
      expect(notes.filter((o) => o.at <= n.at + 1e-9 && o.at + o.duration > n.at + 1e-9).length).toBeLessThanOrEqual(8);
    }
    // Neighbours on the piano never sound together for long.
    const long = notes.filter((n) => n.voice !== "drum" && n.duration > 0.6), both = (a: Note, b: Note) => Math.min(a.at + a.duration, b.at + b.duration) - Math.max(a.at, b.at);
    for (const [i, a] of long.entries()) for (const b of long.slice(i + 1)) if (both(a, b) > 0.75 && [1, 11].includes(Math.abs(a.pitch - b.pitch) % 12)) wrong.add(`${a.voice} ${a.pitch} and ${b.voice} ${b.pitch} at ${b.at.toFixed(1)}`);
    expect([...wrong]).toEqual([]);
  }
});
