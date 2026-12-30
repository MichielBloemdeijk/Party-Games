import { expect, it } from "vitest";
import type { Last, Seen } from "../schema.ts";
import { WarSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { duelOf, goalWords, takerOf, type RoundOrder } from "../../../core/shared/round.ts";
import { BOT_NAMES } from "../../../core/shared/match.ts";
import { PLANETS } from "../spec.ts";
import type { Fight } from "../fight.ts";
import { fightWords, fightsOf, partWords, standing, steps } from "../client/aim.ts";
import { elsewhere } from "../client/recap.ts";
import { FIGHTS, force } from "./fights.ts";

const people = [["ann"], ["bob"], ["cas"], ["dan", "eva"]], war = (fights: Fight[] = []) => ({ fights, sides: people.map((people) => ({ people })), planets: Array.from({ length: 9 }, () => ({ owner: 0 })) }) as never;
const last = (o: Partial<Last>): Last => ({ game: "", dice: false, places: ["ann", "bob", "cas", "dan", "eva"].map((id, i) => ({ id, place: i + 1 })), host: 3, choices: {}, flights: [], falls: [], held: [], gains: null, ...o });
const name = (me: number) => (k: number) => (k === me ? "You" : people[k].join(" and ")), read = (f: Fight, me = 0) => { const { title, sum, reason, good } = fightWords(f, me, name(me)); return [title, sum, reason, good]; };

it("tells every fight with a title, a sum and the one thing that decided", () => {
  const F = FIGHTS;
  expect(read(F.won)).toEqual(["You took Grumble!", "You 5 : 3 bob", "You beat 4 players, bob beat 2.", true]);
  expect(read(F.won, 1)).toEqual(["You lost Grumble", "ann 5 : 3 you", "ann beat 4 players, you beat 2.", false]);
  expect(read(F.lost)).toEqual(["You did not get Grumble", "You 3 : 5 bob", "bob had 2 guards.", false]);
  expect(read(F.held)).toEqual(["You kept Grumble!", "cas 4 : 5 you", "You beat 4 players, cas beat 2.", true]);
  expect(read(F.fell).slice(1)).toEqual(["cas 7 : 1 you", "Nobody was home. 1 guard was not enough.", false]);
  expect(read(F.tieOwner)).toEqual(["You did not get Grumble", "You 3 : 3 bob", "Tie. The owner keeps it.", false]);
  expect(read(F.tieSmall)).toEqual(["You did not get Grumble", "You 3 : 3 cas", "Tie. The side with fewer planets gets it.", false]);
  expect(read(F.twoAttackers)).toEqual(["You did not get Grumble", "You 4 : 6 cas", "cas beat 5 players, you beat 3.", false]);
  expect(read(F.twoAttackers, 1).slice(0, 2)).toEqual(["You lost Grumble", "cas 6 : 2 you"]);
  expect(read(F.empty)).toEqual(["You took Grumble!", "You 3 : 1 bob", "Nobody was home, and there were no guards.", true]);
  expect(read(F.free)).toEqual(["Grumble is yours!", "", "Nobody else wanted it.", true]);
  expect(read(F.monster)).toEqual(["You did not get Grumble", "You 2 : 3 the monster", "You beat only 2 players in the game.", false]);
  expect(read(F.pirates)).toEqual(["You took Grumble!", "You 3 : 2 the pirates", "You had 1 fleet.", true]);
  expect(read(F.pair, 3)).toEqual(["You lost Grumble", "bob 3 : 2 you", "You had −1 Defence: a big empire.", false]);
  expect(read(F.pair, 0)).toEqual(["bob took Grumble", "bob 3 : 2 dan and eva", "dan and eva had −1 Defence: a big empire.", true]);
  expect(fightWords(F.fell, 0, name(0)).parts).toBe("cas: 5 beaten, 2 fleets. You: 1 guard.");
});
it("says what a number is made of", () => {
  expect(force({ base: 3, guards: 1, fort: 2, tech: 1, big: -2 }).parts.map((p) => partWords(p))).toEqual(["planet 3", "1 guard", "fort +2", "technology +1", "big empire −2"]);
});
it("never tells a number that is not there, or a reason that is empty", () => {
  for (const f of Object.values(FIGHTS)) for (const me of [-1, 0, 1, 2, 3]) {
    const w = fightWords(f, me, name(me)), text = `${w.title} ${w.sum} ${w.parts} ${w.reason}`;
    expect(w.reason).toMatch(/\.$/); expect(text).not.toMatch(/undefined|NaN|\u2014|places|top \d/);
    for (const p of w.plates) expect(p.force.parts.reduce((n, x) => n + x.n, 0)).toBe(p.force.n);
  }
});
it("counts up to the number, and takes off last", () => {
  expect(steps(force({ big: -1, beaten: 2, guards: 1 })).map((s) => s.n)).toEqual([1, 2, 3, 2]);
  expect(steps(force({ beaten: 0 }))).toEqual([]);
});
it("puts the fight where you were first, then a planet that you lost, and leaves out all others", () => {
  const kept = { ...FIGHTS.held, planet: 8 }, all = { war: war([FIGHTS.others, kept, FIGHTS.fell, FIGHTS.lost]), last: last({ choices: { ann: 2 } }) };
  expect(fightsOf(all, 0, "ann").map((f) => f.planet)).toEqual([2, 5, 8]);
  expect(fightsOf(all, -1, "")).toEqual([]);
});
it("shows everything elsewhere in one picture, without your own fights", () => {
  const seen = { war: war([FIGHTS.others, { ...FIGHTS.lost, planet: 4 }]), last: last({ choices: { ann: 1, cas: 7 }, falls: [{ planet: 7, from: 1, to: 2 }, { planet: 1, from: -1, to: 0 }] }) };
  expect(elsewhere(seen, [1])).toEqual([{ planet: 4, from: 1, to: 1, kept: true, id: "bob" }, { planet: 7, from: 1, to: 2, kept: false, id: "cas" }]);
  expect(elsewhere({ war: war(), last: null }, [])).toEqual([]);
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
        if (foe && place(foe) > place(id) && !won && !(g.top && place(id) - (g.ahead?.[id] ?? 0) > g.top)) { odd++; expect(g.lost, `${id} against ${foe}: ${JSON.stringify(g)}`).toMatch(/[+−]\d+ (Power|Defence)/); }
        if (foe && place(foe) < place(id) && won) { odd++; expect(goalWords(g.won!, g, id, places), `${id} against ${foe}: ${JSON.stringify(g)}`).toMatch(/[+−]\d+ (Power|Defence)|The best of you counts|Defence \d+ held|did not help/); }
      }
      if (!taker) continue;
      said++;
      expect(sim.war!.state.planets[i].owner, `${JSON.stringify(o.stake)} ${JSON.stringify(places)}`).toBe(sim.war!.sideOf(taker.id));
    }
  }
  expect(said).toBeGreaterThan(20); expect(lost).toBeGreaterThan(20); expect(odd).toBeGreaterThan(5);
});
it("the sign during the round has the numbers of the fight, and its colour is the result", () => {
  let seen_ = 0, both = 0;
  for (let seed = 1; seed < 9; seed++) {
    const rng = rngFrom(seed * 31); let order: RoundOrder | null = null;
    const sim: WarSim = new WarSim({ rng: rngFrom(seed), rounds: { one: { race: { name: "Race", laws: [] } } }, ask: (o) => { order = o; sim.onRound({ id: o.id, room: "r" }); } });
    sim.setBots(3 + (seed % 6)); sim.startMatch();
    for (let i = 0; i < 20 * 60 * 12 && sim.stage !== "finale"; i++) {
      sim.tick(0.05);
      if (!order || sim.stage !== "play") continue;
      const o: RoundOrder = order, seen = JSON.parse(sim.state.war) as Seen, at = o.bots.map((b) => ({ id: b.id, luck: rng() })).sort((a, b) => a.luck - b.luck).map((p, k) => ({ id: p.id, place: k + 1 - (seed % 2 && k > 1 ? k % 3 : 0) }));
      order = null;
      for (const [id, g] of Object.entries(o.stake!.goals!)) {
        const now = standing(seen, id, (q) => at.find((p) => p.id === q)!.place)!, { won } = duelOf(g, id, at), rest = seen.war.sides.find((s) => s.people.includes(id))!.plan === "dayoff";
        if (rest || (g.about ?? "").startsWith("Nobody attacks")) continue;
        seen_++;
        // Just as much is a win for the owner, and otherwise for the smaller side.
        if (now.mine !== now.theirs) expect(won, `${id}: ${JSON.stringify(now)} ${JSON.stringify(g)} ${JSON.stringify(at)}`).toBe(now.mine > now.theirs || (g.top === undefined && !g.foes?.length)); else { both++; if (g.holds) expect(won).toBe(true); }
      }
      sim.onRound({ id: o.id, players: o.bots.map((b) => ({ ...b, bot: true, place: at.find((p) => p.id === b.id)!.place, team: -1, kos: 0, outs: 0, deaths: 0 })) } as never);
    }
  }
  expect(seen_).toBeGreaterThan(40); expect(both).toBeGreaterThan(2);
});
it("has no planet that is called like one of the bots", () => { expect(PLANETS.filter((p) => BOT_NAMES.includes(p))).toEqual([]); });

it("uses the actual defence of an unexplored planet without revealing its inhabitants", () => {
  const ids = ["ann", "ben", "cat", "dan", "eve", "fay"];
  const sim: WarSim = new WarSim({ rng: rngFrom(41), rounds: { one: { race: { name: "Race", laws: [] } } }, ask: (o) => sim.onRound({ id: o.id, room: "r" }) });
  sim.setBots(0);
  for (const id of ids) sim.addPlayer(id, id);
  sim.setMode("own"); sim.setLevel("pairs"); sim.startMatch();
  const c = sim.war!, s = c.state, target = s.planets.findIndex((p) => p.hidden);
  expect(target).toBeGreaterThanOrEqual(0);
  s.planets[target].guest = "natives";
  for (const x of s.sides) { x.gate = target; x.leaders = []; }
  for (const id of ids) {
    expect(sim.order(id, { k: "choose", planet: id === "ann" ? target : s.sides[c.sideOf(id)].home[0] })).toBe(true);
    sim.order(id, { k: "go" });
  }
  for (let t = 0; t < 180 && sim.stage !== "play"; t++) sim.tick(0.5);
  const seen: Seen = JSON.parse(sim.state.war);
  expect(seen.stage).toBe("play");
  expect(seen.war.planets[target]).toMatchObject({ hidden: true, guest: "" });
  const result = ["ben", "cat", "dan", "eve", "ann", "fay"].map((id, i) => ({ id, name: id, place: i + 1, bot: false, team: 0, wins: 0, falls: 0, score: 6 - i }));
  const places = Object.fromEntries(result.map((p) => [p.id, p.place]));
  expect(standing(seen, "ann", (id) => places[id])).toEqual({ mine: 1, theirs: 2, ahead: false });
  sim.onRound({ id: seen.round!.id, players: result });
  sim.tick(0.05);
  expect(s.fights!.find((f) => f.planet === target)).toMatchObject({ to: -1, defence: { n: 2 }, raids: [{ power: { n: 1 } }] });
});

it("shows the strongest rival on a defended planet when three sides fight", () => {
  const f = { ...FIGHTS.twoAttackers, defence: force({ base: 1 }) };
  expect(fightWords(f, 2, name(2)).sum).toBe("You 6 : 4 ann");
  expect(fightWords(f, 1, name(1)).sum).toBe("cas 6 : 1 you");
  const level = { ...f, tie: "small" as const, raids: [{ ...f.raids[0], power: force({ beaten: 4 }) }, f.raids[1]] };
  expect(fightWords(level, 2, name(2))).toMatchObject({ sum: "You 4 : 4 ann", reason: "Tie. The side with fewer planets gets it." });
  expect(fightWords(level, 1, name(1)).reason).not.toContain("Tie.");
});
