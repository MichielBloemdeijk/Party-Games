import { join } from "node:path";
import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { keepIn, type Keep } from "./saves.ts";
import { IDLE, Input, type Fx } from "./schema.ts";
import { ShipSim } from "./sim.ts";

let kept: Keep | undefined;
/** Ships are kept next to what the console saves, but only when a real server runs. All rooms share it, because rounds of the war have a room of their own. */
function shelf(): Keep | undefined {
  if (kept) return kept;
  if (!process.env.WORKER_PORT && !process.env.SAVE_DIR) return undefined;
  const keep = keepIn(join(process.env.SAVE_DIR ?? join(import.meta.dirname, "../../saves"), "ships"));
  process.once("exit", keep.flush);
  // The server stops games like this when it restarts them.
  process.once("SIGTERM", () => process.exit(0));
  return (kept = keep);
}

export default defineGame({
  store, evening: true, levelsAreRules: true, bots: 2,
  tvEvents: ["bare", "flushed", "off"] satisfies Fx["k"][],
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], pitch: [-1.6, 1.6] },
  idle: IDLE,
  cosmetic: /^(name|\w+Color)$/,
  // Walking around on your ship has lessons of its own, aboard.
  practice: { kind: (mode) => mode.derby, seconds: (c) => c.world.main.practice },
  create: (opts) => new ShipSim({ ...opts, keep: shelf() }),
});
