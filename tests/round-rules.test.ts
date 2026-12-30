import { expect, test } from "vitest";
import { allGames, rounds } from "../core/server/games.ts";
import { setUpRound } from "../core/server/rounds.ts";
import type { GameDef } from "../core/shared/game.ts";
import { LIVE } from "../core/shared/lawbook.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { MatchResult } from "../core/shared/result.ts";
import { partnerTeams, type RoundOrder, type RoundPlayer } from "../core/shared/round.ts";
import { RoundTrip } from "../core/shared/trip.ts";

test("scheduled variants do not change the pool or the next random round", () => {
  const orders: RoundOrder[] = [];
  const trip = new RoundTrip(() => 0, (o) => orders.push(o), { car: { spin: {
    name: "Spin", laws: [], levels: ["a", "b"], tournament: { modes: { derby: { name: "Derby", about: "Bump", level: "c" } } },
  } } });
  expect(trip.games).toEqual(["car/spin"]);
  trip.plan("x", "car/spin", [], 90);
  trip.ask([], [], { level: "b" });
  trip.plan("y", "car/spin", [], 30);
  trip.ask([], [], { mode: "derby" });
  trip.plan("z", "car/spin", [], 15);
  trip.ask([], []);
  expect(orders.map((o) => [o.mode, o.level, o.seconds, o.variantOf])).toEqual([
    ["spin", "b", 90, undefined], ["derby", "c", 30, "spin"], ["spin", "a", 15, undefined],
  ]);
});

// The rounds that games offer to the war and the party, without a server. How one game asks another for a round is in rounds.test.ts.
test("game.json only offers modes and laws that exist", async () => {
  const page = ["wrong", "dark", "bob", ...LIVE];
  for (const id of allGames) for (const [mode, m] of Object.entries(rounds[id])) {
    const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, content = def.store.defaultContent();
    expect(Object.keys(content.modes)).toContain(mode);
    for (const k of Object.keys(m.set ?? {})) expect(Object.keys(content.modes[mode])).toContain(k);
    for (const l of m.levels ?? []) expect(Object.keys(content.levels)).toContain(l);
    const menu = m.tournament;
    if (menu?.modes) expect(Object.keys(menu.modes)).toContain(mode);
    if (menu?.usual) expect(menu.seconds).toContain(menu.usual);
    for (const [level, name] of Object.entries(menu?.maps ?? {})) expect(content.levels[level]?.name).toBe(name);
    for (const [key, variant] of Object.entries(menu?.modes ?? {})) {
      const option = content.modes[key];
      expect(option?.name, id + "/" + key).toBe(variant.name);
      expect(option.winBy).not.toBe("none");
      if (variant.teams) expect(option.teams).toBe(variant.teams);
      if (variant.level) expect(content.levels[variant.level]).toBeDefined();
      for (const field of Object.keys(variant.set ?? m.set ?? {})) expect(Object.hasOwn(option, field)).toBe(true);
    }
    for (const law of m.laws) {
      if (page.includes(law)) continue;
      const before = JSON.stringify(content);
      def.laws![law](content);
      expect(JSON.stringify(content), `${id} ${mode} ${law}`).not.toBe(before);
    }
    // Every law together must still be a game that can be played.
    expect(def.store.loadContent(JSON.parse(JSON.stringify(def.store.diffContent(content))))).toEqual(content);
  }
});

const all = allGames.flatMap((id) => Object.keys(rounds[id]).map((mode) => [id, mode] as const));
test.each(all)("a single round of %s %s ends after a draw, and also when the time is up", async (id, mode) => {
  const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, results: MatchResult[] = [];
  const sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(4), emit: () => {}, tell: () => {} }) as any;
  sim.single = true; sim.onResult = (r: MatchResult) => results.push(r);
  sim.content.modes[mode].timeLimit = 5;
  sim.setBots(0); sim.setMode(mode); sim.startMatch();
  for (const b of ["ann", "bob"]) { sim.addPlayer(b, b); sim.enter(b); }
  // Minigames and Splat may play on briefly before reporting the result.
  for (let i = 0; i < 60 * (24 + sim.mode.countdown) && !results.length; i++) sim.tick(1 / 60);
  expect(results).toHaveLength(1);
  if (id === "splat") expect(results[0].seconds).toBeCloseTo(15, 0);
  expect([[1, 1], ...(id === "minigames" ? [[1, 2]] : [])]).toContainEqual(results[0].players.map((p) => p.place));
});

const long = all.flatMap(([id, mode]) => (rounds[id][mode].big ? [[id, mode] as const] : []));
test.each(long)("%s %s is short enough for a war, with ten players of whom three do nothing", async (id, mode) => {
  const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, { big, set, levels } = rounds[id][mode];
  for (const level of levels!) {
    const results: MatchResult[] = [], sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(8), emit: () => {}, tell: () => {} }) as any;
    sim.single = true; sim.onResult = (r: MatchResult) => results.push(r);
    Object.assign(sim.content.modes[mode], set, { timeLimit: big });
    sim.contentChanged(); sim.setBots(0); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
    for (const p of ["ann", "bob", "cat"]) { sim.addPlayer(p, p); sim.enter(p); }
    for (let i = 0; i < 7; i++) sim.addPlayer(`bot${i}`, `Bot ${i}`, true);
    sim.startMatch();
    let t = 0;
    for (; t < big! + 20 && !results.length; t += 1 / 30) sim.tick(1 / 30);
    expect(results.length, `${level} never ends`).toBe(1);
    expect(results[0].players).toHaveLength(10);
    expect(t, level).toBeLessThan(big!);
    expect(t, level).toBeGreaterThan(90);
    if (process.env.SHOW) console.log(id, level, Math.round(t), results[0].players.map((p) => `${p.name}:${p.place}/${p.score}`).join(" "));
  }
}, 60_000);

/** Crews of partners, like the sides of a war: [2, 2, 1] is two pairs and somebody alone. Mixed, because they come in as they please. */
const crews = (sizes: number[]): RoundPlayer[] => sizes.flatMap((size, c) => Array.from({ length: size }, (_, i) => {
  const id = (n: number) => `${c}-${n}`, mates = Array.from({ length: size }, (_, n) => id(n)).filter((m) => m !== id(i));
  return { id: id(i), name: id(i), color: 0, skin: "viking", ...(mates.length && { mates }) };
})).sort((a, b) => a.id.slice(-1).localeCompare(b.id.slice(-1)));
/** How many are on every team, after checking that nobody lost their partner. */
function sizes(people: RoundPlayer[], teams: Record<string, number>): number[] {
  for (const p of people) for (const m of p.mates ?? []) expect(teams[m]).toBe(teams[p.id]);
  const all = Object.values(teams);
  return [...new Set(all)].map((t) => all.filter((o) => o === t).length).sort((a, b) => b - a);
}
test.each([
  { all: [2, 2, 2, 2], most: 4, want: [2, 2, 2, 2] }, { all: [2, 2, 2], most: 4, want: [2, 2, 2] }, { all: [2, 2, 1], most: 4, want: [2, 2, 1] },
  { all: [2, 2, 2, 2, 2], most: 4, want: [6, 4] }, { all: [2, 2, 2, 2, 2, 2], most: 4, want: [4, 4, 4] }, { all: [2, 2, 2, 2], most: 2, want: [4, 4] }, { all: [3, 2, 2, 1], most: 2, want: [4, 4] },
])("partners $all share a team when there are at most $most", ({ all, most, want }) => {
  const people = crews(all);
  expect(sizes(people, partnerTeams(people, most))).toEqual(want);
});
test("without partners a round divides people itself, and partners who are not there don't count", () => {
  expect(partnerTeams(crews([1, 1, 1, 1]), 4)).toEqual({});
  expect(partnerTeams(crews([4]), 4)).toEqual({});
  expect(partnerTeams(crews([2, 2]).filter((p) => p.id.endsWith("-0")), 4)).toEqual({});
});
test.each([{ all: [2, 2, 2, 2], teams: 4 }, { all: [2, 2, 2], teams: 3 }, { all: [2, 2, 2, 2, 2], teams: 2 }, { all: [1, 1, 1, 1, 1, 1], teams: 2 }])("a war of $all plays Breach with $teams clans until there is an order", async ({ all, teams }) => {
  const def = (await import("../games/breach/game.ts")).default as GameDef<any, any>, people = crews(all), sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(7), emit: () => {}, tell: () => {} }) as any;
  setUpRound("breach", def, sim, { id: "r", game: "breach", mode: "quick", seconds: rounds.breach.quick.big!, laws: [], people: [], bots: people });
  let result: MatchResult | undefined;
  sim.onResult = (r: MatchResult) => { result = r; };
  expect(sim.teams).toBe(teams);
  const sides = Object.fromEntries(people.map((p) => [p.id, sim.state.players.get(p.id).team as number]));
  expect(new Set(Object.values(sides)).size).toBe(teams);
  sizes(people, sides);
  for (let i = 0; i < 60 * 400 && !result; i++) sim.tick(1 / 60);
  expect(result!.players).toHaveLength(people.length);
  const place = Object.fromEntries(result!.players.map((p) => [p.id, p.place]));
  for (const p of people) for (const m of p.mates ?? []) expect(place[m]).toBe(place[p.id]);
}, 60_000);
test("tournament teams stay whole in a mode with fewer teams, but nobody is put on a side in a mode that makes its own", async () => {
  const def = (await import("../games/splat/game.ts")).default as GameDef<any, any>;
  const play = (mode: string) => {
    const people = crews([2, 2, 2, 2]), sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(7), emit: () => {}, tell: () => {} }) as any;
    setUpRound("splat", def, sim, { id: "r", game: "splat", variantOf: "splatrace", mode, seconds: 60, laws: [], people: [], bots: people });
    return { people, teams: Object.fromEntries(people.map((p) => [p.id, sim.state.players.get(p.id).team as number])) };
  };
  const flags = play("flags");
  expect(sizes(flags.people, flags.teams)).toEqual([4, 4]);
  expect(play("infected").people.some((p) => p.team)).toBe(false);
});
