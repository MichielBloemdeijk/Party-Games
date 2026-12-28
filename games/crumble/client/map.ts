import { themeOf } from "./themes.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { HEX_SIZE } from "../../../core/shared/hex.ts";
import { SQUARE_SIZE, gridOf } from "../grid.ts";
import { buildLevel, buildObstacles } from "../level.ts";
import { TILE } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";

/** The corners of one tile. */
export function outline(grid: LevelDef["grid"], scale: number): [number, number][] {
  if (grid === "square") { const h = (SQUARE_SIZE / 2) * scale; return [[-h, -h], [h, -h], [h, h], [-h, h]]; }
  return [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * scale, Math.cos((i * Math.PI) / 3) * HEX_SIZE * scale]);
}

/** A small drawing of a level. */
export function levelMap(level: LevelDef, content: Content): SVGSVGElement {
  const obstacles = content.obstacles;
  return drawing(JSON.stringify([level, Object.values(obstacles).map((o) => [o.symbol, o.color, o.size])]), () => {
    const tiles = buildLevel(level), places = gridOf(level).tiles, pts = outline(level.grid, level.grid === "square" ? 1.01 : 0.94);
    let solid = "", cracked = "", walls = "", r = 4;
    places.forEach((t, i) => {
      if (tiles[i] === TILE.GONE) return;
      r = Math.max(r, Math.abs(t.x) + 1.4, Math.abs(t.y) + 1.4);
      const d = "M" + pts.map(([x, y]) => `${(t.x + x).toFixed(2)} ${(t.y + y).toFixed(2)}`).join("L") + "Z";
      if (tiles[i] === TILE.WALL) walls += d; else if (tiles[i] === TILE.CRACKED) cracked += d; else solid += d;
    });
    // Dark floors get lit seams, as they have in the game. Otherwise you do not see them on a dark menu.
    const [red, green, blue] = [1, 3, 5].map((k) => parseInt(level.floorColor.slice(k, k + 2), 16)), edge = red * 0.3 + green * 0.6 + blue * 0.1 < 110 ? ` stroke="${themeOf(level).id === "lava" ? "#ff7a1e" : themeOf(level).inlay}" stroke-width=".2"` : "";
    return { viewBox: `${-r} ${-r} ${r * 2} ${r * 2}`, svg: `<path d="${solid}" fill="${level.floorColor}"${edge}/><path d="${cracked}" fill="${level.floorColor}" opacity=".5"/><path d="${walls}" fill="${level.wallColor}"/>`
      + [...buildObstacles(level, obstacles)].map(([i, id]) => `<circle cx="${places[i].x}" cy="${places[i].y.toFixed(2)}" r="${obstacles[id].size}" fill="${obstacles[id].color}" stroke="#141824" stroke-width=".35"/>`).join("") };
  });
}
