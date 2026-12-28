import { drawing } from "../../../core/client/drawing.ts";
import { HEX_FLOOR, TILE, buildFloor } from "../../../core/shared/floor.ts";
import { HEX_SIZE } from "../../../core/shared/hex.ts";
import type { LevelDef } from "../spec.ts";

const CORNERS = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * HEX_SIZE * 0.94, Math.cos((i * Math.PI) / 3) * HEX_SIZE * 0.94]);

/** A small drawing of a level. */
export const levelMap = (level: LevelDef): SVGSVGElement => drawing(JSON.stringify(level), () => {
  const states = buildFloor(level);
  let solid = "", cracked = "", r = 4;
  HEX_FLOOR.tiles.forEach((t, i) => {
    if (states[i] === TILE.GONE) return;
    r = Math.max(r, Math.abs(t.x) + 1.4, Math.abs(t.y) + 1.4);
    const d = "M" + CORNERS.map(([x, y]) => `${(t.x + x).toFixed(2)} ${(t.y + y).toFixed(2)}`).join("L") + "Z";
    if (states[i] === TILE.CRACKED) cracked += d; else solid += d;
  });
  return { viewBox: `${-r} ${-r} ${r * 2} ${r * 2}`, svg: `<path d="${solid}" fill="${level.floorColor}"/><path d="${cracked}" fill="${level.floorColor}" opacity=".5"/>` };
});
