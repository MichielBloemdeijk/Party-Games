import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { RaceSim } from "./sim.ts";

/** A race with electric cars. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 7,
  tvEvents: ["last", "finish", "fall", "hit"] satisfies Fx["k"][],
  input: Input,
  sanitize: { steer: [-1, 1] },
  idle: IDLE,
  cosmetic: /^(name|about|team)$/,
  laws: {
    rink: (c) => { c.drive.main.grip *= 0.72; c.drive.main.driftGrip *= 0.8; c.drive.main.hold *= 0.5; },
    coffee: (c) => { const d = c.drive.main; d.top *= 1.25; d.accel *= 1.3; d.grip *= 1.35; d.driftGrip *= 1.35; d.brake *= 1.3; },
    rubber: (c) => { c.world.main.bumpPush *= 4; },
  },
  // Driving is the same in every mode. In free driving there is nothing to practise for.
  practice: { kind: (m: { winBy: string }) => (m.winBy === "none" ? "" : "race"), seconds: (c) => c.world.main.practice },
  create: (opts) => new RaceSim(opts),
});
