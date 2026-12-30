import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { ABOUT_TECH } from "../deck.ts";
import { defaultContent } from "../library.ts";
import { WarSim } from "../sim.ts";
import { playWar } from "../simulate.ts";
import { minutesOf, type WarRules } from "../spec.ts";

const PEOPLE = [["ann"], ["bob"], ["cat"], ["dan"]];
const start = (rules: Partial<WarRules> = {}, seed = 5) => Campaign.start(rngFrom(seed), PEOPLE, rules);

describe("a war that the host sets up", () => {
  test("without the tech tree nobody meets anything about technology, and the war still ends", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { c } = playWar({ sides: 4, size: 1, seed, rules: { chapters: 2, acts: 1, tech: false }, each: ({ state }) => {
        for (const x of state.sides) {
          expect(x.cards).toEqual([]); expect(x.ideas).toEqual([]);
          for (const l of [...x.leaders, x.leader]) expect(ABOUT_TECH.leaders).not.toContain(l);
          expect(ABOUT_TECH.events).not.toContain(x.event);
        }
        for (const p of state.planets) { expect(p.find).not.toBe("coral"); expect(ABOUT_TECH.wonders).not.toContain(p.great); }
        expect(state.titles.brain).toBe(-1);
      } });
      expect(c.state.standing).toBeGreaterThanOrEqual(0);
    }
  });
  test("without leaders, events and new rules none of them come", () => {
    const { c } = playWar({ sides: 4, size: 1, seed: 3, rules: { chapters: 3, acts: 1, leaders: false, twists: false, turnsOf: { event: [], vote: [], comet: [] } }, each: ({ state }) => {
      expect([state.motion, state.comet, state.twists.length, state.offer.length]).toEqual(["", -1, 0, 0]);
      for (const x of state.sides) expect([x.leader, x.leaders.length, x.event]).toEqual(["", 0, ""]);
    } });
    expect(c.state.sides.some((x) => x.ideas.length)).toBe(true);
  });
  test("a faster war gives as many times more, at the start and every turn, and there is room for it", () => {
    const one = start(), three = start({ pace: 3 });
    expect(three.state.sides[0].goods).toEqual({ energy: 9, minerals: 9, science: 9 });
    for (const k of ["energy", "minerals", "science"] as const) expect(three.yields(0)[k]).toBe(3 * one.yields(0)[k]);
    expect(three.store(0)).toBe(3 * one.store(0));
  });
  test("a war that was saved before these settings existed goes on as it was", () => {
    const c = start(), old = JSON.parse(JSON.stringify(c.state)) as typeof c.state;
    for (const k of ["pace", "tech", "leaders"] as const) delete (old.rules as Partial<WarRules>)[k];
    const again = new Campaign(rngFrom(1), old);
    expect(again.yields(0)).toEqual(c.yields(0)); expect(again.state.rules).toMatchObject({ pace: 1, tech: true, leaders: true });
  });
  test("one chapter of two turns is a war too, and the host's settings reach it", () => {
    const content = defaultContent(); Object.assign(content.modes.own, { chapters: 1, turns: 2, acts: 1, pace: 3, tech: false, events: false });
    const sim = new WarSim({ rng: rngFrom(2), content, emit: () => {} } as unknown as ConstructorParameters<typeof WarSim>[0]);
    sim.addPlayer("ann", "ann"); sim.setBots(3); sim.setMode("own"); sim.startMatch();
    expect(sim.war!.state.rules).toMatchObject({ chapters: 1, turns: 2, acts: 1, pace: 3, tech: false, leaders: true, economy: true, turnsOf: { event: [], vote: [], comet: [] } });
    expect(playWar({ sides: 3, size: 1, seed: 1, rules: { chapters: 1, turns: 2, acts: 1, pace: 3 } }).turns).toBe(2);
  });
  test("the time grows with chapters, turns, acts and big games", () => {
    const w = { chapters: 2, turns: 6, acts: 3 }, t = minutesOf(w, 1);
    expect(t).toBe(45);
    for (const more of [{ chapters: 3 }, { turns: 7 }, { acts: 4 }]) expect(minutesOf({ ...w, ...more }, 1)).toBeGreaterThan(t);
    expect(minutesOf(w, 3)).toBeGreaterThan(t); expect(minutesOf(w, 9)).toBe(minutesOf(w, 6));
  });
});
