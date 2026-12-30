import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { destinations } from "../client/fleets.ts";
import { armyOf, Finale, type Node } from "../finale.ts";

function battle(sides: number, acts: number, seed: number) {
  const war = Campaign.start(rngFrom(seed), Array.from({ length: sides }, (_, i) => [String(i)]), { acts });
  return Finale.from(rngFrom(seed + 1), war);
}

function groups(nodes: Node[], planets: number[]) {
  const left = new Set(planets);
  let count = 0;
  for (const i of planets) if (left.has(i)) {
    count++;
    const queue = [i];
    for (const at of queue) if (left.delete(at)) queue.push(...nodes[at].next);
  }
  return count;
}

test.each([2, 4, 6, 8, 10, 12])("after each shrink with %i sides, only the missing connections are added", (sides) => {
  for (const acts of [3, 4, 8]) for (const seed of [1, 2, 3, 4]) {
    const f = battle(sides, acts, seed), s = f.state, { nodes } = s;
    while (s.act < acts) {
      const open = nodes.flatMap((n, i) => n.home || n.gone || n.doomed ? [] : [i]);
      const old = open.map((i) => nodes[i].next.filter((j) => open.includes(j)));
      const needed = groups(nodes, open) - 1;
      f.tick(s.left);
      expect(s.phase).toBe("game");
      expect(groups(nodes, open)).toBe(1);
      let added = 0;
      open.forEach((i, k) => {
        const links = nodes[i].next.filter((j) => open.includes(j));
        expect(links).toEqual(expect.arrayContaining(old[k]));
        expect(new Set(links).size).toBe(links.length);
        for (const j of links) expect(nodes[j].next).toContain(i);
        added += links.length - old[k].length;
      });
      expect(added).toBe(2 * needed);
      expect(f.played([])).toBe(true);
    }
  }
});

test("even when every other planet falls, fleets can fly along the shortest surviving gaps", () => {
  const f = battle(12, 2, 4), s = f.state, open = [12, 14, 16, 18, 20];
  s.nodes.forEach((n, i) => { n.doomed = !n.home && !open.includes(i); });
  f.tick(s.left);
  expect(s.nodes[12].next.filter((i) => !s.nodes[i].home)).toEqual([14]);
  const saved = structuredClone(s), restored = new Finale(rngFrom(3), s);
  expect(s).toEqual(saved);
  expect(restored.played([])).toBe(true);
  for (const from of open) {
    const to = s.nodes[from].next.find((i) => open.includes(i))!;
    s.nodes[from].armies[0] = armyOf(3);
    expect(destinations({ ...s, pause: 0 }, from, 0, 1).has(to)).toBe(true);
    expect(restored.send(0, from, to)).toBe(true);
  }
});

test("a custom map with disconnected planets keeps its own lanes", () => {
  const f = battle(12, 2, 4), s = f.state;
  s.nodes.forEach((n, i) => {
    n.x = i; n.y = 0;
    n.doomed = !n.home && ![12, 14, 16, 18, 20].includes(i);
  });
  f.tick(s.left);
  expect(s.nodes[12].next.every((i) => s.nodes[i].home)).toBe(true);
});

test("a saved first-act hold ends the battle without eating planets or drawing lots", () => {
  const f = battle(8, 2, 1), s = f.state;
  s.nodes.forEach((n, i) => {
    if (n.home) return;
    n.owner = 0; n.armies = { 0: armyOf(3) };
    n.doomed = ![8, 10, 12, 14, 15].includes(i);
  });
  delete s.shield;
  s.grip = { side: 0, left: 0.01 };
  const saved = structuredClone(s);
  const resumed = new Finale(() => { throw new Error("unexpected draw"); }, s);
  expect(s).toEqual(saved);
  resumed.tick(0.05);
  expect(s).toMatchObject({ phase: "over", act: 1, swept: true, winner: 0 });
  expect(s.nodes.every((n) => !n.gone)).toBe(true);
  expect(resumed.played([1, 0])).toBe(false);
  expect(s.crowns[0]).toBeCloseTo(16 * s.seconds / 10);
});

test("a custom lane across the ring does not get extra neighbours", () => {
  const f = battle(8, 2, 1), { nodes } = f.state, open = [8, 9, 11, 12, 15];
  nodes.forEach((n, i) => { n.doomed = !n.home && !open.includes(i); });
  nodes[8].next.push(12); nodes[12].next.push(8);
  const links = () => open.map((i) => nodes[i].next.filter((j) => open.includes(j)));
  const before = links();
  f.tick(f.state.left);
  expect(links()).toEqual(before);
});
