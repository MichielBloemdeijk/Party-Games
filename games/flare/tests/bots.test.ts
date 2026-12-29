import { expect, test } from "vitest";
import { play, type Fighter } from "../training/match.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { copyDraft, type Draft } from "../drafts.ts";
import { planAhead } from "../foresight.ts";
import { defaultContent } from "../library.ts";
import { SIZE } from "../map.ts";
import { MINDS } from "../minds.ts";
import { FlareSim } from "../sim.ts";

const bots = defaultContent().bots, fighter = (id: string): Fighter => ({ name: id, mind: MINDS[bots[id].mind], plans: bots[id].plans, blunder: bots[id].blunder, laziness: bots[id].laziness });

test("every difficulty is stronger than the one before", () => {
  const ids = Object.keys(bots);
  for (let n = 1; n < ids.length; n++) {
    const wins = [0, 0];
    for (let seed = 1; seed <= 8; seed++) {
      // Both sit in every other seat, and swap places.
      const order = seed % 2 ? [ids[n - 1], ids[n]] : [ids[n], ids[n - 1]], r = play({ fighters: order.map(fighter), level: "ember", seed });
      if (r.winner >= 0) wins[order[r.winner] === ids[n] ? 1 : 0]++;
    }
    expect(wins[1], `${ids[n]} against ${ids[n - 1]}: ${wins}`).toBeGreaterThan(wins[0]);
  }
}, 240_000);

test("a plan made ahead only has orders that are allowed, and leaves the galaxy alone", () => {
  const sim = new FlareSim({ rng: rngFrom(3) }), s = sim.state;
  sim.setBots(0);
  for (const id of ["ann", "bob", "cat"]) sim.addPlayer(id, id);
  sim.setMode("conquest"); sim.content.modes.conquest.countdown = 0; sim.startMatch(); sim.tick(0.01);
  for (let round = 0; round < 6; round++) {
    const start: Draft = copyDraft(sim.draftOf(s.seats[0])!), before = JSON.stringify(start.owners) + JSON.stringify([...s.ships]);
    [...s.seats].forEach((id, n) => {
      const orders = planAhead({ world: (d) => sim.worldOf(d), start, energyOf: (o) => sim.empire(o)!.energy, danger: -1, rng: rngFrom(round * 9 + n) }, sim.draftOf(id)!, n + 1, MINDS[bots.hard.mind], 6);
      expect(JSON.stringify(start.owners) + JSON.stringify([...s.ships])).toBe(before);
      expect(orders.every((o) => sim.order(id, o))).toBe(true);
    });
    sim.finish();
  }
  expect([...s.owners].filter(Boolean).length).toBeGreaterThan(30);
  expect(s.owners.length).toBe(SIZE);
});

test("bots that plan ahead do so one at a time, and still finish their round", () => {
  const sim = new FlareSim({ rng: rngFrom(8) });
  sim.setBots(8); sim.setBotLevel(Object.keys(bots).at(-1)!); sim.setMode("conquest"); sim.content.modes.conquest.countdown = 0; sim.startMatch();
  let slowest = 0;
  for (let n = 0; n < 400 && sim.state.round < 4; n++) { const t = performance.now(); sim.tick(1 / 60); if (n > 60) slowest = Math.max(slowest, performance.now() - t); }
  expect(sim.state.round).toBe(4);
  expect(slowest).toBeLessThan(1000);
});
