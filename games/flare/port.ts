import { HEX_SIZE, TILES } from "../../core/shared/hex.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { PortDef } from "../../core/shared/reference.ts";
import { botOrder } from "./bots.ts";
import { LAND, buildGalaxy } from "./map.ts";
import type { FlareSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  // Galaxies are drawn at random for every match, so these are examples for four empires.
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) =>
    [id, { hexSize: HEX_SIZE, kinds: LAND, tiles: TILES.map(({ x, y }) => ({ x, y })), example: buildGalaxy(level, 4, rngFrom(1)) }])),
  reference: { mode: "conquest", level: "ember", seconds: 40, seed: 7, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 } } },
  autopilot: (sim: FlareSim, rng) => (id) => {
    const s = sim.state, d = sim.draftOf(id);
    if (!d || d.locked || s.phase !== "playing") return null;
    return botOrder(sim.worldOf(d), s.seats.indexOf(id) + 1, d.energy, Object.values(sim.content.bots)[0], rng, s.flareIn === 1 ? s.flareDir : -1) ?? { k: "end" };
  },
} satisfies PortDef<Content>;
