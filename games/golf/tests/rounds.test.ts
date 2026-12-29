import { describe, expect, it } from "vitest";
import { setUpRound } from "../../../core/server/rounds.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { RoundOrder } from "../../../core/shared/round.ts";
import game from "../game.json" with { type: "json" };
import golf from "../game.ts";
import { defaultContent } from "../library.ts";
import type { Fx } from "../schema.ts";
import { OneBall } from "../oneball.ts";
import { GolfSim } from "../sim.ts";

const { laws, levels } = game.rounds.rush;
function round(law: string | null, seed: number, bots = 8, seconds = 150) {
  const seen: Fx[] = [], swaps: string[][] = [], sim = new GolfSim({ content: defaultContent(), rng: rngFrom(seed), emit: (f) => seen.push(f) });
  const order = { id: "x", game: "golf", mode: "rush", level: levels[seed % levels.length], laws: law ? [law] : [], seconds, people: [], bots: Array.from({ length: bots }, (_, i) => ({ id: `b${i}`, name: `B${i}`, color: i })) };
  const book = setUpRound("golf", golf, sim, order as unknown as RoundOrder); let time = 0;
  book.send = (m) => { if (m.event?.k === "swap") swaps.push(m.event.who); };
  for (; sim.state.phase !== "results" && time < 200; time += sim.state.phase === "playing" ? 1 / 60 : 0) sim.tick(1 / 60);
  return { sim, seen, swaps, time };
}
describe("a round for Party or War", () => {
  it("has places that exist", () => { for (const l of levels) expect(defaultContent().levels[l]).toBeDefined(); });
  it.each([null, ...laws])("ends in time and with one winner, with the law %s", (law) => {
    for (const seed of [1, 2]) {
      const { sim, seen, time } = round(law, seed), all = [...sim.state.players.values()];
      expect(time).toBeLessThan(140); expect(all.filter((p) => p.place === 1)).toHaveLength(1);
      expect(seen.filter((f) => f.k === "sunk").length).toBeGreaterThan(12);
      for (const p of all) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  }, 30_000);
  it("ends on the points so far when there is too little time", () => { const { sim, seen, time } = round(null, 4, 8, 40); expect(time).toBeLessThan(41); expect(sim.state.hole).toBeLessThan(2); expect(seen.some((f) => f.k === "sunk")).toBe(true); }, 30_000);
  it("lets people trade places", () => { expect(round("swap", 3).swaps.some((who) => who.length > 1)).toBe(true); }, 30_000);
});

describe("a mode that a host puts in a tournament", () => {
  const { modes } = game.rounds.rush.tournament, play = (mode: string, seconds: number, bots = 6) => {
    const sim = new OneBall({ content: defaultContent(), rng: rngFrom(3), emit: () => {} });
    setUpRound("golf", golf, sim, { id: "x", game: "golf", mode, variantOf: "rush", level: "garden", laws: [], seconds, people: [], bots: Array.from({ length: bots }, (_, i) => ({ id: `b${i}`, name: `B${i}`, color: i })) } as unknown as RoundOrder);
    let time = 0; for (; sim.state.phase !== "results" && time < seconds + 20; time += sim.state.phase === "playing" ? 1 / 60 : 0) sim.tick(1 / 60);
    return { sim, time };
  };
  it.each(Object.keys(modes).flatMap((mode) => [[mode, 90], [mode, 150], [mode, 300]] as [string, number][]))("%s ends well in %i seconds", (mode, seconds) => {
    const { sim, time } = play(mode, seconds), all = [...sim.state.players.values()];
    expect(time).toBeLessThan(seconds); expect(all.some((p) => p.place === 1)).toBe(true); expect(all.every((p) => p.place > 0)).toBe(true); expect(Math.max(...all.map((p) => p.kos))).toBeGreaterThan(0);
    // Nobody misses the hole that counts for more.
    expect(sim.state.hole).toBe(sim.holes - 1);
  }, 60_000);
  it("plays all nine holes of a Grand Tour when there is time", () => { expect(play("tour", 600).sim.holes).toBe(defaultContent().levels.garden.holes.split(",").length); }, 60_000);
});
