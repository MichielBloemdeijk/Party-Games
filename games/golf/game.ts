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
  practice: { kind: () => "golf", seconds: (c) => c.world.main.practice },
  create: (opts) => new OneBall(opts),
});
