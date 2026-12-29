import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PartySim } from "../sim.ts";
import stats from "../stats.ts";

const dt = 1 / 60;
function roof() {
  const effects: Fx[] = [];
  const sim = new PartySim({ rng: rngFrom(7), emit: (f) => effects.push(f) });
  sim.toLobby(); sim.setMode("rocket"); sim.setBots(0);
  for (const id of ["ash", "pip", "kit", "max"]) sim.addPlayer(id, id);
  sim.content.modes.rocket.countdown = 0;
  sim.startMatch(); sim.tick(dt);
  const player = (id: string) => sim.state.players.get(id)!;
  const boos = () => effects.filter((f) => f.k === "boo");
  return { sim, player, boos, effects };
}

it("a knockout gives control of a ghost and a push within three seconds", () => {
  const { sim, player, boos } = roof(), ash = player("ash");
  sim.out("ash");
  expect(ash.ghost).toBe(false);
  for (let i = 0; i < 110; i++) sim.tick(dt);
  sim.out("ash");
  expect(ash.ghost).toBe(true);
  const x = ash.x;
  for (let i = 0; i < 80; i++) {
    sim.apply("ash", { ...IDLE, mx: x > 0 ? -1 : 1, a: true }, dt);
    sim.tick(dt);
  }
  expect(Math.abs(ash.x - x)).toBeGreaterThan(1);
  expect(boos()).toHaveLength(1);
  expect(ash.lives).toBe(0);
  expect(sim.left().map(([id]) => id)).not.toContain("ash");
});

it("a late ghost learns who actually got pushed, respecting shields, distance and cooldown", () => {
  const { sim, player, boos } = roof();
  sim.addPlayer("lee", "Lee"); sim.enter("lee");
  const pip = player("pip"), kit = player("kit"), max = player("max");
  Object.assign(pip, { x: 1, y: 0 });
  Object.assign(kit, { x: -1, y: 0, shield: 1 });
  Object.assign(max, { x: 0, y: sim.W.ghostRange });
  Object.assign(player("ash"), { x: 0, y: -1 });
  sim.apply("lee", { ...IDLE, a: true }, dt);
  sim.apply("lee", { ...IDLE, a: true }, dt);
  expect(boos()).toMatchObject([{ id: "lee", targets: ["ash", "pip"] }]);
  expect(pip.vx).toBeGreaterThan(0);
  expect(player("ash").vy).toBeLessThan(0);
  expect([kit.vx, max.vy]).toEqual([0, 0]);
  expect([pip.lives, player("lee").score]).toEqual([2, 0]);
  expect(player("lee").ghost).toBe(true);
});

it("a miss is distinct from a disabled ghost action", () => {
  const { sim, boos } = roof();
  sim.addPlayer("lee", "Lee"); sim.enter("lee");
  const power = sim.W.ghostPush;
  sim.W.ghostPush = 0;
  sim.apply("lee", { ...IDLE, a: true }, dt);
  expect(boos()).toHaveLength(0);
  sim.W.ghostPush = power;
  sim.apply("lee", { ...IDLE, a: true }, dt);
  expect(boos()).toMatchObject([{ id: "lee", targets: [] }]);
});

it("only losing the last heart counts as a knockout for rivals", () => {
  const { sim, effects } = roof();
  sim.out("ash", "pip");
  for (let i = 0; i < 110; i++) sim.tick(dt);
  sim.out("ash", "max");
  const credited = effects.flatMap((f) => f.k === "out" && stats.ko.on.out!(f, sim, new Map()) ? [f.by] : []);
  expect(credited).toEqual(["max"]);
});
