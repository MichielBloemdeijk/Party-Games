import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input } from "./schema.ts";
import { BreachSim } from "./sim.ts";

/** Prepare behind a wall, then fight. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], dist: [0, 60], act: [0, 255] },
  idle: IDLE,
  cosmetic: /^(name|about|\w+Color)$/,
  create: (opts) => new BreachSim(opts),
});
