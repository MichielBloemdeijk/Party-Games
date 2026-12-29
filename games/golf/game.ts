import { defineGame } from "../../core/shared/game.ts";
import { store } from "./library.ts";
import { IDLE, Input } from "./schema.ts";
import { OneBall } from "./oneball.ts";

/** Minigolf in which everybody plays at the same time. The name of this folder is the name of its room and its page. */
export default defineGame({
  store, bots: 8,
  input: Input,
  sanitize: { aim: [-7, 7], power: [0, 1], x: [0, 200], y: [0, 200] },
  idle: IDLE,
  cosmetic: /^(name|mood|grass|trim|land|trees)$/,
  laws: {
    rink: (c) => { c.world.main.friction *= 0.45; c.world.main.drag *= 0.8; },
    tiny: (c) => { c.world.main.radius *= 0.7; },
    // All of the ball, and nothing of what moves by itself.
    coffee: (c) => { const w = c.world.main, k = 1.35; for (const key of ["minShot", "maxShot", "bumper", "boost", "pipeOut", "restSpeed", "cupSpeed", "sticks", "drag"] as const) w[key] *= k; for (const key of ["friction", "slope", "wind", "lip"] as const) w[key] *= k * k; w.wetTime /= k; },
    rubber: (c) => { c.world.main.knock *= 1.5; c.world.main.bounce = Math.min(0.95, c.world.main.bounce * 1.25); },
  },
  practice: { kind: () => "golf", seconds: (c) => c.world.main.practice },
  create: (opts) => new OneBall(opts),
});
