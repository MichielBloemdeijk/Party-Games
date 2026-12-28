import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, beforeEach, expect, onTestFinished, test } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { allGames, rounds } from "../core/server/games.ts";
import { playerId } from "../core/server/player.ts";
import type { GameDef } from "../core/shared/game.ts";
import { LIVE, type LawMessage } from "../core/shared/lawbook.ts";
import { COUNT, GROW } from "../core/shared/match.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { MatchResult, Report } from "../core/shared/result.ts";
import type { RoundOrder, RoundReport } from "../core/shared/round.ts";
import type { GameMessage } from "../core/shared/talk.ts";
import { passOn } from "../core/server/worker-host.ts";

// One game can ask for a round of another one. It always gets an order back, and nobody else notices.
process.env.SAVE_DIR = join(tmpdir(), `party-games-rounds-${process.pid}`);
const { askers, ask, ears, hear, mouth, outbox } = await import("../core/server/room.ts");
let server: ColyseusTestServer, heard: RoundReport[] = [];
// boot() always takes the same port, and another test may be using that one now.
beforeAll(async () => { const { default: app } = await import("../core/server/app.ts"); await app.listen(2600 + (process.pid % 90)); server = new ColyseusTestServer(app as any); askers.set("test", (r) => heard.push(r)); });
beforeEach(() => { heard = []; });
afterAll(async () => { await server.shutdown(); rmSync(process.env.SAVE_DIR!, { recursive: true, force: true }); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => unknown) => { for (let i = 0; i < 200 && !ok(); i++) await wait(50); expect(!!ok()).toBe(true); };
const person = (uid: string, color: number) => ({ id: playerId(uid), name: uid, color, skin: "viking" });
const order = (o: Partial<RoundOrder> = {}): RoundOrder => ({ id: "r1", game: "crumble", mode: "korace", seconds: 60, people: [person("ann", 3), person("bob", 5)], bots: [{ id: "bot-x", name: "Moss", color: 7, skin: "bear" }], laws: [], ...o });
async function start(o: RoundOrder) {
  ask.send("test", o);
  await until(() => heard.length);
  const first = heard[0] as { id: string; room: string };
  expect(first.id).toBe(o.id);
  return { id: first.room, room: server.getRoomById(first.room) as any };
}
const join_ = async (room: any, uid: string) => { const c = await server.connectTo(room, { uid, name: "somebody" } as any); for (const m of ["fx", "toast", "over", "law"]) c.onMessage(m, () => {}); return c; };

test("game.json only offers modes and laws that exist", async () => {
  const page = ["wrong", "dark", "bob", ...LIVE];
  for (const id of allGames) for (const [mode, m] of Object.entries(rounds[id])) {
    const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, content = def.store.defaultContent();
    expect(Object.keys(content.modes)).toContain(mode);
    for (const k of Object.keys(m.set ?? {})) expect(Object.keys(content.modes[mode])).toContain(k);
    for (const l of m.levels ?? []) expect(Object.keys(content.levels)).toContain(l);
    for (const law of m.laws) {
      if (page.includes(law)) continue;
      const before = JSON.stringify(content);
      def.laws![law](content);
      expect(JSON.stringify(content), `${id} ${mode} ${law}`).not.toBe(before);
    }
    // Every law together must still be a game that can be played.
    expect(def.store.loadContent(JSON.parse(JSON.stringify(def.store.diffContent(content))))).toEqual(content);
  }
});

test("a borrowed Flare round leaves the saved campaign and its replies alone", async () => {
  const { CampaignSim } = await import("../games/flare/campaign-sim.ts");
  const { defaultContent } = await import("../games/flare/library.ts");
  const content = defaultContent();
  content.modes.evening.countdown = 0;
  const campaign = new CampaignSim({ content, rng: rngFrom(3) });
  campaign.addPlayer("captain", "Captain");
  campaign.setMode("evening"); campaign.setLevel("ember"); campaign.setBots(2);
  campaign.startMatch();
  for (let i = 0; i < 80; i++) campaign.tick(0.05);
  const saved = campaign.unsaved();
  expect(saved).toMatchObject({ now: { mode: "evening" } });
  const dir = join(process.env.SAVE_DIR!, "flare"), file = join(dir, "match.json");
  mkdirSync(dir, { recursive: true });
  const original = JSON.stringify(saved, null, 2);
  writeFileSync(file, original);
  const previous = askers.get("flare"), reply = () => {};
  askers.set("flare", reply);
  onTestFinished(() => {
    if (previous) askers.set("flare", previous); else askers.delete("flare");
    rmSync(file, { force: true });
  });
  const { room } = await start(order({ id: "borrowed", game: "flare", mode: "conquest", level: "ember", seconds: 5 }));
  expect(room.state.mode).toBe("conquest");
  expect(askers.get("flare")).toBe(reply);
  await join_(room, "ann"); await join_(room, "bob");
  await until(() => room.started);
  // Advance the clock through the practice, the card, the round and its result.
  for (let i = 0; i < 4000 && heard.length < 2; i++) room.step(0.05);
  await until(() => heard.length > 1);
  expect(heard[1]).toMatchObject({ id: "borrowed", players: expect.any(Array) });
  expect(readFileSync(file, "utf8")).toBe(original);
}, 30_000);

test("a round brings its own people and bots, leaves the normal room alone, and says who came where", async () => {
  const normal = await server.createRoom("crumble", {}), before = JSON.stringify([(normal.state as any).phase, (normal.state as any).mode, (normal.state as any).players.size]);
  const { room } = await start(order({ laws: ["huge"], level: "donut" })), s = room.state;
  expect([s.phase, s.mode, s.level, s.players.size]).toEqual(["countdown", "korace", "donut", 1]);
  await expect(join_(room, "eve")).rejects.toThrow();
  await expect(server.connectTo(room, { uid: "ann", watch: true })).rejects.toThrow("not in this round");
  await join_(room, "ann");
  await wait(200);
  // It waits for Bob.
  expect(room.started).toBe(false);
  await join_(room, "bob");
  await until(() => room.started);
  const ann = s.players.get(playerId("ann"));
  expect([ann.name, ann.color, ann.skin, ann.inGame, ann.host, s.players.get("bot-x").name]).toEqual(["ann", 3, "viking", true, false, "Moss"]);
  expect(JSON.parse(s.content).world.main.playerRadius).toBeCloseTo(0.8);
  s.players.get(playerId("bob")).kos = 9; ann.kos = 2;
  s.phase = "playing"; s.timer = 59.9;
  await until(() => heard.length > 1);
  const end = heard[1] as { id: string; players: { id: string; place: number }[] };
  expect(end.players.map((p) => p.id).slice(0, 2)).toEqual([playerId("bob"), playerId("ann")]);
  expect(end.players).toHaveLength(3);
  expect(JSON.stringify([(normal.state as any).phase, (normal.state as any).mode, (normal.state as any).players.size])).toBe(before);
  expect(JSON.parse((normal.state as any).content).world.main.playerRadius).toBe(0.5);
  await until(() => !server.getRoomById(room.roomId));
}, 30_000);

test("a minigame keeps an early ready vote but waits for the other person, never the bot", async () => {
  const { room } = await start(order({ id: "ready", game: "minigames", mode: "rocket" })), s = room.state;
  onTestFinished(() => room.disconnect());
  const ann = await join_(room, "ann");
  ann.send("profile", { ready: true });
  await until(() => s.players.get(playerId("ann")).ready);
  room.step(1 / 60);
  expect(room.started).toBe(false);
  expect(s.timer).toBeGreaterThan(COUNT);

  const bob = await join_(room, "bob");
  await until(() => room.started);
  expect(s.players.get(playerId("ann")).ready).toBe(true);
  expect(s.timer).toBeGreaterThan(COUNT);
  bob.send("profile", { ready: true });
  await until(() => s.players.get(playerId("bob")).ready);
  room.step(1 / 60);
  expect(s.players.get("bot-x")).toMatchObject({ inGame: true, bot: true, ready: false });
  expect(s.phase).toBe("countdown");
  // Both practised, and the window grows before 3, 2, 1.
  expect(s.timer).toBeLessThanOrEqual(COUNT + GROW);
});

test("a round counts for the leaderboards unless it has laws, and news for the game stays in its normal room", async () => {
  const sent: Report[] = [], send = outbox.send, normal = await server.createRoom("crumble", {}) as any, news: string[] = [];
  onTestFinished(() => { outbox.send = send; });
  outbox.send = (r) => { if (r.k === "match") sent.push(r); };
  const ann = await join_(normal, "ann");
  ann.onMessage("toast", () => news.push("normal"));
  for (const laws of [[], ["huge"]]) {
    heard = [];
    const { room } = await start(order({ id: `r${laws.length}`, laws })), me = await join_(room, "ann");
    me.onMessage("toast", () => news.push("round"));
    await join_(room, "bob");
    await until(() => room.started);
    hear({ k: "ranked", game: "crumble", list: [{ player: playerId("ann"), place: 1, before: 2 }] });
    room.state.players.get(playerId("bob")).kos = 9;
    room.state.phase = "playing"; room.state.timer = 59.9;
    await until(() => heard.length > 1);
  }
  expect(sent.map((r) => r.k === "match" && [r.tuned, r.tally!.fair > 0])).toEqual([[false, true], [true, false]]);
  expect(news).toEqual(["normal", "normal"]);
}, 40_000);

test("everybody sees the laws with their writers, also whoever comes in late, and only the judge can punish", async () => {
  const by = playerId("ann"), written = [{ law: "silent" as const, title: "Shh", by, name: "ann" }, { law: "cuffs" as const, title: "Together", by: "bot-x", name: "Moss" }];
  const { room } = await start(order({ id: "r4", laws: ["silent", "cuffs"], written })), s = room.state;
  const listen = async (uid: string) => { const heard: any[] = [], c = await join_(room, uid); c.onMessage("law", (m: any) => { heard.push(m); }); c.send("law", {}); await until(() => heard.length); return { c, heard, news: heard[0].news }; };
  const ann = await listen("ann"), bob = await listen("bob");
  expect(ann.news).toMatchObject({ written });
  await until(() => room.started);
  s.phase = "playing"; s.timer = 6;
  await until(() => bob.heard.some((m) => m.news?.chains.length && m.news.judge === by));
  // Nonsense does nothing, and somebody who is not the judge can't punish others.
  for (const m of [null, 7, { point: 5 }, { point: "nobody" }, { point: "bot-x" }]) bob.c.send("law", m);
  await wait(150);
  expect(bob.heard.filter((m) => m.event?.k === "judged")).toEqual([]);
  ann.c.send("law", { point: playerId("bob") });
  await until(() => bob.heard.some((m) => m.event?.k === "judged" && m.event.id === playerId("bob") && m.event.by === by));
  await bob.c.leave();
  expect((await listen("bob")).news).toMatchObject({ written, judge: by });
}, 30_000);

test("reloading during Musical Statues keeps your lives and the freeze, a late arrival is a ghost", async () => {
  const { room } = await start(order({ id: "roof", game: "minigames", mode: "rocket", laws: ["statues"] }));
  const s = room.state, ann = playerId("ann"), first = await join_(room, "ann");
  room.waited = 14;
  await until(() => room.started);
  s.phase = "playing"; s.timer = 14;
  await until(() => room.book.news.freeze?.who.includes(ann));
  const lives = s.players.get(ann).lives, untilTime = room.book.news.freeze.until;
  expect(lives).toBeGreaterThan(0);
  await first.leave();
  const back = await join_(room, "ann"), messages: LawMessage[] = [];
  back.onMessage("law", (m: LawMessage) => messages.push(m));
  back.send("law", {});
  await until(() => messages.some((m) => m.news));
  expect(s.players.get(ann)).toMatchObject({ alive: true, ghost: false, lives });
  expect(messages.find((m) => m.news)?.news?.freeze).toEqual({ until: untilTime, who: expect.arrayContaining([ann]) });
  await join_(room, "bob");
  expect(s.players.get(playerId("bob"))).toMatchObject({ ghost: true, lives: 0 });
  expect(room.book.news.freeze.who).not.toContain(playerId("bob"));
}, 15_000);

test("nobody comes, or somebody stays away: it starts anyway and there is an order", async () => {
  const { room } = await start(order({ id: "r2" })), s = room.state;
  await join_(room, "bob");
  await wait(150);
  room.waited = 14;
  await until(() => room.started);
  s.phase = "playing"; s.timer = 60;
  await until(() => heard.length > 1);
  const players = (heard[1] as { players: MatchResult["players"] }).players;
  expect(players).toHaveLength(2);
  expect(players.map((p) => [p.id, p.place])).toEqual(expect.arrayContaining([[playerId("bob"), 1], ["bot-x", 1]]));
}, 30_000);

test("a game that is not there says so", async () => {
  ask.send("test", order({ id: "r3", game: "nothing" }));
  await until(() => heard.length);
  expect(heard).toEqual([{ id: "r3", failed: true }]);
});

test("one game says something to another and hears back, also when that one is not there, does not listen or breaks", async () => {
  const got: unknown[] = [];
  ears.set("test", { onHeard: (from, id, answer) => { got.push([from, id, answer]); } });
  ears.set("kind", { onSay: (from, id, what) => ({ from, id, what }) });
  ears.set("deaf", {});
  ears.set("broken", { onSay: () => { throw new Error("on purpose"); } });
  for (const to of ["kind", "deaf", "broken", "nobody"]) mouth.say("test", to, `1-${to}`, { hello: true });
  await until(() => got.length === 4);
  expect(got).toEqual([["kind", "1-kind", { from: "test", id: "1-kind", what: { hello: true } }], ["deaf", "1-deaf", null], ["broken", "1-broken", null], ["nobody", "1-nobody", null]]);
});
test("between processes the front door answers for a game that is not running", () => {
  const got: [string, GameMessage][] = [], host = (id: string, runs: boolean) => ({ tell: (m: GameMessage) => { if (runs) got.push([id, m]); return runs; } });
  const pass = passOn(new Map([["a", host("a", true)], ["b", host("b", true)], ["off", host("off", false)]]));
  pass({ k: "say", from: "a", to: "b", id: "1", what: 1 }); pass({ k: "heard", from: "b", to: "a", id: "1", answer: 2 });
  for (const to of ["off", "nothing"]) pass({ k: "say", from: "a", to, id: "2", what: 1 });
  pass({ k: "ask", from: "a", order: order({ game: "off" }) });
  // Nobody is left to hear it.
  pass({ k: "say", from: "off", to: "nothing", id: "3", what: 1 });
  expect(got.map(([id, m]) => [id, m.k, "answer" in m ? m.answer : "report" in m ? m.report : m.k === "say" ? m.what : 0])).toEqual([["b", "say", 1], ["a", "heard", 2], ["a", "heard", null], ["a", "heard", null], ["a", "answer", { id: "r1", failed: true }]]);
});

const all = allGames.flatMap((id) => Object.keys(rounds[id]).map((mode) => [id, mode] as const));
test.each(all)("a single round of %s %s ends after a draw, and also when the time is up", async (id, mode) => {
  const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, results: MatchResult[] = [];
  const sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(4), emit: () => {}, tell: () => {} }) as any;
  sim.single = true; sim.onResult = (r: MatchResult) => results.push(r);
  sim.content.modes[mode].timeLimit = 5;
  sim.setBots(0); sim.setMode(mode); sim.startMatch();
  for (const b of ["ann", "bob"]) { sim.addPlayer(b, b); sim.enter(b); }
  // Minigames and Splat may play on briefly before reporting the result.
  for (let i = 0; i < 60 * (24 + sim.mode.countdown) && !results.length; i++) sim.tick(1 / 60);
  expect(results).toHaveLength(1);
  if (id === "splat") expect(results[0].seconds).toBeCloseTo(15, 0);
  expect([[1, 1], ...(id === "minigames" ? [[1, 2]] : [])]).toContainEqual(results[0].players.map((p) => p.place));
});

const long = all.flatMap(([id, mode]) => (rounds[id][mode].big ? [[id, mode] as const] : []));
test.each(long)("%s %s is short enough for a war, with ten players of whom three do nothing", async (id, mode) => {
  const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, { big, set, levels } = rounds[id][mode];
  for (const level of levels!) {
    const results: MatchResult[] = [], sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(8), emit: () => {}, tell: () => {} }) as any;
    sim.single = true; sim.onResult = (r: MatchResult) => results.push(r);
    Object.assign(sim.content.modes[mode], set, { timeLimit: big });
    sim.contentChanged(); sim.setBots(0); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
    for (const p of ["ann", "bob", "cat"]) { sim.addPlayer(p, p); sim.enter(p); }
    for (let i = 0; i < 7; i++) sim.addPlayer(`bot${i}`, `Bot ${i}`, true);
    sim.startMatch();
    let t = 0;
    for (; t < big! + 20 && !results.length; t += 1 / 30) sim.tick(1 / 30);
    expect(results.length, `${level} never ends`).toBe(1);
    expect(results[0].players).toHaveLength(10);
    expect(t, level).toBeLessThan(big!);
    expect(t, level).toBeGreaterThan(90);
    if (process.env.SHOW) console.log(id, level, Math.round(t), results[0].players.map((p) => `${p.name}:${p.place}/${p.score}`).join(" "));
  }
}, 60_000);
