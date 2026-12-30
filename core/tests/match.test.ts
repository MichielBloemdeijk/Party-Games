import { schema, t, type SchemaType } from "@colyseus/schema";
import { describe, expect, test } from "vitest";
import { Match, type MatchContent, type MatchMeta, type MatchMode } from "../shared/match.ts";
import type { MatchResult } from "../shared/result.ts";
import { matchFields, playerFields, Slot } from "../shared/schema.ts";

const Player = schema(playerFields(), "Contestant");
type Player = SchemaType<typeof Player>;
const State = schema({ ...matchFields({ mode: "fight", level: "floor", bots: 0 }), players: t.map(Player) }, "Contest");

/** Run the shared match clock and scorekeeping without a game's movement or weapons. */
class Fight extends Match<Player, MatchContent, MatchMeta> {
  readonly state = new State();
  readonly rng = () => 0.5;
  content: MatchContent = {
    classes: { fighter: {} }, skins: { hat: {} }, levels: { floor: {} },
    modes: { fight: { teams: 0, winBy: "last", koTarget: 10, timeLimit: 2, winsNeeded: 1, countdown: 0, resultsTime: 1 } },
  };
  newPlayer() { return new Player({ a: new Slot(), b: new Slot() }); }
  newMeta(cls: string) { return { nextClass: cls, respawnIn: 0 }; }
  active(p: Player) { return p.alive; }
  spawn(id: string) { this.state.players.get(id)!.alive = true; }
  loadLevel() {}
  tick() { this.stepPhase(1); }
}

function fight(scores: number[], settings: Partial<MatchMode> = {}, single = true) {
  const match = new Fight(), state = match.state;
  Object.assign(match.mode, settings);
  match.single = single;
  const players = scores.map((_, i) => match.addPlayer(String(i), "Player " + i));
  let result: MatchResult | undefined;
  match.onResult = (r) => { result = r; };
  match.startMatch();
  players.forEach((p, i) => { p.kos = scores[i]; });
  const places = () => players.map((_, i) => result?.players.find((p) => p.id === String(i))?.place);
  return { match, state, players, places };
}

describe("last standing", () => {
  test("only survivors compete on score at the bell", () => {
    const { match, players, state, places } = fight([5, 1, 2]);
    match.tick();
    players[0].alive = false;
    match.tick();
    expect(state.winner).toBe("Player 2 wins the match!");
    expect(places()).toEqual([3, 2, 1]);
  });

  test("only the top survivors share first, even if an eliminated player scored more", () => {
    const { match, players, state, places } = fight([5, 1, 1, 0]);
    players[0].alive = false;
    match.tick(); match.tick();
    expect(state.winner).toBe("Draw");
    expect(places()).toEqual([4, 1, 1, 3]);
  });

  test("a surviving team keeps its whole score and an eliminated team cannot win", () => {
    const { match, players, state, places } = fight([0, 1, 5, 4, 1, 3], { teams: 3 });
    // Teams are 0+3, 1+4 and 2+5. Only the first two have a survivor.
    for (const i of [2, 3, 5]) players[i].alive = false;
    match.tick(); match.tick();
    expect([...state.teamWins].slice(1, 4)).toEqual([1, 0, 0]);
    expect(places()).toEqual([1, 2, 3, 1, 2, 3]);
  });

  test("tied teams with a survivor share first with every teammate", () => {
    const { match, players, state, places } = fight([0, 1, 5, 2, 1, 3], { teams: 3 });
    for (const i of [2, 3, 5]) players[i].alive = false;
    match.tick(); match.tick();
    expect(state.winner).toBe("Draw");
    expect(places()).toEqual([1, 1, 3, 1, 1, 3]);
    expect(players.every((p) => !p.wins)).toBe(true);
  });

  test("the last two to fall together share first despite different scores", () => {
    const { match, players, state, places } = fight([9, 2, 0]);
    players[0].alive = false;
    match.tick();
    players[1].alive = players[2].alive = false;
    match.tick();
    expect(state.winner).toBe("Draw");
    expect(places()).toEqual([3, 1, 1]);
  });

  test("one survivor wins immediately, before the clock runs out", () => {
    const { match, players, places } = fight([9, 0]);
    players[0].alive = false;
    match.tick();
    expect(match.played).toBe(1);
    expect(places()).toEqual([2, 1]);
  });

  test("a tied timeout in free play awards no win and starts another round", () => {
    const { match, players, state } = fight([5, 1, 1], {}, false);
    players[0].alive = false;
    match.tick(); match.tick();
    expect(state.winner).toBe("Draw");
    expect(players.map((p) => p.wins)).toEqual([0, 0, 0]);
    match.tick();
    expect(state.phase).toBe("playing");
    expect(players.every((p) => p.alive)).toBe(true);
  });

  test("a player who started alone can play until the bell", () => {
    const { match, state, places } = fight([0]);
    match.tick();
    expect(state.phase).toBe("playing");
    match.tick();
    expect(places()).toEqual([1]);
  });

  test("a KO race still counts the leader's score while they wait to respawn", () => {
    const { match, players, places } = fight([5, 1, 2], { winBy: "kos", respawn: true });
    players[0].alive = false;
    match.tick(); match.tick();
    expect(places()).toEqual([1, 3, 2]);
  });
});
