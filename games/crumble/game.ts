import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { Sim } from "./sim.ts";

/** The top-down brawler. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 3,
  tvEvents: ["down", "fall", "giant"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], dist: [0, 60] },
  idle: IDLE,
  cosmetic: /^(name|theme|floorColor|wallColor)$/,
  laws: {
    rink: (c) => { for (const k of Object.values(c.classes)) k.moveAccel = 9; },
    tiny: (c) => { c.world.main.playerRadius *= 0.6; },
    huge: (c) => { c.world.main.playerRadius *= 1.6; },
    coffee: (c) => { c.world.main.speedScale *= 1.5; c.world.main.cooldownScale *= 0.7; },
    // Modes with health hardly push at all, so there it takes more to notice.
    rubber: (c) => { for (const m of Object.values(c.modes)) m.knockScale *= m.knockScale < 0.5 ? 6 : 2; },
  },
  // Falling off and running out of health are two different games. Teams and rounds make no difference.
  practice: { kind: (m) => m.winBy === "none" ? "" : m.health > 0 ? "shootout" : "crumble", seconds: (c) => c.world.main.practice },
  create: (opts) => new Sim(opts),
});
