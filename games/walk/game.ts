import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input } from "./schema.ts";
import { WalkSim } from "./sim.ts";

/** The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 6,
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1] },
  idle: IDLE,
  cosmetic: /^(name|about|\w+Color)$/,
  laws: {
    rink: (c) => { c.world.main.grip = 0.3; },
    tiny: (c) => { c.world.main.size *= 0.6; },
    huge: (c) => { c.world.main.size *= 1.4; },
    coffee: (c) => { c.world.main.pace *= 1.3; c.world.main.pushCooldown *= 0.7; },
    rubber: (c) => { c.world.main.push *= 1.8; },
    // The rules do this one, so that crows and cars are mirrored too.
    wrong: (c) => { c.world.main.mirror = true; },
  },
  create: (opts) => new WalkSim(opts),
});
