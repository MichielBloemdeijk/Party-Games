import { store as flareStore } from "../../games/flare/library.ts";
import { Input as FlareInput } from "../../games/flare/schema.ts";
import { FlareSim } from "../../games/flare/sim.ts";
import { store as paintStore } from "../../games/splat/library.ts";
import { IDLE, Input as PaintInput } from "../../games/splat/schema.ts";
import { PaintSim } from "../../games/splat/sim.ts";
import { store } from "../../games/crumble/library.ts";
import { Input } from "../../games/crumble/schema.ts";
import { Sim } from "../../games/crumble/sim.ts";
import { createRoom } from "./room.ts";

/** The top-down brawler. */
export const CrumbleRoom = createRoom({
  id: "game", store, bots: 3, saveFile: process.env.CONTENT_FILE ?? "content.local.json",
  input: Input,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], dist: [0, 60] },
  idle: { mx: 0, my: 0, aim: 0, dist: 1, a: false, b: false, barrier: false, dash: false, reload: false },
  cosmetic: /^(name|floorColor|skyColor)$/,
  create: (opts) => new Sim(opts),
});

/** The 3D paintball shooter. */
export const PaintballRoom = createRoom({
  id: "paintball", store: paintStore, bots: 5, saveFile: process.env.PAINT_CONTENT_FILE ?? "paintball.local.json",
  input: PaintInput,
  sanitize: { mx: [-1, 1], my: [-1, 1], aim: [-7, 7], pitch: [-1.6, 1.6] },
  idle: IDLE,
  cosmetic: /^(name|\w+Color)$/,
  create: (opts) => new PaintSim(opts),
});

/** The turn-based space strategy game. */
export const FlareRoom = createRoom({
  id: "flare", store: flareStore, bots: 3, saveFile: process.env.FLARE_CONTENT_FILE ?? "flare.local.json",
  input: FlareInput,
  sanitize: { aim: [-7, 7] },
  idle: {},
  cosmetic: /^(name|\w+Color)$/,
  create: (opts) => new FlareSim(opts),
});
