import { ServerError, matchMaker, type AuthContext, type Client } from "@colyseus/core";
import type { Game, GameDef } from "../shared/game.ts";
import { LawBook } from "../shared/lawbook.ts";
import type { PlayerResult } from "../shared/result.ts";
import { partnerTeams, type Rank, type RoundOrder } from "../shared/round.ts";
import { roundRanks } from "../shared/trip.ts";
import type { GameStats } from "../shared/stats.ts";
import type { GameMessage } from "../shared/talk.ts";
import { rounds } from "./games.ts";
import { playerId } from "./player.ts";
import { askers, createRoom, ears, outbox } from "./room.ts";

/** How long a round waits for people whose browser is still loading. */
const WAIT = 14;
/** Seconds before the start: to read what you are going to do, and more for every law and for what is at stake. It starts earlier when everybody is ready. */
const CARD = 9, READ = 2;
/** Half of the seconds that the end of a round is shown. */
const END = 3.75;

/** To the other games. In one process, as in tests, they are right here. */
export const wire = { send: (m: GameMessage): void => { void receive(m); } };

export async function receive(m: GameMessage): Promise<void> {
  if (m.k === "answer") return askers.get(m.to)?.(m.report);
  if (m.k === "heard") return ears.get(m.to)?.onHeard?.(m.from, m.id, m.answer);
  if (m.k === "say") {
    let answer: unknown = null;
    try { answer = ears.get(m.to)?.onSay?.(m.from, m.id, m.what) ?? null; }
    catch (e) { console.warn(`${m.to} could not answer ${m.from}`, e); }
    return wire.send({ k: "heard", from: m.to, to: m.from, id: m.id, answer });
  }
  const { from: to, order } = m, { id } = order;
  try { wire.send({ k: "answer", to, report: { id, room: (await matchMaker.createRoom(`${order.game}-round`, { order, from: to })).roomId } }); }
  catch (e) { console.warn(`Could not start a round of ${order.game}`, e); wire.send({ k: "answer", to, report: { id, failed: true } }); }
}

/** Makes a game ready for one round: with its laws, its length and its bots. The book keeps the laws while it is played. */
export function setUpRound<C, F>(game: string, def: GameDef<C, F>, sim: Game<C>, order: RoundOrder): LawBook {
  const content = sim.content as any, mode = content.modes[order.mode];
  if (!mode) throw new Error(`${game} has no mode called ${order.mode}`);
  sim.single = true;
  sim.setBots(0);
  sim.reading = READ * Math.min(3, order.laws.length + (order.stake ? 1 : 0));
  const offered = rounds[game]?.[order.variantOf ?? order.mode];
  const changes = (order.variantOf ? offered?.tournament?.modes?.[order.mode]?.set : undefined) ?? offered?.set;
  Object.assign(mode, changes, { timeLimit: order.seconds, countdown: Math.max(CARD, mode.countdown) + sim.reading, resultsTime: END });
  // A mode from the menu says itself whether it has fixed teams: Infected makes up its own sides.
  const everybody = [...order.people, ...order.bots], fixed = order.variantOf ? offered?.tournament?.modes?.[order.mode]?.teams ?? 0 : Math.floor(mode.teams ?? 0);
  if (fixed >= 2 && !everybody.some((p) => p.team)) {
    const teams = partnerTeams(everybody, order.variantOf ? fixed : offered?.sides ?? fixed), count = Math.max(0, ...Object.values(teams));
    for (const p of everybody) if (teams[p.id]) p.team = teams[p.id];
    if (count && !order.variantOf && offered?.sides) mode.teams = count;
  }
  for (const law of order.laws) def.laws?.[law]?.(content);
  const book = new LawBook(sim as Game<any>, order);
  sim.contentChanged();
  sim.state.botMode = "fight";
  sim.setMode(order.mode);
  if (order.level) sim.setLevel(order.level);
  sim.startMatch();
  for (const b of order.bots) {
    const p = sim.addPlayer(b.id, b.name, true);
    // Bots are already in play when they arrive, so their profile cannot change sides.
    if (b.team && b.team <= sim.teams) p.team = b.team;
    sim.setProfile(b.id, b);
  }
  return book;
}

/** A room that plays one round for another game, says who came where, and closes. */
export function createRoundRoom<C, F>(game: string, def: GameDef<C, F>, saveFile: string, stats?: GameStats) {
  return class RoundRoom extends createRoom(game, def, saveFile, {}, stats) {
    order!: RoundOrder;
    book!: LawBook;
    from = "";
    waited = 0;
    started = false;
    result: PlayerResult[] | null = null;
    private nextRanks = 0;
    private entrants?: Set<string>;

    /** A local stand-in can finish the game, but the caller only recognises the seats it sent. */
    private publishRanks(players: Rank[], final: boolean): void {
      const ids = this.entrants;
      if (!ids) return;
      const value = JSON.stringify(roundRanks(this.order.id, players.filter((p) => ids.has(p.id)), final));
      if (this.state.roundRanks !== value) this.state.roundRanks = value;
    }

    onCreate(options?: { order: RoundOrder; from: string }) {
      super.onCreate();
      this.order = options!.order;
      if (this.order.stake?.individual) this.entrants = new Set([...this.order.people, ...this.order.bots].map((p) => p.id));
      this.from = options!.from;
      this.tally.allies = this.order.people.flatMap(({ id, mates }) => {
        const friends = mates ?? this.order.stake?.goals?.[id]?.mates;
        return friends?.length ? [[id, ...friends]] : [];
      });
      this.book = setUpRound(game, def, this.sim, this.order);
      this.sim.waiting = true;
      this.book.send = (m) => this.broadcast("law", m);
      // A page asks what the laws are, or points at somebody who made a sound.
      this.onMessage("law", (c, m) => { if (!this.ids.has(c.sessionId)) return; if (typeof m?.point === "string") this.book.point(this.idOf(c), m.point); else c.send("law", { news: this.book.news }); });
      this.sim.onResult = (r) => {
        this.result = r.players;
        this.publishRanks(r.players, true);
        // An empty order closes an abandoned round without adding a match to the leaderboards.
        if (!r.players.length) return;
        // With a law it is no normal match. Without one, the tally looks at the settings of the round, as in any other match.
        const tally = this.tally.result(r, this.sim), tuned = this.order.laws.length > 0;
        outbox.send({ k: "match", game, tuned, round: true, result: { ...r, allies: this.tally.allies }, tally: tuned ? { ...tally, fair: 0 } : tally });
      };
    }
    /** Not the room that people see from outside, and news for people in this game is not for here. */
    override announce() {}
    /** A temporary round must never load or replace a campaign in the main room. */
    override goOn() {}
    override writeMatch(_match: object) {}
    override save() {}
    /** Nobody can change anything here. */
    override pickHost() {}
    override setHost() {}
    override mayAdmin(_c: Client) { return false; }

    override onAuth(c: Client, options: any, context: AuthContext) {
      if (options?.watch === true && options.uid === "") return super.onAuth(c, options, context);
      if (options?.watch === true || !this.order.people.some((p) => p.id === playerId(String(options?.uid ?? "")))) throw new ServerError(4003, "You are not in this round");
      return super.onAuth(c, options, context);
    }
    override onJoin(client: Client, options: any) {
      if (options.watch === true) return super.onJoin(client, options);
      const id = playerId(String(options.uid)), { name, color, skin, team } = this.order.people.find((p) => p.id === id)!;
      super.onJoin(client, { ...options, name, color, skin });
      // Reconnecting to a player we kept is different from arriving halfway through an elimination game.
      if (!this.state.players.get(id)?.inGame) {
        if (team && team <= this.sim.teams) this.sim.setProfile(id, { team });
        this.sim.enter(id);
      }
      // Who is here can begin to practise while the others load.
      if (!this.started) this.sim.startMatch(true);
    }

    override step(dt: number) {
      const s = this.state;
      this.empty = 0;
      if (!this.started) {
        this.waited += dt;
        this.started = this.waited > WAIT || this.order.people.every((p) => s.players.has(p.id));
        if (this.started) {
          // Give everybody a fair starting place without losing votes made while others loaded.
          this.sim.waiting = false;
          this.sim.startMatch(true);
        }
      }
      super.step(dt);
      // Only a round with a personal goal needs this. Colyseus sends changed places and includes them on reconnect.
      if (this.entrants && !this.result && s.phase === "playing" && (this.nextRanks -= dt) <= 0) {
        this.nextRanks = 0.2;
        this.publishRanks(this.sim.liveRanks(), false);
      }
      if (!this.result || (s.phase === "results" && s.timer > dt)) return;
      wire.send({ k: "answer", to: this.from, report: { id: this.order.id, players: this.result } });
      this.result = null;
      this.broadcast("over");
      this.setFixedTimestep(() => {}, 1);
      setTimeout(() => void this.disconnect(), 1500);
    }
  };
}
