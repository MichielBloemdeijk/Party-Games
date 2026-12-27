import { HEX_SIZE } from "../../core/shared/hex.ts";
import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { SQUARE_SIZE, gridOf } from "./grid.ts";
import { buildLevel, buildObstacles } from "./level.ts";
import type { Sim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) => {
    const kinds = buildObstacles(level, content.obstacles), states = buildLevel(level);
    return [id, { grid: level.grid, ...(level.grid === "square" ? { squareSize: SQUARE_SIZE } : { hexSize: HEX_SIZE }), tiles: gridOf(level).tiles.map((t, i) => ({ x: t.x, y: t.y, state: states[i], obstacle: kinds.get(i) })) }];
  })),
  reference: { mode: "laststanding", level: "donut", seconds: 25, seed: 7, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 } } },
  autopilot(sim: Sim, rng) {
    const brains = new Map<string, Brain>();
    return (id, dt) => {
      const p = sim.state.players.get(id)!;
      if (!brains.has(id)) brains.set(id, newBrain());
      const mode = sim.state.botMode;
      sim.state.botMode = "fight";
      const cmd = borrow(sim, rng, () => botThink(sim, id, p, brains.get(id)!, dt));
      sim.state.botMode = mode;
      return cmd;
    };
  },
} satisfies PortDef<Content>;
