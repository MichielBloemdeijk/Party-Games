import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { Input, type Fx } from "./schema.ts";
import { CampaignSim } from "./campaign-sim.ts";

/** The space strategy game. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 3,
  tvEvents: ["film", "fall", "flare", "reign", "betray", "wonder"] satisfies Fx["k"][],
  input: Input,
  sanitize: { aim: [-7, 7] },
  idle: {},
  cosmetic: /^(name|\w+Color)$/,
  // Everybody learns the same thing in all modes. A campaign explains itself, chapter by chapter.
  practice: { kind: (mode, id) => (mode.chapters ? "" : "flare"), seconds: (c) => c.world.main.practice },
  create: (opts) => new CampaignSim(opts),
});
