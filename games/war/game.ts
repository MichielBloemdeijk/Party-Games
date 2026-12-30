import { defineGame } from "../../core/shared/game.ts";
import { battleStore, store } from "./library.ts";
import { Input, type Fx } from "./schema.ts";
import { WarSim } from "./sim.ts";

/** The war between the games. The name of this folder is the name of its room and its page. */
const war = defineGame({
  store, evening: true, levelsAreRules: true, bots: 3,
  tvEvents: ["fall", "wonder"] satisfies Fx["k"][],
  input: Input,
  sanitize: { aim: [-7, 7] },
  idle: {},
  cosmetic: /^(name|\w+Color)$/,
  // Everybody learns one thing here, the last battle: in a war just before it, because the rest of a war is calm and explains itself.
  practice: { kind: () => "battle", seconds: (c) => c.world.main.practice },
  create: (opts) => new WarSim(opts),
});
/** The last battle can also be played by itself. It has a room of its own, so a war of days can wait while you do. */
export default { ...war, tables: { battle: { ...war, store: battleStore, bots: 5, create: (opts) => new WarSim({ ...opts, battle: true }) } } } satisfies typeof war;
