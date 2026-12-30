import { expect, it } from "vitest";
import { layout, yard } from "../pub-layout.ts";
import { detour, type Spot } from "../pub-route.ts";
import { PartyState, Thing } from "../schema.ts";

function clearance(a: Spot, b: Spot, centre: Spot) {
  const x = b.x - a.x, y = b.y - a.y;
  const along = ((centre.x - a.x) * x + (centre.y - a.y) * y) / (x * x + y * y);
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(a.x + x * t - centre.x, a.y + y * t - centre.y);
}

it.each([6.4, 7, 8.35, 9.5])("the pub arrow leads round other tables at floor size %s", (r) => {
  const s = new PartyState();
  s.r = r;
  const { hx, hy } = yard(r), floor = layout(r);
  const tables = floor.tables.map((row) => Object.assign(new Thing(), row, { kind: "table" }));
  for (const t of tables) s.things.set(String(t.n), t);

  for (const tap of floor.taps) for (const table of tables) {
    const start = { x: tap.x, y: tap.y + 1 };
    const x = start.x - table.x, y = start.y - table.y, k = (table.r + 1) / Math.hypot(x, y);
    const served = { x: table.x + x * k, y: table.y + y * k };
    for (const [a, b] of [[start, table], [served, start]]) for (const radius of [0.27, 0.45, 0.675]) {
      const via = detour(a, b, s, radius);
      if (via) {
        expect(Math.abs(via.x) + radius).toBeLessThanOrEqual(hx);
        expect(Math.abs(via.y) + radius).toBeLessThanOrEqual(hy);
      }
      for (const other of tables) if (other !== table) {
        const d = via ? Math.min(clearance(a, via, other), clearance(via, b, other)) : clearance(a, b, other);
        expect(d).toBeGreaterThanOrEqual(other.r);
      }
    }
  }
});
