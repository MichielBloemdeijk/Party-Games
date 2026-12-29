import { LOOKS } from "../../../../core/client/light.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { rgb, type Steps } from "./kit.ts";
import { landOf, lines } from "./land.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { stone } from "./shapes.ts";

// Only flat land with stones and a few stands for now, to keep the place in the list.

const FLOOR = -0.35, LOOK = { haze: "#b8d8a0", hazeFrom: 90, hazeTo: 700 };

function* build(y: Yard): Steps {
  const { kit: k, rnd, main } = y, c = paper().cells;
  yield; for (let s = 14, n = 0; s < main.length; s += 40, n++) y.post(s, n % 2 ? 1 : -1, "#ffd98a");
  yield; y.stand(-45, 1, 48, { rows: 6, roof: "#ffb03d", board: c.start }); y.stand(40, -1, 36, { rows: 5, roof: "#ffb03d" });
  yield; y.arch(560, c.whoosh, { high: 7.2 }); y.arch(1080, c.juice, { high: 7.2 }); y.way(1, c.surge);
  yield; for (let i = 0; i < 500; i++) { if (!(i & 15)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 4 + rnd() ** 2 * 60)), f = y.free(q.x, q.z); if (f > 3 && !y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 5)) stone(k, rnd, q.x, FLOOR, q.z, 0.5 + rnd() * Math.min(5, f * 0.35), ["#6f7a62", "#4f8a4a", "#8a8a74"][i % 3]); }
  const land = rgb("#5f8a42");
  yield; y.extra.push(...yield* landOf({ xs: lines(-460, 460, 20, 500), zs: lines(-460, 460, 20, 500), high: () => FLOOR, color: () => land, style: 1, light: y.light }));
  y.extra.push(skyline("mountains", { ...LOOKS.day, ...LOOK }, { near: 700, far: 900, high: 160, foot: -20, layers: 2, color: "#4f7a52", seed: 3 }));
}

export const jungle: Site = {
  look: () => ({ mood: "day", light: { below: "none", look: LOOK }, air: 1, wet: 0, gate: { glow: 0.5, color: "#5a5a44", lamp: "#ffd98a" }, fence: "#5a5a44", tyres: ["#ffffff", "#ffb03d"],
    road: { style: 1, road: "#7a7264", kerb: ["#ffb03d", "#ffffff"], line: "#ffffff", ground: { tarmac: "#6a7080", grass: "#6f9a4a", sand: "#c98d55", snow: "#eef4ff" }, wall: { tall: 1, color: "#b0a88a", cap: "#7fae52", back: "#5a5a44", boards: 0.4 }, deck: { color: "#5a5a44", leg: "#5a5a44", every: 24 }, sign: paper().cells.turn } }),
  plan: () => ({ ground: () => FLOOR, build }),
};
