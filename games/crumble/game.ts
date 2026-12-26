import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { Input } from "./schema.ts";
import { Sim } from "./sim.ts";

/** The top-down brawler. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 3,
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], dist: [0, 60] },
  idle: { mx: 0, my: 0, aim: 0, dist: 1, a: false, b: false, barrier: false, dash: false, reload: false },
  cosmetic: /^(name|floorColor|skyColor)$/,
  create: (opts) => new Sim(opts),
});
