import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { ALSO, EVENTS, EVENT_IDS, IDEA_IDS, LEADERS, MOTIONS, PLANS, TECHS, TITLE_IDS, WONDER_IDS, type Choice, type Leader, type Motion, type Plan } from "../deck.ts";
import { playWar } from "../simulate.ts";
import type { WarRules } from "../spec.ts";

const start = (rules: Partial<WarRules> = {}, seed = 5) => { const c = Campaign.start(rngFrom(seed), [["ann"], ["bob"], ["cat"], ["dan"]], rules); for (const p of c.state.planets) { p.guest = ""; p.owner = -1; delete p.cradle; } for (const x of c.state.sides) x.leaders = []; return rich(c, 10); };
const rich = (c: Campaign, n = 30) => { for (const x of c.state.sides) x.goods = { energy: n, minerals: n, science: n }; return c; };
/** Puts people somewhere, and lets them end in this order. */
const turn = (c: Campaign, at: Record<string, number>, order = Object.keys(at)) => { c.state.choices = { ...at }; c.bell(); return c.settle(Object.fromEntries(order.map((id, i) => [id, i + 1]))); };
const total = (c: Campaign, i: number) => { const g = c.state.sides[i].goods; return g.energy + g.minerals + g.science; };
/** Everybody at home, on a planet of their own that gives nothing extra. */
const home = { ann: 0, bob: 1, cat: 2, dan: 3 };

describe("technologies", () => {
  test("there are three cards from three branches, and a step only opens after the one before", () => {
    const c = start(), x = c.state.sides[0];
    expect(new Set(x.cards.map((i) => TECHS[i].branch)).size).toBe(3);
    for (let n = 0; n < 18; n++) {
      expect(x.cards.length).toBeGreaterThan(0); expect(x.cards.length).toBeLessThanOrEqual(3);
      for (const i of x.cards) expect(c.opened(0, i), i).toBe(true);
      const other = IDEA_IDS.find((i) => !x.cards.includes(i) && !x.ideas.includes(i));
      rich(c); if (other) expect(c.learn(0, other)).toBe(false);
      expect(c.learn(0, x.cards[0])).toBe(true);
    }
    expect(c.learn(0, x.ideas[0])).toBe(false);
  });
  test("one costs never more than somebody can save", () => {
    const c = start(); c.state.sides[0].ideas = IDEA_IDS.slice(0, 17); c.state.sides[0].leader = "sunny"; for (const p of c.state.planets) p.owner = 0;
    expect(c.ideaCost(0)).toBeLessThan(20);
  });
});

describe("what the game of a turn means", () => {
  const after = (plan: Plan, order: string[], foe = -1) => { const c = start(); c.state.planets.forEach((p, i) => { p.owner = i < 4 ? i : -1; }); expect(c.setPlan(0, plan, foe)).toBe(true); const d = start(); d.state.planets.forEach((p, i) => { p.owner = i < 4 ? i : -1; }); turn(c, home, order); turn(d, home, order); return { goods: total(c, 0) - total(d, 0), stars: c.state.sides[0].stars - d.state.sides[0].stars, foe: total(c, 1) - total(d, 1) }; };
  test("a big mouth, a grudge, notes and a day off", () => {
    expect(after("boast", ["ann", "bob", "cat", "dan"]).goods).toBe(12);
    expect(after("boast", ["bob", "cat", "dan", "ann"]).goods).toBe(-6);
    expect(after("feud", ["cat", "ann", "bob", "dan"], 1)).toMatchObject({ goods: 4, foe: -4 });
    expect(after("feud", ["cat", "bob", "ann", "dan"], 1)).toMatchObject({ goods: -4, foe: 4 });
    // Nobody has played yet, so in the middle is usual, and second is better.
    expect(after("study", ["bob", "ann", "cat", "dan"]).goods).toBe(8);
    expect(after("study", ["bob", "cat", "dan", "ann"]).goods).toBe(2);
    expect(after("dayoff", ["bob", "ann", "cat", "dan"]).goods).toBeGreaterThan(after("dayoff", ["bob", "cat", "dan", "ann"]).goods);
  });
  test("notes ask everybody for a little more than they usually do, and first is always enough", () => {
    const c = start(), x = c.state.sides[0]; x.form = [3, 3]; expect(c.usual(0, 8)).toBe(7); x.form = [0, 3]; expect(c.usual(0, 8)).toBe(1); x.form = [1.5, 3]; expect(c.usual(0, 8)).toBe(4);
  });
  test("a day off needs something to rest on", () => { const c = start(); expect(c.setPlan(0, "dayoff")).toBe(false); c.state.planets[0].owner = 0; expect(c.setPlan(0, "dayoff")).toBe(true);
  });
  test("all in is worth a star when you win, and costs energy when you do not", () => {
    expect(after("allin", ["ann", "bob", "cat", "dan"])).toEqual({ goods: -4, stars: 1, foe: 0 });
    expect(after("allin", ["bob", "cat", "dan", "ann"])).toEqual({ goods: -4, stars: 0, foe: 0 });
  });
  test("nobody plans against themselves, or when there is nothing to pay with", () => {
    const c = start(); expect(c.setPlan(0, "feud", 0)).toBe(false); expect(c.setPlan(0, "feud", 99)).toBe(false); rich(c, 0); expect(c.setPlan(0, "allin")).toBe(false); expect(c.setPlan(0, "constructor" as Plan)).toBe(false);
  });
});

describe("who lives there", () => {
  test("natives join whoever pays, if nobody was faster", () => {
    for (const [other, owner] of [[4, 0], [0, 1]] as const) {
      const c = start(), at = c.reach(0).find((i) => c.state.planets[i].owner < 0)!, p = c.state.planets[at]; p.guest = "natives"; p.hidden = false;
      expect(c.befriend(0, at)).toBe(true); expect(c.befriend(0, at)).toBe(false);
      turn(c, { bob: other === 0 ? at : 9, cat: 9, dan: 9, ann: 9 });
      expect([p.owner, !!p.friend]).toEqual([owner, owner === 0]);
    }
  });
  test("a monster needs the top third, and fleets do not land where somebody lives", () => {
    for (const [order, owner] of [[["ann", "bob", "cat", "dan"], 0], [["bob", "cat", "ann", "dan"], -1]] as const) {
      const c = start(); c.state.planets[0].guest = "monster"; turn(c, { ann: 0, bob: 9, cat: 9, dan: 9 }, [...order]);
      expect(c.state.planets[0].owner).toBe(owner); expect(c.state.sides[0].stars).toBe(owner === 0 ? 1 : 0);
    }
    const c = start(), at = c.reach(0)[0]; c.state.planets[at].guest = "natives"; c.escort(0, at); turn(c, { bob: 9 });
    expect([c.state.planets[at].owner, c.state.sides[0].fleets.length]).toEqual([-1, 2]);
  });
  test("everybody can see who lives next door, and one of the two is easy", () => {
    for (let n = 3; n <= 12; n++) { const c = Campaign.start(rngFrom(n), Array.from({ length: n }, (_, i) => [`p${i}`])), P = c.state.planets; for (let i = 0; i < n; i++) { const near = c.reach(i).filter((k) => P[k].owner < 0); expect(near.length).toBeGreaterThanOrEqual(2); expect(near.every((k) => !P[k].hidden)).toBe(true); expect(near.some((k) => !P[k].guest || P[k].guest === "natives"), `${n} ${i}`).toBe(true); } }
  });
  test("whoever gets a planet discovers what is next to it", () => {
    const c = Campaign.start(rngFrom(3), [["ann"], ["bob"], ["cat"], ["dan"]]), at = c.reach(0).find((i) => c.state.planets[i].owner < 0 && c.state.planets[i].guest !== "natives")!, near = c.state.planets[at].next.filter((i) => c.state.planets[i].hidden);
    expect(near.length).toBeGreaterThan(0); c.state.planets[at].guest = "";
    turn(c, { ann: at });
    expect(near.some((i) => c.state.planets[i].hidden)).toBe(false); expect(c.state.sides[0].found).toBe(near.length);
  });
});

describe("wonders, titles and leaders", () => {
  test("there is only one of each wonder, and whoever was too late goes on with another", () => {
    const c = start(); c.state.planets[0].owner = 0; c.state.planets[1].owner = 1;
    c.raise(1, 1, "duck"); for (let i = 0; i < 3; i++) { rich(c); expect(c.raise(0, 0, "duck")).toBe(true); }
    expect(c.owns(0, "duck")).toBe(true); expect(c.state.planets[1]).toMatchObject({ great: "", wonder: 1 });
    rich(c); expect(c.raise(1, 1, "duck")).toBe(false); expect(c.raise(1, 1, "disco")).toBe(true); expect(c.state.planets[1].wonder).toBe(2);
  });
  test("a title only changes hands when somebody does better", () => {
    const c = start(), [a, b] = c.state.sides; a.ideas = ["raiders", "guards"]; turn(c, home); expect(c.state.titles.brain).toBe(0);
    b.ideas = ["scouts", "charm"]; turn(c, home); expect(c.state.titles.brain).toBe(0);
    b.ideas = ["scouts", "charm", "rebels"]; turn(c, home); expect(c.state.titles.brain).toBe(1);
  });
  test("everybody picks one of three leaders, or gets the first", () => {
    const c = Campaign.start(rngFrom(2), [["ann"], ["bob"], ["cat"]]), x = c.state.sides[0], [first, second] = x.leaders;
    expect(c.pickLeader(0, (Object.keys(LEADERS) as Leader[]).find((l) => !x.leaders.includes(l))!)).toBe(false);
    expect(c.pickLeader(0, second)).toBe(true); expect(c.pickLeader(0, first)).toBe(false);
    const other = c.state.sides[1].leaders[0]; turn(c, { ann: 0, bob: 1, cat: 2 }); expect(c.state.sides[1].leader).toBe(other);
  });
  test("a small side finds it easier than a big one", () => {
    const c = start(); expect(c.stretched(0)).toBe(0); for (let i = 0; i < 5; i++) c.state.planets[i].owner = 0; expect(c.stretched(0)).toBeGreaterThan(1);
  });
});

describe("events and the council", () => {
  test("every choice of every event works, and never leaves anybody with less than nothing", () => {
    for (const id of EVENT_IDS) (EVENTS[id].choices as readonly Choice[]).forEach((_, n) => { for (const have of [0, 20]) {
      const c = rich(start(), have), x = c.state.sides[0]; x.event = id;
      const ok = c.answer(0, n), last = n === EVENTS[id].choices.length - 1;
      if (last || have) expect(ok, `${id} ${n}`).toBe(true);
      expect(x.event).toBe(ok ? "" : id);
      for (const v of Object.values(x.goods)) expect(v).toBeGreaterThanOrEqual(0);
      expect(x.fleets.length).toBe(x.crew.length);
    } });
    for (const e of Object.values(EVENTS)) for (const ch of e.choices as readonly Choice[]) if (ch.also) expect(ALSO[ch.also]).toBeTruthy();
  });
  test("whoever does not answer gets the last choice, and it does not wait", () => {
    const c = start(); Object.assign(c.state.sides[0], { event: "birthday", past: ["birthday"] }); turn(c, home); expect(c.state.sides[0].event).not.toBe("birthday"); expect(c.state.sides[0].stars).toBe(0);
  });
  test("every vote does something, both ways, and the last side counts double", () => {
    for (const m of Object.keys(MOTIONS) as Motion[]) for (const yes of [true, false]) {
      const c = start(); c.state.motion = m; for (let i = 0; i < 4; i++) expect(c.vote(i, yes)).toBe(true);
      turn(c, home); expect(c.state.news).toContainEqual(expect.objectContaining({ k: "council", motion: m, yes })); expect(c.state.motion).toBe("");
    }
    const c = start(); c.state.motion = "tax"; c.state.sides.forEach((x, i) => { x.stars = i; }); c.vote(0, true); c.vote(1, false); expect(c.votes()).toEqual([2, 1]);
  });
});

test("a trade route brings both sides something until one attacks the other", () => {
  const c = start(), before = c.yields(0).energy; expect(c.makeRoute(0, 1)).toBe(true); expect(c.makeRoute(0, 2)).toBe(false);
  expect(c.yields(0).energy).toBe(before + 1);
  c.state.planets[0].owner = 1; turn(c, { ann: 0, bob: 9 }); expect(c.partners(0)).toEqual([]);
});

describe("a plan for whoever would rather not fight", () => {
  test("a palace costs more for every part, and gives stars that nobody can take", () => {
    const c = rich(start()), before = c.income(0), first = c.palaceCost(0);
    expect(c.palace(0)).toBe(true); expect(c.palaceCost(0)).toBeGreaterThan(first); expect(c.income(0)).toBe(before + 1);
    for (let i = 0; i < 4; i++) { rich(c); expect(c.palace(0)).toBe(true); }
    rich(c); expect(c.palace(0)).toBe(false); expect(c.income(0)).toBe(before + 5);
  });
  test("a good neighbour is harder to attack, until they attack somebody", () => {
    const c = start(); c.state.turn = 2; c.state.planets[4].owner = 1; const near = c.limit(0, 4, 8, false);
    c.state.sides[1].raids = 1; expect(c.limit(0, 4, 8, false)).toBe(near + 1);
  });
  test("every quiet chapter in a row is worth more", () => {
    const c = start(), peace = () => Object.fromEntries(c.sources(0)).peace; c.state.planets[0].owner = 0;
    const one = peace(); c.state.sides[0].quiet = 1; expect(peace()).toBeGreaterThan(one); c.state.sides[0].raids = 1; expect(peace()).toBeUndefined();
  });
  test("friends make a diplomat", () => { const c = start(); c.makeRoute(0, 1); expect([c.score(0, "diplomat"), c.score(2, "diplomat")]).toEqual([1, 0]); });
  test("somebody who is bad at the games does better as a friend than as a fighter", () => {
    const place = (style: string) => { let sum = 0; for (let n = 0; n < 60; n++) { const at = n % 8, gift = Array(8).fill(0); gift[at] = -1.2; const s = playWar({ sides: 8, size: 1, seed: 7000 + n, skill: 0.3, gift, styles: gift.map((_, i) => (i === at ? style : ["fighter", "builder", "scholar", "friend"][(i + n) % 4])) }).c.state; sum += s.sides.filter((x) => x.stars > s.sides[at].stars).length; } return sum / 60; };
    expect(place("friend")).toBeLessThan(place("fighter"));
  }, 40_000);
});

test("a war from before leaders, events and titles goes on with them", () => {
  const old = JSON.parse(JSON.stringify(start().state));
  for (const k of ["routes", "titles", "motion", "mood", "comet", "news"]) delete old[k];
  for (const x of old.sides) for (const k of ["leader", "leaders", "crew", "cards", "plan", "event", "outcome", "past", "points", "found", "raids", "sale", "vote"]) delete x[k];
  for (const p of old.planets) { delete p.hidden; delete p.guest; }
  old.rules.cost = { fleet: 4, building: 6, gate: 4, upkeep: 1, idea: 10, ideaMore: 8, ideaPlanet: 2, wonder: 18, monument: 11, market: 3 }; old.rules.maxWonder = 5; delete old.rules.plans; delete old.rules.work;
  old.sides[0].ideas = ["scouts", "admirals"]; old.planets[0].owner = 0; old.planets[0].wonder = 5; old.planets[1].wonder = 2;
  const c = new Campaign(rngFrom(1), old);
  expect(c.done(0)).toBe(true); expect(c.state.sides[0].leaders.length).toBe(3); expect(c.state.sides[0].cards.length).toBe(3); expect(c.state.sides[0].crew.length).toBe(2);
  for (let i = 0; i < 20 && c.state.phase !== "finale"; i++) { if (c.state.phase === "twist") c.pickTwist(c.state.chooser, c.state.offer[0]); turn(c, home); }
  expect(JSON.stringify(c.state)).not.toMatch(/null,null|NaN/);
});

test("four different ways to play can all win a war", () => {
  const styles = ["fighter", "builder", "scholar", "friend"], won = [0, 0, 0, 0], n = 160;
  for (let i = 0; i < n; i++) { const o = playWar({ sides: 4, size: 1, seed: i + 1, styles: styles.map((_, k) => styles[(i + k) % 4]) }); won[(i + o.c.state.emperor) % 4]++; }
  for (const [k, w] of won.entries()) { expect(w / n, styles[k]).toBeGreaterThan(0.1); expect(w / n, styles[k]).toBeLessThan(0.5); }
}, 30_000);
test("everybody can get every title", () => {
  const seen = new Set<string>(), built = new Set<string>();
  for (let i = 0; i < 12; i++) playWar({ sides: 5, size: 1, seed: i, each: (c) => { for (const t of TITLE_IDS) if (c.state.titles[t] >= 0) seen.add(t); for (const w of WONDER_IDS) if (c.standsAt(w) >= 0) built.add(w); } });
  expect([seen.size, built.size]).toEqual([TITLE_IDS.length, WONDER_IDS.length]);
}, 30_000);

describe("the first turns and the result", () => {
  test("everybody starts with a planet that nobody can take in the first chapter", () => {
    const c = Campaign.start(rngFrom(4), [["ann"], ["bob"], ["cat"], ["dan"]]);
    for (let i = 0; i < 4; i++) { expect(c.owned(i)).toHaveLength(1); expect(c.reach(i)).toContain(c.owned(i)[0]); for (let k = 0; k < 4; k++) if (k !== i) expect(c.reach(i)).not.toContain(c.owned(k)[0]); }
    c.state.chapter = 2; expect([0, 1, 2, 3].some((i) => c.reach(i).some((j) => c.state.planets[j].owner >= 0 && c.state.planets[j].owner !== i))).toBe(true);
  });
  test("the cards of three leaders never change because of somebody else", () => {
    const c = Campaign.start(rngFrom(6), [["ann"], ["bob"], ["cat"], ["dan"], ["eve"]]), had = c.state.sides.map((x) => [...x.leaders]);
    c.pickLeader(0, had[0][1]); c.state.sides.slice(1).forEach((x, i) => expect(x.leaders).toEqual(had[i + 1]));
    for (const l of had) expect(new Set(l).size).toBe(3);
  });
  test("a failed attack says how close it was, teaches something, and is easier the next time", () => {
    const c = start(); c.state.planets[4].owner = 1; c.state.sides[1].raids = 1; c.state.sides[0].orders[0] = 4; const names = c.state.sides[0].crew.map((x) => x.name), before = c.help(0, 5);
    turn(c, { ann: 4, bob: 4, cat: 2, dan: 3 }, ["bob", "cat", "dan", "ann"]);
    expect(c.state.aims).toContainEqual(expect.objectContaining({ side: 0, planet: 4, place: 4, how: "lost", by: 1 })); expect(c.state.aims).toContainEqual(expect.objectContaining({ side: 1, planet: 4, how: "held", by: 0 }));
    const sunk = c.state.news.find((n) => n.k === "sunk"); expect(sunk).toMatchObject({ side: 0, planet: 4 }); expect(names).toContain((sunk as { names: number[] }).names[0]);
    expect(c.state.news.some((n) => n.k === "lesson" && n.side === 0)).toBe(true); expect([c.help(0, 4), c.help(0, 5)]).toEqual([before + 1, before]);
  });
  test("the place you need is exactly the place that wins", () => {
    for (let place = 1; place <= 8; place++) for (const fleet of [false, true]) {
      const all = ["ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal"], c = Campaign.start(rngFrom(5), all.map((p) => [p])); for (const p of c.state.planets) { p.guest = ""; p.owner = -1; delete p.cradle; } for (const x of c.state.sides) x.leaders = [];
      c.state.planets[9].owner = 1; if (fleet) c.fly(0, 0, 9) || c.state.sides[0].orders.fill(9, 0, 1);
      const order = all.slice(1); order.splice(place - 1, 0, "ann"); turn(c, Object.fromEntries(all.map((p, i) => [p, i ? i : 9])), order);
      const aim = c.state.aims!.find((a) => a.side === 0)!; expect(aim.how, `${place} ${fleet} ${aim.need}`).toBe(place <= aim.need ? "won" : "lost");
    }
  });
  test("the end of a chapter adds up", () => {
    const c = Campaign.start(rngFrom(8), [["ann"], ["bob"], ["cat"]]); while (c.state.chapter === 1) turn(c, { ann: c.reach(0)[0], bob: c.reach(1)[0], cat: c.reach(2)[0] });
    const t = c.state.tally!; expect(t.chapter).toBe(1); t.sides.forEach((x, i) => { expect(x.before + x.gain).toBe(c.state.sides[i].stars); expect(Math.round(x.from.reduce((a, [, n]) => a + n, 0) * t.per)).toBe(x.gain); });
  });
});

test("the bell fixes the double vote and the leader even if the round changes both", () => {
  const c = start(), s = c.state;
  s.motion = "medal";
  s.sides.forEach((x, i) => { x.stars = [0, 0.4, 0.2, 0.3][i]; });
  c.vote(0, true); c.vote(1, false);
  c.setPlan(0, "feud", 1);
  s.choices = { ...home }; c.bell();
  expect(c.votes()).toEqual([2, 1]);
  const resumed = new Campaign(rngFrom(3), JSON.parse(JSON.stringify(s)));
  resumed.settle({ ann: 1, bob: 2, cat: 3, dan: 4 }, 0.5);
  expect(resumed.state.news).toContainEqual({ k: "council", motion: "medal", yes: true, side: 0 });
  expect(resumed.state.news).toContainEqual({ k: "plan", side: 0, foe: 1, plan: "feud", ok: true, n: s.rules.plans.feudLeader });
  expect(resumed.state.doubleVote).toBeUndefined();
});

test("a grudge cannot take goods from somebody who missed the game", () => {
  const c = start();
  c.setPlan(0, "feud", 1);
  c.setAway(1, true);
  const before = total(c, 1);
  turn(c, { ann: 0, cat: 2, dan: 3 });
  expect(total(c, 1)).toBe(before);
});
