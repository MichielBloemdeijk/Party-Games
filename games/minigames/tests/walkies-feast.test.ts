import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { EAT, SEATS, SHAPES } from "../rules/walkies.ts";
import { IDLE } from "../schema.ts";
import { PartySim } from "../sim.ts";

const dt = 1 / 60;

/** Identical dogs. One at the right end of the sausage, optionally one at the left, the rest in a distant circle. */
function picnic(order: string[], seed = 41) {
  const content = defaultContent(), W = content.walkies.main;
  content.modes.walkies.countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(seed) });
  sim.toLobby(); sim.setMode("walkies"); sim.setBots(0);
  for (const id of order) sim.addPlayer(id, id);
  sim.startMatch(); sim.tick(dt);
  sim.state.timer = W.feastFirst + dt; sim.tick(dt);
  const things = [...sim.state.things.values()];
  for (const h of things.filter((t) => t.kind === "hole")) Object.assign(h, { x: 60, y: 60 });
  Object.assign(things.find((t) => t.kind === "feast")!, { x: 0, y: 0, z: 0.1, a: 0 });
  const dog = (id: string) => things.find((t) => t.kind === "dog" && t.owner === id)!;
  const player = (id: string) => sim.state.players.get(id)!;
  const far = order.filter((id) => id !== "right" && id !== "left");
  for (const id of order) {
    const a = id === "right" ? 0 : id === "left" ? Math.PI : 2 * Math.PI * (far.indexOf(id) + 0.5) / far.length;
    const r = far.includes(id) ? 6.5 : SEATS[4][0] + SHAPES[0].mouth;
    Object.assign(dog(id), { x: Math.cos(a) * r, y: Math.sin(a) * r, a: a + Math.PI, v: 0 });
    Object.assign(player(id), { x: Math.cos(a) * (r + 1.5), y: Math.sin(a) * (r + 1.5), shield: 0 });
  }
  function run(seconds: number) {
    for (let t = 0; t < seconds; t += dt) {
      for (const id of order) sim.apply(id, IDLE, dt);
      sim.tick(dt);
    }
  }
  return { dog, player, run, W };
}

describe("Walkies, giant sausage", () => {
  const crowd = Array.from({ length: SEATS.length }, (_, i) => String(i));

  it("lets a dog already at the sausage eat even when six distant dogs joined first", () => {
    for (const order of [["right", ...crowd], [...crowd, "right"]]) {
      const { dog, player, run, W } = picnic(order);
      run(0.1);
      expect(dog("right").n).toBe(EAT);
      run(W.feastEat);
      expect(player("right").score).toBe(W.feastWorth);
    }
  });

  it("keeps claimed places until a dog leaves, then lets a waiting dog in", () => {
    const { dog, player, run } = picnic(["right", ...crowd]);
    player("right").shield = 1;
    run(2 * dt);
    player("right").shield = 0;
    run(2 * dt);
    expect(dog("right").n).not.toBe(EAT);
    for (const id of crowd) player(id).shield = 1;
    run(dt);
    expect(dog("right").n).toBe(EAT);
  });

  it("gives both dogs a chance when they finish on the same tick", () => {
    const winners = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) {
      const { player, run, W } = picnic(["right", "left"], seed);
      run(W.feastEat + 0.1);
      expect(player("right").score + player("left").score).toBe(W.feastWorth);
      winners.add(player("right").score ? "right" : "left");
    }
    expect(winners.size).toBe(2);
  });
});
