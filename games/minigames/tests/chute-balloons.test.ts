import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { FALLING, openingHeight } from "../rules/chute.ts";
import { PartySim } from "../sim.ts";

it("bounces each jumper once on each balloon and still finishes all five jumps", () => {
  const content = defaultContent(), C = content.chute.main, dt = 1 / 60;
  content.modes.chute.countdown = 0;
  const jumps: string[][] = [];
  const sim = new PartySim({ content, rng: rngFrom(9530), emit(e) {
    if (e.k !== "do") return;
    if (e.what === "jump") jumps.push([]);
    if (e.what === "boing") jumps.at(-1)!.push(e.id);
  } });
  sim.toLobby(); sim.setMode("chute"); sim.setBots(0);
  const ids = ["a", "b", "c"];
  for (const id of ids) sim.addPlayer(id, id);
  sim.startMatch();

  // Keep steering straight back to the balloon, even after it pushes us away.
  const s = sim.state;
  let elapsed = 0;
  for (; elapsed < sim.mini.limit && s.phase !== "results"; elapsed += dt) {
    const balloon = [...s.things.values()].find((thing) => thing.kind === "balloon");
    for (const id of ids) {
      const p = s.players.get(id)!;
      const dx = balloon ? balloon.x - p.x : 0, dy = balloon ? balloon.y - p.y : 0;
      const d = Math.max(1, Math.hypot(dx, dy));
      const open = p.tag === FALLING && p.z <= openingHeight(C, s.beat) + p.vz * C.openWarn;
      sim.apply(id, { mx: dx / d, my: dy / d, a: open, b: false }, dt);
    }
    sim.tick(dt);
  }
  expect(s.phase).toBe("results");
  expect(elapsed).toBeLessThan(sim.mini.limit);
  expect(jumps).toHaveLength(C.jumps);
  expect(jumps.map((jump) => jump.sort())).toEqual([[], ids, [], ids, []]);
});
