import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { HeistSim } from "./sim.ts";

/** Everything the server and the scripts need to run this game. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  // One robbery or three: what you do is the same.
  practice: { kind: () => "heist", seconds: (c) => c.world.main.practice },
  tvEvents: ["steal", "caught", "pull", "cling", "fall", "alarm", "prize"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1] },
  idle: IDLE,
  cosmetic: /^(name|about|\w+Color)$/,
  laws: {
    rink: (c) => { c.world.main.accel = 7; },
    coffee: (c) => { const w = c.world.main; w.speed *= 1.4; w.guardSpeed *= 1.4; w.chaseSpeed *= 1.4; w.lockTime *= 0.7; w.dashCooldown *= 0.7; },
  },
  create: (opts) => new HeistSim(opts),
});
