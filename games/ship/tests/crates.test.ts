import { describe, expect, it } from "vitest";
import { rngFrom as seeded } from "../../../core/shared/random.ts";
import { BAGS, CRATES, SHOW, groupOf } from "../crates.ts";
import { defaultContent } from "../library.ts";
import { PART_IDS, partOf } from "../parts.ts";
import { ShipSim } from "../sim.ts";

function crew(n: number, seed: number, start: "common" | "first" = "first") {
  const content = defaultContent();
  content.world.main.start = start;
  const sim = new ShipSim({ rng: seeded(seed), content });
  for (let i = 0; i < n; i++) { sim.addPlayer(`p${i}`, `P${i}`); sim.enter(`p${i}`); }
  /** One whole session, with the show. Returns who opened a crate. */
  const session = (ranking: string[], choose = true) => {
    const opened: string[] = [], show = sim.state.show;
    let last = -1;
    expect(sim.award(ranking)).toBe(true);
    for (let t = 0; show.step && t < 120; t += 0.1) {
      if (show.step === "crate" && show.n !== last) { last = show.n; opened.push(show.who); if (choose && show.options.length > 1) sim.order(show.who, { k: "pick", n: 1 }); }
      sim.meta.get("p0")!.orders = 12;
      sim.loot.tick(0.1);
    }
    expect(show.step).toBe("");
    return opened;
  };
  return { sim, session };
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe("bags", () => {
  it("give half stickers, a quarter things and a quarter gold, and nothing twice", () => {
    const count = { stickers: 0, thing: 0, gold: 0, none: 0 };
    for (let seed = 0; seed < 100; seed++) {
      const { sim } = crew(1, seed, "common");
      for (let i = 0; i < 8; i++) count[sim.loot.bag("p0").kind as keyof typeof count]++;
      const p = sim.person("p0");
      for (const list of [p.album, p.small, p.gold]) expect(new Set<unknown>(list).size).toBe(list.length);
    }
    expect(count).toEqual({ stickers: 400, thing: 200, gold: 200, none: 0 });
  });
  it("wait for whoever is not there", () => {
    const { sim, session } = crew(3, 1);
    session(ids(3));
    sim.removePlayer("p2");
    session(ids(2)); session(ids(2));
    const told: unknown[] = [];
    (sim as unknown as { tell: (id: string, type: string, d: unknown) => void }).tell = (id, type, d) => { if (type === "prizes" && id === "p2") told.push(...(d as unknown[])); };
    sim.addPlayer("p2", "P2");
    sim.order("p2", { k: "mine" });
    expect(told).toHaveLength(BAGS * 2);
  });
  it("don't stop when somebody has everything", () => {
    const { sim } = crew(1, 4);
    for (let i = 0; i < 80; i++) sim.loot.bag("p0");
    expect(sim.loot.bag("p0").kind).toBe("none");
  });
});

describe("crates", () => {
  it.each([3, 5, 8, 12])("are fair with %i people: everybody opens one within four sessions, and nobody more than two while others have fewer", (n) => {
    for (let seed = 0; seed < 12; seed++) {
      const { sim, session } = crew(n, seed);
      for (let s = 1; s <= 4; s++) {
        // The same person wins every time, and the same person is always last.
        const opened = session(ids(n));
        expect(opened).toHaveLength(CRATES);
        const all = ids(n).map((id) => sim.loot.cratesOf(id)), most = Math.max(...all);
        if (most > 2) expect(most - Math.min(...all)).toBeLessThanOrEqual(1);
      }
      expect(Math.min(...ids(n).map((id) => sim.loot.cratesOf(id)))).toBeGreaterThanOrEqual(1);
    }
  });
  it("let the winner pick one of three, and only the winner", () => {
    const { sim } = crew(4, 2), show = sim.state.show;
    sim.award(["p2", "p0"]);
    for (let t = 0; t < SHOW + 0.2; t += 0.1) sim.tick(0.1);
    expect([show.step, show.who, show.options.length, show.prizes.length]).toEqual(["crate", "p2", 3, 0]);
    const part = show.options[2];
    expect(sim.order("p0", { k: "pick", n: 2 })).toBe(false);
    expect(sim.order("p2", { k: "pick", n: 2 })).toBe(true);
    expect(sim.state.found.get(part)).toBe("p2");
    expect([...sim.state.ships.get("p2")!.gold]).toContain(part);
    expect(sim.award([])).toBe(false);
  });
  it("find every part once, share it after the next session, and then hold paint", () => {
    const { sim, session } = crew(6, 9);
    session(ids(6));
    const [part, by] = [...sim.state.found][0], other = ids(6).find((id) => id !== by)!;
    expect([sim.loot.mayUse(by, part as never), sim.loot.mayUse(other, part as never)]).toEqual([true, false]);
    session(ids(6));
    expect(sim.loot.mayUse(other, part as never)).toBe(true);
    for (let i = 0; i < 6; i++) session(ids(6), false);
    const crates = PART_IDS.filter((p) => groupOf(p, sim.rules));
    expect([...sim.state.found.keys()].sort()).toEqual([...crates].sort());
    expect(crates.length).toBeGreaterThan(PART_IDS.filter((p) => partOf(p).rare).length);
  });
  it("never go to bots", () => {
    const { sim, session } = crew(1, 5);
    sim.setBots(4);
    expect(new Set(session([]))).toEqual(new Set(["p0"]));
  });
});
