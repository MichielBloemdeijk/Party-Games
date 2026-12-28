import { mixed } from "./outfit.ts";
import { MAX_PLAYERS, NUM_COLORS, TEAM_NAMES } from "./config.ts";
import type { Gone, MatchResult } from "./result.ts";
import type { Slot } from "./schema.ts";

/** The settings a mode needs for the rounds below. Games can add their own. */
export interface MatchMode {
  respawn?: boolean; teams: number; friendlyFire?: boolean; winBy: string; koTarget: number; timeLimit: number;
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
  players: Players<P>; mode: string; level: string; phase: string; timer: number; winner: string;
  teamWins: { [team: number]: number }; botCount: number; content: string;
}
/** A player, or a whole team in team modes. */
interface Side<P> { name: string; team: number; members: P[]; ids: string[]; kos: number }
export interface Profile { name?: string; color?: number; skin?: string; cls?: string; team?: number; ready?: boolean }

/** Most modes have at most this many teams. Only modes with more use the other ones. */
const FEW = 4;
/** How long 3, 2, 1 takes. As soon as everybody is ready, only this is left of the time before the start. */
export const COUNT = 3.2;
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
  get teams(): number { const n = Math.min(TEAM_NAMES.length - 1, Math.floor(this.mode.teams)); return n >= 2 ? n : 0; }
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
    if (typeof c.ready === "boolean") p.ready = c.ready;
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
    const n = this.teams;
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

  setBots(count: number): void {
    this.state.botCount = this.bots = count;
    this.fillBots();
  }
  /** Bots make room when there are many people, and come back when there is room again. */
  private fillBots(joining = 0): void {
    const bots = [...this.state.players].filter(([, p]) => p.bot).map(([id]) => id), people = [...this.state.players.keys()].length - bots.length;
    const count = Math.min(this.bots, Math.max(0, MAX_PLAYERS - people - joining));
    while (bots.length > count) this.removePlayer(bots.pop()!);
    for (let n = bots.length; n < count; n++) {
      const names = new Set([...this.state.players.values()].map((p) => p.name));
      this.addPlayer(`bot${this.nextId++}`, BOT_NAMES.find((b) => !names.has(b)) ?? "Bot", true);
    }
  }

  /** Resets scores and starts the first round. */
  startMatch(): void {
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
    s.timer = 0;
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
    this.onBell?.("start");
  }

  /** Everybody who has to press a button did. Computer players always are. */
  private get everybodyReady(): boolean {
    let people = 0;
    for (const p of this.state.players.values()) if (p.inGame && !p.bot) { if (!p.ready) return false; people++; }
    return people > 0;
  }

  protected stepPhase(dt: number): void {
    const s = this.state, mode = this.mode;
    if (s.phase === "lobby") return;
    if (s.phase === "countdown") {
      s.timer -= dt;
      if (s.timer > COUNT && this.everybodyReady) s.timer = COUNT;
      if (s.timer <= 0) { s.phase = "playing"; s.timer = 0; }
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

  /** For games where somebody can win at once: the id of who wins now, "" while nobody may win yet, or undefined for the normal rules. */
  protected forced(): string | undefined { return undefined; }

  /** undefined = keep playing, null = a draw. */
  private findWinner(mode: MatchMode): Side<P> | null | undefined {
    const all = this.sides(), forced = this.forced();
    if (mode.winBy === "none" || !all.length || forced === "") return undefined;
    if (forced) return all.find((side) => side.ids.includes(forced)) ?? null;
    if (mode.winBy === "last" && !mode.respawn) {
      const standing = all.filter((side) => side.members.some((p) => this.active(p)));
      if (standing.length === 0) return null;
      if (standing.length === 1 && this.contestants > 1) return standing[0];
    }
    const top = [...all].sort((a, b) => b.kos - a.kos);
    if (mode.winBy === "kos" && top[0].kos >= mode.koTarget) return top[1]?.kos === top[0].kos ? null : top[0];
    if (mode.timeLimit > 0 && this.state.timer >= mode.timeLimit) return top[1]?.kos === top[0].kos ? null : top[0];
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

  /** Who came where: by rounds won, then by score, then by who stayed in longest. In a single round staying in counts for more than score. A game that gave everybody a place itself is always right, because that is what people saw. */
  protected result(): MatchResult {
    const s = this.state, own = !this.teams && (this.single || this.mode.winsNeeded <= 1) && [...s.players.values()].every((p) => !p.inGame || !!p.place), stayed = (side: Side<P>) => (this.mode.respawn ? 0 : Math.max(...side.ids.map((id) => this.lasted.get(id) ?? 0)));
    const sides = this.sides().map((side) => ({ side, rank: [side.team ? s.teamWins[side.team] : side.members[0].wins, ...(this.single ? [stayed(side), side.kos] : [side.kos, stayed(side)])] }));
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
