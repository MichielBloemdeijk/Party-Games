import { drawing } from "../../../core/client/drawing.ts";
import { CELL, CUP, holeFrom, middle } from "../course.ts";
import type { Content, LevelDef } from "../spec.ts";

const FILL: Record<string, string> = { "~": "#3fa9d8", ",": "#e8cf8a", i: "#cfeffb" };
/** A small drawing of a course: its first hole. */
export function levelMap(level: LevelDef, content: Content): SVGSVGElement {
  const text = content.holes[level.holes.split(",")[0]?.trim()]?.map ?? "";
  return drawing(text + level.grass + level.trim, () => {
    const h = holeFrom(text); let svg = "";
    h.cells.forEach((k, i) => {
      if (k === " " || k === "#") return;
      const m = middle(h, i), x = m.x - CELL / 2, y = m.y - CELL / 2, side = h.half[i], fill = FILL[k] ?? level.grass;
      if (!side) { svg += `<rect x="${x}" y="${y}" width="${CELL + 0.05}" height="${CELL + 0.05}" fill="${fill}"/>`; return; }
      const a = k === "/" ? [[x, y + CELL], [x + CELL, y]] : [[x, y], [x + CELL, y + CELL]], c = [m.x + Math.sign(side.x) * CELL / 2, m.y + Math.sign(side.y) * CELL / 2];
      svg += `<path d="M${[...a, c].map((p) => p.join(" ")).join("L")}Z" fill="${fill}"/>`;
    });
    for (const w of h.walls) svg += `<path d="M${w.ax} ${w.ay}L${w.bx} ${w.by}" stroke="${level.trim}" stroke-width=".5" stroke-linecap="round"/>`;
    for (const p of h.posts) svg += `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.bouncy ? "#ff5f8a" : level.trim}"/>`;
    for (const m of h.mills) svg += `<path d="M${m.x - m.long * 0.7} ${m.y - m.long * 0.7}l${m.long * 1.4} ${m.long * 1.4}M${m.x + m.long * 0.7} ${m.y - m.long * 0.7}l${-m.long * 1.4} ${m.long * 1.4}" stroke="#ef476f" stroke-width=".5"/>`;
    svg += `<circle cx="${h.cup.x}" cy="${h.cup.y}" r="${CUP}" fill="#20222e"/><path d="M${h.cup.x} ${h.cup.y}v-3.400l2 .9-2 .9" fill="#ef476f" stroke="#fff" stroke-width=".25"/>`;
    const r = Math.max(h.w, h.h) + 2;
    return { viewBox: `${h.w / 2 - r / 2} ${h.h / 2 - r / 2} ${r} ${r}`, svg };
  });
}
