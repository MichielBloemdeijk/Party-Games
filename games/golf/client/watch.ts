import { broadcast } from "../../../core/client/broadcast.ts";
import type { Point } from "../course.ts";
import { STAGE, type Fx, type GolfState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { View } from "./view.ts";

// The big screen (?watch): follows one ball, and shows the whole hole while there is something to see on all of it.

await broadcast<GolfState, Content, Fx>("golf", (canvas) => {
  const view = new View(canvas), balls = new Map<string, Point>(), at = (p: { x: number; y: number }): Point => shown.get(p) ?? p;
  let shown = new Map<unknown, Point>(), hole = "";
  return {
    highlight,
    get camera() { return view.camera; },
    get renderer() { return view.renderer; },
    pause() { hole = ""; },
    draw(state, content, id, dt) {
      const now = `${state.course} ${state.hole}`; if (now !== hole) { hole = now; balls.clear(); }
      shown = new Map();
      for (const [who, p] of state.players) {
        // Smooth what comes in, but a pipe, a swap or a new tee is a jump.
        const b = balls.get(who), k = !b || Math.hypot(b.x - p.x, b.y - p.y) > 2.5 ? 1 : 1 - Math.exp(-dt * 22), to = b ? { x: b.x + (p.x - b.x) * k, y: b.y + (p.y - b.y) * k } : { x: p.x, y: p.y };
        balls.set(who, to); shown.set(p, to);
      }
      const above = state.phase === "playing" && (state.stage === STAGE.place || state.stage === STAGE.show);
      view.box = above ? { x: 0, y: 0.1, w: 1, h: 0.86 } : null;
      view.pace(dt * 1000);
      view.update(state, content, id, at, null, false, state.clock, dt, state.phase === "lobby");
    },
    // Nobody here is "you", so nothing sounds or shakes as if it happened to you.
    event(f, state) { view.event(f, state, ""); },
    // What people put down is a secret until everybody is ready. It isn't in the state before that.
    record(state) { return state.stage === STAGE.play; },
    // Of two with just as many points, whoever won more holes is ahead.
    score(p) { return p.kos + (p.place ? 1 / (1 + p.place) : p.firsts / 100); },
    // Both of a pair get all the points of their ball, so together they still have them once.
    team(team, state) { let most = 0; for (const p of state.players.values()) if (p.inGame && p.team === team) most = Math.max(most, p.kos); return most; },
    label(p) { return String(p.kos); },
    eligible(p, _id, state) { return state.phase === "results" ? p.place === 1 : p.alive && (!p.sunk || state.open > 0); },
    remaining(state) { return state.phase === "playing" ? state.left : undefined; },
    caption(state, content) {
      const all = state.course.split(","), name = content.holes[all[state.hole]]?.name ?? "";
      if (state.open) return `${name} · Jackpot ${state.pot}`;
      return state.stage === STAGE.place ? "Everybody hides something" : `Hole ${state.hole + 1}/${all.length}: ${name}`;
    },
    subject(f) { if (f.k === "splash" || f.k === "sunk" || (f.k === "scored" && f.kind)) return f.id; if (f.k === "power") return f.to || f.id; },
  };
});
