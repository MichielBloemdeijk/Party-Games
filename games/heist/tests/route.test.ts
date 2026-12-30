import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { destination, pathTo } from "../client/route.ts";
import { nodeOf } from "../place.ts";
import { HeistSim } from "../sim.ts";

function bank() {
  const sim = new HeistSim({ rng: rngFrom(23) });
  sim.toLobby();
  sim.setLevel("bank"); sim.setBots(0);
  sim.addPlayer("a", "Ada"); sim.addPlayer("b", "Ben"); sim.startMatch();
  const state = sim.state, ground = sim.ground, p = state.players.get("a")!, car = state.cars[p.team - 1];
  return { state, p, car, ground, target: () => destination(state, ground, p) };
}

test("the plan points to the shared key, then the prize, then remaining loot when the prize is gone", () => {
  const { state, p, car, ground, target } = bank();
  expect(target()).toEqual({ kind: "key", at: { x: car.keyX, y: car.keyY } });
  car.hasKey = true;
  expect(target().kind).toBe("prize");
  const prize = [...state.loot].find(([, l]) => l.prize)![0];
  p.hold = prize;
  expect(target()).toEqual({ kind: "car", at: ground.dock(p.team - 1) });
  p.hold = ""; state.loot.delete(prize);
  expect(target().kind).toBe("vault");
  state.stage = "alarm";
  expect(target().kind).toBe("car");
});

test("the plan skips a missing or unnecessary key and leaves no dead end after the vault empties", () => {
  const { state, car, target } = bank();
  const x = car.keyX;
  car.keyX = -1;
  expect(target().kind).toBe("prize");
  car.keyX = x;
  state.locks.fill(0);
  expect(target().kind).toBe("prize");
  const spare = [...state.loot.values()].find((l) => !l.prize)!;
  state.loot.clear();
  spare.x = spare.y = 3;
  state.loot.set("outside", spare);
  expect(target()).toEqual({ kind: "loot", at: spare });
  state.loot.clear();
  expect(target().kind).toBe("car");
});

test("every leg of the floor plan follows a walkable path even around locked shortcuts", () => {
  const { p, car, ground, target } = bank(), { place } = ground;
  const key = target().at;
  car.hasKey = true;
  const prize = target().at, dock = ground.dock(p.team - 1);
  for (const [from, to, keys] of [[p, key, false], [key, prize, true], [prize, dock, true]] as const) {
    const flow = ground.way(to, keys), path = pathTo(ground, from, to, keys);
    let i = nodeOf(place, from);
    expect(path.startsWith(`M${i % place.w} ${Math.floor(i / place.w)}`)).toBe(true);
    for (const [, axis, end] of path.matchAll(/([HV])(\d+)/g)) {
      const start = axis === "H" ? i % place.w : Math.floor(i / place.w);
      const step = Math.sign(+end - start) * (axis === "H" ? 1 : place.w);
      for (let n = 0; n < Math.abs(+end - start); n++) {
        expect(flow[i + step]).toBe(flow[i] - 1);
        i += step;
      }
    }
    expect(i).toBe(nodeOf(place, to));
  }
});
