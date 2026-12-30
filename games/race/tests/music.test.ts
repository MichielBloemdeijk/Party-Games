import { expect, test, vi } from "vitest";
import { moodOf, SONGS, write, type Mood } from "../client/music.ts";
import { line } from "../client/music/writer.ts";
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
test.each(Object.entries(SONGS))("in %s the tune fits its chords on the strong beats", (_, [tune, band]) => {
  const { a: ra, b: rb } = { ...tune.roots, ...band.roots }, bar = tune.bar ?? 8, off: string[] = [];
  const parts: [string, number[]][] = [[tune.a, ra], [tune.o, ra], [tune.dash, ra], [tune.b, rb], [band.solo.tune, band.solo.roots]];
  let all = 0;
  for (const [notes, roots] of parts) {
    // Eight bars of the same length, or everything after it is late.
    expect(notes.split(" ").map((b) => b.length), notes).toEqual(Array(8).fill(bar)); expect(roots).toHaveLength(8);
    for (const [at, step] of line(notes)) if (at % (bar === 6 ? 6 : 4) === 0) { all++; const b = Math.floor(at / bar); if (![0, 2, 4].includes((((step - roots[b]) % 7) + 7) % 7)) off.push(`${notes.slice(0, 8)} bar ${b + 1}`); }
  }
  expect(off.length / all, off.join()).toBeLessThan(0.08);
});
test.each(Object.entries(SONGS))("the bars of all that goes on under %s are full", (_, [tune, band]) => {
  for (const l of band.layers) for (const b of `${l.play ?? "-"} ${l.last ?? "-"}`.split(" ")) if (b !== "-") expect(b.length, b).toBe(2 * (tune.bar ?? 8));
  for (const l of [tune.reply, tune.close, tune.end]) for (const b of l.split(" ")) expect(b.length, b).toBe(tune.bar ?? 8);
});
