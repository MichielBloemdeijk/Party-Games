import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { CUPS, cupOf, levelAt } from "../cups.ts";
import { defaultContent } from "../library.ts";
import { RaceSim } from "../sim.ts";

const DT = 1 / 60, SUNSET = ["harbour", "canyon", "funfair"], WILD = ["snow", "jungle", "volcano"];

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
    expect([cupOf("canyon")?.name, cupOf("jungle")?.name, cupOf("mine")]).toEqual(["Sunset Cup", "Wild Cup", undefined]);
  });
  test.each([
    ["harbour", ["harbour", "canyon", "funfair"]], ["canyon", ["canyon", "funfair", "harbour"]], ["funfair", ["funfair", "harbour", "canyon"]],
    ["snow", ["snow", "jungle", "volcano"]], ["jungle", ["jungle", "volcano", "snow"]], ["volcano", ["volcano", "snow", "jungle"]],
  ])("a Grand Prix that starts on %s drives the three tracks of its cup", (level, tracks) => {
    expect(driven("grandprix", level)).toEqual(tracks);
    expect(driven("pure", level)).toEqual(tracks);
  });
  test.each([...SUNSET, ...WILD])("one race on %s stays there", (level) => {
    expect(driven("quick", level)).toEqual([level]);
    expect(driven("double", level)).toEqual([level]);
  });
  test("levels from the console have no cup, and take turns with each other", () => {
    const add = (...ids: string[]) => (c: ReturnType<typeof defaultContent>) => { for (const id of ids) c.levels[id] = { ...c.levels.harbour, name: id }; };
    expect(driven("grandprix", "mine", add("mine"))).toEqual(["mine", "mine", "mine"]);
    expect(driven("grandprix", "yours", add("mine", "yours"))).toEqual(["yours", "mine", "yours"]);
    expect(driven("grandprix", "volcano", add("mine"))).toEqual(["volcano", "snow", "jungle"]);
  });
  test("the winner of a Grand Prix wins the cup by name, and one race is just a match", () => {
    expect(played("grandprix", "canyon").winner).toMatch(/. wins the Sunset Cup!$/);
    expect(played("pure", "volcano").winner).toMatch(/. wins the Wild Cup!$/);
    expect(played("quick", "volcano").winner).toMatch(/. wins the match!$/);
    expect(played("grandprix", "mine", (c) => { c.levels.mine = { ...c.levels.harbour, name: "Mine" }; }).winner).toMatch(/. wins the match!$/);
  });
  test("a level that somebody took out of the game is skipped", () => {
    expect([0, 1, 2].map((n) => levelAt({ harbour: 1, funfair: 1, snow: 1 }, "harbour", n))).toEqual(["harbour", "funfair", "harbour"]);
  });
});
