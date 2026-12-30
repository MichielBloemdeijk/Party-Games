import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { newBrain } from "../bots.ts";
import { LIT, TAPED } from "../rules/rocket.ts";
import { PartySim } from "../sim.ts";

const dt = 1 / 60;

function round(bots = 0) {
  const sim = new PartySim({ rng: rngFrom(8301) });
  sim.toLobby(); sim.setMode("rocket"); sim.setBots(bots);
  for (const id of ["a", "b", "c"]) sim.addPlayer(id, id);
  sim.content.modes.rocket.countdown = 0;
  sim.startMatch(); sim.tick(dt);
  return sim;
}

it("bots launch before the first fuse expires when everyone gets a rocket", () => {
  const sim = round(3), R = sim.content.rocket.main;
  sim.state.timer = R.time - R.finale;
  const bots = sim.up().map(([, p]) => p).filter((p) => p.bot);
  for (let i = 0; i < 180 && !bots[0].tag; i++) sim.tick(dt);
  expect(sim.up().every(([, p]) => p.tag === TAPED)).toBe(true);
  for (let i = 0; i < 240 && !bots.some((p) => p.tag === LIT); i++) sim.tick(dt);
  expect(bots.some((p) => p.tag === LIT)).toBe(true);
});

it("prefers a pass, then aims at a nearby carrier when no one can take it", () => {
  const sim = round(), [a, b, c] = sim.up().map(([, p]) => p);
  Object.assign(a, { x: 0, y: 0, tag: TAPED });
  Object.assign(b, { x: 1.2, y: 0, tag: TAPED });
  Object.assign(c, { x: -3, y: 0 });
  for (const owner of ["a", "b"]) sim.add("rocket", { owner, v: 3, a: 5 });
  const decide = () => {
    const brain = newBrain();
    sim.mini.bot("a", a, brain, 1);
    return brain;
  };
  expect(decide()).toMatchObject({ mx: -1, b: false });
  c.tag = TAPED;
  sim.add("rocket", { owner: "c", v: 3, a: 5 });
  // Try several decisions from the same tight spot. Launch timing varies.
  expect(Array.from({ length: 60 }, decide).some((cmd) => cmd.mx > 0 && cmd.b)).toBe(true);
  b.shield = 1;
  expect(decide().mx).toBeLessThan(0);
});
