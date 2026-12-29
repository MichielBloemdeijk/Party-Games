import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { TruckSim } from "./sim.ts";

/** Everything the server and the scripts need to run this game. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  tvEvents: ["paid", "steal", "splash", "burst", "goose", "record"] satisfies Fx["k"][],
  input: Input,
  sanitize: { steer: [-1, 1], gas: [-1, 1], pick: [0, 3] },
  idle: IDLE,
  cosmetic: /^(name|says|\w+Color)$/,
  // Every mode is about the same: bring it and park it.
  practice: { kind: (m: { winBy: string }) => (m.winBy === "none" ? "" : "truck"), seconds: (c) => c.world.main.practice },
  laws: {
    rink: (c) => { c.world.main.grip *= 0.6; c.world.main.slide *= 2.5; },
    coffee: (c) => { const w = c.world.main; w.speed *= 1.25; w.power *= 1.4; w.boostWait *= 0.5; },
    rubber: (c) => { c.world.main.bump *= 3; },
  },
  create: (opts) => new TruckSim(opts),
});
