import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { RoundOrder } from "../../../core/shared/round.ts";
import type { News } from "../../../core/shared/news.ts";
import { autoOrder } from "../port.ts";
import { WarSim } from "../sim.ts";

const ROUNDS = { one: { race: { name: "Race", laws: ["tiny", "huge", "coffee"], levels: ["a"] }, duel: { name: "Duel", laws: ["tiny", "dark", "rink"] } } };
/** A war with three people and one bot. `hears` says whether the ship runs. Every now and then the server restarts, when `restarts` says so. */
function war(hears: () => boolean, restarts = false, seed = 5) {
  const rng = rngFrom(seed), got: { names: Record<string, string>; list: News[] }[] = [];
  let sim!: WarSim, asked: RoundOrder | null = null, over = false;
  const make = () => {
    sim = new WarSim({ rng, rounds: ROUNDS, ask: (r) => { asked = r; }, say: (to, id, what) => { const w = what as { k: string; names: Record<string, string>; list: News[] }, me = sim; if (w.k !== "news") return; const ok = hears(); if (ok) got.push(JSON.parse(JSON.stringify(w))); me.onHeard(to, id, ok ? { ok: true } : null); } });
    sim.onResult = () => { over = true; };
  };
  make();
  sim.setBots(1);
  for (const n of ["ann", "bob", "cat"]) sim.addPlayer(n, n.toUpperCase());
  sim.setMode("short"); sim.setLevel("alone"); sim.startMatch();
  const run = (seconds: number, until = () => over) => {
    let done = "", at = 0;
    for (let i = 0; i < seconds * 10 && !until(); i++) {
      if (i % 5 === 0) for (const id of ["ann", "bob", "cat"]) { const x = sim.state.players.get(id)?.inGame && autoOrder(sim, id, rng); if (x) sim.order(id, x); }
      const r = asked;
      if (r && r.id !== done && (at += 0.1) > 9) { at = 0; done = r.id; sim.onRound({ id: r.id, players: [...r.people, ...r.bots].map((p) => ({ p, v: rng() })).sort((a, b) => a.v - b.v).map(({ p }, i) => ({ id: p.id, name: p.name, bot: p.id.startsWith("bot"), team: 0, place: i + 1, score: 0, wins: 0, falls: 1 })) }); }
      sim.tick(0.1);
      if (restarts && i % 4000 === 3999) { const saved = JSON.parse(JSON.stringify(sim.unsaved() ?? { now: null })); if (saved.now) { make(); sim.restore(saved); for (const n of ["ann", "bob", "cat"]) sim.addPlayer(n, n.toUpperCase()); } }
    }
  };
  return { get sim() { return sim; }, got, run, rest: (seconds: number) => run(seconds, () => false), all: () => got.flatMap((g) => g.list) };
}

test("a war tells what everybody did, once, and a prize for each at the end", () => {
  const w = war(() => true);
  w.run(30000);
  const story = (w.sim as unknown as { story: { ids: string[]; counts: { laws: number; taken: number }[] } }).story, all = w.all(), n = (k: string, id: string) => all.filter((q) => q.k === k && q.who.includes(id)).length;
  w.rest(1);
  for (const id of ["ann", "bob", "cat"]) {
    const c = story.counts[story.ids.indexOf(id)];
    expect([n("law", id), n("planet", id)]).toEqual([c.laws, c.taken]);
    expect(w.all().filter((q) => q.k === "prize" && q.who[0] === id).length).toBeGreaterThan(0);
  }
  expect(new Set(w.all().map((q) => q.n)).size).toBe(w.all().length);
  expect(w.all().every((q) => q.title && q.who.every((id) => !id.startsWith("bot")))).toBe(true);
  expect(w.got[0]).toMatchObject({ list: [] });
  expect(w.got[0].names).toEqual({ ann: "ANN", bob: "BOB", cat: "CAT" });
  expect(w.sim.courier.post.list).toEqual([]);
});
test("nothing gets lost when the ship starts late and the server restarts", () => {
  let runs = false;
  const w = war(() => runs, true);
  w.run(30000);
  expect(w.got).toHaveLength(0);
  const kept = w.sim.courier.post.list.length;
  expect(kept).toBeGreaterThan(5);
  // The war is over and everybody is back in the menu. Then somebody starts the ship.
  w.sim.toLobby();
  const saved = JSON.parse(JSON.stringify(w.sim.unsaved()));
  runs = true;
  w.sim.restore(saved);
  w.rest(20);
  expect(new Set(w.all().map((q) => q.n)).size).toBe(kept);
  expect(w.sim.courier.post.list).toEqual([]);
});
