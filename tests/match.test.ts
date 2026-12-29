import { expect, test } from "vitest";
import { allGames } from "../core/server/games.ts";
import { History } from "../core/server/history.ts";
import { NUM_COLORS, TEAM_NAMES } from "../core/shared/config.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { GameDef } from "../core/shared/game.ts";
import type { MatchResult } from "../core/shared/result.ts";

const load = async (id: string) => (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>;
const create = (def: GameDef<any, any>, seed = 1) => def.create({ content: def.store.defaultContent(), rng: rngFrom(seed), emit: () => {}, tell: () => {} });

test.each(allGames)("%s has a fair place for twelve people in every level and mode", async (id) => {
  const def = await load(id), content = def.store.defaultContent(), sim = create(def);
  sim.setBots(8); sim.toLobby();
  for (let i = 0; i < 12; i++) sim.addPlayer(`p${i}`, `P${i}`);
  const people = [...sim.state.players];
  expect([people.length, people.some(([, p]) => p.bot), new Set(people.map(([, p]) => p.color % NUM_COLORS)).size]).toEqual([12, false, 12]);
  for (const level of Object.keys(content.levels)) for (const mode of Object.keys(content.modes)) {
    sim.toLobby(); sim.setLevel(level); sim.setMode(mode); sim.startMatch();
    sim.tick(1 / 60);
    const all = [...sim.state.players.values()] as any[];
    expect(all.every((p) => p.alive), `${level} ${mode}`).toBe(true);
    // Nobody starts inside somebody else. Games without positions check their own starts.
    if (all[0].x === undefined) continue;
    // In One Ball of golf two people have a `part` in the same ball.
    for (const [i, p] of all.entries()) for (const q of all.slice(i + 1)) if (!p.part || p.team !== q.team) expect(Math.hypot(p.x - q.x, p.y - q.y), `${level} ${mode}`).toBeGreaterThan(0.8);
  }
  // The first mode again, because in some modes bots come in groups.
  sim.setMode(Object.keys(content.modes)[0]); sim.toLobby();
  for (const [p] of people) sim.removePlayer(p);
  expect([...sim.state.players].length).toBe(8);
}, 60_000);

test.each(allGames)("%s goes on after somebody deletes the level or mode that is being played, whatever it is called", async (id) => {
  const def = await load(id), content = def.store.defaultContent() as Record<string, Record<string, object>>, name = "constructor";
  const sim = def.create({ content, rng: rngFrom(1), emit: () => {}, tell: () => {} });
  for (const group of ["levels", "modes"]) {
    const first = Object.keys(content[group])[0];
    expect(def.store.applyOp(content, { op: "clone", group, id: first, newId: name, name })).toBeTypeOf("string");
    // Saved by an older version, or typed into the file by hand.
    expect(Object.hasOwn((def.store.loadContent({ [group]: { [name]: { name } } }) as typeof content)[group], name)).toBe(false);
    content[group][name] = { ...content[group][first] };
  }
  sim.setBots(3); sim.contentChanged(); sim.setLevel(name); sim.setMode(name); sim.startMatch();
  delete content.levels[name]; delete content.modes[name];
  sim.contentChanged();
  expect([sim.state.level, sim.state.mode]).toEqual([Object.keys(content.levels)[0], Object.keys(content.modes)[0]]);
  sim.toLobby(); sim.startMatch(); sim.tick(1 / 60);
});

test.each(allGames)("%s only lets you pick a team that it has", async (id) => {
  const def = await load(id), sim = create(def), { modes } = sim.content as { modes: Record<string, { teams: number }> };
  sim.setBots(0); sim.toLobby(); sim.addPlayer("a", "a"); sim.addPlayer("b", "b");
  for (const mode of Object.keys(modes)) {
    sim.setMode(mode);
    for (const team of [1, 2, 3, 4, 5, 6, 7, 0, -1, 1.5]) {
      sim.setProfile("a", { team });
      const p = sim.state.players.get("a")!;
      if (modes[mode].teams >= 2) expect(p.team >= 1 && p.team <= modes[mode].teams, `${mode} ${team}`).toBe(true);
    }
  }
});

test.each(allGames)("%s reports who won", async (id) => {
  const def = await load(id), { reference } = (await import(`../games/${id}/port.ts`)).default, sim = create(def, 3), results: MatchResult[] = [];
  sim.onResult = (r) => results.push(r);
  sim.setBots(4); sim.setMode(reference.mode); sim.toLobby(); sim.startMatch();
  for (let i = 0; i < 60 * 60 * 20 && !results.length; i++) sim.tick(1 / 60);
  const [r] = results;
  const won = r.players.filter((p) => p.place === 1);
  expect([r.mode, r.teams, r.players.length]).toEqual([reference.mode, sim.teams > 0, 4]);
  // Teammates win together, and a war has two winners who count the same.
  if (r.teams) expect(won).toEqual(r.players.filter((p) => p.team === won[0].team));
  else expect(id === "war" ? [1, 2] : [1]).toContain(won.length);
  expect(sim.state.winner).toContain(r.teams ? TEAM_NAMES[won[0].team] : r.players[0].name);
  expect(r.players[0].wins).toBeGreaterThanOrEqual(Math.max(...r.players.map((p) => p.wins)));
  expect(r.seconds).toBeGreaterThan(5);
}, 60_000);

test("players and results are kept", () => {
  const h = new History(":memory:"), id = `p-${"a".repeat(16)}`, entry = { bot: false, team: 0, score: 3, wins: 1, falls: 0 };
  h.add({ k: "player", id, game: "crumble", name: "Ann", skin: "viking", cls: "sniper", color: 4 });
  h.add({ k: "player", id, game: "splat", name: "Anna", skin: "viking", cls: "runner", color: 5 });
  expect(h.find(id)).toEqual({ name: "Anna", skin: "viking", color: 5, classes: { crumble: "sniper", splat: "runner" } });
  expect(h.find("p-0")).toBeNull();
  h.add({ k: "match", game: "crumble", tuned: false, result: { mode: "korace", level: "disc", seconds: 61.2, teams: false, players: [{ id, name: "Anna", place: 1, ...entry }, { id: "bot1", name: "Pip", place: 2, ...entry, bot: true }] } });
  const [m] = h.matches();
  expect([m.game, m.seconds, m.players.map((p) => [p.id, p.name, p.place, p.bot])]).toEqual(["crumble", 61, [[id, "Anna", 1, false], ["", "Pip", 2, true]]]);
  // Something unusable is refused in full, and does not stop anything.
  h.add({ k: "match", game: "crumble", tuned: false, result: { mode: "korace", level: "disc", seconds: 1, teams: false, players: [{ id, name: null as never, place: 1, ...entry }] } });
  expect(h.matches()).toHaveLength(1);
});

test("a round reports exactly the order that people saw, also when somebody was just coming back when time was up", async () => {
  const def = await load("minigames");
  for (const mode of ["rocket", "behind", "magnets"]) {
    const content = def.store.defaultContent(), reports: MatchResult[] = [];
    Object.assign(content.modes[mode], { countdown: 0, timeLimit: 6 }); content.world.main.sudden = 0;
    const sim = def.create({ content, rng: rngFrom(4), emit: () => {}, tell: () => {} }) as any;
    sim.onResult = (r: MatchResult) => reports.push(r); sim.single = true;
    sim.setBots(6); sim.setMode(mode); sim.toLobby(); sim.startMatch();
    const all = [...sim.state.players] as [string, any][], [id, late] = all[2];
    for (let i = 0; i < 60 * 5; i++) sim.tick(1 / 60);
    // One is really out, and one only waits for their next life.
    for (const [, p] of all) if (p !== late && p.alive) p.lives = 1;
    all[0][1].alive = true; all[0][1].lives = 1; sim.out(all[0][0]);
    // In Behind You only the gold in the chest counts, not lives.
    if (mode === "behind") late.score = 9;
    late.alive = true; late.lives = 4; sim.out(id); sim.meta.get(id).respawnIn = 9;
    for (let i = 0; i < 60 * 3 && !reports.length; i++) sim.tick(1 / 60);
    expect(late.alive).toBe(false);
    expect(reports[0].players.map((p) => [p.id, p.place]), mode).toEqual([...sim.state.players].map(([k, p]: any) => [k, p.place]).sort((a, b) => a[1] - b[1]));
    expect(reports[0].players[0].id, mode).toBe(id);
  }
});

test("a match starts as soon as everybody is ready, and not before", async () => {
  const def = await load("minigames"), sim = create(def) as any;
  sim.setBots(3); sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.startMatch();
  const run = (s: number) => { for (let i = 0; i < s * 60; i++) sim.tick(1 / 60); };
  run(1); sim.setProfile("ann", { ready: true }); run(1);
  expect([sim.state.phase, sim.state.timer > 5]).toEqual(["countdown", true]);
  sim.setProfile("bob", { ready: true }); run(0.1);
  expect(sim.state.timer).toBeLessThan(3.3); run(3.2);
  expect(sim.state.phase).toBe("playing");
});
