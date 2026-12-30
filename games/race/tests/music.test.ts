import { expect, test, vi } from "vitest";
import { moodOf, write } from "../client/music.ts";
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
