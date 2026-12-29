import { expect, test } from "vitest";
import { finaleNote, HOOK, plays, sceneOf, score, type Moment, type Note, type PieceId, type Voice } from "../client/music.ts";

const LOOPS = ["voyage", "danger"] as const, ALL: PieceId[] = [...LOOPS, "end"];
const of = (id: PieceId, voice: Voice) => score(id).notes.filter((n) => n.voice === voice);
const shape = (notes: { pitch: number }[]) => notes.slice(1).map((n, i) => Math.sign(n.pitch - notes[i].pitch));

test("both long pieces open with the same tune, and the second is faster", () => {
  for (const id of LOOPS) expect(shape(of(id, "lead").slice(0, HOOK.length))).toEqual(shape(HOOK.map(([, pitch]) => ({ pitch }))));
  expect(score("danger").length).toBeLessThan(score("voyage").length);
  expect(of("danger", "lead").map((n) => n.pitch)).not.toEqual(of("voyage", "lead").map((n) => n.pitch));
});

test.each(ALL)("%s goes round without a gap or an overlap", (id) => {
  const { notes, length, doors } = score(id), tune = of(id, "lead");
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
    const notes = score(id).notes.filter((n) => plays(n.voice, { piece: id, film }));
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

test("the music follows the match", () => {
  const at = (m: Partial<Moment>) => sceneOf({ phase: "playing", round: 1, last: 12, film: "", telling: false, stage: "", ...m });
  expect(at({ phase: "lobby" })).toBe(null);
  expect(at({ phase: "countdown" })).toEqual({ piece: "voyage", film: false });
  expect(at({ film: "fight" })).toEqual({ piece: "voyage", film: true });
  expect(at({ film: "burst" })).toBe(null);
  expect([at({ round: 8 })?.piece, at({ round: 9 })?.piece]).toEqual(["voyage", "danger"]);
  expect(at({ round: 50, last: 0 })?.piece).toBe("voyage");
  // First the last film and the whole match once more, and then the end.
  expect(at({ phase: "results", round: 12, film: "fight", telling: true })).toEqual({ piece: "danger", film: true });
  expect(at({ phase: "results", telling: true })).toBe(null);
  expect(at({ phase: "results" })?.piece).toBe("end");
  // In a campaign another game may have the screen.
  expect(["plan", "chapter", "play", "bell", "finale", "over"].map((stage) => at({ stage, last: 0 })?.piece)).toEqual(["voyage", "voyage", undefined, undefined, "danger", "end"]);
});

test("the tune is for planning and the drum for the film", () => {
  const who = (film: boolean) => (["lead", "star", "pad", "bass", "pulse", "drum"] as const).filter((v) => plays(v, { piece: "voyage", film }));
  expect(who(false)).toEqual(["lead", "star", "pad", "bass"]);
  expect(who(true)).toEqual(["star", "pad", "bass", "pulse", "drum"]);
});

test("the last ten seconds of planning pick up the pulse, then the drum", () => {
  const part = (left: number) => (["lead", "pulse", "drum"] as const).filter((voice) => plays(voice, { piece: "voyage", film: false }, left));
  expect(part(11)).toEqual(["lead"]);
  expect(part(10)).toEqual(["lead", "pulse"]);
  expect(part(5)).toEqual(["pulse", "drum"]);
  expect(part(0)).toEqual(["lead"]);
});

test("the campaign finale raises the pulse twice and leaves the score intact", () => {
  const scene = sceneOf({ phase: "playing", round: 1, last: 0, film: "", telling: false, stage: "finale" })!;
  const pulse = of("danger", "pulse")[0], bass = of("danger", "bass")[0], pitch = pulse.pitch;
  expect([11, 10, 5, 0].map((left) => finaleNote(pulse, scene, left).pitch - pitch)).toEqual([0, 12, 24, 0]);
  expect(finaleNote(bass, scene, 5)).toBe(bass);
  expect(finaleNote(pulse, { ...scene, film: false }, 5)).toBe(pulse);
});
