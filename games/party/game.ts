import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { Input } from "./schema.ts";
import { PartySim } from "./sim.ts";

/** Rounds of all games in a row. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, evening: true, levelsAreRules: true, bots: 3,
  input: Input,
  sanitize: { aim: [-7, 7] },
  idle: {},
  cosmetic: /^(name|about)$/,
  create: (opts) => new PartySim(opts),
});
