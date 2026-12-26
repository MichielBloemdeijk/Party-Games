import { HEX_SIZE, TILES } from "../../../core/shared/hex.ts";
import { buildLevel, buildObstacles } from "../level.ts";
import { TILE } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";

const maps = new Map<string, SVGSVGElement>();
/** A small drawing of a level. */
export function levelMap(level: LevelDef, content: Content): SVGSVGElement {
  const obstacles = content.obstacles, key = JSON.stringify([level, Object.values(obstacles).map((o) => [o.symbol, o.color, o.size])]);
  let svg = maps.get(key);
  if (!svg) {
    if (maps.size > 80) maps.clear();
    const tiles = buildLevel(level), pts = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * 0.94, Math.cos((i * Math.PI) / 3) * HEX_SIZE * 0.94]);
    let solid = "", cracked = "", r = 4;
    TILES.forEach((t, i) => {
      if (tiles[i] === TILE.GONE) return;
      r = Math.max(r, Math.abs(t.x) + 1.4, Math.abs(t.y) + 1.4);
      const d = "M" + pts.map(([x, y]) => `${(t.x + x).toFixed(2)} ${(t.y + y).toFixed(2)}`).join("L") + "Z";
      if (tiles[i] === TILE.CRACKED) cracked += d; else solid += d;
    });
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `${-r} ${-r} ${r * 2} ${r * 2}`);
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<path d="${solid}" fill="${level.floorColor}"/><path d="${cracked}" fill="${level.floorColor}" opacity=".5"/>`
      + [...buildObstacles(level, obstacles)].map(([i, id]) => `<circle cx="${TILES[i].x}" cy="${TILES[i].y.toFixed(2)}" r="${obstacles[id].size}" fill="${obstacles[id].color}" stroke="#141824" stroke-width=".35"/>`).join("");
    maps.set(key, svg);
  }
  return svg.cloneNode(true) as SVGSVGElement;
}
