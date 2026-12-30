import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { CUPS, cupOf, levelAt, nextLevel } from "../cups.ts";
import { defaultContent } from "../library.ts";
import { RaceSim } from "../sim.ts";

const DT = 1 / 60, ORDER = { "One Day Cup": ["airport", "siesta", "canyon", "harbour"], "Wild Cup": ["snow", "jungle", "deep", "volcano"], "Shrunk Cup": ["aisle", "house", "bath", "nap"], "Make-Believe Cup": ["funfair", "popup", "soup", "moon"] };

/** The tracks of a whole match and what the end says, without driving it: every race is over as soon as it begins. */
function played(mode: string, level: string, change: (c: ReturnType<typeof defaultContent>) => void = () => {}): { tracks: string[]; winner: string } {
  const content = defaultContent(); change(content); for (const m of Object.values(content.modes)) m.countdown = 0;
  const sim = new RaceSim({ content, rng: rngFrom(3), emit: () => {} }), s = sim.state, tracks: string[] = [];
  sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(2); sim.startMatch();
  for (let t = 0; t < 200 && s.phase !== "results"; t += DT) {
    sim.tick(DT);
    if (s.stage !== "race") continue;
    if (tracks.length === s.race) tracks.push(s.track);
    for (const [id, p] of s.players) { const r = sim.ranks.runs.get(id); if (r && !p.time) r.far = sim.ranks.goal + 1; }
  }
  expect(s.phase).toBe("results"); return { tracks, winner: s.winner };
}
const driven = (...of: Parameters<typeof played>): string[] => played(...of).tracks;

describe("cups", () => {
  test("every level that comes with the game is in one cup, and every cup has only levels that exist", () => {
    expect(Object.values(CUPS).flatMap((c) => c.tracks).sort()).toEqual(Object.keys(defaultContent().levels).sort());
    expect(Object.fromEntries(Object.values(CUPS).map((c) => [c.name, c.tracks]))).toEqual(ORDER);
    expect([cupOf("canyon")?.name, cupOf("jungle")?.name, cupOf("mine")]).toEqual(["One Day Cup", "Wild Cup", undefined]);
  });
  test.each(Object.values(ORDER).flatMap((tracks) => tracks.map((level) => [level, tracks] as const)))("a Grand Prix with %s drives its whole cup from the first track, and one race stays there", (level, tracks) => {
    expect(driven("grandprix", level)).toEqual(tracks);
    expect(driven("pure", level)).toEqual(tracks);
    expect(driven("quick", level)).toEqual([level]);
    expect(driven("double", level)).toEqual([level]);
    // What the points say comes next is what comes next.
    tracks.slice(1).forEach((id, i) => expect(nextLevel(defaultContent().levels, tracks[i])).toBe(id));
  });
  test("the console can ask for another number of races", () => {
    const races = (n: number) => (c: ReturnType<typeof defaultContent>) => { c.modes.grandprix.races = n; };
    expect(driven("grandprix", "harbour", races(2))).toEqual(["airport", "siesta"]);
    expect(driven("grandprix", "harbour", races(5))).toEqual(["airport", "siesta", "canyon", "harbour", "airport"]);
    // One and a half is one race, on the track that was chosen.
    expect(driven("grandprix", "harbour", races(1.5))).toEqual(["harbour"]);
  });
  test("levels from the console have no cup, and take turns with each other", () => {
    const add = (...ids: string[]) => (c: ReturnType<typeof defaultContent>) => { for (const id of ids) c.levels[id] = { ...c.levels.harbour, name: id }; };
    expect(driven("grandprix", "mine", add("mine"))).toEqual(["mine", "mine", "mine", "mine"]);
    expect(driven("grandprix", "yours", add("mine", "yours"))).toEqual(["yours", "mine", "yours", "mine"]);
    expect(driven("grandprix", "volcano", add("mine"))).toEqual(["snow", "jungle", "deep", "volcano"]);
  });
  test("the winner of a Grand Prix wins the cup by name, and one race is just a match", () => {
    expect(played("grandprix", "canyon").winner).toMatch(/. wins the One Day Cup!$/);
    expect(played("pure", "volcano").winner).toMatch(/. wins the Wild Cup!$/);
    expect(played("quick", "volcano").winner).toMatch(/. wins the match!$/);
    expect(played("grandprix", "mine", (c) => { c.levels.mine = { ...c.levels.harbour, name: "Mine" }; }).winner).toMatch(/. wins the match!$/);
  });
  test("a level that somebody took out of the game is skipped", () => {
    const levels = { airport: 1, harbour: 1, snow: 1 };
    expect([0, 1, 2].map((n) => levelAt(levels, "harbour", n, 4))).toEqual(["airport", "harbour", "airport"]);
    expect(nextLevel(levels, "airport")).toBe("harbour");
  });
});
