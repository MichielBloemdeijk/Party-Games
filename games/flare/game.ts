import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { Input } from "./schema.ts";
import { CampaignSim } from "./campaign-sim.ts";

/** The space strategy game. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 3,
  input: Input,
  sanitize: { aim: [-7, 7] },
  idle: {},
  cosmetic: /^(name|\w+Color)$/,
  create: (opts) => new CampaignSim(opts),
});
