import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { cupOf } from "../cups.ts";
import type { Fx, RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { raceLabel, raceRank, standings } from "./watch-board.ts";
import { Everybody } from "./seen.ts";
import { View } from "./view.ts";

await broadcast<RaceState, Content, Fx>("race", (canvas) => {
  const view = new View(canvas), all = new Everybody(), calm = matchMedia("(prefers-reduced-motion: reduce)");
  view.setPhone(matchMedia("(pointer: coarse)").matches);
  let race = -1, wide = 0;
  return {
    highlight,
    heat: state => state.stage === "table" ? -1 : state.race,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    sound() { view.sounds.make(); },
    pause() { race = -1; wide = 0; },
    draw(state, content, focus, dt, now) {
      view.studio.pace(dt * 1000);
      view.load(state, content);
      const list = all.update(state.players, focus, view.track, now, dt, 0, null), car = all.get(focus);
      if (!car) return;
      if (view.things) view.things.cars = list;
      // Come down onto the grid. A cut across the course starts on the new car's heading.
      if (race !== state.race || view.target !== focus) {
        view.chase.cut(race !== state.race && !calm.matches && !standings(state));
        race = state.race; view.target = focus;
      }
      // Pull back and up when cars draw level, then close in gently once the pass is over.
      const duel = !car.p.time && list.some(q => q !== car && Math.abs(q.z - car.z) < 3 && Math.hypot(car.x - q.x, car.y - q.y) < 11);
      wide += ((duel ? 1 : 0) - wide) * (1 - Math.exp(-dt * (duel ? 3 : 1.5)));
      const v = content.view.main, lift = calm.matches ? 0.45 : wide;
      const main = { ...v, distance: v.distance + 1.2 + 2.8 * lift, height: v.height + 0.65 + 1.9 * lift,
        chaseSide: v.chaseSide * 1.6, fovMore: v.fovMore * 0.65, shake: calm.matches ? 0 : v.shake * 0.65 };
      view.update(state, { ...content, view: { ...content.view, main } }, list, dt, false);
      view.sounds.update(car, content, state.phase !== "results");
    },
    event(f, state, _content, focus) { view.event(f, id => all.get(id), state, focus); },
    score(p, _id, state) { return raceRank(p, state); },
    label(p, _id, state, content) { return raceLabel(p, state, content); },
    team(team, state) {
      let total = 0;
      for (const p of state.players.values()) if (p.inGame && p.team === team) total += p.kos;
      return total;
    },
    remaining(state, content) {
      if (state.stage === "flag") return state.left;
      if (state.stage === "table") return content.world.main.tableTime - state.clock;
    },
    caption(state, content) {
      if (state.stage === "table") return `${(state.races > 1 && cupOf(state.track)?.name) || "Grand Prix"} standings`;
      if (state.stage === "flag") return "Chequered flag";
      if (state.stage === "race" && state.safety > 0) return "Safety car";
      const name = content.levels[state.track]?.name ?? "", cup = cupOf(state.track);
      return state.races > 1 && cup && state.stage !== "race" ? `${cup.name}, race ${state.race + 1} of ${state.races}: ${name}` : name;
    },
    eligible(p, _id, state) {
      if (standings(state) || (state.stage === "flag" && state.clock < 2.7)) return p.place === 1;
      return !p.time && !p.back;
    },
    subject(f) {
      if (f.k === "finish" || f.k === "last" || f.k === "hit" || f.k === "trick" || (f.k === "pass" && f.n <= 3)) return f.id;
    },
  };
});
