import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { BreachSim } from "./sim.ts";

/** Prepare behind a wall, then fight. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  tvEvents: ["open", "rob", "ko", "crack", "core", "cave"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], dist: [0, 60], act: [0, 255] },
  idle: IDLE,
  cosmetic: /^(name|about|\w+Color)$/,
  laws: {
    rink: (c) => { c.world.main.accel = 7; },
    coffee: (c) => { c.world.main.speed *= 1.4; c.world.main.dashCooldown *= 0.7; },
  },
  // Every mode is about the same: dig, make gear and fight.
  practice: { kind: () => "breach", seconds: (c) => c.world.main.practice },
  create: (opts) => new BreachSim(opts),
});
