import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input } from "./schema.ts";
import { PaintSim } from "./sim.ts";

/** The 3D paintball shooter. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], pitch: [-1.6, 1.6], lean: [-1, 1], use: [0, 3] },
  idle: IDLE,
  cosmetic: /^(name|\w+Color)$/,
  create: (opts) => new PaintSim(opts),
});
