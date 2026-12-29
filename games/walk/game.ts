import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { BusSim } from "./sim.ts";

/** The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  tvEvents: ["out", "ding", "seat"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1] },
  idle: IDLE,
  cosmetic: /^(name|about|\w+Color)$/,
  laws: {
    rink: (c) => { c.world.main.accel = 9; c.world.main.brake = 4; },
    tiny: (c) => { c.world.main.size *= 0.65; },
    huge: (c) => { c.world.main.size *= 1.35; c.world.main.body *= 1.25; },
    coffee: (c) => { c.world.main.run *= 1.35; c.world.main.dashCooldown *= 0.7; c.wheel.main.load *= 0.7; c.bell.main.rest *= 0.7; },
    rubber: (c) => { c.world.main.push *= 1.8; c.wheel.main.swing *= 1.3; },
    // The rules do this one, because the bots must not be mirrored.
    wrong: (c) => { c.world.main.mirror = true; },
  },
  practice: { kind: () => "nightbus", seconds: (c) => c.world.main.practice },
  create: (opts) => new BusSim(opts),
});
