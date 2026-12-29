import { describe, expect, it } from "vitest";
import type { News } from "../../../core/shared/news.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { RoundOrder } from "../../../core/shared/round.ts";
import { layFinale } from "../campaign-finale.ts";
import { CampaignSim, type Seen } from "../campaign-sim.ts";
import { newStory, note, prizes } from "../campaign-story.ts";
import { makeSectors } from "../campaign.ts";
import { defaultContent } from "../library.ts";
import { SIZE } from "../map.ts";
import { resolve, type Claim } from "../resolve.ts";
import { BUILD, linked, powerCache, reach, type World } from "../rules.ts";
import { playCampaign } from "../training/campaign.ts";

const BIG = { deep: { long: { name: "Long", laws: [], big: 330 } }, flare: { conquest: { name: "Itself", laws: [], big: 420 }, small: { name: "Itself too", laws: [] } } };
const GAMES = { ko: { one: { name: "One", laws: ["tiny", "huge", "coffee"] } }, pump: { two: { name: "Two", laws: [] } } };
/** A campaign with these people. Everybody else is a bot. */
function begin(people = ["ann", "bob", "cas"], opts: { bots?: number; seed?: number; rounds?: boolean; big?: boolean; say?: (sim: CampaignSim, id: string, ranking: string[]) => void; set?: Record<string, unknown>; mode?: Record<string, unknown> } = {}) {
  const content = defaultContent(), asked: RoundOrder[] = [], told: [string, string, any][] = [];
  Object.assign(content.campaign.main, opts.set);
  Object.assign(content.modes.evening, { countdown: 0 }, opts.mode);
  const sim: CampaignSim = new CampaignSim({ content, say: opts.say && ((_to, id, what) => { const { ranking } = what as { ranking?: string[] }; if (ranking) opts.say!(sim, id, ranking); }), rng: rngFrom(opts.seed ?? 3), ask: opts.rounds ? (r) => { asked.push(r); } : undefined, rounds: opts.big ? { ...GAMES, ...BIG } : GAMES, tell: (id, type, data) => told.push([id, type, data]) });
  sim.setBots(0);
  for (const id of people) sim.addPlayer(id, id);
  sim.setMode("evening"); sim.setLevel("ember"); sim.setBots(opts.bots ?? 1);
  sim.startMatch(); run(sim, 0.2);
  return { sim, asked, told, s: sim.state, camp: () => sim.camp!.state };
}
const run = (sim: CampaignSim, seconds: number, dt = 0.05) => { for (let t = 0; t < seconds; t += dt) sim.tick(dt); };
const seatOf = (sim: CampaignSim, id: string) => sim.state.seats.indexOf(id);
const ready = (sim: CampaignSim, ...ids: string[]) => { for (const id of ids) sim.order(id, { k: "end" }); };
/** Everybody is done with this round, the bots too. */
const round = (sim: CampaignSim, ...ids: string[]) => { const { serial } = sim.state; ready(sim, ...ids); for (let t = 0; t < 60 && sim.state.serial === serial && sim.stage === "plan"; t += 0.05) sim.tick(0.05); };
const until = (sim: CampaignSim, stage: string, seconds = 400) => { for (let t = 0; t < seconds && sim.stage !== stage; t += 0.05) sim.tick(0.05); expect(sim.stage).toBe(stage); };

it("the TV leaves a paused campaign quiet and uses the next match's public clock", () => {
  const { sim } = begin();
  sim.stage = "wait";
  expect(sim.tvCue()).toBe("quiet");
  sim.toLobby(); sim.setMode("suns"); sim.startMatch();
  sim.state.clock = 30;
  expect(sim.tvCue()).toBeUndefined();
  sim.state.clock = 6;
  expect(sim.tvCue()).toBe("action");
});

describe("the rules of the board in a campaign", () => {
  it("nobody can enter a Capital, or the systems next to it", () => {
    const { sim } = begin(), w = sim.worldOf(sim.draftOf("ann")!), b = w.board, core = [...Array(SIZE).keys()].find((i) => b.owner[i] === 2 && b.build[i] & BUILD.CORE)!, next = linked(b, core)[0];
    b.owner[next] = 1; b.ship[next] = 4; b.done[next] = 0;
    expect(reach(w, next, powerCache(w)).has(core)).toBe(false);
    b.build[core] &= ~BUILD.CORE;
    expect(reach(w, next, powerCache(w)).has(core)).toBe(true);
  });
  it("somebody can pick the new rule at any moment", () => {
    // The computer looks four times per second, so some of these are just before that.
    for (let ticks = 0; ticks < 6; ticks++) {
      const { sim, camp } = begin(["ann"], { bots: 1, set: { chapter: 1, twist: 30 } }), s = camp();
      Object.assign(s, { phase: "twist", offer: ["pacts", "goals"], chooser: 0 }); (sim as any).begin("twist");
      run(sim, 5); for (let i = 0; i < ticks; i++) sim.tick(0.05);
      expect(sim.order("ann", { k: "twist", twist: "goals" })).toBe(true);
      run(sim, 1);
      expect([sim.stage, camp().twists]).toEqual(["plan", ["goals"]]);
    }
  });
  it("whoever is strong wins an even fight, and the finishing order breaks ties", () => {
    const { sim } = begin(["ann", "bob", "cas"], { bots: 0 }), owned = (w: World, o: number) => [...Array(SIZE).keys()].filter((i) => w.board.owner[i] === o);
    const fight = (strong: number[], rank: number[]) => {
      const w = sim.worldOf(sim.draftOf("ann")!), at = [...Array(SIZE).keys()].find((i) => w.board.land[i] && !w.board.owner[i] && linked(w.board, i).length && linked(w.board, i).every((j) => !w.board.owner[j]))!;
      const claims: Claim[] = [1, 2].map((by) => ({ by, from: owned(w, by)[0], to: at, strength: 2 }));
      resolve(w, claims, { strong: (o) => strong.includes(o), rank: (o) => rank[o - 1] });
      return w.board.owner[at];
    };
    expect(fight([2], [0, 0])).toBe(2);
    expect(fight([1], [5, 0])).toBe(1);
    expect(fight([], [1, 0])).toBe(2);
    expect(fight([], [0, 1])).toBe(1);
  });
  it("every sector is one piece, and they are about as large as each other", () => {
    for (const n of [4, 6, 10, 12]) {
      const { sim } = begin(["ann"], { bots: n - 1 }), b = sim.world.board, { at, sector } = makeSectors(b, n, rngFrom(n)), sizes = at.map((_, k) => sector.filter((x) => x === k).length);
      expect(at.length).toBe(n);
      expect(Math.max(...sizes)).toBeLessThan(Math.min(...sizes) * 1.6);
      at.forEach((_, k) => { const mine = sector.flatMap((x, i) => (x === k ? [i] : [])), seen = new Set([mine[0]]), queue = [mine[0]]; for (const i of queue) for (const j of linked(b, i)) if (sector[j] === k && !seen.has(j)) { seen.add(j); queue.push(j); } expect(seen.size).toBe(mine.length); });
    }
  });
});

describe("a round", () => {
  it("helps the half with the fewest stars, but only from the second chapter", () => {
    const { sim, camp } = begin(["ann", "bob", "cas"], { set: { aid: 10 } }), c = sim.camp!, w = {} as World, got = () => [0, 1, 2, 3].map((i) => c.yields(w, i, new Set()));
    [9, 2, 5, 1].forEach((stars, i) => { camp().empires[i].stars = stars; });
    expect(got().every((g) => g.minerals === 0 && g.science === 0)).toBe(true);
    camp().chapter = 2;
    expect(got().map((g) => g.minerals)).toEqual([0, 10, 0, 10]); expect(got().map((g) => g.science)).toEqual([0, 5, 0, 5]);
    // Nobody is behind when everybody has the same.
    for (const e of camp().empires) e.stars = 4;
    expect(got().some((g) => g.minerals > 0)).toBe(false);
  });
  it("has a game every second time, and the best third fights stronger", () => {
    const { sim, asked, camp } = begin(["ann", "bob", "cas"], { rounds: true });
    round(sim, "ann", "bob", "cas");
    expect(sim.stage).toBe("plan");
    expect(camp().turn).toBe(2);
    round(sim, "ann", "bob", "cas"); until(sim, "bell", 1); run(sim, 5);
    expect(asked.length).toBe(1);
    expect(asked[0].people.length).toBe(3); expect(asked[0].bots.length).toBe(1);
    sim.onRound({ id: asked[0].id, room: "here" } as never); until(sim, "play", 5);
    const order = ["bob", "ann", "cas"];
    sim.onRound({ id: asked[0].id, players: order.map((id, i) => ({ id, name: id, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) } as never);
    run(sim, 0.1);
    expect(sim.stage).toBe("result");
    expect(camp().strong).toEqual([seatOf(sim, "bob"), seatOf(sim, "ann")]);
    expect(camp().writer).toBe(seatOf(sim, "cas"));
    const { writes } = camp(), law = camp().cards[0];
    if (law) { expect(sim.order("ann", { k: "law", law, title: "No" })).toBe(false); expect(sim.order("cas", { k: "law", law, title: "Mine" })).toBe(true); expect(camp().sectors[writes].laws[0].title).toBe("Mine"); }
    until(sim, "plan", 12);
    expect(camp().turn).toBe(3);
    expect(camp().strong).toEqual([]);
  });
  it("goes on with dice when no answer comes", () => {
    const { sim } = begin(["ann", "bob", "cas"], { rounds: true, set: { every: 1, round: 10 } });
    round(sim, "ann", "bob", "cas"); until(sim, "play", 30); until(sim, "result", 300);
    expect(sim.last!.dice).toBe(true);
  });
  it("minerals pay for improvements, and energy for fleets", () => {
    const { sim } = begin(), d = sim.draftOf("ann")!, before = [d.energy, d.minerals!], o = seatOf(sim, "ann") + 1;
    const at = [...Array(SIZE).keys()].find((i) => d.owners[i] === o && sim.order("ann", { k: "build", what: "shield", at: i }));
    expect(at).toBeDefined();
    expect(d.energy).toBe(before[0]); expect(d.minerals!).toBeLessThan(before[1]);
    expect(sim.order("ann", { k: "undo" })).toBe(true);
    expect(d.minerals).toBe(before[1]);
  });
});

describe("which game", () => {
  it("is never Flare itself, and everything is played before something comes back", () => {
    const { sim, camp } = begin(["ann", "bob", "cas"], { big: true }), c = sim.camp!;
    expect(camp().games).toEqual(["ko/one", "pump/two"]); expect(camp().bigs).toEqual(["deep/long"]);
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) { const host = i % camp().sectors.length, { game } = camp().sectors[host]; seen.push(game); c.countGame(game); c.played(host, { 0: 1, 1: 2, 2: 3 }); }
    for (let i = 0; i < 12; i += 2) expect(new Set(seen.slice(i, i + 2)).size).toBe(2);
  });
  it("takes minutes at the end of every second chapter, without laws, wherever people fight", () => {
    const { sim, camp } = begin(["ann", "bob", "cas"], { big: true }), c = sim.camp!, inside = sim as unknown as { prepare(): void };
    for (const x of camp().sectors) x.laws = [{ law: "tiny", title: "x", by: "0" }];
    const at = (chapter: number, turn: number) => { Object.assign(camp(), { chapter, turn }); return c.big; };
    expect([at(1, 6), at(2, 4), at(2, 6), at(3, 6), at(4, 6)]).toEqual(["", "", "deep/long", "", "deep/long"]);
    inside.prepare(); expect(sim.trip.now).toMatchObject({ game: "deep/long", laws: [], seconds: 330 });
    at(1, 6); inside.prepare(); expect(sim.trip.now).toMatchObject({ laws: ["tiny"], seconds: 180 });
  });
});

describe("the ship", () => {
  const ship = (points: object) => ({ perks: { speed: 0, attack: 0, defence: 0, supply: 0, mood: 0, ...points }, paint: ["#ff0000"] });
  const chapter = (sim: CampaignSim, ...ids: string[]) => { for (let i = 0; i < 6; i++) round(sim, ...ids); expect(sim.stage).toBe("chapter"); };
  it("hears once who did best in a chapter, and brings at most two of something", () => {
    const said: [string, string[]][] = [], { sim, camp } = begin(["ann", "bob", "cas"], { set: { every: 20 }, say: (_s, id, ranking) => said.push([id, ranking]) });
    chapter(sim, "ann", "bob", "cas"); run(sim, 0.2);
    expect(said.length).toBe(1); expect([...said[0][1]].sort()).toEqual(["ann", "bob", "cas"]);
    const got = sim.got!, best = said[0][1].map((id) => got[seatOf(sim, id)].total); expect(best).toEqual([...best].sort((a, b) => b - a));
    const a = seatOf(sim, "ann"), b = seatOf(sim, "bob"), before = [camp().empires[a].minerals, sim.state.players.get("bob")!.energy];
    sim.onHeard("ship", said[0][0], { ships: { ann: ship({ defence: 5, supply: 5 }), bob: ship({ speed: 1 }) } }); run(sim, 0.2);
    expect([camp().empires[a].minerals, sim.state.players.get("bob")!.energy]).toEqual([before[0] + 2, before[1] + 1]);
    expect((JSON.parse(sim.state.campaign!) as Seen).ship!.gifts[b]).toEqual({ by: "bob", kind: "energy", n: 1 });
    sim.onHeard("ship", said[0][0], { ships: { ann: ship({ mood: 5 }) } }); expect(camp().empires[a].minerals).toBe(before[0] + 2);
  });
  it("may answer late, also while people plan", () => {
    let id = ""; const { sim } = begin(["ann", "bob", "cas"], { set: { every: 20, chapter: 2, twist: 5 }, say: (_s, i) => { id = i; } });
    chapter(sim, "ann", "bob", "cas"); until(sim, "plan", 20);
    const a = seatOf(sim, "ann"), { minerals } = sim.purse(a);
    sim.onHeard("ship", id, { ships: { ann: ship({ supply: 5 }) } }); expect(sim.purse(a).minerals).toBe(minerals + 2);
  });
});

describe("the news for home planets", () => {
  /** The ship may start late. Every `again` rounds the server restarts. */
  const whole = (late: boolean, again = 1e9) => {
    const rng = rngFrom(8), content = defaultContent(), got: { k: string; names: Record<string, string>; list: News[]; laws?: { by: string; name: string; title: string }[] }[] = [], who = ["ann", "bob", "cas"];
    Object.assign(content.campaign.main, { every: 1, wondersFrom: 1, round: 5, shortRound: 5, act: 10, chapter: 2, twist: 2, result: 1, bell: 1, bigEvery: 0 }); Object.assign(content.modes.evening, { countdown: 0, chapters: 2, acts: 2, turnTime: 4 });
    let sim!: CampaignSim, order: RoundOrder | null = null, runs = !late;
    const make = () => { sim = new CampaignSim({ content, rng, rounds: GAMES, ask: (o) => { order = o; }, say: (to, id, what) => { if (!runs) return; got.push(JSON.parse(JSON.stringify(what))); sim.onHeard(to, id, (what as { k: string }).k === "news" ? { ok: true } : { ships: {} }); } }); };
    make(); sim.setBots(0); for (const id of who) sim.addPlayer(id, id.toUpperCase());
    sim.setMode("evening"); sim.setLevel("ember"); sim.setBots(2); sim.startMatch(); run(sim, 0.2);
    // Nobody here plans anything, so Ann gets a sector to begin with.
    const { sector } = sim.camp!.state, a = seatOf(sim, "ann") + 1, b = sim.state, home = sector[[...Array(SIZE).keys()].find((i) => b.owners[i] === a && b.builds[i] & BUILD.CORE)!];
    for (let i = 0; i < SIZE; i++) if (sector[i] === home && b.land[i] && !b.owners[i]) b.owners[i] = a;
    let rounds = 0;
    for (let t = 0; t < 3000 && sim.stage !== "over"; t += 0.05) {
      sim.tick(0.05);
      if (order) {
        const o: RoundOrder = order; order = null;
        sim.onRound({ id: o.id, players: [...o.people, ...o.bots].map((p) => ({ p, v: rng() })).sort((x, y) => x.v - y.v).map(({ p }, i) => ({ id: p.id, name: p.name, bot: p.id.startsWith("bot"), team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) });
        if (++rounds % again === 0) { run(sim, 3); const saved = JSON.parse(JSON.stringify(sim.unsaved() ?? null)); if (saved?.now) { make(); sim.restore(saved); for (const id of who) { sim.addPlayer(id, id.toUpperCase()); sim.enter(id); } } }
      }
    }
    expect(sim.stage).toBe("over");
    const { story } = sim;
    if (late) { sim.toLobby(); const saved = JSON.parse(JSON.stringify(sim.unsaved())); make(); sim.restore(saved); runs = true; }
    run(sim, 30);
    return { got, story, sim, news: got.filter((g) => g.k === "news"), all: got.flatMap((g) => (g.k === "news" ? g.list : [])) };
  };
  it("has every law once, the sectors, the winners and a prize for everybody", () => {
    const { got, story, sim, news, all } = whole(false), of = (k: string, id: string) => all.filter((n) => n.k === k && n.who.includes(id));
    expect(news[0]).toMatchObject({ names: { ann: "ANN", bob: "BOB", cas: "CAS" }, list: [] });
    for (const id of ["ann", "bob", "cas"]) { expect(of("law", id).length).toBe(story.counts[story.ids.indexOf(id)].laws); expect(of("prize", id).length).toBeGreaterThan(0); }
    expect(all.some((n) => n.k === "law")).toBe(true); expect(of("planet", "ann").length).toBeGreaterThan(0);
    expect(new Set(all.map((n) => n.n)).size).toBe(all.length);
    expect(all.every((n) => n.title && n.title.length <= 40 && n.text.length <= 120 && n.who.every((id) => !id.startsWith("bot")))).toBe(true);
    expect((JSON.parse(sim.state.campaign!) as Seen).homes).toBe(true);
    // The museum hears who wrote what, but never about bots.
    const last = got.filter((g) => g.k === "chapter").at(-1)!;
    expect(Object.keys(last.names).sort()).toEqual(["ann", "bob", "cas"]);
    expect(last.laws!.length).toBeGreaterThan(0); expect(last.laws!.every((l) => ["ANN", "BOB", "CAS"].includes(l.name) && l.by.toUpperCase() === l.name)).toBe(true);
  });
  it("keeps everything when the ship starts after the end and the server restarted", () => {
    const { story, all, sim } = whole(true, 3);
    expect(all.filter((n) => n.k === "law").length).toBe(["ann", "bob", "cas"].reduce((t, id) => t + story.counts[story.ids.indexOf(id)].laws, 0));
    expect(all.filter((n) => n.k === "prize").length).toBeGreaterThanOrEqual(3);
    expect(new Set(all.map((n) => n.n)).size).toBe(all.length);
    expect(sim.courier.post.list).toEqual([]);
  });
});

describe("laws", () => {
  it("tell the game who wrote them, so that a silent movie has a judge", () => {
    const { sim, asked, camp } = begin(["ann", "bob"], { rounds: true, bots: 2, set: { every: 1 } }), ann = seatOf(sim, "ann"), bot = sim.people.findIndex((p) => p.bot);
    for (const x of camp().sectors) x.laws = [{ law: "silent", title: "Shh", by: `${ann}` }, { law: "cuffs", title: "Together", by: `${bot}` }];
    ready(sim, "ann", "bob"); for (let t = 0; t < 60 && !asked.length; t += 0.05) sim.tick(0.05);
    expect(asked[0].laws).toEqual(["silent", "cuffs"]);
    expect(asked[0].written).toEqual([{ law: "silent", title: "Shh", by: "ann", name: "ann" }, { law: "cuffs", title: "Together", by: sim.people[bot].id, name: sim.people[bot].name }]);
    expect(asked[0].people.map((p) => p.id)).toContain("ann");
  });
});

describe("the finale", () => {
  it("starts with the same two places for everybody, which no other Capital has", () => {
    for (const n of [4, 7, 12]) {
      const { sim } = begin(["ann"], { bots: n - 1, seed: n }), b = sim.world.board;
      // One empire has nearly everything.
      for (let i = 0; i < SIZE; i++) if (b.land[i] && b.owner[i] && b.owner[i] !== 1 && !(b.build[i] & BUILD.CORE)) b.owner[i] = 1;
      const { state } = layFinale(b, n, 4, 60, rngFrom(n), { places: 2, fleets: 3 }), homes = state.nodes.filter((v) => v.home), doors = homes.flatMap((h) => h.next);
      expect(new Set(doors).size).toBe(2 * n);
      homes.forEach((h) => expect(h.next.map((k) => state.nodes[k].owner)).toEqual([h.owner, h.owner]));
      expect(homes.map((h) => state.nodes.filter((v) => !v.home && v.owner === h.owner).length)).toEqual(homes.map(() => 2));
      const more = layFinale(b, n, 4, 60, rngFrom(n), { places: 3, fleets: 3 }).state;
      expect(more.nodes.filter((v) => !v.home && v.owner === 0).length).toBeLessThanOrEqual(3);
    }
  });
  it("never plays the same game twice in a row", () => {
    const { sim } = begin(), inside = sim as unknown as { front: object | null; last: { game: string }; prepare(): void };
    inside.front = {};
    for (let i = 0, before = "ko"; i < 20; i++) { inside.last = { game: before }; inside.prepare(); expect(sim.trip.now!.game).not.toBe(before); before = sim.trip.now!.game; }
  });
});

describe("people", () => {
  it("wait for each other when too few are here, and get their empire back", () => {
    const { sim, camp } = begin(["ann", "bob", "cas", "dee"], { bots: 0 }), seat = seatOf(sim, "ann");
    for (const id of ["ann", "bob", "cas"]) sim.removePlayer(id);
    run(sim, 10); expect(sim.stage).toBe("plan");
    run(sim, 8); expect(sim.stage).toBe("wait");
    const { turn } = camp(); run(sim, 60); expect(camp().turn).toBe(turn);
    expect(sim.call()!.who.sort()).toEqual(["ann", "bob", "cas"]);
    for (const id of ["ann", "bob"]) { sim.addPlayer(id, id); sim.enter(id); }
    run(sim, 0.3);
    expect(sim.stage).toBe("plan");
    expect(seatOf(sim, "ann")).toBe(seat);
  });
  it("keep playing with half after a long wait, but need two thirds at the next pause", () => {
    const { sim } = begin(["a", "b", "c", "d", "e", "f"], { bots: 0 });
    for (const id of ["d", "e", "f"]) sim.removePlayer(id);
    run(sim, 18);
    expect(sim.stage).toBe("wait");
    sim.unsaved();
    run(sim, 10 * 60, 1);
    expect(JSON.parse(sim.state.campaign!)).toMatchObject({ stage: "wait", need: 4, waited: 10 });
    const saved = JSON.parse(JSON.stringify(sim.unsaved()!));
    const next = new CampaignSim({ content: sim.content, rng: rngFrom(9), rounds: GAMES });
    next.setBots(0); next.restore(saved);
    const join = (id: string) => { next.addPlayer(id, id); next.enter(id); };
    for (const id of ["a", "b", "c"]) join(id);
    run(next, 9 * 60, 1);
    expect(JSON.parse(next.state.campaign!)).toMatchObject({ stage: "wait", need: 4, waited: 19 });
    run(next, 60 + 18, 1);
    expect(JSON.parse(next.state.campaign!)).toMatchObject({ stage: "plan", are: 3, camp: { small: true } });
    next.removePlayer("c"); run(next, 18);
    join("c"); run(next, 21 * 60, 1);
    expect(JSON.parse(next.state.campaign!)).toMatchObject({ stage: "wait", need: 4, are: 3, camp: { small: true } });
    join("d"); run(next, 1);
    expect(JSON.parse(next.state.campaign!)).toMatchObject({ stage: "plan", are: 4, camp: { small: false } });
  });
  it("vote on the length together, and nobody decides alone", () => {
    const { sim, camp } = begin();
    expect(sim.order("ann", { k: "length", chapters: 6 })).toBe(true); expect(camp().chapters).toBe(4);
    sim.order("bob", { k: "length", chapters: 6 }); expect(camp().chapters).toBe(6);
  });
  it("can stop by accident, and the host can go on with it", () => {
    const { sim, camp } = begin();
    round(sim, "ann", "bob", "cas");
    sim.toLobby(); expect(sim.camp).toBeNull(); sim.state.players.get("ann")!.host = true;
    expect(sim.order("ann", { k: "revive" })).toBe(true); run(sim, 0.3);
    expect(camp().turn).toBe(2); expect(sim.stage).toBe("plan");
  });
  it("take over a bot when they join later", () => {
    const { sim } = begin(["ann", "bob"], { bots: 3 });
    sim.addPlayer("eve", "eve"); sim.enter("eve"); run(sim, 0.1);
    const seat = seatOf(sim, "eve");
    expect(seat).toBeGreaterThanOrEqual(0); expect(sim.people[seat]).toMatchObject({ id: "eve", bot: false });
    expect(sim.state.seats.length).toBe(sim.people.length);
  });
});

describe("saving", () => {
  it("saves the final result even one second after saving the last battle", () => {
    const { sim } = begin(["a", "b"], { bots: 0, mode: { chapters: 1, acts: 1 }, set: { rounds: 1, chapter: 0, act: 3 } });
    round(sim, "a", "b"); until(sim, "finale");
    // Save once as the countdown ends, then at every tick of a three-second act.
    run(sim, 12, 1); sim.unsaved();
    sim.tick(1); sim.unsaved();
    sim.tick(1); expect(sim.unsaved()).toMatchObject({ now: { stage: "finale" } });
    sim.tick(1); expect(sim.stage).toBe("over");
    const result = sim.unsaved();
    expect(result).toMatchObject({ now: { stage: "over" } });
    const next = new CampaignSim({ content: sim.content, rng: rngFrom(99), rounds: GAMES });
    next.restore(JSON.parse(JSON.stringify(result))); run(next, 1);
    expect([next.stage, next.state.winner]).toEqual(["over", sim.state.winner]);
    expect(next.front!.state).toEqual(sim.front!.state);
  });
  it("goes on exactly where it was after a restart, also with a plan that is half done", () => {
    const { sim, camp } = begin();
    round(sim, "ann", "bob", "cas");
    const o = seatOf(sim, "ann") + 1, d = sim.draftOf("ann")!;
    [...Array(SIZE).keys()].find((i) => d.owners[i] === o && sim.order("ann", { k: "build", what: "ship1", at: i } as never));
    run(sim, 2.2);
    const saved = JSON.parse(JSON.stringify(sim.unsaved()!)), was = JSON.stringify(camp()), plan = [...d.ships], owners = [...sim.state.owners];
    const next = new CampaignSim({ content: sim.content, rng: rngFrom(9), rounds: GAMES });
    next.setBots(0); next.restore(saved); run(next, 0.2);
    expect(next.stage).toBe("wait");
    for (const id of ["ann", "bob", "cas"]) { next.addPlayer(id, id); next.enter(id); }
    run(next, 0.2);
    expect(next.stage).toBe("plan");
    expect(JSON.stringify(next.camp!.state)).toBe(was);
    expect([...next.state.owners]).toEqual(owners);
    expect(next.draftOf("ann")!.ships).toEqual(plan);
    round(next, "ann", "bob", "cas");
    expect(next.stage).toBe("bell");
  });
  it("ignores what it does not understand", () => { const sim = new CampaignSim({ content: defaultContent(), rng: rngFrom(1) }); for (const x of [null, {}, { now: { v: 9 } }]) sim.restore(x); expect(sim.camp).toBeNull(); });
});

describe("secrets, pacts and wonders", () => {
  it("a secret goal is only told to its owner", () => {
    const { sim, told, camp } = begin();
    camp().twists.push("goals"); expect(sim.order("ann", { k: "goal", goal: "hold" })).toBe(true); run(sim, 0.3);
    const seen = JSON.parse(sim.state.campaign!) as Seen;
    expect(seen.camp.empires.every((e) => e.goal === "")).toBe(true);
    expect(told.filter(([, k]) => k === "mine").filter(([, , m]) => m.goal === "hold").every(([id]) => id === "ann")).toBe(true);
  });
  it("friends can't attack each other, and breaking a pact costs stars", () => {
    const { sim, camp } = begin(), a = seatOf(sim, "ann"), b = seatOf(sim, "bob");
    camp().twists.push("pacts"); camp().empires[a].stars = 10;
    sim.order("ann", { k: "offer", to: b, pact: true }); expect(sim.order("bob", { k: "answer", id: sim.offers[0].id, yes: true })).toBe(true);
    expect(sim.world.team(a + 1)).toBe(sim.world.team(b + 1)); expect(sim.world.team(a + 1)).toBeGreaterThan(0);
    expect(sim.order("ann", { k: "break", with: b })).toBe(true);
    expect(camp().empires[a].stars).toBeLessThan(10); expect(camp().empires[b].stars).toBeGreaterThan(0); expect(camp().pacts).toEqual([]);
  });
  it("a deal moves goods both ways, and never what somebody doesn't have", () => {
    const { sim, camp } = begin(), b = seatOf(sim, "bob"), a = seatOf(sim, "ann");
    camp().chapter = 2;
    const [x, y] = [sim.purse(a), sim.purse(b)];
    expect(sim.order("ann", { k: "offer", to: b, give: ["minerals", 999] as never, want: null })).toBe(false);
    sim.order("ann", { k: "offer", to: b, give: ["minerals", 5], want: ["energy", 3] }); sim.order("bob", { k: "answer", id: sim.offers[0].id, yes: true });
    expect(sim.purse(a)).toEqual({ ...x, minerals: x.minerals - 5, energy: x.energy + 3 }); expect(sim.purse(b)).toEqual({ ...y, minerals: y.minerals + 5, energy: y.energy - 3 });
  });
  it("every part of a wonder makes the next one more expensive", () => {
    const { sim, camp } = begin(), a = seatOf(sim, "ann"), c = sim.camp!;
    camp().chapter = 3; const at = c.wonderSites(sim.world.board, a)[0], first = c.wonderCost(sim.world.board, a).minerals;
    expect(sim.order("ann", { k: "raise", at })).toBe(false);
    camp().empires[a].science = 99; camp().empires[a].minerals = 99; sim.draftOf("ann")!.minerals = 99; sim.draftOf("ann")!.energy = 99;
    expect(sim.order("ann", { k: "raise", at })).toBe(true);
    expect(camp().wonders[at]).toBe(1); expect(c.wonderCost(sim.world.board, a).minerals).toBeGreaterThan(first);
  });
});

describe("the graphs", () => {
  it("of a campaign of weeks stay small, with every end of a chapter", () => {
    const ids = Array.from({ length: 12 }, (_, i) => `player-number-${i}`), s = newStory(ids), of = (v: number) => ids.map(() => v);
    note(s, 0, 0, of(1), of(0));
    for (let c = 1; c <= 40; c++) for (let t = 1; t <= 20; t++) note(s, c, t, of(c), of(c * 100 + t));
    expect(s.rounds.length).toBeLessThanOrEqual(121); expect(s.stars.length).toBe(s.rounds.length + 1); expect(s.systems.length).toBe(s.rounds.length + 1);
    for (let c = 1; c <= 40; c++) expect(s.rounds.some(([x, t], i) => x === c && t === 20 && s.stars[i + 1][0] === c * 100 + 20)).toBe(true);
    for (let i = 0; i < 120; i++) s.games.push({ game: "minigames/bitterbal", chapter: 1, turn: 2, big: false, places: of(12) });
    expect(JSON.stringify(s).length).toBeLessThan(40_000);
  });
});

describe("a whole campaign", () => {
  it("ends with two winners, and everybody still has a home", () => {
    const r = playCampaign({ empires: 6, seed: 5, chapters: 3 });
    expect(r.emperor).toBeGreaterThanOrEqual(0); expect(r.standing).toBeGreaterThanOrEqual(0);
    expect(r.stars[r.emperor]).toBe(Math.max(...r.stars));
    expect(Math.min(...r.systems)).toBeGreaterThan(1);
    expect(r.sim.state.winner).toMatch(/won/);
    // Everything for the graphs is there, and it survives a restart.
    const seen = JSON.parse(r.sim.state.campaign!) as Seen, s = seen.story!, all = prizes(s, s.ids, (g) => g);
    expect(s.rounds.length).toBe(18); expect(s.stars.length).toBe(19); expect(s.stars.at(-1)).toEqual(r.stars); expect(s.systems.at(-1)).toEqual(r.systems);
    expect(s.crowns.length).toBeGreaterThan(20); expect(s.acts.length).toBe(4); expect(s.games.length).toBeGreaterThanOrEqual(9);
    expect(new Set(all.map((p) => p.id)).size).toBe(6); expect(JSON.stringify([s, all])).not.toMatch(/null|NaN|undefined/);
    const next = new CampaignSim({ content: defaultContent(), rng: rngFrom(1) });
    next.restore(JSON.parse(JSON.stringify(r.sim.unsaved()))); run(next, 1);
    expect([next.stage, next.state.phase, next.state.winner]).toEqual(["over", "results", r.sim.state.winner]);
    expect((JSON.parse(next.state.campaign!) as Seen).story).toEqual(s);
    // Whoever comes back sees their own part of it, and somebody new looks on.
    const back = s.ids[2]; next.addPlayer(back, back); next.addPlayer("new", "new"); next.enter("new"); run(next, 1);
    expect(next.state.players.get(back)!.inGame).toBe(true); expect(next.state.seats[2]).toBe(back); expect([...next.state.seats]).not.toContain("new");
    next.removePlayer(back); run(next, 1); expect(next.stage).toBe("over"); next.addPlayer(back, back); expect(next.state.seats[2]).toBe(back);
    next.toLobby(); expect(next.state.campaign).toBeUndefined();
  }, 30_000);
});
