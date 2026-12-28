import { expect, test } from "vitest";
import { HOOK, SPACE, plays, score, type Note, type PieceId, type Voice } from "../client/music.ts";
import { SHANTY } from "../client/skins/pirates-music.ts";

const LOOPS = ["voyage", "danger"] as const, ALL: PieceId[] = [...LOOPS, "end"];
const of = (id: PieceId, voice: Voice) => score(id, SHANTY).notes.filter((n) => n.voice === voice);
const shape = (notes: { pitch: number }[]) => notes.slice(1).map((n, i) => Math.sign(n.pitch - notes[i].pitch));

test("the shanty is not the music of space", () => {
  for (const id of LOOPS) { expect(SHANTY.ways[id].bpm).not.toBe(SPACE.ways[id].bpm); expect(SHANTY.lead).not.toBe(SPACE.lead); }
  expect(SHANTY.swing).toBeGreaterThan(0.6);
});

test("both long pieces open with the same tune, and the second is faster", () => {
  for (const id of LOOPS) expect(shape(of(id, "lead").slice(0, HOOK.length))).toEqual(shape(HOOK.map(([, pitch]) => ({ pitch }))));
  expect(score("danger", SHANTY).length).toBeLessThan(score("voyage", SHANTY).length);
  expect(of("danger", "lead").map((n) => n.pitch)).not.toEqual(of("voyage", "lead").map((n) => n.pitch));
});

test.each(ALL)("%s goes round without a gap or an overlap", (id) => {
  const { notes, length, doors } = score(id, SHANTY), tune = of(id, "lead");
  expect(notes[0].at).toBe(0);
  expect(notes.every((n, i) => !i || n.at >= notes[i - 1].at)).toBe(true);
  expect(Math.max(...notes.map((n) => n.at + n.duration))).toBeLessThanOrEqual(length + 1e-9);
  tune.slice(1).forEach((n, i) => expect(n.at - tune[i].at - tune[i].duration).toBeGreaterThan(-1e-9));
  if (id === "end") return;
  expect(length).toBeGreaterThan(55);
  expect(doors[0]).toBe(0);
  // Every way in starts with a chord and a bass, and every line of the tune can be found.
  for (const d of doors) for (const v of ["pad", "bass"] as const) expect(of(id, v).some((n) => n.at === d)).toBe(true);
  expect(tune.filter((n) => n.first).length).toBe(4);
  expect(tune[0].first).toBe(true);
});

test.each(ALL)("%s is easy on ears and laptops", (id) => {
  for (const film of [true, false]) {
    const notes = score(id, SHANTY).notes.filter((n) => plays(n.voice, { piece: id, film }));
    for (const n of notes) {
      expect(n.pitch).toBeGreaterThanOrEqual(33);
      expect(n.pitch).toBeLessThanOrEqual(n.voice === "star" ? 96 : 84);
      expect(notes.filter((o) => o.at <= n.at + 1e-9 && o.at + o.duration > n.at + 1e-9).length).toBeLessThanOrEqual(8);
    }
    // Neighbours on the piano never sound together for long.
    const long = notes.filter((n) => n.voice !== "drum" && n.duration > 0.6), both = (a: Note, b: Note) => Math.min(a.at + a.duration, b.at + b.duration) - Math.max(a.at, b.at);
    for (const [i, a] of long.entries()) for (const b of long.slice(i + 1)) if (both(a, b) > 0.75) expect([1, 11], `${a.voice} ${a.pitch} and ${b.voice} ${b.pitch} at ${b.at}`).not.toContain(Math.abs(a.pitch - b.pitch) % 12);
  }
});
