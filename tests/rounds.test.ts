import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, beforeEach, expect, onTestFinished, test } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { playerId } from "../core/server/player.ts";
import type { LawMessage } from "../core/shared/lawbook.ts";
import { COUNT, GROW } from "../core/shared/match.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { MatchResult, Report } from "../core/shared/result.ts";
import type { RoundOrder, RoundReport } from "../core/shared/round.ts";
import type { GameMessage } from "../core/shared/talk.ts";
import { passOn } from "../core/server/worker-host.ts";
import { freePort } from "../scripts/site.ts";

// One game can ask for a round of another one. It always gets an order back, and nobody else notices.
process.env.SAVE_DIR = join(tmpdir(), `party-games-rounds-${process.pid}`);
const { askers, ask, ears, hear, mouth, outbox } = await import("../core/server/room.ts");
let server: ColyseusTestServer, heard: RoundReport[] = [];
beforeAll(async () => { const { default: app } = await import("../core/server/app.ts"); await app.listen(await freePort()); server = new ColyseusTestServer(app as any); askers.set("test", (r) => heard.push(r)); });
beforeEach(() => { heard = []; });
afterAll(async () => { await server.shutdown(); rmSync(process.env.SAVE_DIR!, { recursive: true, force: true }); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Plays on until the round has an order. The clock of the room goes much faster than the real one. */
const finish = async (room: any) => { for (let i = 0; i < 4000 && heard.length < 2; i++) room.step(0.05); await until(() => heard.length > 1); };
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

test("a chosen team round keeps the requested map, clock and partners regardless of arrival order", async () => {
  const people = [{ ...person("ann", 3), team: 2 }, { ...person("bob", 5), team: 1 }];
  const bots = [{ ...person("pip", 4), team: 2 }, { ...person("moss", 0), team: 1 }];
  const { room } = await start(order({ id: "cup", game: "splat", variantOf: "splatrace", mode: "flags", level: "crossing", seconds: 90, people, bots }));
  await join_(room, "bob"); await join_(room, "ann");
  await until(() => room.started);
  const s = room.state;
  expect([s.mode, s.level, room.sim.mode.timeLimit]).toEqual(["flags", "crossing", 90]);
  expect([...people, ...bots].map((p) => s.players.get(p.id).team)).toEqual([2, 1, 2, 1]);
  expect(s.roundRanks).toBeUndefined();
  await room.disconnect();
});

test("a personal goal gets the room's live order and then the places sent back to the caller", async () => {
  const { room } = await start(order({ id: "target", game: "minigames", mode: "bitterbal", seconds: 8, bots: [], stake: { title: "Battle", prize: "", individual: "War" } }));
  const ann = await join_(room, "ann"); await join_(room, "bob");
  await until(() => room.started);
  const s = room.state, read = () => JSON.parse((ann.state as any).roundRanks ?? "{}");
  for (let i = 0; i < 2000 && s.phase !== "playing"; i++) room.step(0.05);
  expect(s.phase).toBe("playing");
  room.sim.give(playerId("bob"), 1, "");
  for (let i = 0; i < 6; i++) room.step(0.05);
  await until(() => read().order?.find((p: { id: string }) => p.id === playerId("ann"))?.place === 2);
  expect(read().final).toBe(false);
  room.sim.give(playerId("ann"), 2, "");
  for (let i = 0; i < 800 && !room.result; i++) room.step(0.05);
  await until(() => read().final);
  const final = read().order;
  expect(final).toContainEqual({ id: playerId("ann"), place: 1 });
  await finish(room);
  expect(heard[1]).toHaveProperty("players");
  if ("players" in heard[1]) expect(final).toEqual(heard[1].players.map(({ id, place }) => ({ id, place })));
});

test("the computer that takes over a departing Flare player has no separate place in War", async () => {
  const { room } = await start(order({ id: "away", game: "flare", mode: "conquest", level: "ember", seconds: 8, stake: { title: "Battle", prize: "", individual: "War" } }));
  await join_(room, "ann"); await join_(room, "bob");
  await until(() => room.started);
  for (let i = 0; i < 2000 && room.state.phase !== "playing"; i++) room.step(0.05);
  room.sim.leaveMatch(playerId("bob"));
  for (let i = 0; i < 6; i++) room.step(0.05);
  expect(room.sim.liveRanks()).toHaveLength(3);
  const ids = () => JSON.parse(room.state.roundRanks).order.map((p: { id: string }) => p.id).sort();
  expect(ids()).toEqual([playerId("ann"), "bot-x"].sort());
  await finish(room);
  expect(ids()).toEqual([playerId("ann"), "bot-x"].sort());
});

test("partners in a war get a clan of their own in Breach, whoever loads first", async () => {
  const pair = (a: string, b: string) => [{ ...person(a, 3), mates: [playerId(b)] }, { ...person(b, 5), mates: [playerId(a)] }], people = [...pair("ann", "bob"), ...pair("cat", "dan"), ...pair("eve", "fay")];
  const { room } = await start(order({ id: "clans", game: "breach", mode: "quick", seconds: 90, people, bots: [{ ...person("moss", 0), mates: ["bot-y"] }, { ...person("pip", 1), id: "bot-y", mates: [playerId("moss")] }] }));
  for (const uid of ["ann", "cat", "eve", "bob", "dan", "fay"]) await join_(room, uid);
  await until(() => room.started);
  const team = (uid: string) => room.state.players.get(playerId(uid)).team;
  expect([team("ann"), team("cat"), team("eve"), team("moss")].sort()).toEqual([1, 2, 3, 4]);
  expect([team("bob"), team("dan"), team("fay"), room.state.players.get("bot-y").team]).toEqual([team("ann"), team("cat"), team("eve"), team("moss")]);
  await room.disconnect();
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
  await finish(room);
  expect(heard[1]).toMatchObject({ id: "borrowed", players: expect.any(Array) });
  expect(readFileSync(file, "utf8")).toBe(original);
}, 30_000);

test("a TV follows a borrowed round without a seat, a vote or a say in the start", async () => {
  const { room } = await start(order());
  let started = 0, stopped = 0;
  room.sim.publicView = (send: (message: string) => void) => {
    started++; send("public picture");
    return () => { stopped++; };
  };
  const display = await server.connectTo(room, { uid: "", watch: true });
  const messages: string[] = [];
  display.onMessage("*", () => {});
  display.onMessage("screen", (m: string) => messages.push(m));
  display.send("screen"); display.send("screen");
  display.send("profile", { name: "TV", ready: true }); display.send("enter"); display.send("claim");
  await until(() => messages.length);
  expect([started, messages, room.started, room.ids.size, room.state.players.size]).toEqual([1, ["public picture"], false, 0, 1]);
  const ann = await join_(room, "ann");
  ann.send("screen");
  await join_(room, "bob"); await until(() => room.started);
  await expect.poll(() => (display.state as any).players.size).toBe(3);
  display.send("match", { lobby: true });
  await display.leave(); await until(() => stopped === 1);
  expect([started, room.ids.size, room.state.phase]).toEqual([1, 2, "countdown"]);
  await finish(room);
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
  await finish(room);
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
    const before = news.length;
    hear({ k: "ranked", game: "crumble", list: [{ player: playerId("ann"), place: 1, before: 2 }] });
    await until(() => news.length > before);
    room.state.players.get(playerId("bob")).kos = 9;
    room.state.phase = "playing"; room.state.timer = 59.9;
    await finish(room);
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

test("an empty borrowed minigame waits for arrivals through the countdown", async () => {
  const { room } = await start(order({ id: "empty", game: "minigames", mode: "midnight", bots: [] }));
  room.step(1);
  expect(room.started).toBe(false);
  room.waited = 14; room.step(1 / 60);
  expect(room.started).toBe(true);
  expect(room.state.phase).toBe("countdown");
  expect(heard).toHaveLength(1);
  room.state.timer = 1 / 60;
  room.step(1 / 60); room.step(1 / 60);
  expect(heard.slice(1)).toEqual([{ id: "empty", players: [] }]);
});

test("an abandoned borrowed minigame returns an empty order without recording a match", async () => {
  const sent: Report[] = [], send = outbox.send;
  outbox.send = (r) => { if (r.k === "match" && r.game === "minigames" && r.result.mode === "behind") sent.push(r); };
  onTestFinished(() => { outbox.send = send; });
  const { room } = await start(order({ id: "abandoned", game: "minigames", mode: "behind", bots: [] }));
  room.step(1);
  expect(room.started).toBe(false);
  expect(heard).toHaveLength(1);
  const ann = await join_(room, "ann");
  room.waited = 14; room.step(1 / 60);
  expect(room.started).toBe(true);
  room.state.phase = "playing"; room.state.timer = 1;
  await join_(room, "bob");
  expect(room.state.players.get(playerId("bob")).ghost).toBe(true);
  expect(heard).toHaveLength(1);
  ann.send("leave");
  await until(() => heard.length > 1);
  expect(heard.slice(1)).toEqual([{ id: "abandoned", players: [] }]);
  expect(sent).toHaveLength(0);
});

test("nobody comes, or somebody stays away: it starts anyway and there is an order", async () => {
  const { room } = await start(order({ id: "r2" })), s = room.state;
  await join_(room, "bob");
  await wait(150);
  room.waited = 14;
  await until(() => room.started);
  s.phase = "playing"; s.timer = 60;
  await finish(room);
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

test("revenge reaches only the two opponents in the right room and skips friends in the parent game", async () => {
  const { History } = await import("../core/server/history.ts");
  const history = new History(":memory:"), send = outbox.send;
  const ann = playerId("ann"), bob = playerId("bob"), cat = playerId("cat");
  const { room } = await start(order({ people: [person("ann", 3), person("bob", 5), person("cat", 6)], stake: { title: "Teams", prize: "win", goals: { [cat]: { title: "Win", mates: [ann] } } } }));
  const normal = await server.createRoom("crumble", {}), got: string[] = [];
  onTestFinished(() => { outbox.send = send; history.close(); return room.disconnect(); });
  outbox.send = (r) => { if (r.k === "rival" || r.k === "player") for (const n of history.report(r)) hear(n); };
  for (const [where, who] of [[normal, "ann"], [room, "ann"], [room, "bob"], [room, "cat"]] as const) {
    const c = await join_(where, who);
    c.onMessage("rival", () => got.push(where === normal ? "normal" : who));
  }
  await until(() => room.started);
  const fall = (by: string, id: string) => room.sim.emit({ k: "fall", by, id });
  fall(ann, bob); // Still practising.
  room.state.phase = "playing"; room.state.practice = 0;
  room.watch({ k: "fall", by: ann, id: bob }, false); // A private note can never reveal a secret.
  fall(ann, cat); fall(cat, ann); fall(bob, ann); fall(ann, bob);
  await until(() => got.length >= 2);
  expect(got.sort()).toEqual(["ann", "bob"]);
  expect(history.rivals(ann).list).toMatchObject([{ who: { name: "bob" }, hits: [1, 1], revenge: [1, 0] }]);
}, 20_000);
