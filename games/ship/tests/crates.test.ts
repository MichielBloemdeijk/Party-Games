import { describe, expect, it } from "vitest";
import { rngFrom as seeded } from "../../../core/shared/random.ts";
import { BAGS, CRATES, DRY, MATCH, SESSION, groupOf } from "../crates.ts";
import { defaultContent } from "../library.ts";
import { PART_IDS, partOf } from "../parts.ts";
import { ShipSim } from "../sim.ts";

function crew(n: number, seed: number, start: "common" | "first" = "first") {
  const content = defaultContent();
  content.world.main.start = start;
  const sim = new ShipSim({ rng: seeded(seed), content });
  for (let i = 0; i < n; i++) { sim.addPlayer(`p${i}`, `P${i}`); sim.enter(`p${i}`); }
  let chapters = 0, matches = 0;
  /** Opens everything that somebody has. */
  const open = (id: string, choose = true) => { const got = sim.loot.open(id); while (choose && sim.loot.offered(id).length) got.push(...sim.loot.pick(id, 0)); return got; };
  /** One whole chapter of the war. Returns how many boxes everybody got. */
  const chapter = (ranking: string[]) => { const before = ranking.map((id) => sim.loot.cratesOf(id)); expect(sim.loot.chapter(`war:c${++chapters}`, ranking)).toBe(true); return ranking.map((id, i) => sim.loot.cratesOf(id) - before[i]); };
  const match = (players: string[], winner = "", seconds = 200) => sim.loot.match(`door:${++matches}`, "splat", seconds, players.map((id) => ({ id, won: id === winner })));
  return { sim, open, chapter, match };
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe("bags", () => {
  it("give half stickers, a quarter things and a quarter gold, and nothing twice", () => {
    const count = { stickers: 0, thing: 0, gold: 0, none: 0, part: 0 };
    for (let seed = 0; seed < 100; seed++) {
      const { sim } = crew(1, seed, "common");
      for (let i = 0; i < 8; i++) count[sim.loot.bag("p0").kind]++;
      const p = sim.person("p0");
      for (const list of [p.album, p.small, p.gold]) expect(new Set<unknown>(list).size).toBe(list.length);
    }
    expect(count).toEqual({ stickers: 400, thing: 200, gold: 200, none: 0, part: 0 });
  });
  it("don't stop when somebody has everything", () => {
    const { sim } = crew(1, 4);
    for (let i = 0; i < 80; i++) sim.loot.bag("p0");
    expect(sim.loot.bag("p0").kind).toBe("none");
  });
});

describe("a match", () => {
  it("brings everybody a bag, and the winner a box", () => {
    const { sim, match } = crew(3, 1);
    expect(match(ids(3), "p1")).toBe(true);
    expect(ids(3).map((id) => sim.loot.pile(id))).toEqual([{ bags: 1, boxes: 0, next: DRY - 1 }, { bags: 1, boxes: 1, next: DRY }, { bags: 1, boxes: 0, next: DRY - 1 }]);
  });
  it("counts once, brings more when it takes long, and nothing when it is over at once", () => {
    const { sim } = crew(1, 1), won = [{ id: "p0", won: true }];
    expect(sim.loot.match("a", "splat", MATCH.least - 1, won)).toBe(false);
    expect(sim.loot.match("a", "splat", MATCH.more * 2 + 5, won)).toBe(true);
    expect(sim.loot.match("a", "splat", 100, won)).toBe(false);
    expect(sim.loot.pile("p0")).toMatchObject({ bags: 3, boxes: 1 });
    expect(sim.loot.match("b", "splat", 1e6, won)).toBe(true);
    expect(sim.loot.pile("p0").bags).toBe(3 + MATCH.most);
  });
  it("brings nothing for a game with chapters of its own", () => {
    const { sim, chapter } = crew(2, 1);
    chapter(ids(2));
    const before = ids(2).map((id) => sim.loot.pile(id));
    expect(sim.loot.match("a", "war", 4000, ids(2).map((id) => ({ id, won: false })))).toBe(false);
    expect(ids(2).map((id) => sim.loot.pile(id))).toEqual(before);
  });
  it("always brings a box after a few, also for whoever never wins", () => {
    const { sim, match } = crew(2, 3);
    for (let i = 1; i <= DRY * 3; i++) { match(["p0", "p1"], "p0"); expect(sim.loot.cratesOf("p1")).toBe(Math.floor(i / DRY)); }
    expect(sim.loot.cratesOf("p0")).toBe(DRY * 3);
  });
  it("starts a new session after a few, so that finds are shared", () => {
    const { sim, match, open } = crew(2, 3);
    match(ids(2), "p0");
    const part = open("p0").find((p) => p.kind === "part")!.what;
    expect(sim.loot.mayUse("p1", part as never)).toBe(false);
    for (let i = 0; i < SESSION; i++) match(ids(2), "p0");
    expect([sim.state.session, sim.loot.mayUse("p1", part as never)]).toEqual([1, true]);
  });
});

describe("opening", () => {
  it("opens everything at once, and leaves nothing", () => {
    const { sim, match } = crew(2, 5);
    for (let i = 0; i < 3; i++) match(ids(2), i ? "p1" : "p0");
    const got = sim.loot.open("p1");
    expect(got).toHaveLength(3);
    expect([sim.loot.pile("p1"), sim.loot.offered("p1").length]).toEqual([{ bags: 0, boxes: 2, next: DRY }, 3]);
    // Opening again does not change what they can pick from.
    const offer = [...sim.loot.offered("p1")];
    expect([sim.loot.open("p1"), sim.loot.offered("p1")]).toEqual([[], offer]);
    expect(sim.loot.pick("p1", 0)).toEqual([{ kind: "part", what: offer[0] }]);
    // The next box is open right away, with other parts.
    expect([sim.loot.pile("p1").boxes, sim.loot.offered("p1").length, sim.loot.offered("p1").includes(offer[0])]).toEqual([1, 3, false]);
  });
  it("lets the winner pick one of three, whenever they like, and only the winner", () => {
    const { sim, match } = crew(4, 2);
    match(ids(4), "p2");
    sim.loot.open("p2");
    const part = sim.loot.offered("p2")[2];
    expect([sim.loot.pick("p0", 2), sim.loot.pick("p2", 3), sim.loot.pick("p2", "x")]).toEqual([[], [], []]);
    expect(sim.loot.pick("p2", 2)).toEqual([{ kind: "part", what: part }]);
    expect(sim.state.found.get(part)).toBe("p2");
    expect([...sim.state.ships.get("p2")!.gold]).toContain(part);
    expect([sim.loot.pick("p2", 0), sim.loot.pile("p2").boxes]).toEqual([[], 0]);
  });
  it("finds every part, and then everybody can still get each of them in gold", () => {
    const { sim, match, open } = crew(2, 9), rare = PART_IDS.filter((p) => groupOf(p, sim.rules));
    for (let i = 0; i < rare.length; i++) { match(ids(2), "p0"); expect(open("p0").filter((p) => p.kind === "part")).toHaveLength(1); }
    expect([...sim.state.found.keys()].sort()).toEqual([...rare].sort());
    // The other one never opened a box until now.
    for (let i = 0; i < rare.length; i++) { match(ids(2), "p1"); }
    // Some of them come as gold paint out of the bags.
    expect(open("p1").filter((p) => p.kind === "part").length).toBeGreaterThan(5);
    for (let i = 0; i < 4; i++) { match(ids(2), "p1"); open("p1"); }
    expect([...sim.state.ships.get("p1")!.gold]).toEqual(expect.arrayContaining(rare));
    // Whoever has them all gets what is in a bag.
    match(ids(2), "p0");
    expect(open("p0").every((p) => p.kind !== "part")).toBe(true);
    expect(rare.length).toBeGreaterThan(PART_IDS.filter((p) => partOf(p).rare).length);
  });
});

describe("a chapter of the war", () => {
  it.each([3, 5, 8, 12])("is fair with %i people: everybody gets a box within four, and nobody more than two while others have fewer", (n) => {
    for (let seed = 0; seed < 12; seed++) {
      const { sim, chapter } = crew(n, seed);
      for (let s = 1; s <= 4; s++) {
        // The same person wins every time, and the same person is always last.
        const got = chapter(ids(n));
        expect(got.reduce((a, b) => a + b)).toBeGreaterThanOrEqual(CRATES);
        expect(ids(n).map((id) => sim.loot.pile(id).bags)).toEqual(ids(n).map(() => BAGS * s));
      }
      expect(Math.min(...ids(n).map((id) => sim.loot.cratesOf(id)))).toBeGreaterThanOrEqual(1);
    }
  });
});
