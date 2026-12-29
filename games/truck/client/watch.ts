import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { better, type Fx, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { RoadCamera } from "./watch-camera.ts";
import { Glide } from "./glide.ts";
import { Engine, hear, initTones } from "./sounds.ts";
import { View } from "./view.ts";

await broadcast<TruckState, Content, Fx>("truck", (canvas) => {
  const camera = new RoadCamera(matchMedia("(prefers-reduced-motion: reduce)").matches), view = new View(canvas, camera), glide = new Glide(), engine = new Engine();
  view.touch = matchMedia("(pointer: coarse)").matches;
  let previous = "", shift = 0;
  return {
    highlight,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    sound: initTones,
    pause() { previous = ""; engine.update(0, 0, false, false, 0); },
    draw(state, content, focus, dt) {
      const p = state.players.get(focus);
      if (!p) return;
      const was = glide.get(focus);
      // A new shift, a rescue from the river or a cut to another truck can cross the whole map.
      if (previous !== focus || shift !== state.shift || (was && Math.hypot(was.x - p.x, was.y - p.y) > 9)) camera.cut();
      previous = focus; shift = state.shift;
      for (const [id, q] of state.players) if (q.inGame) {
        const { x, y, dir, tail, ox, oy, sway, v, steer, burn } = q;
        glide.step(id, { x, y, dir, tail, ox, oy, sway, v, steer, burn }, dt);
      }
      camera.depot = state.trailers.get(p.trailer)?.to ?? -1;
      camera.tug = !!p.thief || p.tug > 0;
      const gas = Math.sign(p.v) * Math.min(1, Math.abs(p.v) / 12);
      engine.update(p.v, gas, p.burn, state.phase === "playing", dt);
      view.update(state, content, focus, (id, q) => glide.get(id) ?? q, gas, dt, state.stage === "rest" || state.phase === "results");
    },
    event(f, state, content, focus) {
      view.event(f, focus);
      const p = state.players.get(focus), load = state.players.get(f.id)?.tow;
      hear(f, focus, p ? Math.hypot(f.x - p.x, f.y - p.y) : Infinity, !!load && content.loads[load]?.trick === "chords");
    },
    score(p, _id, state) {
      let ahead = 0;
      for (const q of state.players.values()) if (q.inGame && better(q, p) < 0) ahead++;
      return -ahead;
    },
    team(team, state) {
      let total = 0;
      for (const p of state.players.values()) if (p.inGame && p.team === team) total += p.kos;
      return total;
    },
    label(p) { return `$${p.kos}`; },
    remaining(state) { return state.clock; },
    caption(state, content) { return state.stage === "rest" ? "Pit stop" : `Shift ${state.shift}/${content.modes[state.mode]?.shifts ?? state.shift}`; },
    eligible(p, _id, state) { return state.phase === "results" ? p.place === 1 : p.alive && p.back <= 0; },
    subject(f) {
      if (f.k === "steal") return f.by;
      if (f.k === "paid" || f.k === "tug" || f.k === "burst" || f.k === "record" || f.k === "bang" || f.k === "wake") return f.id;
    },
  };
});
