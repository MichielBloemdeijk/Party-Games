import { HEX_FLOOR, buildFloor } from "../../core/shared/floor.ts";
import { HEX_SIZE } from "../../core/shared/hex.ts";
import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import type { ElasticSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) => {
    const states = buildFloor(level);
    return [id, { hexSize: HEX_SIZE, tiles: HEX_FLOOR.tiles.map((t, i) => ({ x: t.x, y: t.y, state: states[i] })) }];
  })),
  reference: { mode: "pairs", level: "disc", seconds: 40, seed: 7, players: { ann: { name: "Ann", team: 1 }, bob: { name: "Bob", team: 1 }, cat: { name: "Cat", team: 2 }, dan: { name: "Dan", team: 2 } } },
  autopilot: (sim: ElasticSim, rng) => {
    const brains = new Map<string, Brain>(), before = new Map<string, string>(), about = (v: number) => Math.round(v * 20) / 20;
    return (id, dt) => {
      const p = sim.state.players.get(id);
      if (!p) return null;
      if (!brains.has(id)) brains.set(id, newBrain());
      // Rounded, and only when something changed, to keep the recording small.
      const c = borrow(sim, rng, () => botThink(sim, id, p, brains.get(id)!, dt)), input = { mx: about(c.mx), my: about(c.my), aim: about(c.aim), yank: c.yank }, text = JSON.stringify(input);
      if (before.get(id) === text) return null;
      before.set(id, text);
      return input;
    };
  },
} satisfies PortDef<Content>;
