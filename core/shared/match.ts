import { mixed } from "./outfit.ts";
import { MAX_PLAYERS, NUM_COLORS, TEAM_NAMES } from "./config.ts";
import type { Gone, MatchResult } from "./result.ts";
import type { Rank } from "./round.ts";
import type { Slot } from "./schema.ts";
import { goesWith } from "./plan.ts";
import { MOST_TEAMS, SPLIT, allows, offers, teamsIn, type Sided } from "./split.ts";

/** The settings a mode needs for the rounds below. Games can add their own. */
export interface MatchMode extends Sided {
  /** The only level that it is played on. */
  level?: string;
  respawn?: boolean; friendlyFire?: boolean; winBy: string; koTarget: number; timeLimit: number;
  winsNeeded: number; countdown: number; resultsTime: number;
}
export interface MatchContent {
  /** Not every game has weapons. */
  classes: Record<string, { name?: string; primary?: string; secondary?: string }>;
  weapons?: Record<string, { magazine: number }>;
  skins: Record<string, unknown>;
  levels: Record<string, unknown>;
  modes: Record<string, MatchMode>;
}
export interface MatchPlayer {
  name: string; cls: string; color: number; skin: string; team: number; host: boolean; owner: boolean; ready: boolean; inGame: boolean; bot: boolean; alive: boolean;
  a: Slot; b: Slot; dashCd: number; barrierCd: number; wins: number; kos: number; falls: number;
  /** Only in some games: how many lives are left, and once it is over the place that the game itself gave. */
  lives?: number; place?: number;
}
export interface MatchMeta { respawnIn: number; nextClass: string }
interface Players<P> extends Iterable<[string, P]> {
  get(id: string): P | undefined; set(id: string, p: P): unknown; delete(id: string): unknown;
  values(): Iterable<P>; keys(): Iterable<string>;
}
export interface MatchState<P> {
  players: Players<P>; mode: string; level: string; /** How the host divides people, see split.ts. */ split: number; phase: string; timer: number; winner: string;
  teamWins: { [team: number]: number }; botCount: number; content: string;
  roundRanks?: string;
  /** One of PRACTICE: whether everybody tries the game before this match. */ practice: number;
}
/** A player, or a whole team in team modes. */
interface Side<P> { name: string; team: number; members: P[]; ids: string[]; kos: number }
export interface Profile { name?: string; color?: number; skin?: string; cls?: string; team?: number; ready?: boolean }

/** Most modes have at most this many teams. Only modes with more use the other ones. */
const FEW = 4;
/** How long 3, 2, 1 takes. As soon as everybody is ready, only this is left of the time before the start. */
export const COUNT = 3.2;
/** Seconds that the last ones still have to read the card of a round once most people are ready. */
const HURRY = 4;
/** Where practice is, in `state.practice`. It always happens before the first round, while phase is still "countdown". */
export const PRACTICE = {
  /** There is none. */ none: 0,
  /** Everybody plays for themselves in their own window. The server only counts who is ready. */ on: 1,
  /** It is over, and the window grows into the match. */ over: 2,
} as const;
/** How long the window takes to grow into the match, before 3, 2, 1. */
export const GROW = 1;
/** At most this many seconds of practice when everybody knows the game. Usually they are ready sooner. Every law and what is at stake add to it. */
export const KNOWN = 15;
/** The least that the card stays, which only shows when the host wants no practice at all. */
const BRIEF = 8;
/** News about somebody this shortly after practice began can still show that nobody needs it. */
const JUST_NOW = 1.5;
/** Who needs practice, and how long it may take. The room knows, because the rules have no memory of people. */
export interface Rehearsal {
  /** When to practise: only when somebody never played this, before every match, or not at all. */
  when(): "first" | "always" | "never";
  /** What kind of game this is now. Empty when there is nothing to practise. */
  kind(): string;
  /** At most this many seconds. */
  seconds(): number;
  /** Did this person practise this kind of game before? */
  knows(id: string): boolean;
  /** This person practised, until they were ready or until the time was up. */
  learned(id: string): void;
  /** Is this person connected now? Somebody who is gone must not keep the others waiting. */
  here(id: string): boolean;
}

/** Planets and other places need names that are not in here, or nobody knows who is meant. */
export const BOT_NAMES = ["Pip", "Moss", "Bolt", "Juno", "Rook", "Tank", "Fizz", "Olive", "Dash", "Nib", "Echo"];

/**
 * Everything around the fight, shared by all games: players, classes, teams, bots, lobby, rounds and winning.
 * A game extends this with its own world. Its constructor must end with contentChanged() and startMatch().
 */
export abstract class Match<P extends MatchPlayer, C extends MatchContent, M extends MatchMeta> {
  abstract readonly state: MatchState<P>;
  abstract content: C;
  abstract readonly rng: () => number;
  readonly meta = new Map<string, M>();
  /** Goes up with every new match. */
  matchId = 0;
  protected nextId = 1;
  protected contestants = 0;
  private matchOver = false;
  /** One round decides, and it always has a result: also after a draw. For rounds that another game asked for. */
  single = false;
  /** Filled in by the room. Without it there is no practice. */
  rehearsal?: Rehearsal;
  /** Extra seconds to read before the start, for laws and for what is at stake. */
  reading = 0;
  /** People are still loading, so the time before the start stands still. */
  waiting = false;
  /** No round of this match has begun yet. */
  private fresh = false;
  /** What people said about being ready since the match was started. */
  private said = new Map<string, boolean>();
  /** Everybody who was there when practice began. Whoever comes in later never keeps it going. */
  private trying = new Set<string>();
  /** How many bots there should be, if there is room. */
  private bots = 0;
  /** Called when somebody has won a match. */
  onResult?: (r: MatchResult) => void;
  /** Called when a round starts, and when it is over. A round that is stopped has no end. The end of a match comes after its result. */
  onBell?: (now: "start" | "end") => void;
  /** Seconds that this match was played, without countdowns and results. */
  played = 0;
  /** Everybody who took part, also when they left since, by the same clock. */
  private took = new Map<string, { name: string; team: number; from: number; time: number; alive: boolean }>();
  /** Until when everybody stayed in, by the same clock. */
  private lasted = new Map<string, number>();

  protected abstract newPlayer(): P;
  protected abstract newMeta(cls: string, bot: boolean): M;
  /** Can it be hit, pushed and targeted? */
  abstract active(p: P): boolean;
  /** Puts a player into the level, alive and with full ammo. */
  abstract spawn(id: string): void;
  /** Rebuilds the chosen level and removes everything that was flying around. */
  abstract loadLevel(): void;

  get mode(): C["modes"][string] { return (this.content.modes[this.state.mode] ?? Object.values(this.content.modes)[0]) as C["modes"][string]; }
  classOf(p: P): C["classes"][string] { return (this.content.classes[p.cls] ?? Object.values(this.content.classes)[0]) as C["classes"][string]; }
  get teams(): number { return teamsIn(this.mode, this.state.split); }
  sameTeam(a: P, b: P): boolean { return a === b || (this.teams > 0 && a.team === b.team); }
  /** May `by` hurt `p`? Your own bombs always can. */
  protected canHurt(by: string, p: P): boolean {
    const from = this.state.players.get(by);
    return !from || from === p || this.mode.friendlyFire || !this.sameTeam(from, p);
  }
  // ---------------------------------------------------------------- players

  addPlayer(id: string, name: string, bot = false): P {
    // Before picking a colour, because a bot that leaves frees one.
    if (!bot && this.state.phase === "lobby") this.fillBots(1);
    const used = new Set([...this.state.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) color++;
    const p = this.newPlayer();
    p.name = name;
    p.color = color;
    p.bot = bot;
    const classes = Object.keys(this.content.classes);
    const cls = bot ? classes[Math.floor(this.rng() * classes.length)] : classes[0];
    const skins = Object.keys(this.content.skins);
    p.skin = bot ? skins[Math.floor(this.rng() * skins.length)] : skins[0];
    p.inGame = bot || this.state.phase === "lobby";
    p.alive = false;
    this.meta.set(id, this.newMeta(cls, bot));
    this.state.players.set(id, p);
    this.balanceTeams();
    if (p.inGame) this.enter(id);
    else this.equip(p, cls);
    return p;
  }

  /** Goes from the menu into the running match. */
  enter(id: string): void {
    const p = this.state.players.get(id);
    if (!p) return;
    p.inGame = true;
    // Joining halfway through an elimination round means watching until the next one.
    if (!this.mode.respawn && this.state.phase === "playing" && this.contestants > 1) p.alive = false;
    else if (!p.alive) this.spawn(id);
    if (this.state.practice === PRACTICE.on && !p.bot && this.knows(id)) p.ready = true;
  }

  /** Goes back to the menu while the match continues for the others. */
  leaveMatch(id: string): void {
    const p = this.state.players.get(id);
    if (!p || this.state.phase === "lobby") return;
    p.inGame = p.alive = false;
  }

  /** Applies menu choices. Anything invalid is ignored. */
  setProfile(id: string, c: Profile): void {
    const p = this.state.players.get(id);
    if (!p || !c || typeof c !== "object") return;
    if (typeof c.name === "string" && c.name) p.name = c.name;
    if (typeof c.skin === "string" && (Object.hasOwn(this.content.skins, c.skin) || mixed(c.skin))) p.skin = c.skin;
    if (typeof c.ready === "boolean" && !(this.state.practice === PRACTICE.over)) {
      p.ready = c.ready;
      if (this.state.phase === "countdown") this.said.set(id, c.ready);
      if (c.ready && this.state.practice === PRACTICE.on) this.rehearsal?.learned(id);
    }
    if (typeof c.cls === "string") this.setClass(id, c.cls);
    if (Number.isInteger(c.color) && c.color! >= 0 && c.color! < NUM_COLORS && c.color !== p.color) {
      const owner = [...this.state.players.values()].find((q) => q.color === c.color);
      // Bots give up their colour, people keep it.
      if (!owner || owner.bot) { if (owner) owner.color = p.color; p.color = c.color!; }
    }
    // No switching sides in the middle of a match.
    if (Number.isInteger(c.team) && c.team! >= 1 && c.team! <= Math.max(FEW, this.teams) && (this.state.phase === "lobby" || !p.inGame)) {
      p.team = c.team!;
      this.balanceTeams();
    }
  }

  /** Gives everybody a valid team and lets bots fill the smaller ones. */
  balanceTeams(): void {
    // People in the lobby already stand in the teams that were chosen, also while the mode still has to change.
    const n = this.state.phase === "lobby" && this.state.split > SPLIT.solo ? this.state.split : this.teams;
    if (!n) return;
    const size = Array<number>(n + 1).fill(0);
    const all = [...this.state.players.values()], live = this.state.phase !== "lobby";
    const place = (p: P) => {
      let best = 1;
      for (let t = 2; t <= n; t++) if (size[t] < size[best]) best = t;
      p.team = best;
      size[best]++;
    };
    const keeps = (p: P) => p.team >= 1 && p.team <= n && (!p.bot || live);
    for (const p of all) if (keeps(p)) size[p.team]++;
    for (const p of all) if (!p.bot && !keeps(p)) place(p);
    for (const p of all) if (p.bot && !keeps(p)) place(p);
  }

  removePlayer(id: string): void {
    const person = this.state.players.get(id)?.bot === false;
    this.state.players.delete(id);
    this.meta.delete(id);
    if (this.state.phase !== "lobby") return;
    if (person) this.fillBots();
    this.balanceTeams();
  }

  setClass(id: string, cls: string): void {
    const m = this.meta.get(id), p = this.state.players.get(id);
    if (!m || !p || !Object.hasOwn(this.content.classes, cls)) return;
    m.nextClass = cls;
    // Elimination rounds lock your class until the next round.
    if (this.mode.winBy !== "last" || this.state.phase !== "playing" || !p.inGame) this.equip(p, cls);
  }

  protected equip(p: P, cls: string): void {
    p.cls = cls;
    const C = this.classOf(p);
    p.dashCd = p.barrierCd = 0;
    for (const [slot, weapon] of [[p.a, C.primary], [p.b, C.secondary]] as const) this.load(slot, weapon ?? "");
  }
  protected load(slot: Slot, weapon: string): void {
    slot.weapon = weapon;
    slot.ammo = this.content.weapons?.[weapon]?.magazine ?? 0;
    slot.cd = slot.reload = 0;
  }

  /** This bot leaves first, when there have to be fewer. */
  unwanted = "";
  setBots(count: number): void {
    this.state.botCount = this.bots = count;
    this.fillBots();
  }
  /** Bots make room when there are many people, and come back when there is room again. */
  private fillBots(joining = 0): void {
    const bots = [...this.state.players].filter(([, p]) => p.bot).map(([id]) => id), people = [...this.state.players.keys()].length - bots.length;
    const count = Math.min(this.bots, Math.max(0, MAX_PLAYERS - people - joining));
    while (bots.length > count) { const i = bots.indexOf(this.unwanted); this.removePlayer(bots.splice(i, 1)[0]); }
    for (let n = bots.length; n < count; n++) {
      const names = new Set([...this.state.players.values()].map((p) => p.name));
      this.addPlayer(`bot${this.nextId++}`, BOT_NAMES.find((b) => !names.has(b)) ?? "Bot", true);
    }
  }

  /** Resets scores and starts the first round. With `again` it is the same start once more, so what people said about being ready still counts. */
  startMatch(again = false): void {
    if (!again) this.said.clear();
    this.fresh = true;
    this.matchId++;
    this.played = 0;
    this.lasted.clear();
    this.took.clear();
    this.matchOver = false;
    this.balanceTeams();
    this.resetTeamWins();
    for (const p of this.state.players.values()) {
      p.wins = p.kos = p.falls = 0;
      // Starting from the lobby takes everybody along.
      if (this.state.phase === "lobby") p.inGame = true;
      p.ready = false;
    }
    this.startRound();
  }

  private resetTeamWins(): void {
    for (let i = 0; i <= Math.max(FEW, this.teams); i++) this.state.teamWins[i] = 0;
  }

  /** Ends any match and brings everyone back to the menu, standing on the chosen level. */
  toLobby(): void {
    const s = this.state;
    this.matchOver = false;
    s.phase = "lobby";
    s.timer = s.practice = 0;
    this.fillBots();
    this.balanceTeams();
    this.loadLevel();
    for (const p of s.players.values()) { p.alive = false; p.inGame = true; p.ready = false; }
    for (const id of s.players.keys()) this.spawn(id);
  }

  private startRound(): void {
    if (this.matchOver) return this.toLobby();
    this.loadLevel();
    const s = this.state;
    if (this.mode.winBy === "kos") for (const p of s.players.values()) p.kos = 0;
    for (const p of s.players.values()) p.alive = p.ready = false;
    for (const [id, p] of s.players) if (p.inGame) this.spawn(id);
    this.contestants = this.sides().length;
    s.winner = "";
    s.timer = this.mode.countdown;
    s.phase = this.mode.countdown > 0 ? "countdown" : "playing";
    this.rehearse();
    this.onBell?.("start");
  }

  // ---------------------------------------------------------------- practice

  private knows(id: string): boolean { const r = this.rehearsal; return !!r && r.when() !== "always" && r.knows(id); }
  private get humans(): [string, P][] { return [...this.state.players].filter(([, p]) => p.inGame && !p.bot); }
  /** Decides whether this match starts with practice: only before its first round, and only when somebody needs it. */
  private rehearse(): void {
    const s = this.state, r = this.rehearsal, people = this.humans;
    s.practice = PRACTICE.none;
    const kept = this.said, votes = () => { for (const [id, p] of people) p.ready = kept.get(id) ?? p.ready; };
    if (!r || !this.fresh || s.phase !== "countdown" || !people.length || !r.kind()) return votes();
    if (r.when() === "never") { s.timer = Math.max(s.timer, BRIEF + this.reading); return votes(); }
    this.practise(people.every(([id]) => this.knows(id)));
    votes();
  }
  /**
   * Everybody gets the same window before every match. When they all know the game it is short, and it waits for all of them. Otherwise
   * it only waits for whoever is new. Remembers who was here at the start, also when a game introduces practice later in the match.
   */
  protected practise(known = false): void {
    const s = this.state;
    this.familiar = known;
    s.practice = PRACTICE.on;
    s.timer = this.trial + COUNT;
    this.trying = new Set(this.humans.map(([id]) => id));
    for (const [id, p] of this.humans) p.ready = !known && this.knows(id);
  }
  private familiar = false;
  private get trial(): number { return (this.familiar ? KNOWN : this.rehearsal!.seconds()) + this.reading; }
  /** It turned out that somebody knows this game already. */
  knew(id: string): void {
    const s = this.state, p = s.players.get(id);
    if (s.practice !== PRACTICE.on || !p?.inGame || this.said.has(id) || !this.knows(id)) return;
    p.ready = true;
    // Nobody saw the practice yet, so do as if it never began.
    if (s.timer > this.trial + COUNT - JUST_NOW) this.rehearse();
  }
  private endPractice(): void {
    const s = this.state;
    this.fresh = false;
    for (const [id] of this.humans) if (this.trying.has(id) && this.rehearsal!.here(id)) this.rehearsal!.learned(id);
    s.practice = PRACTICE.over;
    s.timer = COUNT + GROW;
  }

  /** Everybody who has to press a button did. Computer players always are. */
  private get everybodyReady(): boolean {
    let people = this.humans;
    if (this.state.practice === PRACTICE.on) {
      const first = people.filter(([id]) => this.trying.has(id));
      if (first.length) people = first;
    }
    // Somebody without a connection can't press anything.
    if (this.state.practice) {
      const here = people.filter(([id]) => this.rehearsal!.here(id));
      if (here.length) people = here;
    }
    return people.length > 0 && people.every(([, p]) => p.ready);
  }

  /** Most people did, so in a round between other rounds nobody keeps the whole room waiting. */
  private get mostReady(): boolean { const all = this.humans; return this.single && all.filter(([, p]) => p.ready).length > all.length / 2; }

  protected stepPhase(dt: number): void {
    const s = this.state, mode = this.mode;
    if (s.phase === "lobby") return;
    if (s.phase === "countdown") {
      if (this.waiting) return;
      s.timer -= dt;
      if (s.practice === PRACTICE.on) {
        if (this.familiar && s.timer > COUNT + HURRY && this.mostReady) s.timer = COUNT + HURRY;
        if (s.timer <= COUNT || this.everybodyReady) this.endPractice();
        return;
      }
      if (s.timer > COUNT && s.practice !== PRACTICE.over && this.everybodyReady) s.timer = COUNT;
      else if (s.practice !== PRACTICE.over && s.timer > COUNT + HURRY && this.mostReady) s.timer = COUNT + HURRY;
      if (s.timer <= 0) { s.phase = "playing"; s.timer = s.practice = 0; this.fresh = false; this.said.clear(); }
    } else if (s.phase === "playing") {
      s.timer += dt;
      for (const [id, p] of s.players) if (p.inGame && !p.bot) this.took.set(id, { name: p.name, team: this.teams ? p.team : 0, from: this.took.get(id)?.from ?? this.played, time: (this.took.get(id)?.time ?? 0) + dt, alive: p.alive });
      this.played += dt;
      for (const [id, p] of s.players) if (p.inGame && (this.active(p) || (p.lives ?? 0) > 0)) this.lasted.set(id, this.played);
      const winner = this.findWinner(mode);
      if (winner !== undefined) this.endRound(winner);
    } else {
      s.timer -= dt;
      if (s.timer <= 0) this.startRound();
    }
  }

  private sides(): Side<P>[] {
    const sides = new Map<string | number, Side<P>>();
    for (const [id, p] of this.state.players) {
      if (!p.inGame) continue;
      const key = this.teams ? p.team : id;
      let side = sides.get(key);
      if (!side) sides.set(key, (side = { name: this.teams ? `${TEAM_NAMES[p.team]} team` : p.name, team: this.teams ? p.team : 0, members: [], ids: [], kos: 0 }));
      side.members.push(p);
      side.ids.push(id);
      side.kos += p.kos;
    }
    return [...sides.values()];
  }

  private hasSurvivor(side: Side<P>): boolean { return side.members.some((p) => this.active(p)); }

  /** For games where somebody can win at once: the id of who wins now, "" while nobody may win yet, or undefined for the normal rules. */
  protected forced(): string | undefined { return undefined; }

  /** undefined = keep playing, null = a draw. */
  private findWinner(mode: MatchMode): Side<P> | null | undefined {
    let sides = this.sides();
    const forced = this.forced();
    if (mode.winBy === "none" || !sides.length || forced === "") return undefined;
    if (forced) return sides.find((side) => side.ids.includes(forced)) ?? null;
    if (mode.winBy === "last" && !mode.respawn) {
      // Only surviving sides can win at the bell. A surviving team keeps all its knockouts.
      sides = sides.filter((side) => this.hasSurvivor(side));
      if (!sides.length) return null;
      if (sides.length === 1 && this.contestants > 1) return sides[0];
    }
    const [first, second] = sides.sort((a, b) => b.kos - a.kos);
    if ((mode.winBy === "kos" && first.kos >= mode.koTarget) || (mode.timeLimit > 0 && this.state.timer >= mode.timeLimit)) {
      return second?.kos === first.kos ? null : first;
    }
    return undefined;
  }

  private endRound(winner: Side<P> | null): void {
    const s = this.state;
    if (winner) {
      for (const p of winner.members) p.wins++;
      const wins = winner.team ? ++s.teamWins[winner.team] : winner.members[0].wins;
      this.matchOver = wins >= this.mode.winsNeeded;
    }
    if (this.single) this.matchOver = true;
    s.winner = !winner ? "Draw" : `${winner.name} wins the ${this.matchOver ? "match!" : "round"}`;
    s.phase = "results";
    s.timer = this.mode.resultsTime * (this.matchOver ? 2 : 1);
    if (this.matchOver) this.onResult?.(this.result());
    this.onBell?.("end");
  }

  /** If the round stopped now. Games with a special finishing order can share it here. Must not advance the match. */
  liveRanks(): Rank[] { return this.result().players; }

  /** Who came where: by rounds won, then by score, then by who stayed in longest. In a single round staying in counts for more than score. A game that gave everybody a place itself is always right, because that is what people saw. */
  protected result(): MatchResult {
    const s = this.state, own = !this.teams && (this.single || this.mode.winsNeeded <= 1) && [...s.players.values()].every((p) => !p.inGame || !!p.place), stayed = (side: Side<P>) => (this.mode.respawn ? 0 : Math.max(...side.ids.map((id) => this.lasted.get(id) ?? 0)));
    const all = this.sides();
    // When the last sides go out together, their knockouts must not turn a draw into a win.
    const wiped = this.single && this.mode.winBy === "last" && !this.mode.respawn && !all.some((side) => this.hasSurvivor(side));
    const tiedAt = wiped ? Math.max(...all.map(stayed)) : -1;
    const sides = all.map((side) => {
      const wins = side.team ? s.teamWins[side.team] : side.members[0].wins, time = stayed(side);
      return { side, rank: this.single ? [wins, time, time === tiedAt ? 0 : side.kos] : [wins, side.kos, time] };
    });
    const better = (a: number[], b: number[]) => { const i = a.findIndex((v, n) => v !== b[n]); return i >= 0 && a[i] > b[i]; };
    const players = sides.flatMap(({ side, rank }) => side.members.map((p, n) => ({
      id: side.ids[n], name: p.name, bot: p.bot, team: side.team, place: own ? p.place! : 1 + sides.filter((o) => better(o.rank, rank)).length, score: p.kos, wins: p.wins, falls: p.falls,
      ...(this.took.has(side.ids[n]) ? { came: this.took.get(side.ids[n])!.from / this.played } : {}),
    })));
    const forGood = !this.mode.respawn && this.mode.winsNeeded <= 1;
    const left: Gone[] = [...this.took].filter(([id]) => !players.some((p) => p.id === id))
      .map(([id, t]) => ({ id, name: t.name, team: t.team, came: t.from / this.played, stayed: t.time / this.played, out: forGood && !t.alive }));
    return { mode: s.mode, level: s.level, seconds: this.played, teams: this.teams > 0, players: players.sort((a, b) => a.place - b.place || b.score - a.score), left };
  }

  /** Can this mode be played on this level? */
  protected fits(mode: string, level: string): boolean { return goesWith(this.content.modes, mode, level); }
  /** Every level that goes with the mode and the teams that are chosen now. */
  get fitting(): string[] { return Object.keys(this.content.levels).filter((l) => this.fits(this.state.mode, l) && this.teamHomes(l) >= this.state.split); }
  /** How many teams have a place to start on this level. */
  protected teamHomes(_level: string): number { return MOST_TEAMS; }
  /** Can this be played like that at all, with some mode on some level? */
  canSplit(split: number): boolean { return offers(this.content.modes, this.content.levels, (l) => this.teamHomes(l), split); }
  /** Do the mode and the level that are chosen now go with the teams that are chosen? */
  get suits(): boolean { return allows(this.mode, this.state.split) && this.teamHomes(this.state.level) >= this.state.split; }
  /**
   * The host chooses how people are divided. In the lobby the mode or the level may have to change after that. During a match
   * it has to go with them, or with the `mode` that comes next, and the match starts again.
   */
  setSplit(split: number, mode = this.state.mode): void {
    const s = this.state, next = this.content.modes[mode], was = this.teams;
    if (!next || !this.canSplit(split)) return;
    if (s.phase === "lobby") {
      s.split = split;
      if (this.teams !== was) this.toLobby(); else this.balanceTeams();
    } else if (allows(next, split) && this.teamHomes(s.level) >= split) {
      s.split = split;
      if (mode === s.mode && this.teams !== was) this.startMatch();
    }
  }
  setMode(mode: string): void {
    if (!Object.hasOwn(this.content.modes, mode)) return;
    this.state.mode = mode;
    if (this.state.phase === "lobby") this.toLobby();
    else this.startMatch();
  }
  setLevel(level: string): void {
    if (!Object.hasOwn(this.content.levels, level)) return;
    this.state.level = level;
    if (this.state.phase === "lobby") this.toLobby();
    else { this.matchOver = false; this.startRound(); }
  }

  /** Call after editing `content`, so that players receive it. */
  contentChanged(): void {
    if (!Object.hasOwn(this.content.levels, this.state.level)) this.state.level = Object.keys(this.content.levels)[0];
    if (!Object.hasOwn(this.content.modes, this.state.mode)) this.state.mode = Object.keys(this.content.modes)[0];
    this.state.content = JSON.stringify(this.content);
  }
}
