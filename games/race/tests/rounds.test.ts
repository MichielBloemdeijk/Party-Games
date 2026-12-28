import { describe, expect, test } from "vitest";
import { setUpRound } from "../../../core/server/rounds.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { RoundOrder } from "../../../core/shared/round.ts";
import def from "../game.ts";
import type { RaceSim } from "../sim.ts";
import { ahead } from "../track.ts";

const DT = 1 / 60;
/** A round that Party or War asks for, with computer players only. */
function round(o: Partial<RoundOrder> = {}) {
  const sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(4), emit: () => {}, tell: () => {} }) as RaceSim, bot = (n: number) => ({ id: `b${n}`, name: `B${n}`, color: n, skin: "viking" });
  let result: { id: string; place: number }[] | null = null;
  setUpRound("race", def as never, sim as never, { id: "r", game: "race", mode: "quick", seconds: 140, people: [], bots: [1, 2, 3, 4, 5].map(bot), laws: [], ...o } as RoundOrder);
  sim.onResult = (r) => { result = r.players as never; };
  let t = 0, most = 0; const run = (until: () => boolean, long = 400) => { for (; t < long && !until(); t += DT) { sim.tick(DT); most = Math.max(most, ...[...sim.state.players.values()].map((p) => Math.hypot(p.vx, p.vy))); } return t; };
  return { sim, run, get result() { return result; }, get most() { return most; } };
}

describe("a round of Whoosh in another game", () => {
  test.each([[140, "harbour", 3], [140, "canyon", 3], [60, "funfair", 1]])("%i seconds on %s is %i laps, one race, and everybody gets a place", (seconds, level, laps) => {
    const r = round({ seconds, level }); expect(r.sim.state.laps).toBe(laps); expect(r.sim.state.races).toBe(1);
    const t = r.run(() => !!r.result);
    expect(t).toBeLessThan(seconds + 45); expect(r.result!.map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5]);
  });
  test.each(["rink", "coffee", "rubber", "cold", "swap", "loud"])("can be finished with the law %s", (law) => {
    const r = round({ laws: [law] as never, level: "canyon" }); r.run(() => !!r.result);
    expect(r.result).toHaveLength(5); expect(r.most).toBeLessThan(110);
  });
  test("trading places gives you the road, the speed and the laps of somebody else", () => {
    const r = round({ laws: ["swap"] as never }), { sim } = r, far = () => [...sim.state.players.values()].map((p) => p.far).sort((a, b) => a - b), who = () => sim.ranks.list.join();
    r.run(() => sim.racing && sim.ranks.time > 5); let before: number[] = [], was = "", swapped = 0;
    for (let i = 0; i < 60 * 40 && !swapped; i++) { before = far(); was = who(); sim.tick(DT); if ([...sim.state.players.values()].some((p) => p.ghost > 1.4)) swapped = i; }
    expect(swapped).toBeGreaterThan(0); far().forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(3)); sim.tick(DT); expect(who()).not.toBe(was);
    for (const p of sim.state.players.values()) expect(Math.abs(ahead(sim.track, ((p.far % sim.track.length) + sim.track.length) % sim.track.length, p.path ? p.far : p.s))).toBeLessThan(2);
  });
});
