import { expect, test, vi } from "vitest";
import { moodOf, write, type Mood } from "../client/music.ts";
import { DAY, DAY_BANDS } from "../client/music/day.ts";
import { line } from "../client/music/writer.ts";
import { CUPS } from "../cups.ts";
import { defaultContent } from "../library.ts";
import { Player, RaceState } from "../schema.ts";
import { TRACKS } from "../tracks/index.ts";

vi.mock("../../../core/client/round-music.ts", () => ({ roundMusic: {} }));

test("the flag gives unfinished drivers a sprint even in a one-lap race", () => {
  const s = new RaceState(), p = new Player(), c = defaultContent();
  s.players.set("driver", p);
  p.inGame = true; s.mode = "quick"; s.phase = "playing"; s.stage = "flag"; s.laps = 1;
  s.left = 11;
  expect(moodOf(s, "driver", c)).toBe("race");
  s.left = 10;
  expect(moodOf(s, "driver", c)).toBe("sprint");
  p.time = 22;
  expect(moodOf(s, "driver", c)).toBe("after");
  s.phase = "results";
  expect(moodOf(s, "driver", c)).toBe("end");
});

test.each(Object.keys(TRACKS))("%s keeps its key and quickens the opening phrase", (track) => {
  const lead = (part: "last" | "sprint") => write(track, part).notes.filter((n) => n.voice === "lead");
  const last = lead("last"), sprint = lead("sprint");
  expect(sprint[0].pitch).toBe(last[0].pitch);
  expect(sprint[1].at).toBeLessThan(last[1].at);
  expect(sprint.some((n) => n.at >= 9)).toBe(true);
});
test("every track has its own way to play the tune", () => {
  const known = new Map<string, string>();
  for (const id of Object.keys(TRACKS)) { const notes = JSON.stringify(write(id, "race").notes); expect(known.get(notes), id).toBeUndefined(); known.set(notes, id); }
});
test.each(Object.keys(TRACKS))("%s has notes for every moment, and they go round", (track) => {
  for (const mood of ["calm", "lights", "race", "last", "sprint", "after", "end"] as Mood[]) {
    const { notes, length, from } = write(track, mood);
    expect(notes.some((n) => n.at >= from), mood).toBe(true);
    for (const n of notes) if (!(n.at >= 0 && n.at < length && n.long > 0 && n.loud > 0 && n.pitch > 20 && n.pitch < 110)) throw new Error(`${mood}: ${JSON.stringify(n)}`);
  }
  expect(write(track, "race").length).toBeGreaterThan(60);
});
test("the four tracks of the One Day Cup have the tune of that cup, and all others the old one", () => {
  expect(Object.keys(DAY_BANDS)).toEqual(CUPS.day.tracks);
  for (const id of Object.keys(TRACKS)) expect(write(id, "race").notes.some((n) => n.by), id).toBe(id in DAY_BANDS);
});
test.each(Object.entries(DAY_BANDS))("in %s the tune fits its chords on the strong beats", (_, band) => {
  const parts: [string, number[]][] = [[DAY.a, band.roots?.a ?? DAY.roots.a], [DAY.o, band.roots?.a ?? DAY.roots.a], [DAY.dash, band.roots?.a ?? DAY.roots.a], [DAY.b, band.roots?.b ?? DAY.roots.b], [band.solo.tune, band.solo.roots]], off: string[] = [];
  let all = 0;
  for (const [tune, roots] of parts) {
    // Eight bars of eight, or everything after it is late.
    expect(tune.split(" ").map((bar) => bar.length)).toEqual(Array(8).fill(8)); expect(roots).toHaveLength(8);
    for (const [at, step] of line(tune)) if (at % 4 === 0) { all++; if (![0, 2, 4].includes((((step - roots[at >> 3]) % 7) + 7) % 7)) off.push(`${tune.slice(0, 8)} bar ${(at >> 3) + 1}`); }
  }
  expect(off.length / all, off.join()).toBeLessThan(0.08);
});
