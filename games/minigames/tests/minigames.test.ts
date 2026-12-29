import { describe, expect, it } from "vitest";
import { LIVE } from "../../../core/shared/lawbook.ts";
import type { Law } from "../../../core/shared/laws.ts";
import { playMatch } from "../arena.ts";
import game from "../game.ts";
import info from "../game.json" with { type: "json" };
import { defaultContent } from "../library.ts";
import { Input, mirrored } from "../schema.ts";

const content = defaultContent(), modes = Object.keys(content.modes);
for (const m of Object.values(content.modes)) m.countdown = 0;
const clever = (n: number) => Array.from({ length: n }, () => ({ plays: "clever", skill: "normal" }));

it("mirrors a command from the network without losing the rest", () => {
  const cmd = Object.assign(new Input(), { mx: 0.5, my: 0.25, a: true, b: false });
  expect(mirrored(cmd as never)).toEqual({ mx: -0.5, my: 0.25, a: true, b: false });
});

it("every minigame can be a round of the war", () => { expect(Object.keys(info.rounds).sort()).toEqual([...modes].sort()); });

it("the best with just as many lives play on with one life each, and the others keep their order", () => {
  const c = defaultContent(), said: string[] = [];
  Object.assign(c.modes.midnight, { countdown: 0, timeLimit: 5 });
  const sim = game.create({ content: c, rng: () => 0.5, emit: (f: { k: string; what?: string }) => { if (f.k === "do") said.push(f.what!); }, tell: () => {} } as never) as unknown as import("../sim.ts").PartySim;
  sim.setBots(0); sim.setMode("midnight"); sim.toLobby();
  for (const id of ["a", "b", "c", "d"]) sim.addPlayer(id, id);
  sim.startMatch(); sim.tick(1 / 60);
  const p = (id: string) => sim.state.players.get(id)!;
  p("a").lives = p("b").lives = 3; p("c").lives = 2; p("d").lives = 1;
  sim.state.things.clear(); sim.state.timer = 5;
  sim.tick(1 / 60);
  expect([sim.state.phase, p("a").lives, p("b").lives, p("c").lives, p("d").lives]).toEqual(["playing", 1, 1, 0, 0]);
  expect(said).toContain("sudden");
  sim.out("b");
  // First the fireworks, and only then the result.
  for (let i = 0; i < 60 * (c.midnight.main.show + 0.2); i++) sim.tick(1 / 60);
  expect(["a", "b", "c", "d"].map((id) => p(id).place)).toEqual([1, 2, 3, 4]);
}, 20_000);

/** One winner, and behind somebody who shares a place comes the place that is left: 1 2 2 4. */
const inOrder = (places: number[]) => { const all = [...places].sort((a, b) => a - b); return all[0] === 1 && all.every((p, i) => p === i + 1 || (p === all[i - 1] && i > 0)); };

describe.each(modes)("%s", (mode) => {
  it("ends in time with a complete order under all of its laws", () => {
    // Every law alone, and two at a time, is in tests/laws.test.ts.
    const all = info.rounds[mode as keyof typeof info.rounds].laws, laws = all.filter((l) => game.laws![l]), live = all.filter((l) => LIVE.includes(l as Law));
    for (const set of [laws, live, [...laws, ...live]]) {
      const c = defaultContent();
      c.modes[mode].countdown = 0;
      for (const l of set) game.laws![l]?.(c);
      const r = playMatch(c, mode, "normal", 9, clever(6), set as Law[]);
      expect(inOrder(r.places), set.join()).toBe(true);
      expect(r.seconds, set.join()).toBeLessThan(95);
      for (const p of r.sim.state.players.values()) expect(Number.isFinite(p.x + p.y + p.z + p.vx + p.vy), set.join()).toBe(true);
    }
  });

  it.each([1, 2, 3, 7, 12])("with %i players ends in time, with a complete order", (n) => {
    for (const level of Object.keys(content.levels)) {
      const r = playMatch(content, mode, level, 40 + n, clever(n));
      expect(r.result, `${mode} on ${level} never ends`).toBeDefined();
      expect(inOrder(r.places), level).toBe(true);
      expect(r.seconds).toBeLessThan(95);
      for (const p of r.sim.state.players.values()) expect(Number.isFinite(p.x + p.y + p.z + p.vx + p.vy + p.score), `${p.name} got lost`).toBe(true);
    }
  });

  it("gives a complete order when nobody does anything", () => {
    const r = playMatch(content, mode, "normal", 3, Array.from({ length: 5 }, () => ({ plays: "still", skill: "normal" })));
    expect(inOrder(r.places)).toBe(true);
    expect(r.seconds).toBeLessThan(95);
  });

  it("ends at the time limit of the mode too, with a complete order", () => {
    const short = defaultContent();
    Object.assign(short.modes[mode], { countdown: 0, timeLimit: 8 });
    const r = playMatch(short, mode, "normal", 3, clever(4));
    expect(inOrder(r.places)).toBe(true);
    // When the best have just as many lives, they play on for a moment.
    expect(r.seconds).toBeLessThan(8 + short.world.main.sudden + 1);
  });

  it("somebody can leave in the middle", () => {
    const { sim } = playMatch(content, mode, "normal", 8, clever(4));
    sim.toLobby(); sim.startMatch();
    let done = false;
    sim.onResult = () => { done = true; };
    for (let i = 0; i < 60 * 120 && !done; i++) { sim.tick(1 / 60); if (i === 300) sim.removePlayer("f1"); if (i === 900) sim.removePlayer("f2"); }
    expect(done).toBe(true);
  });
});
