import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { PartySim } from "./sim.ts";

/** Every minigame is a mode. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, levelsAreRules: true, bots: 5,
  tvEvents: ["out", "greet"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1] },
  idle: IDLE,
  cosmetic: /^(name|about|\w+Color)$/,
  laws: {
    rink: (c) => { c.world.main.grip = 0.15; },
    tiny: (c) => { c.world.main.size *= 0.6; },
    huge: (c) => { c.world.main.size *= 1.5; },
    coffee: (c) => { c.world.main.speed *= 1.5; c.world.main.dashCooldown *= 0.7; },
    rubber: (c) => { c.world.main.push *= 2; c.world.main.bump *= 2; },
    // The rules do this one, so that ghosts and dashes are mirrored too.
    wrong: (c) => { c.world.main.mirror = true; },
  },
  practice: { kind: (m: { game: string }) => m.game, seconds: (c) => c.world.main.practice },
  create: (opts) => new PartySim(opts),
});
