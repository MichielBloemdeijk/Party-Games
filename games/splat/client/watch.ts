import { matchTable } from "../../../core/client/match-table.ts";
import { highlight } from "./highlight.ts";
import { broadcast } from "../../../core/client/broadcast.ts";
import { CLEAN, pointsOf, scoresByTeam } from "../goals.ts";
import { tallness } from "../move.ts";
import type { Fx, PaintState, Player } from "../schema.ts";
import type { Content, ModeDef } from "../spec.ts";
import { Chase } from "./chase.ts";
import { SLOW } from "./podium.ts";
import { drawSimply } from "./soft.ts";
import { initWet } from "./sounds.ts";
import { PaintView, type Place } from "./view.ts";

const last = (mode: ModeDef) => mode.winBy === "last" && mode.goal !== "lastball";
function points(p: Player, mode: ModeDef): number {
  if (mode.goal === "lastball") return p.wins * 1e6 + p.lives * 1000 + p.kos;
  return last(mode) ? p.wins * 2 + Number(p.alive) : p.kos;
}
const crew = (mode: ModeDef) => mode.teams > 1 && mode.goal !== "infected";
function podium(state: PaintState, mode: ModeDef): string[] {
  const all = [...state.players].filter(([, p]) => p.inGame), sides = pointsOf(state, mode);
  const score = (p: Player) => {
    if (crew(mode)) return last(mode) ? state.teamWins[p.team] : sides.get(p.team) ?? 0;
    return points(p, mode);
  };
  return all.sort(([, a], [, b]) => score(b) - score(a) || b.kos - a.kos).slice(0, 12).map(([id]) => id);
}

drawSimply();
await broadcast<PaintState, Content, Fx>("splat", (canvas) => {
  const view = new PaintView(canvas), chase = new Chase(), places = new WeakMap<Player, Place & { born: number }>();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  view.setMobile(matchMedia("(pointer: coarse)").matches);
  view.third = true;
  return {
    highlight,
    connected(room) { matchTable(room); },
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    sound: initWet,
    draw(state, c, focus, dt) {
      const mode = c.modes[state.mode], p = state.players.get(focus);
      if (!p || !mode) return;
      view.pace(dt * 1000);
      // The TV has no local input to predict. Ease the network steps without sliding across a respawn.
      const k = 1 - Math.exp(-26 * dt);
      for (const q of state.players.values()) {
        const a = places.get(q);
        if (!a || a.born !== q.born || Math.hypot(a.x - q.x, a.y - q.y, a.z - q.z) > 3) {
          places.set(q, { x: q.x, y: q.y, z: q.z, lean: q.lean, aim: q.aim, pitch: q.pitch, born: q.born });
        } else {
          a.x += (q.x - a.x) * k; a.y += (q.y - a.y) * k; a.z += (q.z - a.z) * k;
          a.lean = q.lean; a.aim = q.aim; a.pitch = q.pitch;
        }
      }
      const air = state.helis.get(focus) ?? state.missiles.get(focus), at = places.get(p)!;
      const target = air ?? { ...at, z: at.z + tallness(p) * 0.67 };
      const key = focus + "/" + p.born + "/" + p.ride;
      view.track = (solids) => chase.move(view.camera, view.field, solids, key, target, !!air, dt, reduced);
      if (state.phase !== "results") { view.ending = -1; view.again = false; }
      else {
        if (view.ending < 0) {
          view.again = view.justSplatted;
          view.ending = view.again ? 0 : SLOW;
          view.order = !state.nukeBy && state.timer > mode.resultsTime * 1.5 ? podium(state, mode) : [];
        }
        view.ending += dt;
      }
      view.update(state, c, "", (_id, q) => places.get(q)!, (_id, h) => ({ x: h.x, y: h.y, z: h.z, aim: h.aim, pitch: h.pitch, lean: 0 }), chase, dt, false);
    },
    event(fx, state, c, focus) { if (view.field) view.event(fx, state, c, focus); },
    score: (p, _id, state, c) => points(p, c.modes[state.mode]),
    label(p, _id, state, c) {
      const mode = c.modes[state.mode];
      if (mode.goal === "lastball") return p.lives + (p.lives === 1 ? " life" : " lives");
      return last(mode) ? p.wins + " W" : String(p.kos);
    },
    group: (p, _id, state, c) => crew(c.modes[state.mode]) ? p.team : 0,
    team(n, state, c) {
      const mode = c.modes[state.mode];
      if (last(mode)) return state.teamWins[n] ?? 0;
      if (scoresByTeam(mode)) return state.scores[n] ?? 0;
      return pointsOf(state, mode).get(n) ?? 0;
    },
    track: (s) => s.phase !== "results" && !s.nukeBy,
    caption(s, c) {
      const m = c.modes[s.mode];
      if (s.nukeBy) return "Paint nuke";
      if (m.goal === "battle") return "Tickets left";
      if (last(m)) return [...s.players.values()].filter((p) => p.alive && p.inGame).length + " left";
      if (m.goal === "infected") return [...s.players.values()].filter((p) => p.team === CLEAN && p.inGame).length + " still clean";
      return c.levels[s.level]?.name ?? "";
    },
    subject(fx) {
      switch (fx.k) {
        case "out": case "crash": case "infected": return fx.by || fx.id;
        case "called": case "crown": case "flag": case "pickup": case "nuke": return fx.id;
      }
    },
  };
});
