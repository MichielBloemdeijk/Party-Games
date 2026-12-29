import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import type { RaceSim } from "./sim.ts";
import type { Content } from "./spec.ts";
import { trackOf } from "./track.ts";
import { TRACKS } from "./tracks/index.ts";

const short = (list: ArrayLike<number>, to = 1e3) => Array.from(list, (v) => Math.round(v * to) / to);

/** For other engines. See docs/porting.md. */
export default {
  // The roads after rounding, one value per `step` metres, so that a port does not have to round corners in the same way.
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) => {
    const t = trackOf(TRACKS[level.track as keyof typeof TRACKS]);
    return [id, {
      length: t.length, cuts: t.cuts, pads: t.pads, boxes: t.boxes, surges: t.surges, wings: t.wings, jumps: t.jumps,
      paths: t.paths.map((p) => ({
        step: p.step, closed: p.closed, ground: p.ground, x: short(p.x), y: short(p.y), z: short(p.z), a: short(p.a, 1e5), bend: short(p.bend, 1e6), half: short(p.half), tilt: short(p.tilt, 1e5),
        left: short(p.left), right: short(p.right), leftGround: short(p.leftGround), rightGround: short(p.rightGround), leftOpen: short(p.leftOpen), rightOpen: short(p.rightOpen), hole: short(p.hole),
      })),
    }];
  })),
  // The shortest lap has a jump, a shortcut and every kind of thing on the road.
  reference: { mode: "quick", level: "funfair", seconds: 50, seed: 11, players: { ann: { name: "Ann" }, bob: { name: "Bob" }, cat: { name: "Cat" }, dan: { name: "Dan" } } },
  autopilot: (sim: RaceSim, rng) => {
    const brains = new Map<string, Brain>(), before = new Map<string, string>();
    return (id, dt) => {
      const p = sim.state.players.get(id);
      if (!p) return null;
      if (!brains.has(id)) brains.set(id, newBrain(rng));
      // Rounded, and only when something changed, to keep the recording small.
      const c = borrow(sim, rng, () => botThink(sim, id, p, brains.get(id)!, dt)), input = { ...c, steer: Math.round(c.steer * 10) / 10 }, text = JSON.stringify(input);
      if (before.get(id) === text) return null;
      before.set(id, text);
      return input;
    };
  },
} satisfies PortDef<Content>;
