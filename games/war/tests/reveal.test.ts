import { expect, it } from "vitest";
import type { Last } from "../schema.ts";
import { WarSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { duelOf, takerOf, type RoundOrder } from "../../../core/shared/round.ts";
import { BOT_NAMES } from "../../../core/shared/match.ts";
import { PLANETS } from "../spec.ts";
import { stepsOf, tourOf, type Step } from "../client/recap.ts";

const war = { sides: [{ people: ["ann"] }, { people: ["bob"] }, { people: ["cat"] }, { people: ["dan"] }, { people: ["eva"] }], planets: Array.from({ length: 9 }, () => ({ owner: 0 })) } as never;
const last = (o: Partial<Last>): Last => ({ game: "", dice: false, places: ["ann", "bob", "cat", "dan", "eva"].map((id, i) => ({ id, place: i + 1 })), host: 3, choices: {}, flights: [], falls: [], held: [], gains: null, ...o });

it("shows the planet that everybody played for as the last one, and yours just before it", () => {
  const steps = stepsOf({ war, last: last({ choices: { ann: 3, bob: 3, cat: 2, dan: 1, eva: 1 }, falls: [{ planet: 3, from: 1, to: 0 }, { planet: 2, from: 1, to: 2 }], held: [1] }) }, "cat");
  expect(steps.map((s) => s.planet)).toEqual([1, 2, 3]);
  expect(steps[0]).toMatchObject({ kept: true, to: 0, from: 0 });
  expect(steps[2].by).toEqual([{ id: "ann", place: 1 }, { id: "bob", place: 2 }]);
});
it("lets the flags of a land grab fall together", () => {
  const steps = stepsOf({ war, last: last({ choices: { ann: 0, bob: 1, cat: 2, dan: 3, eva: 3 }, falls: [0, 1, 2, 3].map((i) => ({ planet: i, from: -1, to: i })) }) }, "ann");
  expect(steps.map((s) => s.all?.length ?? 0)).toEqual([3, 0]);
  expect(steps[1].planet).toBe(3);
  expect(stepsOf({ war, last: null }, "ann")).toEqual([]);
});
it("tells everybody what their round is about", () => {
  const orders: RoundOrder[] = [], sim = new WarSim({ rng: rngFrom(5), rounds: { one: { race: { name: "Race", laws: [] } } }, ask: (o) => { orders.push(o); } });
  sim.setBots(6); sim.startMatch();
  for (let i = 0; i < 20 * 400 && !orders.length; i++) sim.tick(0.05);
  const { stake, bots } = orders[0];
  expect(stake!.title).toMatch(/^Battle for /);
  expect(Object.keys(stake!.goals!).sort()).toEqual(bots.map((b) => b.id).sort());
});
it("never says that somebody takes a planet when the map says something else", () => {
  let said = 0, lost = 0, odd = 0;
  for (let seed = 1; seed < 13; seed++) {
    const rng = rngFrom(seed * 77); let order: RoundOrder | null = null;
    const sim: WarSim = new WarSim({ rng: rngFrom(seed), rounds: { one: { race: { name: "Race", laws: [] } }, two: { race: { name: "Race", laws: [] } } }, ask: (o) => { order = o; sim.onRound({ id: o.id, room: "r" }); } });
    if (seed > 6) sim.setMode("evening"); sim.setBots(3 + (seed % 7)); sim.startMatch();
    for (let i = 0; i < 20 * 60 * 30 && sim.stage !== "finale"; i++) {
      sim.tick(0.05);
      if (!order || sim.stage !== "play") continue;
      const o: RoundOrder = order, places = o.bots.map((b) => ({ id: b.id, luck: rng() })).sort((a, b) => a.luck - b.luck).map((p, at) => ({ id: p.id, place: at + 1 - (seed % 2 && at > 1 ? at % 3 : 0) })), taker = o.stake!.prize ? takerOf(o.stake!, places) : null, i = sim.war!.state.host, went = { ...sim.war!.state.choices }, off = new Set(sim.war!.state.sides.filter((x) => x.plan === "dayoff").flatMap((x) => x.people));
      order = null;
      sim.onRound({ id: o.id, players: o.bots.map((b) => ({ ...b, bot: true, place: places.find((p) => p.id === b.id)!.place, team: -1, kos: 0, outs: 0, deaths: 0 })) } as never);
      sim.tick(0.05);
      for (const [id, g] of Object.entries(o.stake!.goals!)) {
        if (off.has(id)) { expect([g.title, g.won, g.lost]).toEqual(["Your day off", undefined, undefined]); continue; }
        // At the end of a chapter a planet can walk over to a neighbour by itself. That is not about this round.
        if (sim.war!.state.news.some((n) => n.k === "culture" && n.planet === went[id])) continue;
        const { won } = duelOf(g, id, places), mine = sim.war!.state.planets[went[id]].owner === sim.war!.sideOf(id);
        expect(won, `${id} on ${went[id]}: ${JSON.stringify(g)} ${JSON.stringify(places)}`).toBe(mine);
        expect(won ? g.won : g.lost).toBeTruthy();
        if (!won) lost++;
        // Fleets and leaders move people up. Whenever the places alone say the opposite, the result says why.
        const { foe } = duelOf(g, id, places), place = (p: string) => places.find((x) => x.id === p)!.place;
        if (foe && place(foe) > place(id) && !won && !(g.top && place(id) - (g.ahead?.[id] ?? 0) > g.top)) { odd++; expect(g.lost, `${id} against ${foe}: ${JSON.stringify(g)}`).toMatch(/[+−][\d.]+ places?: /); }
        if (foe && place(foe) < place(id) && won) { odd++; expect(g.won, `${id} against ${foe}: ${JSON.stringify(g)}`).toMatch(/[+−][\d.]+ places?: |The best of you counts|It took a|Too well defended/); }
      }
      if (!taker) continue;
      said++;
      expect(sim.war!.state.planets[i].owner, `${JSON.stringify(o.stake)} ${JSON.stringify(places)}`).toBe(sim.war!.sideOf(taker.id));
    }
  }
  expect(said).toBeGreaterThan(20); expect(lost).toBeGreaterThan(20); expect(odd).toBeGreaterThan(5);
});
it("has no planet that is called like one of the bots", () => { expect(PLANETS.filter((p) => BOT_NAMES.includes(p))).toEqual([]); });

it("the camera goes to at most three planets, with yours and the last one among them", () => {
  const step = (planet: number, more: Partial<Step> = {}): Step => ({ planet, to: 0, from: 1, kept: false, mine: false, by: [{ id: "bob", place: 1 }], ...more });
  const tour = tourOf([step(0), step(1, { kept: true }), step(2), step(3, { mine: true, kept: true }), step(4)]);
  expect(tour[0].all?.map((s) => s.planet)).toHaveLength(2);
  expect(tour.slice(1).map((s) => s.planet)).toEqual(expect.arrayContaining([3, 4]));
  expect(tour).toHaveLength(4);
  expect(tourOf([])).toEqual([]);
  expect(tourOf([step(7)])).toHaveLength(1);
});
