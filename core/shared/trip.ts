import type { SignedLaw } from "./laws.ts";
import type { PlayerResult } from "./result.ts";
import type { Came, Rank, RoundModes, RoundOrder, RoundPlayer, RoundRanks, RoundReport, Stake } from "./round.ts";
import { rngFrom } from "./random.ts";

/** When a team result needs individual places, count contribution first and falls second. */
function individual(players: Rank[], luck: Map<string, number>): Came[] {
  return [...players].sort((a, b) => a.place - b.place || b.score - a.score || a.falls - b.falls || luck.get(a.id)! - luck.get(b.id)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((p, i) => ({ id: p.id, place: i + 1 }));
}

/** The same draw for the sign, the results and the caller, even after a seat leaves or the order changes. */
export function roundRanks(id: string, players: Rank[], final: boolean): RoundRanks {
  if (!players.some((p) => p.team > 0)) return { order: players.map(({ id, place }) => ({ id, place })), final };
  const draw = (who: string) => {
    let seed = 0;
    for (const c of id + "/" + who) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0;
    return rngFrom(seed)();
  };
  const teams = Object.fromEntries(players.map((p) => [p.id, p.place]));
  const first = players[0], drawOnly = !final && players.every((p) => p.place === first.place && p.score === first.score && p.falls === first.falls);
  return { order: individual(players, new Map(players.map((p) => [p.id, draw(p.id)]))), teams, final, ...(drawOnly && { drawOnly: true }) };
}

/** What everybody sees about the round that is coming or being played. `room` is where to go, once it is there. */
export interface Trip<L extends string = string> { id: string; room: string; game: string; laws: L[]; seconds: number; /** What it is about. */ stake?: Stake }

/**
 * For games that ask for rounds of other games: one round at a time, and it always ends.
 * When the other game does not run, breaks or never answers, luck decides who came where.
 */
export class RoundTrip<L extends string = string> {
  now: Trip<L> | null = null;
  /** Who came where, once it is over. */
  places: Came[] | null = null;
  /** Luck decided. */
  dice = false;
  asked = false;
  private age = 0;
  private written: SignedLaw[] = [];
  private readonly rng: () => number;
  private readonly send?: (o: RoundOrder) => void;
  private readonly modes: Record<string, RoundModes>;
  constructor(rng: () => number, send?: (o: RoundOrder) => void, modes: Record<string, RoundModes> = {}) { this.rng = rng; this.send = send; this.modes = modes; }

  private list(big: boolean): string[] { return Object.entries(this.modes).flatMap(([id, modes]) => Object.keys(modes).filter((m) => !!modes[m].big === big).map((m) => `${id}/${m}`)); }
  /** All short games that can be played, as "crumble/korace". Nothing here knows which games those are. */
  get games(): string[] { return this.list(false); }
  /** The ones that take minutes, in another order every time. A short war plays only a few of them, and not always the same. */
  get bigs(): string[] { return this.list(true).map((game) => ({ game, at: this.rng() })).sort((a, b) => a.at - b.at).map(({ game }) => game); }
  /** Which of these can still be played. A saved war may have planned a game that is hidden or gone by now. */
  still(games: string[] = []): string[] { const left = games.filter((g) => this.modeOf(g)); return left.length ? left : games; }
  modeOf(game: string) { const [id, mode] = game.split("/"); return this.modes[id]?.[mode]; }

  clear(): void { this.now = this.places = null; }
  plan(id: string, game: string, laws: L[], seconds: number, written: SignedLaw[] = [], stake?: Stake): void {
    this.written = written;
    this.places = null; this.dice = this.asked = false; this.age = 0;
    this.now = { id, room: "", game, laws, seconds, ...(stake && { stake }) };
  }
  /** Asks for the round. Not too early, because it only waits a few seconds for people whose browser is slow. */
  ask(people: RoundPlayer[], bots: RoundPlayer[], pick?: { mode?: string; level?: string; individual?: string }): void {
    this.asked = true;
    const { id, game, laws, seconds, stake } = this.now!, m = this.modeOf(game), [folder, base] = game.split("/");
    if (!this.send || !m) return this.roll([...people, ...bots].map((p) => p.id));
    if (stake && pick?.individual) stake.individual = pick.individual;
    const mode = pick?.mode ?? base, required = pick && m.tournament?.modes?.[mode]?.level;
    const level = required ?? pick?.level ?? m.levels?.[Math.floor(this.rng() * m.levels.length)];
    this.send({ id, game: folder, mode, ...(mode !== base && { variantOf: base }), level, seconds, laws, written: this.written, people, bots, ...(stake && { stake }) });
  }
  /** An answer came in. `knows` says who takes part. */
  hear(r: RoundReport, knows: (id: string) => boolean, everybody: () => string[], shareTeamPlaces = false): boolean {
    if (!this.now || r.id !== this.now.id || this.places) return false;
    if ("failed" in r) this.roll(everybody());
    else if ("players" in r) this.places = this.rank(r.players.filter((p) => knows(p.id)), shareTeamPlaces);
    else this.now.room = r.room;
    return true;
  }
  private rank(players: PlayerResult[], shareTeamPlaces: boolean): Came[] {
    if (!players.some((p) => p.team > 0)) return players.map((p) => ({ id: p.id, place: p.place, ...(p.none && { none: true }) }));
    // The game ranks teams. A pair in first place shares the first two prizes, so the next team starts at third.
    if (shareTeamPlaces) return players.map((p) => ({
      id: p.id, place: 1 + players.filter((other) => other.place < p.place).length, ...(p.none && { none: true }),
    }));
    if (this.now?.stake?.individual) return roundRanks(this.now.id, players, true).order;
    return individual(players, new Map(players.map((p) => [p.id, this.rng()])));
  }
  /** There is somewhere to go, or already a result. */
  get ready(): boolean { return !!this.now?.room || !!this.places; }
  /** Counts how long the round takes. True when it should have been over for a while. */
  late(dt: number): boolean { this.age += dt; return !this.places && this.age > (this.now?.seconds ?? 0) + 150; }
  roll(ids: string[]): void {
    this.dice = true;
    const luck = new Map(ids.map((id) => [id, this.rng()]));
    this.places = [...ids].sort((a, b) => luck.get(a)! - luck.get(b)!).map((id, i) => ({ id, place: i + 1 }));
  }
}
