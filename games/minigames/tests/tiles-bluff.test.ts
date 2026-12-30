import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { ACROSS, fakes, middle, sizeOf } from "../rules/tiles.ts";
import { IDLE, type Player } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60, ROW = 10;

/** Start on the steel plate just before Remember, with one trap per tile. */
function bridge() {
  const content = defaultContent();
  content.modes.tiles.countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(5) });
  sim.toLobby(); sim.setMode("tiles"); sim.setBots(0);
  for (const id of ["caller", "runner", "friend"]) sim.addPlayer(id, id);
  sim.startMatch(); sim.tick(DT);
  const s = sim.state, size = sizeOf(s)!, caller = s.players.get("caller")!, runner = s.players.get("runner")!, friend = s.players.get("friend")!;
  for (const t of s.things.values()) if (t.kind === "gate" && t.n <= ROW) t.a = 1;
  const bad = Array.from({ length: ACROSS }, (_, c) => c).find((c) => fakes(s.beat, ROW, c, size.a, size.v).includes(runner.tag))!;
  const good = bad ? bad - 1 : bad + 1;
  const stand = (p: Player, col: number, back = 0) => {
    const m = middle(ROW - 1, col);
    Object.assign(p, { x: m.x, y: m.y + back, aim: -Math.PI / 2, meter: ROW - 1 });
  };
  const shout = (col: number, target = runner, offset = 0) => {
    stand(caller, col, 0.6); stand(target, col, -0.5);
    target.x += offset;
    sim.apply("caller", { ...IDLE, b: true }, DT); sim.tick(DT);
    const sign = [...s.things.values()].find((t) => t.kind === "no");
    expect(sign?.target).toBe(target === runner ? "runner" : "friend");
  };
  const walk = (mx: number, my: number, frames: number) => {
    for (let i = 0; i < frames; i++) { sim.apply("runner", { ...IDLE, mx, my }, DT); sim.tick(DT); }
  };
  const turn = (direction: number) => { walk(direction, 0, 23); walk(0, -1, 21); };
  return { sim, caller, runner, friend, bad, good, stand, shout, turn, walk, T: content.tiles.main };
}

describe("Your Floor, My Screen warnings", () => {
  it("rewards the caller for both a real save and a bluff that sends the runner onto fresh glass", () => {
    const honest = bridge();
    honest.shout(honest.bad); honest.turn(honest.good - honest.bad);
    expect(honest.runner.z).toBe(0);
    expect(honest.caller.score).toBe(honest.T.saved);
    const lie = bridge();
    lie.shout(lie.good); lie.turn(lie.bad - lie.good);
    expect(lie.runner.z).toBeLessThan(0);
    expect(lie.caller.score).toBe(lie.T.lied);
  });

  it("does not pay when a different runner continues straight into their own trap", () => {
    const { shout, good, bad, friend, runner, caller, stand, walk } = bridge();
    stand(runner, bad, -0.5); shout(good, friend); walk(0, -1, 21);
    expect(runner.z).toBeLessThan(0);
    expect(caller.score).toBe(0);
  });

  it("allows a public warning to save a later runner without awarding a bluff", () => {
    for (const honest of [true, false]) {
      const { sim, good, bad, runner, caller, stand, walk, turn, T } = bridge(), col = honest ? bad : good;
      stand(caller, col);
      sim.apply("caller", { ...IDLE, b: true }, DT); sim.tick(DT);
      expect([...sim.state.things.values()].find((t) => t.kind === "no")?.target).toBe("");
      stand(caller, col, 0.6); stand(runner, col, -0.5); walk(0, 0, 1);
      turn(honest ? good - bad : bad - good);
      expect(runner.z < 0).toBe(!honest);
      expect(caller.score).toBe(honest ? T.saved : 0);
    }
  });

  it("credits only the current caller when two warnings cover the same tile", () => {
    const { sim, shout, good, bad, friend, caller, stand, turn, T } = bridge();
    shout(good); caller.y = 1; stand(friend, good, 0.6);
    sim.apply("friend", { ...IDLE, b: true }, DT); sim.tick(DT);
    turn(bad - good);
    expect([caller.score, friend.score]).toEqual([0, T.lied]);
  });

  it("does not pay for a runner on the seam getting nudged across it by the crowd", () => {
    const { shout, good, bad, friend, runner, caller, stand, walk } = bridge(), side = bad - good;
    stand(friend, good, -0.5); friend.x += side * 0.45;
    shout(good, runner, side * 0.9); walk(0, -1, 21);
    expect(runner.z).toBeLessThan(0);
    expect(caller.score).toBe(0);
  });

  it("does not pay for falling into a hole somebody already opened", () => {
    const { sim, shout, good, bad, runner, caller, turn, T } = bridge();
    shout(good);
    sim.add("hole", { ...middle(ROW, bad), v: T.open });
    turn(bad - good);
    expect(runner.z).toBeLessThan(0);
    expect(caller.score).toBe(0);
  });

  it("stops counting bluffs when the NO disappears", () => {
    const { shout, good, bad, runner, caller, turn, walk, T } = bridge();
    shout(good); walk(0, 0, Math.ceil(T.warn / DT)); turn(bad - good);
    expect(runner.z).toBeLessThan(0);
    expect(caller.score).toBe(0);
  });
});
