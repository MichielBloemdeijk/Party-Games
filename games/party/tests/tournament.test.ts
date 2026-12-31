import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import type { RoundOrder } from "../../../core/shared/round.ts";
import { standard, supported } from "../playlist.ts";
import type { Seen } from "../schema.ts";
import { PartySim } from "../sim.ts";
import { MAX_ROUNDS, playable, problem, type Edit, type Setup } from "../tournament.ts";

const rounds = { a: { one: { name: "One", laws: ["tiny"], tournament: {
  modes: { one: { name: "Solo", about: "Score" }, pair: { name: "Pairs", about: "Two teams", teams: 2 },
    large: { name: "Large", about: "Big arena", level: "fixed" } },
  maps: { beach: "Beach", hill: "Hill", fixed: "Large map" }, seconds: [60, 90],
} }, two: { name: "Two", laws: [] }, big: { name: "Long", laws: [], big: 300 } } };
function lobby(ids = ["a", "b"], bots = 0) {
  const games: RoundOrder[] = [], results: MatchResult[] = [];
  const sim = new PartySim({ rounds, rng: rngFrom(3), ask: (o) => games.push(o) });
  sim.onResult = (r) => results.push(r);
  sim.setBots(bots);
  for (const id of ids) sim.addPlayer(id, id).host = id === "a";
  const send = (e: Edit, id = "a") => sim.order(id, { k: "tournament", ...e });
  const setup = () => JSON.parse(sim.state.setup) as Setup;
  const seen = () => JSON.parse(sim.state.party) as Seen;
  function start(...names: string[]) {
    for (const game of names) expect(send({ op: "add", game })).toBe(true);
    expect(send({ op: "start" })).toBe(true);
    sim.tick(0);
  }
  function finish(ids: string[]) {
    sim.tick(1);
    const game = games.at(-1)!;
    sim.onRound({ id: game.id, players: ids.map((id, i) => ({ id, name: id, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) });
    sim.tick(10); sim.tick(0);
    expect(sim.stage).toBe("points");
  }
  const go = () => { sim.tick(20); sim.tick(0); };
  return { sim, send, setup, seen, start, finish, go, games, results };
}

describe("tournament setup", () => {
  it("only lets the host change the playlist and start, even with the console open to friends", () => {
    const { sim, send, setup } = lobby();
    sim.state.openAdmin = true;
    expect(send({ op: "open" }, "b")).toBe(false);
    expect(send({ op: "open" })).toBe(true);
    expect(send({ op: "start" })).toBe(false);
    for (const e of [{ op: "add", game: "a/one" }, { op: "close" }, { op: "save", name: "Oops" }, { op: "teams", count: 2 }] as const) expect(send(e, "b")).toBe(false);
    for (const game of ["a", "a/one/no", "no/such", "a/__proto__"]) expect(send({ op: "add", game })).toBe(false);
    expect(send({ op: "add", game: "a/one" })).toBe(true);
    expect(send({ op: "start" }, "b")).toBe(false);
    sim.startMatch();
    expect(sim.state.phase).toBe("lobby");
    expect(setup().games).toEqual(["a/one"]);
    expect(send({ op: "move", index: 0, by: -1 })).toBe(false);
    expect(send({ op: "remove", index: -1 })).toBe(false);
    for (let i = 1; i < MAX_ROUNDS; i++) expect(send({ op: "add", game: "a/two" })).toBe(true);
    expect(send({ op: "add", game: "a/big" })).toBe(false);
  });
  it("allows one changeable veto per person, including repeats, and releases a disconnected player's veto", () => {
    const { sim, send, setup, start, seen } = lobby();
    send({ op: "open" });
    for (const game of ["a/one", "a/two", "a/one"]) send({ op: "add", game });
    expect(send({ op: "veto", game: "a/big" }, "b")).toBe(false);
    send({ op: "veto", game: "a/one" }, "b");
    expect(playable(setup())).toEqual(["a/two"]);
    send({ op: "veto", game: "a/two" }, "b");
    expect(playable(setup())).toEqual(["a/one", "a/one"]);
    send({ op: "veto", game: "a/one" });
    expect(send({ op: "start" })).toBe(false);
    expect(problem(setup())).toContain("undo a veto");
    send({ op: "veto", game: "" });
    sim.removePlayer("b");
    expect(setup().vetoes).toEqual({});
    send({ op: "veto", game: "a/one" });
    start();
    expect(seen().tournament?.games).toEqual(["a/two"]);
    expect(send({ op: "veto", game: "" })).toBe(false);
  });
  it("restores named presets with their assignments and without vetoes, respecting current exclusions", () => {
    const a = lobby();
    a.send({ op: "open" }); a.send({ op: "teams", count: 2 });
    a.send({ op: "assign", player: "a", team: 2 }); a.send({ op: "assign", player: "b", team: 1 });
    a.send({ op: "add", game: "a/one" }); a.send({ op: "add", game: "a/two" });
    a.send({ op: "veto", game: "a/two" }, "b");
    expect(a.send({ op: "save", name: "Friday" })).toBe(true);
    expect(a.send({ op: "save", name: "friday" })).toBe(false);
    const b = lobby();
    expect(b.sim.restore(a.sim.unsaved())).toBeUndefined();
    expect(a.sim.unsaved()).toBeUndefined();
    expect(b.sim.stays()).toBe(false);
    b.sim.content.world.main.skip = "a/one"; b.sim.contentChanged();
    b.send({ op: "open" }); b.send({ op: "load", name: "Friday" });
    expect(b.setup()).toMatchObject({ teams: 2, sides: { a: 2, b: 1 }, games: ["a/one", "a/two"], vetoes: {} });
    expect(b.send({ op: "add", game: "a/one" })).toBe(false);
    expect(playable(b.setup())).toEqual(["a/two"]);
    b.send({ op: "remove", index: 0 });
    expect(b.send({ op: "replace", name: "Friday" })).toBe(true);
    expect(b.setup().presets).toEqual([{ name: "Friday", rounds: 1, teams: 2 }]);
    expect(b.send({ op: "delete", name: "Friday" })).toBe(true);
    expect(b.setup().presets).toEqual([]);
  });
  it("reserves saved teams for late arrivals and reconnects without starting an empty team", () => {
    const first = lobby(["a", "b", "c", "d"]);
    first.send({ op: "open" }); first.send({ op: "teams", count: 2 });
    first.send({ op: "assign", player: "c", team: 2 }); first.send({ op: "assign", player: "d", team: 1 });
    first.send({ op: "add", game: "a/one" }); first.send({ op: "save", name: "Friday" });
    const { sim, send, setup } = lobby(["a"]);
    sim.restore(first.sim.unsaved());
    send({ op: "open" }); send({ op: "load", name: "Friday" });
    expect(setup().sides).toEqual({ a: 1 });
    expect(send({ op: "start" })).toBe(false);
    expect(send({ op: "assign", player: "b", team: 1 })).toBe(false);
    for (const id of ["b", "c", "d"]) sim.addPlayer(id, id);
    const saved = { a: 1, b: 2, c: 2, d: 1 };
    expect(setup().sides).toEqual(saved);
    sim.removePlayer("c"); sim.removePlayer("d");
    expect(setup().sides).toEqual({ a: 1, b: 2 });
    send({ op: "replace", name: "Friday" });
    sim.addPlayer("c", "c"); sim.addPlayer("d", "d");
    expect(setup().sides).toEqual(saved);
    send({ op: "balance" });
    expect(setup().sides).toEqual({ a: 1, b: 2, c: 1, d: 2 });
    send({ op: "load", name: "Friday" });
    expect(setup().sides).toEqual(saved);
    sim.removePlayer("c"); sim.removePlayer("d");
    send({ op: "close" }); send({ op: "open" });
    sim.addPlayer("c", "c"); sim.addPlayer("d", "d");
    expect(setup().sides).toEqual(saved);
  });
  it("keeps a full saved roster while bots fill the seats temporarily", () => {
    const ids = [..."abcdefghijkl"], saved = Object.fromEntries(ids.map((id, i) => [id, i < 6 ? 1 : 2]));
    const { sim, send, setup } = lobby(["a"], 8);
    sim.restore({ version: 1, presets: [{ name: "Friday", games: ["a/one"], teams: 2, sides: saved }] });
    send({ op: "open" }); send({ op: "load", name: "Friday" });
    sim.setBots(0);
    for (const id of ids.slice(1).reverse()) sim.addPlayer(id, id);
    expect(setup().sides).toEqual(saved);
  });
  it("hands an open playlist to the next host and accepts edits only from the current host", () => {
    const { sim, send, setup } = lobby();
    send({ op: "open" }); send({ op: "add", game: "a/one" });
    send({ op: "veto", game: "a/one" }); sim.removePlayer("a");
    expect(setup().vetoes).toEqual({});
    sim.state.players.get("b")!.host = true;
    expect(send({ op: "start" })).toBe(false);
    expect(send({ op: "start" }, "b")).toBe(true);
    expect(sim.stage).toBe("draw");
  });
  it("recovers from no available games or bad saved data and keeps normal Party working", () => {
    const { sim, setup, send } = lobby();
    expect(sim.restore({ version: 1, presets: [null] })).toBe(false);
    sim.content.world.main.skip = "a/one, a/two, a/big"; sim.contentChanged();
    send({ op: "open" });
    expect(setup().available).toEqual([]);
    expect(send({ op: "start" })).toBe(false);
    send({ op: "close" }); sim.startMatch();
    expect(sim.stage).toBe("vote");
  });
});

describe("individual rounds", () => {
  const game = "a/one", solo = { mode: "one", level: "beach", seconds: 60, noLaw: true };
  const team = { mode: "pair", level: "hill", seconds: 90 };
  it("keeps compatible choices when repairing a preset and refuses a late edit after a move", () => {
    const previous = { game, settings: team };
    expect(supported({ game, settings: { ...team, level: "missing", noLaw: true } }, rounds.a.one, []))
      .toEqual({ mode: "pair", seconds: 90, noLaw: true });
    expect(supported(previous, rounds.a.one, ["a/pair"])).toEqual({ level: "hill", seconds: 90 });
    const { send, setup } = lobby();
    send({ op: "open" }); send({ op: "add", game, settings: team }); send({ op: "add", game, settings: solo });
    send({ op: "move", index: 0, by: 1 });
    expect(send({ op: "configure", index: 0, game, settings: {}, previous })).toBe(false);
    expect(setup().games).toEqual([{ game, settings: solo }, previous]);
  });
  it.each([true, false])("shares the team's places after removing filler bots (draw %s)", (draw) => {
    const { send, sim, games, seen, start } = lobby(["a", "b", "c", "d"]);
    send({ op: "open" }); send({ op: "teams", count: 2 });
    send({ op: "add", game, settings: team });
    start(); sim.tick(1);
    const order = games[0];
    const players = order.people.map(({ id, team }) => ({
      id, name: id, bot: false, team: team!, place: draw ? 1 : team!, score: id === "b" ? 9 : 0, wins: 0, falls: 0,
    }));
    sim.onRound({ id: order.id, players: [...players, { ...players[0], id: "extra", bot: true }] });
    sim.tick(10); sim.tick(0);
    const t = seen();
    expect(t.stage).toBe("points");
    for (const { id, team } of players) {
      expect(t.guests[id]).toMatchObject({ place: draw || team === 1 ? 1 : 3, gain: draw ? 7 : team === 1 ? 9 : 6 });
    }
    expect(t.tournament!.scores.map((s) => s.gain)).toEqual(draw ? [7, 7] : [9, 6]);
  });
  it("carries each copy through editing, reordering, a saved preset, the actual match and a rematch", () => {
    const a = lobby();
    a.send({ op: "open" }); a.send({ op: "teams", count: 2 });
    a.send({ op: "add", game, settings: team }); a.send({ op: "add", game });
    expect(a.send({ op: "configure", index: 1, game, settings: solo })).toBe(true);
    a.send({ op: "move", index: 1, by: -1 });
    a.send({ op: "save", name: "Friday" });
    a.send({ op: "configure", index: 0, game, settings: {} });
    a.send({ op: "remove", index: 1 });
    const b = lobby();
    b.sim.restore(JSON.parse(JSON.stringify(a.sim.unsaved())));
    b.send({ op: "open" }); b.send({ op: "load", name: "Friday" });
    expect(b.setup().games).toEqual([{ game, settings: solo }, { game, settings: team }]);
    b.send({ op: "move", index: 0, by: 1 });
    b.start(); b.finish(["a", "b"]);
    expect(b.games[0]).toMatchObject({ game: "a", mode: "pair", level: "hill", seconds: 90, people: [{ team: 1 }, { team: 2 }] });
    b.go();
    expect(b.sim.stage).toBe("draw"); // No law on this copy.
    b.finish(["a", "b"]);
    expect(b.games[1]).toMatchObject({ mode: "one", level: "beach", seconds: 60, laws: [] });
    expect(b.games[1].people[0].team).toBeUndefined();
    b.go(); b.sim.startMatch(); b.sim.tick(1);
    expect(b.games[2]).toMatchObject({ mode: "pair", level: "hill", seconds: 90 });
  });
  it("keeps a veto on the game when the host changes a mode or repeats the game", () => {
    const { send, setup } = lobby();
    send({ op: "open" }); send({ op: "add", game, settings: team });
    expect(send({ op: "veto", game }, "b")).toBe(true);
    send({ op: "configure", index: 0, game, settings: solo }); send({ op: "add", game });
    expect(playable(setup())).toEqual([]);
    send({ op: "veto", game: "" }, "b");
    expect(playable(setup())).toHaveLength(2);
  });
  it("rejects guest changes, wrong rows and settings outside the game's menu", () => {
    const { send, setup } = lobby();
    send({ op: "open" }); send({ op: "add", game });
    const edit = { op: "configure", index: 0, game, settings: team } as const;
    expect(send(edit, "b")).toBe(false);
    expect(send({ ...edit, index: 1 })).toBe(false);
    expect(send({ ...edit, game: "a/two" })).toBe(false);
    for (const settings of [null, [], { mode: "practice" }, { mode: "__proto__" }, { mode: "constructor" }, { level: "nowhere" },
      { level: "fixed" }, { mode: "large", level: "hill" }, { seconds: 0 }, { seconds: 61 }, { seconds: "60" }, { noLaw: 1 }, { set: { fill: 50 } }]) {
      expect(send({ ...edit, settings } as Edit)).toBe(false);
      expect(send({ op: "add", game, settings } as Edit)).toBe(false);
    }
    expect(setup().games).toEqual([game]);
    expect(send({ ...edit, settings: { mode: "large" } })).toBe(true);
    expect(send({ op: "configure", index: 0, game } as Edit)).toBe(false);
    expect(setup().games).toEqual([{ game, settings: { mode: "large" } }]);
    expect(send({ ...edit, settings: {} })).toBe(true);
    expect(setup().games).toEqual([game]);
  });
  it("keeps missing settings in old playlists without playing a different mode", () => {
    const { sim, send, setup, seen, start } = lobby();
    const saved = [{ game, settings: { level: "missing" } }, { game, settings: team }, "a/two"];
    sim.restore({ version: 2, presets: [{ name: "Now", games: saved, teams: 0, sides: {} }] });
    sim.content.world.main.skip = "a/pair"; sim.contentChanged();
    send({ op: "open" }); send({ op: "load", name: "Now" });
    expect(setup().games).toEqual(saved);
    expect(setup().unavailable).toEqual([0, 1]);
    expect(send({ op: "add", game, settings: team })).toBe(false);
    start(); expect(seen().tournament?.games).toEqual(["a/two"]);
  });
});

describe("playing a tournament", () => {
  it("plays the visible order instead of a wheel, keeps laws and the double final, then returns to Party", () => {
    const { sim, send, start, finish, seen, go, games } = lobby();
    sim.setMode("short"); sim.setLevel("short");
    send({ op: "open" });
    send({ op: "add", game: "a/one" }); send({ op: "add", game: "a/big" });
    send({ op: "move", index: 1, by: -1 });
    start();
    expect(seen()).toMatchObject({ stage: "draw", options: ["a/big"], rounds: 2 });
    finish(["a", "b"]); go();
    expect(games[0].seconds).toBe(300);
    expect(seen()).toMatchObject({ stage: "vote", writer: "b", options: ["a/one"], times: 2 });
    expect(sim.order("a", { k: "vote", n: 0 })).toBe(false);
    expect(sim.order("b", { k: "law", law: "tiny" })).toBe(true);
    sim.tick(0); finish(["a", "b"]); go();
    expect(games[1].laws).toEqual(["tiny"]);
    expect(sim.state.winner).toBe("a wins!");
    sim.toLobby(); sim.startMatch(); sim.tick(0);
    expect(seen().tournament).toBeUndefined();
    expect(seen()).toMatchObject({ stage: "vote", rounds: 4 });
    expect(sim.state.level).toBe("short");
  });
  it("uses the current exclusions on a rematch without changing ordinary Party settings", () => {
    const { sim, send, start, seen } = lobby();
    send({ op: "open" }); start("a/two", "a/one");
    expect(sim.mode.name).toBe("Tournament");
    sim.content.world.main.skip = "a/two"; sim.contentChanged();
    sim.startMatch(); sim.tick(0);
    expect(seen().tournament?.games).toEqual(["a/one"]);
    sim.content.world.main.skip = "a/one, a/two"; sim.contentChanged();
    sim.startMatch(); sim.tick(0);
    expect(sim.state.phase).toBe("lobby");
    expect(sim.mode.name).toBe("Full party");
  });
  it("shares team places, keeps individual contributions and gives a smaller team a fair chance", () => {
    const { sim, send, start, finish, seen, go, games, results } = lobby(["a", "b", "c", "d", "e"]);
    send({ op: "open" }); send({ op: "teams", count: 2 });
    send({ op: "assign", player: "d", team: 1 }); send({ op: "assign", player: "c", team: 2 });
    start("a/two", "a/two");
    finish(["a", "b", "c", "d", "e"]);
    expect(seen().tournament?.scores).toEqual([{ team: 2, points: 7, gain: 7, won: 1 }, { team: 1, points: 6, gain: 6, won: 0 }]);
    go(); finish(["a", "b", "c", "d", "e"]); go();
    for (const game of games) {
      // No player wins for the whole team. Only Party can settle the averages.
      expect(game.stake?.goals).toBeUndefined();
      expect(game.stake?.own?.a).toContain("Red");
      expect(game.stake?.own?.b).toContain("Blue");
      // The round server uses these even when the game itself has no teams.
      expect(game.people).toMatchObject([
        { id: "a", mates: ["d", "e"] }, { id: "b", mates: ["c"] }, { id: "c", mates: ["b"] },
        { id: "d", mates: ["a", "e"] }, { id: "e", mates: ["a", "d"] },
      ]);
    }
    expect(results[0]).toMatchObject({ teams: true, mode: "tournament" });
    expect(results[0].players.map((p) => [p.id, p.place, p.team, p.score])).toEqual([["b", 1, 2, 24], ["c", 1, 2, 18], ["a", 2, 1, 30], ["d", 2, 1, 15], ["e", 2, 1, 12]]);
    expect(sim.state.winner).toBe("Blue wins!");
    expect(seen().order).toEqual(results[0].players.map((p) => p.id));
    expect(seen().tournament?.scores.map((s) => s.points)).toEqual([21, 19]);
    sim.startMatch(); sim.tick(0);
    expect(seen().tournament?.scores.map((s) => s.points)).toEqual([0, 0]);
    expect(seen().tournament?.sides).toMatchObject({ b: 2, c: 2 });
    expect(seen().round).toBe(1);
  });
  it("validates the roster, replaces bots in place and keeps earned team points when a player leaves", () => {
    const { sim, send, setup, start, seen, finish, go } = lobby(["a", "b"], 1);
    send({ op: "open" }); send({ op: "teams", count: 2 }); send({ op: "add", game: "a/two" });
    expect(send({ op: "assign", player: "b", team: 3 })).toBe(false);
    send({ op: "assign", player: "b", team: 1 });
    expect(send({ op: "start" })).toBe(false);
    send({ op: "balance" });
    const bot = [...sim.state.players].find(([, p]) => p.bot)![0], side = setup().sides[bot];
    start("a/two");
    sim.tick(1);
    sim.addPlayer("c", "c"); sim.enter("c");
    expect(sim.state.players.get("c")!.team).toBe(side);
    finish([bot, "b", "a"]);
    expect(seen().guests.c.gain).toBe(10);
    expect(seen().tournament?.scores.map((s) => s.points)).toEqual([8, 8]);
    sim.removePlayer("c"); go();
    finish(["a", "b"]); go();
    expect(seen().tournament?.scores[0].points).toBe(28);
  });
  it("keeps a returning player on the same side and excludes abandoned teams at the prizes", () => {
    const { sim, send, start, finish, go, seen, results } = lobby(["a", "b", "c"]);
    send({ op: "open" }); send({ op: "teams", count: 3 }); start("a/two", "a/two");
    finish(["b", "a", "c"]); sim.removePlayer("a");
    sim.addPlayer("a", "a"); sim.setProfile("a", { team: 3 });
    expect(sim.state.players.get("a")!.team).toBe(1);
    sim.removePlayer("b"); go();
    finish(["a", "c"]); go();
    expect(seen().tournament?.scores.map((s) => s.team)).toEqual([1, 3]);
    expect(results[0].players.map((p) => p.place)).toEqual([1, 2]);
    expect(results[0].left).toMatchObject([{ id: "b", team: 2 }]);
    sim.toLobby();
    expect([...sim.state.players.values()].map((p) => p.team)).toEqual([0, 0]);
  });
  it.each(["failed", "draw timeout", "game timeout"])("rolls dice only for the invited seats on %s", (end) => {
    const { sim, send, start, games, seen } = lobby();
    send({ op: "open" }); send({ op: "teams", count: 2 }); start("a/two"); sim.tick(1);
    sim.addPlayer("c", "c"); sim.enter("c");
    const id = games[0].id;
    if (end === "failed") sim.onRound({ id, failed: true });
    if (end === "game timeout") sim.onRound({ id, room: "room" });
    sim.tick(30); sim.tick(400); if (sim.stage === "play") sim.tick(0);
    expect(seen()).toMatchObject({ stage: "points", dice: true, guests: { c: { place: 0, gain: 0 } } });
    expect(seen().tournament?.scores.map((s) => s.gain)).toEqual([10, 8]);
  });
  it("gives a bot's place in a dice roll to its replacement", () => {
    const { sim, send, start, games, seen } = lobby(["a"], 1);
    send({ op: "open" }); send({ op: "teams", count: 2 }); start("a/two"); sim.tick(1);
    sim.addPlayer("b", "b"); sim.enter("b");
    sim.onRound({ id: games[0].id, failed: true }); sim.tick(10); sim.tick(0);
    expect(seen().guests.b.gain).toBeGreaterThan(0);
    expect(seen().tournament?.scores.map((s) => s.gain)).toEqual([10, 8]);
  });
  it.each([false, true])("settles the podium and history together when a player leaves on the last tick (all gone: %s)", (empty) => {
    const { sim, send, start, finish, results, seen } = lobby();
    send({ op: "open" }); send({ op: "teams", count: 2 }); start("a/two");
    finish(["a", "b"]); sim.tick(12);
    expect(sim.stage).toBe("over");
    expect(sim.state.phase).toBe("playing");
    expect(seen().stage).toBe("points");
    sim.removePlayer("a");
    if (empty) sim.removePlayer("b");
    sim.tick(0.02);
    if (empty) {
      expect(sim.state.phase).toBe("lobby");
      expect(sim.state.party).toBe("");
      expect(results).toHaveLength(0);
    } else {
      expect(sim.state.winner).toBe("Blue wins!");
      expect(seen()).toMatchObject({ stage: "over", order: ["b"], tournament: { scores: [{ team: 2, points: 8 }] } });
      expect(results[0].players).toMatchObject([{ id: "b", team: 2, place: 1 }]);
      expect(results[0].left).toMatchObject([{ id: "a" }]);
    }
  });
  it("settles scoreless ties once and shares the same order with the ceremony and match history", () => {
    const { sim, send, start, games, seen, results, go } = lobby(["a", "b", "c", "d"]);
    send({ op: "open" }); send({ op: "teams", count: 2 }); start("a/two"); sim.tick(1);
    const game = games[0];
    sim.onRound({ id: game.id, players: game.people.map((p) => ({ ...p, team: 0, bot: false, place: 1, score: 0, none: true, wins: 0, falls: 0 })) });
    sim.tick(10); sim.tick(0); go();
    const t = seen().tournament!;
    expect(t.scores.map((s) => [s.points, s.won])).toEqual([[0, 0], [0, 0]]);
    for (const p of results[0].players) expect(p.team).toBe(t.scores[p.place - 1].team);
    sim.tick(1); expect(seen().tournament).toEqual(t);
  });
});

describe("a tournament with votes", () => {
  function voting(pick: "three" | "all", n: number, ids = ["a", "b"], bots = 0) {
    const t = lobby(ids, bots);
    t.send({ op: "open" });
    expect(t.send({ op: "voting", pick, rounds: n })).toBe(true);
    return t;
  }
  const until = (t: ReturnType<typeof lobby>, stage: string) => { for (let i = 0; i < 400 && t.sim.stage !== stage; i++) t.sim.tick(0.1); expect(t.sim.stage).toBe(stage); t.sim.tick(0); };
  const choose = (t: ReturnType<typeof lobby>, game: string) => { for (const id of ["a", "b"]) t.sim.order(id, { k: "vote", n: t.sim.options.indexOf(game) }); };
  function played(t: ReturnType<typeof lobby>, order: string[]) {
    t.sim.onRound({ id: t.games.at(-1)!.id, players: order.map((id, i) => ({ id, name: id, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) });
    until(t, "points");
  }

  it("lets only the host set it up, needs no playlist, and keeps the choice for the next time", () => {
    const t = voting("three", 5);
    expect(t.send({ op: "voting", rounds: 2 }, "b")).toBe(false);
    for (const e of [{ rounds: 0 }, { rounds: MAX_ROUNDS + 1 }, { rounds: 1.5 }, { pick: "no" }, { long: "no" }]) expect(t.send({ op: "voting", ...e } as Edit)).toBe(false);
    expect(problem(t.setup())).toBe("");
    t.send({ op: "close" }); t.send({ op: "open" });
    expect(t.setup().voting).toEqual({ pick: "three", rounds: 5, long: "some" });
    t.send({ op: "voting", pick: "host" });
    expect(t.send({ op: "start" })).toBe(false);
  });
  it("offers every game, brings none back before all were played, and ends after the chosen number of rounds", () => {
    const t = voting("all", 4), seen: string[] = [];
    t.send({ op: "start" });
    for (let i = 0; i < 4; i++) {
      until(t, "vote");
      expect(t.seen().rounds).toBe(4);
      expect(t.sim.options.length).toBe(3 - (i % 3));
      const game = t.sim.options[0]; seen.push(game);
      choose(t, game); until(t, game === "a/one" ? "adjust" : "play");
      if (t.sim.stage === "adjust") { t.sim.order("a", { k: "adjust", op: "play" }); t.sim.tick(0.1); }
      played(t, ["a", "b"]);
      t.sim.tick(20); t.sim.tick(0);
    }
    expect(new Set(seen.slice(0, 3)).size).toBe(3);
    expect(t.sim.stage).toBe("over");
    t.sim.tick(0.1);
    expect(t.results[0].mode).toBe("tournament");
    t.sim.startMatch(); t.sim.tick(0);
    expect(t.seen()).toMatchObject({ stage: "vote", round: 1, rounds: 4, tournament: { games: [] } });
  });
  it("lets the host, and nobody else, change the round that won before it is asked for", () => {
    const t = voting("three", 2);
    t.send({ op: "start" }); choose(t, "a/one"); until(t, "adjust");
    expect(t.games).toEqual([]);
    expect(t.sim.order("b", { k: "adjust", op: "open" })).toBe(false);
    expect(t.sim.order("a", { k: "adjust", op: "open" })).toBe(true);
    t.sim.tick(20);
    expect(t.seen().adjusting).toBe("a"); expect(t.games).toEqual([]);
    for (const settings of [{ level: "moon" }, { seconds: 61 }, null]) t.sim.order("a", { k: "adjust", op: "set", settings } as never);
    expect(t.sim.order("a", { k: "adjust", op: "set", settings: { mode: "pair", level: "hill", seconds: 90 } })).toBe(t.games.length === 0);
    t.sim.tick(0.1);
    expect(t.games).toHaveLength(1);
    expect(t.games[0]).toMatchObject({ mode: "pair", variantOf: "one", level: "hill", seconds: 90 });
    expect(t.sim.order("a", { k: "adjust", op: "open" })).toBe(false);
  });
  it("goes on by itself when the host does nothing or leaves, and starts a game without settings at once", () => {
    const t = voting("three", 3);
    t.send({ op: "start" }); choose(t, "a/one"); until(t, "adjust");
    t.sim.order("a", { k: "adjust", op: "open" });
    t.sim.removePlayer("a"); t.sim.tick(0.1);
    expect(t.games).toHaveLength(1);
    const u = voting("three", 3);
    u.send({ op: "start" }); choose(u, "a/two"); until(u, "draw"); u.sim.tick(1);
    expect(u.games).toHaveLength(1);
    const v = voting("three", 3);
    v.send({ op: "start" }); choose(v, "a/one"); until(v, "adjust"); v.sim.tick(9);
    expect(v.games).toHaveLength(1);
  });
  it("starts with the time that suits a game, and with teams when the tournament has them", () => {
    const t = voting("three", 2, ["a", "b", "c", "d"]);
    t.send({ op: "teams", count: 2 }); t.send({ op: "start" });
    for (const id of ["a", "b", "c", "d"]) t.sim.order(id, { k: "vote", n: t.sim.options.indexOf("a/one") });
    until(t, "adjust"); t.sim.order("a", { k: "adjust", op: "play" }); t.sim.tick(0.1);
    expect(t.games[0]).toMatchObject({ mode: "pair", seconds: 150 });
    expect(t.games[0].people.map((p) => p.team).sort()).toEqual([1, 1, 2, 2]);
    const round = { name: "X", laws: [], tournament: { seconds: [60, 90], usual: 60 } };
    expect(standard("x/y", round, 0, [])).toEqual({ game: "x/y", settings: { seconds: 60 } });
    expect(standard("x/y", undefined, 0, [])).toBe("x/y");
  });
});
