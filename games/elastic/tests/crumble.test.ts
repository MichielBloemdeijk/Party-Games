import { describe, expect, test } from "vitest";
import { HEX_FLOOR, TILE, buildFloor } from "../../../core/shared/floor.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { Crumble } from "../crumble.ts";
import { defaultContent } from "../library.ts";
import type { LevelDef } from "../spec.ts";
import { ElasticSim } from "../sim.ts";

const DT = 1 / 60, { modes, levels } = defaultContent(), mode = modes.pairs, { tiles } = HEX_FLOOR;
/** Shapes that somebody could make in the console. */
const ODD: Record<string, Partial<LevelDef>> = {
  "a thin ring": { rings: 8, centerHole: 7 }, "a star": { shape: "star", rings: 9 }, "a star with a hole": { shape: "star", rings: 12, centerHole: 4 }, "loose petals": { shape: "petals", rings: 10, centerHole: 4 },
  "half of it missing": { rings: 10, randomHoles: 0.45, seed: 3 }, "the largest": { rings: 12 }, "the smallest": { rings: 2 },
};
const all = Object.entries({ ...levels, ...Object.fromEntries(Object.entries(ODD).map(([id, o]) => [id, { ...levels.disc, ...o }])) });
/** The tiles that you can walk to from this one. */
function reach(from: number, there: Set<number>): Set<number> {
  const seen = new Set([from]);
  for (const i of seen) for (const n of tiles[i].neighbors) if (there.has(n)) seen.add(n);
  return seen;
}

describe("the breaking floor", () => {
  test.each(all)("leaves enough in one piece until the end: %s", (_, level) => {
    for (const players of [8, 12]) for (let seed = 1; seed <= 6; seed++) {
      const floor = buildFloor(level), start = floor.filter((s) => s !== TILE.GONE).length, crumble = new Crumble(floor, rngFrom(seed)), piece = reach(crumble.order[0], new Set(crumble.order)).size;
      let before = start;
      for (let time = 0; time <= 300; time += 0.5) {
        const left = crumble.left(time, mode, players), kept = new Set(crumble.order.slice(0, left));
        expect(left).toBeLessThanOrEqual(before); before = left;
        expect(left).toBeGreaterThanOrEqual(Math.min(start, players > 8 ? 28 : 19));
        expect(reach(crumble.order[0], kept).size).toBe(Math.min(left, piece));
      }
    }
  });
  test("goes ring by ring on a disc", () => {
    const crumble = new Crumble(buildFloor(levels.disc), rngFrom(1));
    expect([0, 6, 17, 28, 39, 50, 61, 72].map((time) => crumble.left(time, mode, 8))).toEqual([217, 169, 127, 91, 61, 37, 19, 19]);
    expect(crumble.order.slice(0, 37).every((i) => tiles[i].ring <= 3)).toBe(true);
  });
  test("a ring shrinks to another place every round", () => {
    const hearts = new Set(Array.from({ length: 30 }, (_, seed) => new Crumble(buildFloor(levels.donut), rngFrom(seed + 1)).order[0]));
    expect(hearts.size).toBeGreaterThan(5);
  });
});

test.each(Object.keys(levels).flatMap((id) => [[id, "pairs"], [id, "trios"]]))("nobody comes back over a hole, or on a tile that is about to go, with twelve players: %s %s", (id, name) => {
  for (let seed = 1; seed <= 2; seed++) {
    const sim = new ElasticSim({ rng: rngFrom(seed) }), was = new Map<string, boolean>(), fresh = new Map<number, number>(), over = new Set<string>(); let wrong = 0, back = 0, late = 0;
    sim.content.modes[name].botGroups = 6; sim.setMode(name); sim.setBots(12); sim.toLobby(); sim.setLevel(id); expect(sim.state.players.size).toBe(12); sim.startMatch();
    while (sim.state.phase !== "results") {
      sim.tick(DT);
      const { timer } = sim.state;
      if (sim.state.phase !== "playing") continue;
      for (const [pid, p] of sim.state.players) {
        if (p.alive && was.get(pid) === false) { back++; if (sim.safeAt(p.x, p.y)) fresh.set(HEX_FLOOR.at(p.x, p.y), timer); else wrong++; }
        if (p.fall > 0 && !over.has(pid) && timer > 65) late++;
        if (p.fall > 0) over.add(pid); else over.delete(pid);
        was.set(pid, p.alive);
      }
      for (const [i, since] of fresh) if (timer - since > 2) fresh.delete(i); else if (sim.state.tiles[i] >= TILE.FALLING) wrong++;
    }
    expect(back).toBeGreaterThan(0); expect(wrong).toBe(0);
    // Without enough floor, everybody would fall again and again.
    expect(late).toBeLessThanOrEqual(16);
  }
});
