import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { rgb, type Steps } from "./kit.ts";
import { landOf, lines } from "./land.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { room, sock, stone } from "./shapes.ts";

// STAND-IN: flat land with stones and a few stands, for the tracks that are in a cup but have no scenery of their own yet. It can go when the last of them has some.

const FLOOR = -0.35;
/** `mark` is the colour of kerbs and roofs. `walls`: this place is indoors. */
export interface Simple { mood: Mood; haze: string; land: string; stones: [string, string, string]; road: string; mark: string; lamp: string; walls?: string }

export function standIn(o: Simple): Site {
  const look = { haze: o.haze, hazeFrom: 160, hazeTo: 900 };
  function* build(y: Yard): Steps {
    const { kit: k, rnd, main } = y, c = paper().cells;
    yield; for (let s = 14, n = 0; s < main.length; s += 40, n++) y.post(s, n % 2 ? 1 : -1, o.lamp);
    yield; y.stand(-45, 1, 48, { rows: 6, roof: o.mark, board: c.start }); y.stand(40, -1, 36, { rows: 5, roof: o.mark });
    yield; y.arch(560, c.whoosh, { high: 7.2 }); y.arch(1080, c.juice, { high: 7.2 }); y.way(1, c.surge);
    yield; for (let i = 0; i < 500; i++) { if (!(i & 15)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 4 + rnd() ** 2 * 60)), f = y.free(q.x, q.z); if (f > 3 && !y.taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < t.r + 5)) stone(k, rnd, q.x, FLOOR, q.z, 0.5 + rnd() * Math.min(5, f * 0.35), o.stones[i % 3]); }
    const land = rgb(o.land);
    yield; y.extra.push(...yield* landOf({ xs: lines(-460, 460, 20, 500), zs: lines(-460, 460, 20, 500), high: () => FLOOR, color: () => land, style: 1, light: y.light }));
    if (o.walls) { yield; const q = y.at(120, y.wall(120, 1) + 5); sock(k, q.x, FLOOR, q.z, q.turn, 3); y.extra.push(...room(y.light, { x0: -460, x1: 460, z0: -460, z1: 460, floor: FLOOR, high: 150, wall: o.walls, ceiling: "#f4f0e6" })); }
    else y.extra.push(skyline("mountains", { ...LOOKS[o.mood], ...look }, { near: 700, far: 900, high: 160, foot: -20, layers: 2, color: o.stones[0], seed: 3 }));
  }
  return {
    look: () => ({ mood: o.mood, light: { below: "none", look }, air: o.mood === "night" ? 0.5 : 1, wet: 0, gate: { glow: 0.5, color: "#4a5270", lamp: o.lamp }, fence: "#4a5270", tyres: ["#ffffff", o.mark],
      road: { style: 1, road: o.road, kerb: [o.mark, "#ffffff"], line: "#ffffff", ground: { tarmac: "#6a7080", grass: "#6f9a4a", sand: "#c98d55", snow: "#eef4ff" }, wall: { tall: 1, color: "#d6dcea", cap: o.mark, back: "#4a5270", boards: 0.4 }, deck: { color: "#4a5270", leg: "#4a5270", every: 24 }, sign: paper().cells.turn } }),
    plan: () => ({ ground: () => FLOOR, build }),
  };
}
