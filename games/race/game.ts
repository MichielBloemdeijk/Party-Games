import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input } from "./schema.ts";
import { RaceSim } from "./sim.ts";

/** A race with electric cars. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 7,
  input: Input,
  sanitize: { steer: [-1, 1] },
  idle: IDLE,
  cosmetic: /^(name|about|team)$/,
  create: (opts) => new RaceSim(opts),
});
