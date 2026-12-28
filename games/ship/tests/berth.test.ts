import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { PLACES } from "../places.ts";
import { ShipSim } from "../sim.ts";

describe("landing where others are already", () => {
  for (const [count, to, room] of [[3, 6, 14], [12, 6, 4], [12, 1, 4]] as const) it(`${count} ships go to ${PLACES[to - 1].name} together, and nobody waits forever`, () => {
    const sim = new ShipSim({ rng: rngFrom(3), content: defaultContent(), keep: { read: () => null, write: () => {} }, emit: () => {}, tell: () => {} }), ids = Array.from({ length: count }, (_, i) => `p${i}`);
    for (const id of ids) { sim.addPlayer(id, id); sim.enter(id); sim.order(id, { k: "home" }); }
    for (const id of ids) expect(sim.order(id, { k: "go", to })).toBe(true);
    const ships = ids.map((id) => sim.state.ships.get(id)!);
    let s = 0;
    for (; s < 90 && ships.some((q) => q.at !== to); s++) for (let i = 0; i < 30; i++) sim.tick(1 / 30);
    expect([ships.filter((q) => q.at !== to).length, s < 80]).toEqual([0, true]);
    for (const [i, a] of ships.entries()) for (const b of ships.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(room);
  });
});
