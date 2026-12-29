import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { HEX_FLOOR } from "../../../core/shared/floor.ts";
import { hanging, matesOf, tied } from "../group.ts";
import type { ElasticState, Fx, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { BandShot } from "./shot.ts";
import { View, type Pos } from "./view.ts";

await broadcast<ElasticState, Content, Fx>("elastic", (canvas) => {
  const view = new View(canvas), { stage } = view;
  stage.setMobile(matchMedia("(pointer: coarse)").matches);
  const places = new WeakMap<Player, ReturnType<Pos>>();
  const pos: Pos = (p) => places.get(p) ?? p;
  return {
    highlight,
    get camera() { return stage.camera; },
    get renderer() { return stage.renderer; },
    draw(state, content, focus, dt) {
      const self = state.players.get(focus), mode = content.modes[state.mode];
      if (!self || !mode || state.tiles.length < HEX_FLOOR.tiles.length) return;
      stage.pace(dt * 1000);
      // The rope, the people and the camera all use the same positions between patches.
      for (const p of state.players.values()) {
        const q = places.get(p);
        if (!q || !p.alive || Math.hypot(q.x - p.x, q.y - p.y) > 3) places.set(p, { x: p.x, y: p.y, aim: p.aim });
        else {
          const k = 1 - Math.exp(-32 * dt);
          q.x += (p.x - q.x) * k; q.y += (p.y - q.y) * k; q.aim = p.aim;
        }
      }

      const band = [self, ...matesOf<Player>(state.players, focus, mode.groupSize).map(([, p]) => p).filter(tied)];
      view.shot ??= new BandShot();
      view.shot.update(state, band.map(pos), band.some(hanging), stage.camera.aspect, dt);
      view.update(state, content, focus, pos, { x: 0, y: 0 }, dt, false);
    },
    pause() { view.shot = null; view.wipe(); },
    event(fx, state, _, focus) { view.event(fx, state, focus); },
    eligible(p, _, state) {
      return tied(p) && (state.phase !== "results" || state.winner === "Draw" || state.winner.startsWith(`${TEAM_NAMES[p.team]} team wins`));
    },
    subject(fx) {
      if (fx.k === "out") return fx.by;
      if (fx.k === "yank" || (fx.k === "hit" && fx.power > 1)) return fx.id;
    },
  };
});
