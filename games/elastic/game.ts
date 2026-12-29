import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { ElasticSim } from "./sim.ts";

/** Pairs tied by a rubber band. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 8,
  tvEvents: ["out", "fall"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7] },
  idle: IDLE,
  cosmetic: /^(name|floorColor|skyColor)$/,
  // Three on a band is the same game as two.
  practice: { kind: () => "elastic", seconds: (c) => c.world.main.practice },
  create: (opts) => new ElasticSim(opts),
});
