import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { CLOSED, DEEP, OPEN, WARNING } from "../rules/airlock.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;

it("brings both finalists back inside before the last door opens", () => {
  const content = defaultContent();
  content.modes.airlock.countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(8481) }), s = sim.state;
  sim.toLobby(); sim.setMode("airlock"); sim.setBots(0);
  sim.addPlayer("a", "A"); sim.addPlayer("b", "B");
  sim.startMatch(); sim.tick(DT);

  // One is still waiting to respawn. The other crosses the exit as the door shuts.
  const a = s.players.get("a")!, b = s.players.get("b")!, door = -s.r * DEEP;
  a.lives = 2; sim.out("a");
  s.timer = content.airlock.main.finaleAt + 1;
  s.beat = OPEN; s.clock = DT / 2;
  b.y = door - 0.6;
  sim.tick(DT);
  expect(s.beat).toBe(CLOSED);
  expect(b.y).toBeGreaterThan(door);
  expect(sim.left()).toHaveLength(2);

  // A later shove cannot put a finalist through a shut door either.
  for (const beat of [CLOSED, WARNING]) {
    expect(s.beat).toBe(beat);
    b.y = door - 0.6;
    sim.tick(DT);
    expect(b.y).toBeGreaterThan(door);
    for (let t = 0; t < 10 && s.beat === beat; t += DT) sim.tick(DT);
  }
  expect(s.beat).toBe(OPEN);
  expect(sim.up()).toHaveLength(2);
  expect([a.lives, b.lives]).toEqual([1, 1]);

  b.y = door - 0.6;
  sim.tick(DT);
  expect(b.lives).toBe(0);
});
