import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { PaintSim } from "./sim.ts";
import { HELD } from "./streaks.ts";

/** The 3D paintball shooter. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 5,
  tvEvents: ["out", "crash", "flag", "crown", "called", "shutdown", "infected"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], pitch: [-1.6, 1.6], lean: [-1, 1], use: [0, HELD.length] },
  idle: IDLE,
  cosmetic: /^(name|\w+Color)$/,
  laws: {
    rink: (c) => { for (const k of Object.values(c.classes)) k.moveAccel = 9; },
    tiny: (c) => { c.world.main.playerRadius *= 0.6; },
    huge: (c) => { c.world.main.playerRadius *= 1.5; },
    coffee: (c) => { c.world.main.speedScale *= 1.5; c.world.main.cooldownScale *= 0.7; },
    rubber: (c) => { c.world.main.knockScale *= 4; },
  },
  // Aiming and shooting is the same in every mode. In free play there is nothing to practise for.
  practice: { kind: (m: { winBy: string }) => (m.winBy === "none" ? "" : "splat"), seconds: (c) => c.world.main.practice },
  create: (opts) => new PaintSim(opts),
});
