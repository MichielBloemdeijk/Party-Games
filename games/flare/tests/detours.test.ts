import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { AROUND, buildGalaxy, isOpen, SIZE } from "../map.ts";
import { BUILD, budget, powerCache, sites, WRECK } from "../rules.ts";
import { FlareSim } from "../sim.ts";

test("Narrow Lanes stays connected past any one blocked star", () => {
  const level = defaultContent().levels.skirmish;
  for (const seats of [2, 4, 8, 12]) for (const seed of [1, 4, 35, 122]) {
    const { starts, land, lanes } = buildGalaxy(level, seats, rngFrom(seed));
    const systems = land.flatMap((v, i) => isOpen(v) ? [i] : []);
    const links = lanes.map((bits, i) => AROUND[i].filter((_, k) => bits & (1 << k)));
    expect(starts).toHaveLength(seats);
    expect(systems.every((i) => links[i].length >= 2 && links[i].every((j) => links[j].includes(i)))).toBe(true);
    for (const blocked of systems) {
      const connected = new Set([starts.find((s) => s !== blocked)!]);
      for (const i of connected) for (const j of links[i]) if (j !== blocked) connected.add(j);
      expect(connected.size).toBe(systems.length - 1);
    }
  }
});

function match() {
  const sim = new FlareSim({ rng: rngFrom(41), emit: () => {} });
  sim.setBots(0); sim.addPlayer("a", "Ada"); sim.addPlayer("b", "Bo");
  sim.setMode("conquest"); sim.content.modes.conquest.countdown = 0; sim.setLevel("skirmish"); sim.startMatch(); sim.tick(1 / 60);
  return sim;
}

test("a first-turn mine is affordable and four mines can support a Dreadnought at home", () => {
  const sim = match(), d = sim.draftOf("a")!, owner = sim.state.seats.indexOf("a") + 1;
  const w = sim.worldOf(d), home = d.builds.findIndex((v, i) => d.owners[i] === owner && (v & BUILD.CORE) !== 0);
  expect(sites(w, owner, "mine", powerCache(w)).size).toBe(7);
  expect(sim.order("a", { k: "build", what: "mine", at: home })).toBe(true);
  expect(sites(w, owner, "mine", powerCache(w)).has(home)).toBe(false);
  const own = powerCache(w)(owner);
  for (const i of own) d.ships[i] = 0;
  d.ships[home] = 4;
  for (const i of AROUND[home].slice(0, 3)) d.builds[i] |= BUILD.MINE;
  expect(budget(w, owner, own)).toEqual({ income: 29, upkeep: 28, net: 1 });
});

test("even fast storms stop spreading at the configured limit", () => {
  const sim = match(), s = sim.state;
  const empty = Array.from({ length: SIZE }, (_, i) => i).filter((i) => isOpen(s.land[i]) && !s.owners[i]);
  for (const i of empty) s.wrecks[i] = WRECK.STORM;
  const clear = empty.find((i) => AROUND[i].filter((j) => s.wrecks[j] === WRECK.STORM).length >= 2)!;
  s.wrecks[clear] = 0;
  sim.content.world.main.stormGrow = 1;
  sim.finish();
  expect(s.wrecks[clear]).toBe(0);
});
