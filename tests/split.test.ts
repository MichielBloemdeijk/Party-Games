import { expect, test } from "vitest";
import { allGames } from "../core/server/games.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { GameDef } from "../core/shared/game.ts";
import { MOST_TEAMS, SPLIT, allows, splitsOf, splitsText, teamsIn, teamsSeen, type Sided } from "../core/shared/split.ts";

const load = async (id: string) => (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>;
const create = (def: GameDef<any, any>, content = def.store.defaultContent()) => def.create({ content, rng: rngFrom(1), emit: () => {}, tell: () => {} });
const solo: Sided = { teams: 0 }, two: Sided = { teams: 2 }, more: Sided = { teams: 2, maxTeams: 4 }, own: Sided = { teams: 2, ownSides: true };

test("a mode says which teams it can be played with", () => {
  expect([solo, two, more, own].map(splitsOf)).toEqual([[SPLIT.solo], [2], [2, 3, 4], [SPLIT.solo]]);
  expect([solo, two, more, own].map(splitsText)).toEqual(["No teams", "2 teams", "2 to 4 teams", "No teams"]);
  for (const m of [solo, two, more, own]) expect(allows(m, SPLIT.any)).toBe(true);
  // A choice that does not go with the mode changes nothing about how it is played.
  expect([teamsIn(more, 3), teamsIn(more), teamsIn(two, 3), teamsIn(solo, 3), teamsIn(own, SPLIT.solo)]).toEqual([3, 2, 2, 0, 2]);
  // In the lobby people already stand in the teams that were chosen.
  expect([teamsSeen(solo, { split: 3, phase: "lobby" }), teamsSeen(two, { split: 1, phase: "lobby" }), teamsSeen(own, { split: 0, phase: "lobby" }), teamsSeen(own, { split: 0, phase: "playing" })]).toEqual([3, 0, 0, 2]);
});

test.each(allGames)("%s plays with every number of teams that it offers", async (id) => {
  const def = await load(id), sim = create(def), { modes, levels } = sim.content as { modes: Record<string, Sided>; levels: Record<string, object> };
  sim.setBots(8); sim.toLobby();
  for (let i = 0; i < 4; i++) sim.addPlayer(`p${i}`, `P${i}`);
  let played = 0;
  for (let split = 2; split <= MOST_TEAMS; split++) {
    sim.setSplit(split);
    if (!sim.canSplit(split)) { expect(sim.state.split).not.toBe(split); continue; }
    expect(sim.state.split).toBe(split);
    for (const mode of Object.keys(modes)) {
      sim.setMode(mode);
      expect(sim.suits, `${mode} with ${split}`).toBe(allows(modes[mode], split));
      if (!sim.suits) continue;
      sim.setLevel(Object.keys(levels)[0]); sim.setMode(mode); sim.startMatch();
      for (let i = 0; i < 30; i++) sim.tick(1 / 60);
      expect(sim.teams, `${mode} with ${split}`).toBe(split);
      expect(new Set([...sim.state.players.values()].filter((p) => p.inGame).map((p) => p.team)).size, `${mode} with ${split}`).toBe(split);
      played++;
      sim.toLobby();
    }
  }
  const teamGames: Record<string, number> = { breach: 6, golf: 5, crumble: 12, elastic: 8, flare: 6, splat: 9 };
  expect(played).toBe(teamGames[id] ?? 0);
}, 60_000);

test("teams that a mode can't do wait in the lobby for another mode, and do nothing during a match", async () => {
  const sim = create(await load("crumble"));
  sim.setBots(3); sim.toLobby(); sim.addPlayer("a", "A"); sim.setMode("korace");
  sim.setSplit(4);
  expect([sim.state.split, sim.suits, sim.teams]).toEqual([4, false, 0]);
  sim.setProfile("a", { team: 4 }); sim.setMode("teamkorace");
  expect([sim.suits, sim.teams, sim.state.players.get("a")!.team]).toEqual([true, 4, 4]);
  sim.startMatch(); const { matchId } = sim;
  sim.setSplit(SPLIT.solo);
  expect([sim.state.split, sim.matchId]).toEqual([4, matchId]);
  // Together with a mode that can, it is a new match.
  sim.setSplit(SPLIT.solo, "korace"); sim.setMode("korace");
  expect([sim.state.split, sim.teams, sim.matchId]).toEqual([SPLIT.solo, 0, matchId + 1]);
  for (const wrong of [-1, 7, 2.5, NaN]) { sim.setSplit(wrong); expect(sim.state.split).toBe(SPLIT.solo); }
});

test("a field of Splat only takes as many teams as have a place to start there", async () => {
  const def = await load("splat"), content = def.store.defaultContent() as any;
  expect(create(def).canSplit(4)).toBe(false);
  const yard = ["A.......B", ".........", ".........", "C.......D"].join("\n");
  content.levels.four = { ...Object.values(content.levels)[0] as object, name: "Four corners", map: yard, mirror: false };
  const sim = create(def, content);
  sim.setBots(7); sim.toLobby(); sim.setMode("teamsplat"); sim.setSplit(4);
  expect([sim.state.split, sim.suits]).toEqual([4, false]);
  sim.setLevel("four");
  expect(sim.suits).toBe(true);
});
