import { YANK_GAP, knotOf, roomToYank, type Point } from "../group.ts";

/** Try a step directly away from the dangling partners, then around corners and holes. */
export function rescueStep(from: Point, low: readonly Point[], safe: (x: number, y: number) => boolean, radius: number): Point | null {
  // Partners landing shoulder to shoulder can push each other sideways.
  const clear = (x: number, y: number) => safe(x, y) && safe(x - radius, y) && safe(x + radius, y) && safe(x, y - radius) && safe(x, y + radius);
  const room = (p: Point) => clear(p.x, p.y) && low.every((q) => roomToYank(p, q, clear));
  if (!low.length || room(from)) return null;
  const centre = knotOf(low), away = Math.atan2(from.y - centre.y, from.x - centre.x);
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) {
    const angle = away + turn * Math.PI / 8, dx = Math.cos(angle), dy = Math.sin(angle);
    for (let d = radius; d <= YANK_GAP + 5 * radius; d += radius) {
      const to = { x: from.x + dx * d, y: from.y + dy * d };
      if (!safe(to.x, to.y)) break;
      if (d >= YANK_GAP && room(to)) return to;
    }
  }
  return null;
}
