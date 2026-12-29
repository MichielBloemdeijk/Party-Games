import { expect, test } from "vitest";
import { allGames, rounds } from "../core/server/games.ts";
import type { GameDef } from "../core/shared/game.ts";
import { LIVE } from "../core/shared/lawbook.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { MatchResult } from "../core/shared/result.ts";
import type { RoundOrder } from "../core/shared/round.ts";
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
