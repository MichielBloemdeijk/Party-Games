import { expect, test } from "vitest";
import { places, unpack, type Film } from "../film.ts";
import { forecast, options, threats } from "../forecast.ts";
import { AROUND, LAND, SIZE, distance, isOpen } from "../map.ts";
import { BUILD, WRECK } from "../rules.ts";
import type { Fx } from "../schema.ts";
import { FlareSim } from "../sim.ts";
import { DOUBT, burst, burstOf, fireOf, lightable } from "../suns.ts";
import game from "../game.json" with { type: "json" };
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 30, MIDDLE = SIZE >> 1;
/** A match of bots only, played until the end. */
function match(seed: number, bots: number, mode = "suns") {
  const films: Film[] = [], sim = new FlareSim({ rng: rngFrom(seed), emit: (f: Fx) => { if (f.k === "film") films.push(f); } });
  sim.setBots(bots); sim.setMode(mode); sim.startMatch();
  const s = sim.state;
  for (let i = 0; i < 40_000 && s.phase !== "results"; i++) {
    const n = films.length; sim.tick(DT);
    if (films.length > n && s.phase === "playing") expect(films.at(-1)!.after.owners).toBe(Array.from(s.owners, (v) => v.toString(36)).join(""));
  }
  return { sim, s, films };
}
/** Ann in the middle of open space, and Bob far away. */
function open() {
  const sim = new FlareSim({ rng: rngFrom(4), emit: () => {} });
  sim.setBots(0); sim.addPlayer("ann", "ann"); sim.addPlayer("bob", "bob"); sim.setMode("suns"); sim.startMatch();
  for (let i = 0; i < 400 && sim.state.phase !== "playing"; i++) sim.tick(DT);
  const s = sim.state; sim.land.fill(LAND.SUN); sim.lanes.fill(63);
  for (let i = 0; i < SIZE; i++) for (const k of ["owners", "ships", "builds", "wrecks"] as const) s[k][i] = 0;
  for (let i = 0; i < SIZE; i++) s.suns[i] = 0;
  return { sim, s };
}

test("a match with burning suns lasts twelve rounds, has bursts, and nobody is knocked out", () => {
  const { s, films, sim } = match(7, 4), people = [...s.players.values()];
  expect(s.phase).toBe("results");
  expect(films.length).toBe(Math.round(sim.mode.finalRound));
  expect(films.reduce((n, f) => n + f.bursts.length, 0)).toBeGreaterThan(1);
  expect(people.every((p) => p.alive)).toBe(true);
  // Second place counts: everybody's score is the number of systems they have.
  s.seats.forEach((id, n) => expect(s.players.get(id)!.kos).toBe([...s.owners].filter((o, i) => o === n + 1 && isOpen(sim.land[i])).length));
  if (s.winner !== "Draw") { const top = people.reduce((a, b) => (b.kos > a.kos ? b : a)); expect(people.find((p) => p.wins)!.kos).toBe(top.kos); }
});

test("the same match gives the same films", () => {
  expect(JSON.stringify(match(3, 3).films)).toBe(JSON.stringify(match(3, 3).films));
});

test("teams win together", () => {
  const { s } = match(11, 4, "sides");
  expect(s.phase).toBe("results");
  const won = [...s.players.values()].filter((p) => p.wins);
  expect(s.winner === "Draw" ? won.length === 0 : new Set(won.map((p) => p.team)).size === 1).toBe(true);
});

test("a burst takes everything within reach, except a Capital and what a shield covers", () => {
  const { sim, s } = open(), [a, b, c] = AROUND[MIDDLE], far = AROUND[AROUND[MIDDLE][3]][3];
  s.owners[MIDDLE] = 1; s.owners[a] = 1; s.ships[a] = 3; s.owners[b] = 2; s.builds[b] = BUILD.CORE; s.owners[c] = 1; s.owners[far] = 1; s.ships[far] = 1;
  const w = (sim as any).world, x = burstOf(w, MIDDLE, 1);
  expect(x.burnt).toContain(a); expect(x.burnt).toContain(c); expect(x.safe).toContain(b); expect([...x.burnt, ...x.safe]).not.toContain(far);
  burst(w, x);
  const { owner, ship, wreck } = w.board;
  expect([owner[a], ship[a], wreck[a]]).toEqual([0, 0, WRECK.EMBER]);
  expect([owner[b], owner[far], ship[far]]).toEqual([2, 1, 1]);
  expect(isOpen(w.board.land[MIDDLE])).toBe(false);
});

test("a sun that somebody cooled down never swells again", () => {
  const { sim, s } = open();
  s.suns[MIDDLE] = 2; expect(lightable((sim as any).world, Array(SIZE).fill(0))).toContain(MIDDLE);
  s.suns[MIDDLE] = 0; s.calm[MIDDLE] = 1;
  expect(lightable((sim as any).world, Array(SIZE).fill(0))).not.toContain(MIDDLE);
});
test("everything that will burn is on the map before it happens", () => {
  const suns = Array(SIZE).fill(0); suns[MIDDLE] = 2;
  const fire = fireOf(suns, () => 1);
  for (let i = 0; i < SIZE; i++) if (distance(i, MIDDLE) <= 1) expect(fire.get(i)).toBe(2); else expect(fire.has(i)).toBe(false);
});

test.each(["suns", "sides"])("%s forecasts a shield saving neighbors but losing the bursting star itself", (mode) => {
  const sim = new FlareSim({ rng: rngFrom(8401) }), s = sim.state;
  sim.setBots(0); sim.setMode(mode); sim.mode.countdown = 0;
  for (let n = 0; n < 4; n++) sim.addPlayer(String(n), String(n));
  sim.startMatch(); sim.tick(DT);
  while (s.round < 6) sim.finish();
  const at = s.suns.findIndex((left, i) => left === 1 && !!s.owners[i]);
  expect(at).toBeGreaterThanOrEqual(0);
  const me = s.owners[at], id = s.seats[me - 1], start = sim.world;
  expect(sim.order(id, { k: "build", what: "shield", at })).toBe(true);
  const f = forecast(start, sim.worldOf(sim.draftOf(id)!), me, [], threats(start));
  expect(f.burning).toContain(at);
  expect(f.safe).not.toContain(at);
  expect(f.safe.length).toBeGreaterThan(0);
  sim.finish();
  expect(isOpen(sim.land[at])).toBe(false);
  expect(f.safe.every((i) => s.owners[i] === me)).toBe(true);
  expect(f.then).toBe(s.owners.filter((o) => o === me).length);
});

test("a shield cannot make a flight into a bursting sun safe", () => {
  const { sim, s } = open(), target = AROUND[MIDDLE][0];
  s.owners[MIDDLE] = 1; s.ships[MIDDLE] = 1; s.builds[MIDDLE] = BUILD.CORE | BUILD.SHIELD;
  s.suns[target] = 1;
  const w = { ...sim.world, fire: fireOf(s.suns, () => 1) };
  expect(options(w, MIDDLE, [])).toContainEqual({ at: target, kind: "blaze" });
  const plan = sim.world; plan.board.owner[target] = 1; plan.board.ship[target] = 1;
  const f = forecast(w, { ...plan, fire: w.fire }, 1, [{ from: MIDDLE, to: target, n: 1 }], []);
  expect(f.claims[0].luck).toBe("burn");
  expect(f.then).toBe(1);
  s.owners[target] = 1;
  expect(options({ ...sim.world, fire: w.fire }, MIDDLE, [])).toContainEqual({ at: target, kind: "blaze" });
});

test("a later burst or a flicker remains a risk even when the shield saves a star from an earlier blast", () => {
  const { sim, s } = open(), [target, other] = AROUND[MIDDLE];
  s.owners[MIDDLE] = s.owners[target] = 1; s.builds[MIDDLE] = BUILD.CORE | BUILD.SHIELD;
  s.suns[other] = 1;
  for (const left of [2, DOUBT, 0]) {
    s.suns[target] = left;
    const w = { ...sim.world, fire: fireOf(s.suns, () => 1) }, f = forecast(w, w, 1, [], []);
    expect(f.burning).toEqual([]);
    expect(f.later.includes(target)).toBe(left > 0);
    expect(f.safe.includes(target)).toBe(!left);
  }
});

test("the forecast knows a sure move, a race, and a move into the fire", () => {
  const { sim, s } = open(), to = AROUND[MIDDLE][0], beyond = AROUND[to][0];
  s.owners[MIDDLE] = 1; s.ships[MIDDLE] = 1; s.builds[MIDDLE] = BUILD.CORE;
  const plan = () => { const w = (sim as any).world, b = w.board, owner = [...b.owner], ship = [...b.ship]; owner[to] = 1; ship[to] = ship[MIDDLE]; ship[MIDDLE] = 0; return { ...w, start: [...b.owner], board: { ...b, owner, ship } }; };
  const look = (fire?: Map<number, number>) => { const w = (sim as any).world, start = { ...w, start: [...w.board.owner], fire }; return forecast(start, { ...plan(), fire }, 1, [{ from: MIDDLE, to, n: 1 } as never], threats(start)); };
  let f = look(); expect(f.claims.map((c) => [c.at, c.luck])).toEqual([[to, "go"]]); expect([f.now, f.then]).toEqual([1, 2]);
  s.owners[beyond] = 2; s.ships[beyond] = 1;
  f = look(); expect(f.claims[0].luck).toBe("risk");
  f = look(new Map([[to, 1]])); expect(f.claims[0].luck).toBe("burn"); expect(f.then).toBe(1);
});

test("selecting a fleet shows income, joins, races and fire before orders are sent", () => {
  const { sim, s } = open(), [free, join, race, hot, enemy] = AROUND[MIDDLE];
  s.owners[MIDDLE] = s.owners[join] = 1; s.ships[MIDDLE] = s.ships[join] = 1;
  s.owners[enemy] = 2;
  const w = { ...sim.world, start: [...s.owners], fire: new Map([[hot, 1]]) };
  const choices = options(w, MIDDLE, [new Map(), new Map(), new Map([[race, 1]])]);
  expect(choices).toEqual(expect.arrayContaining([
    { at: free, kind: "earn", n: 1 }, { at: join, kind: "join", n: 2 },
    { at: race, kind: "race" }, { at: hot, kind: "blaze" }, { at: enemy, kind: "strike", n: 0 },
  ]));
  expect(s.owners[hot]).toBe(0);
});

test("final star ties follow the server win, including teams and exact draws", () => {
  expect(places([15, 15, 12], [0, 1, 2], [0, 1, 0])).toEqual([2, 1, 3]);
  expect(places([15, 15, 12], [0, 1, 2], [0, 0, 0])).toEqual([1, 1, 3]);
  expect(places([8, 5, 7, 10], [1, 2, 1, 2], [0, 1, 0, 1])).toEqual([2, 1, 2, 1]);
});

test("a film tells who had what before and after", () => {
  const { films } = match(5, 2);
  for (const f of films) for (const x of f.flights) { expect(unpack(f.before.owners).length).toBe(SIZE); expect(x.by).toBeGreaterThan(0); expect(x.strength).toBeGreaterThan(0); }
  for (let i = 1; i < films.length; i++) expect(films[i].before.owners).toBe(films[i - 1].after.owners);
});

test("as a round of a war it has burning suns too, and it ends in time", () => {
  const round = (game as { rounds: Record<string, { big: number; set: Record<string, number> }> }).rounds.conquest, sim = new FlareSim({ rng: rngFrom(3), emit: () => {} });
  sim.setBots(5); sim.setMode("conquest"); Object.assign(sim.mode, round.set, { timeLimit: round.big, resultsTime: 3 }); sim.startMatch();
  let t = 0, burning = false;
  for (; t < round.big + 60 && sim.state.phase !== "results"; t += DT) { sim.tick(DT); burning ||= sim.state.suns.some((x) => x > 0); }
  expect([burning, sim.state.phase]).toEqual([true, "results"]);
  expect([...sim.state.players.values()].every((p) => p.alive)).toBe(true);
});

test("the first sun swells in free space, so that nobody is punished for a good first turn", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const sim = new FlareSim({ rng: rngFrom(seed), emit: () => {} }), s = sim.state;
    sim.setBots(4); sim.setMode("suns"); sim.startMatch();
    for (let i = 0; i < 20_000 && !(s.phase === "playing" && s.round === 2); i++) sim.tick(DT);
    const at = [...s.suns].findIndex((v) => v > 0);
    expect(at).toBeGreaterThanOrEqual(0); expect(s.owners[at]).toBe(0);
  }
});

test("more suns flicker in the final round than burst, and the rest go out", () => {
  const sim = new FlareSim({ rng: rngFrom(8), emit: (f: Fx) => { if (f.k === "film") films.push(f); } }), s = sim.state, films: Film[] = [];
  sim.setBots(4); sim.setMode("suns"); sim.startMatch();
  let doubts: number[] = [];
  for (let i = 0; i < 40_000 && s.phase !== "results"; i++) {
    sim.tick(DT); const now = [...s.suns].flatMap((v, k) => (v === DOUBT ? [k] : []));
    if (now.length) { expect(s.round).toBe(Math.round(sim.mode.finalRound)); doubts = now; }
  }
  const n = sim.content.nova.main; expect(doubts.length).toBe(Math.round(n.doubts));
  expect(films.at(-1)!.bursts.filter((b) => doubts.includes(b.at)).length).toBe(Math.round(n.doubtful));
  expect([...s.suns].every((v) => v === 0)).toBe(true);
});

test("the numbers of a battle add up to what decided it", () => {
  const sum = (why: readonly (readonly [string, number])[]) => why.reduce((n, [, v]) => n + v, 0);
  let seen = 0;
  for (const seed of [5, 9]) for (const f of match(seed, 4).films) for (const x of f.fights) {
    for (const side of x.sides) expect(sum(side.why as never)).toBeGreaterThanOrEqual(side.strength);
    const won = x.sides.find((side) => side.by === x.winner); if (x.between >= 0 || !x.holder) continue;
    seen++; if (won && x.winner !== x.holder) expect(sum(won.why as never)).toBeGreaterThan(sum(x.why as never));
  }
  expect(seen).toBeGreaterThan(5);
});
