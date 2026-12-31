import { NUM_COLORS } from "../../core/shared/config.ts";
import type { Call, TVCue } from "../../core/shared/game.ts";
import { Match, PRACTICE, type MatchMeta, type Profile } from "../../core/shared/match.ts";
import type { MatchResult, PlayerResult } from "../../core/shared/result.ts";
import { duelOf, goalOrder } from "../../core/shared/round.ts";
import type { Goal, RoundModes, RoundOrder, RoundReport, Stake } from "../../core/shared/round.ts";
import { Slot } from "../../core/shared/schema.ts";
import { ShipTalk, type Harbour, type Told } from "../../core/shared/ship.ts";
import { Courier, type Post } from "../../core/shared/news.ts";
import { RoundTrip } from "../../core/shared/trip.ts";
import { commandExpert } from "./admiral.ts";
import { decideExpert } from "./expert.ts";
import { botStyle, decide } from "./bots.ts";
import { Campaign, type WarState } from "./campaign.ts";
import { Finale, UNIT_IDS, armyOf, command, sizeOf, type Army, type FinaleState } from "./finale.ts";
import { Helm } from "./helm.ts";
import { defaultContent } from "./library.ts";
import { KINDS, type Kind } from "./map.ts";
import { Player, WarRoomState, type Front, type Fx, type Last, type Mine, type Offer, type Order, type Person, type Seen, type Stage } from "./schema.ts";
import { WONDERS } from "./deck.ts";
import { paintOf } from "./worlds.ts";
import { LAWS, TITLES, planetName, type Battle, type Content, type Law } from "./spec.ts";
import { STEP, count, newStory, prizes, withCounts, type Story } from "./story.ts";

/** Everything needed to go on after a restart. Plain JSON. */
interface Saved {
  v: 1; mode: string; level: string; war: WarState; front: FinaleState | null; people: Record<string, Person>; stage: Stage; paused: Stage; left: number; waited: number; serial: number;
  last: Last | null; offers: Offer[]; played: number; story?: Story; go?: string[]; pause?: number;
  /** What the ship still has to hear, and what it answered. */
  told?: Told[]; ship?: Harbour | null;
}
const r1 = (n: number) => Math.round(n * 10) / 10;
const small = (a: Army) => armyOf(r1(a.dart), r1(a.tank), r1(a.bomber));

/** Keep the map compact unless rounding would change the ships or speed of either launch preview. */
export function mapArmy(a: Army): Army {
  const rounded = small(a);
  if ((sizeOf(a) >= 1) !== (sizeOf(rounded) >= 1) || Math.round(sizeOf(a)) !== Math.round(sizeOf(rounded))) return a;
  return UNIT_IDS.every((u) => (a[u] > 0) === (rounded[u] > 0) && Math.floor(a[u] / 2) === Math.floor(rounded[u] / 2)) ? rounded : a;
}
/** Seconds with too few people before the war waits. */
const PATIENCE = 15;
/** Seconds to look at the map before the last battle. */
const LOOKING = 12;

const stars = (n: number): string => `${n === 0.5 ? "½" : n} ${n > 1 ? "stars" : "star"}`;

/** The war as a game: who may do what and when. The rules of the war itself are in campaign.ts and finale.ts. */
export class WarSim extends Match<Player, Content, MatchMeta> {
  readonly state = new WarRoomState();
  content: Content;
  /** Only the last battle, without a war before it. Nothing of it is saved. */
  readonly battle: boolean;
  readonly rng: () => number;
  private emit: (f: Fx) => void;
  private tell: (id: string, type: string, data: unknown) => void;
  private trip: RoundTrip<Law>;
  /** A room admits exactly the people on its order, even when a bot changes hands later. */
  private invited: string[] = [];
  /** Round ids stay fixed until settlement. The war seat may have a new owner by then. */
  private readonly seats = new Map<string, string>();

  war: Campaign | null = null;
  front: Finale | null = null;
  stage: Stage = "choose";
  /** What the war goes back to after waiting. */
  private paused: Stage = "choose";
  /** Seconds left in this stage. */
  left = 0;
  /** Everybody has ended their turn, and what was left of it before the last seconds began, in case somebody goes back. */
  private ended = false;
  private spare = 0;
  /** Who has the menu open. */
  private readonly held = new Set<string>();
  /** Everybody in the war, also who is not here now. */
  people: Record<string, Person> = {};
  /** For the graphs at the end. */
  story: Story = newStory([]);
  /** When everybody could begin to choose, and how long the last battle has been going on. */
  private opened = 0;
  private fought = 0;
  private last: Last | null = null;
  private offers: Offer[] = [];
  readonly go = new Set<string>();
  /** When the bots of a side decide, and when they answer. */
  private thinking = new Map<number, number>();
  private slow = 0;
  /** For how long somebody has not been here. */
  private gone = new Map<string, number>();
  private short = 0;
  private waking = false;
  private waited = 0;
  private serial = 0;
  /** Before the finale goes on, to look at what changed. */
  protected pause = 0;
  /** How often a bot looks for something to do in the finale, per second. */
  protected keen = 0.35;
  private stale = false;
  private unkept = false;
  private sent = 0;
  private kept = 0;
  private seconds = 0;
  private readonly ships: ShipTalk;
  /** Who flies over the map. Never saved, and nothing in the war looks at it. */
  private readonly helm = new Helm();
  /** What the planets of everybody in the ship still have to hear. */
  readonly courier: Courier;
  /** The war before this one, in case somebody ended it by accident. */
  private old: Saved | null = null;

  constructor(opts: { content?: Content; emit?: (f: Fx) => void; tell?: (id: string, type: string, data: unknown) => void; rng?: () => number; ask?: (o: RoundOrder) => void; say?: (to: string, id: string, what: unknown) => void; rounds?: Record<string, RoundModes>; battle?: boolean } = {}) {
    super();
    this.battle = opts.battle ?? false;
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.tell = opts.tell ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.ships = new ShipTalk(this.battle ? undefined : opts.say, () => ({ who: (id) => this.people[id], laws: (this.war?.state.planets ?? []).flatMap((p) => p.laws) }));
    this.courier = new Courier(() => this.homes, this.battle ? undefined : opts.say);
    this.trip = new RoundTrip(() => this.rng(), opts.ask, opts.rounds);
    this.contentChanged();
    this.toLobby();
  }

  playingRound(): boolean { return this.state.phase === "playing" && this.stage === "play" && !!this.trip.now?.room; }

  tvCue(): TVCue | undefined {
    if (this.stage === "wait") return "quiet";
    if (this.stage === "bell" || this.stage === "play") return "round";
    if (this.stage === "result" || this.stage === "chapter" || this.stage === "twist") return "break";
    if (this.stage === "finale") {
      const f = this.front?.state;
      if (f && ((f.act === f.acts && f.left <= 15) || (f.grip && !f.shield && f.grip.left < f.left && f.grip.left <= 15))) return "finish";
      return "action";
    }
  }

  get rules() { return this.content.world.main; }

  override contentChanged(): void {
    super.contentChanged();
    // The room saves the setting separately. Keep the time left when the host changes it too.
    if (this.war && this.stage === "choose") this.unkept = true;
  }

  // ---------------------------------------------------------------- players

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string): MatchMeta { return { respawnIn: 0, nextClass: cls }; }
  active(p: Player): boolean { return p.alive; }
  spawn(id: string): void { const p = this.state.players.get(id); if (p) p.alive = true; }
  loadLevel(): void {}
  /** Nothing moves by itself here. */
  apply(): void {}

  private isHere(id: string): boolean { return !!this.people[id]?.bot || !!this.state.players.get(id)?.inGame; }
  private get crowd(): string[] { return Object.keys(this.people).filter((id) => !this.people[id].bot); }
  private get around(): string[] { return this.crowd.filter((id) => this.isHere(id)); }
  /** A side that only the computer plays for, also because everybody is away. */
  private idle(side: number): boolean { return !this.war!.state.sides[side].people.some((id) => !this.people[id].bot && this.isHere(id)); }

  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot), known = this.war && this.people[id];
    if (!known) return p;
    // Back in the war as the same person. Nobody waits for them to practise.
    this.dress(p, known); if (this.rehearsing) p.ready = true;
    p.inGame = p.alive = true;
    this.back(id);
    return p;
  }
  private dress(p: Player, as: Person): void {
    const other = [...this.state.players.values()].find((q) => q !== p && q.color === as.color);
    if (other) other.color = p.color;
    Object.assign(p, { name: as.name, color: as.color, skin: as.skin });
  }
  private back(id: string): void {
    this.gone.delete(id);
    // Everything stayed theirs. The bot only did what they would have done.
    const p = this.people[id], s = this.war!.state;
    if (p.stand) { p.bot = false; delete p.stand; s.bots = s.bots.filter((b) => b !== id); this.go.delete(id); this.mine(id); }
    const side = this.war!.sideOf(id);
    if (this.stage !== "wait" && side >= 0) this.war!.setAway(side, false);
    this.changed();
  }
  /** Nobody waits for somebody who went home: a bot plays with everything they have, until they are back. */
  private stand(id: string): boolean {
    const p = this.people[id], war = this.war;
    if (!p || !Object.hasOwn(this.people, id) || !war || p.bot || this.isHere(id) || this.stage === "over") return false;
    p.bot = p.stand = true; war.state.bots.push(id); this.gone.delete(id); this.go.delete(id);
    war.setAway(war.sideOf(id), false);
    this.thinking.set(war.sideOf(id), 1 + this.rng() * 3);
    this.changed();
    return true;
  }
  override setProfile(id: string, c: Profile): void {
    const mine = this.war && this.people[id], taken = this.war && Object.entries(this.people).some(([k, p]) => k !== id && p.color === c?.color);
    super.setProfile(id, taken ? { ...c, color: undefined } : c);
    const p = this.state.players.get(id);
    if (this.state.phase === "countdown") this.stale = true;
    if (!mine || !p || (mine.name === p.name && mine.color === p.color && mine.skin === p.skin)) return;
    Object.assign(mine, { name: p.name, color: p.color, skin: p.skin });
    this.changed();
  }
  override removePlayer(id: string): void { this.held.delete(id); super.removePlayer(id); if (this.war) this.changed(); }
  /** A bot that nobody comes back for. */
  private free(id: string): boolean { return !!this.people[id].bot && !this.people[id].stand; }
  /** Into the war from the menu. Somebody new takes the place of a bot, if there is one. */
  override enter(id: string): void {
    super.enter(id);
    const p = this.state.players.get(id), war = this.war;
    if (!p || !war || p.bot) return;
    p.alive = true;
    if (this.people[id]) return this.back(id);
    const sides = war.state.sides, side = sides.map((_, i) => i).filter((i) => sides[i].people.some((b) => this.free(b))).sort((a, b) => sides[a].stars - sides[b].stars)[0];
    if (side === undefined) return;
    const bot = sides[side].people.find((b) => this.free(b))!, s = war.state, swap = (list: string[]) => list.map((x) => (x === bot ? id : x));
    sides[side].people = swap(sides[side].people); s.bots = s.bots.filter((b) => b !== bot);
    if (bot in s.choices) { s.choices[id] = s.choices[bot]; delete s.choices[bot]; }
    if (s.writer === bot) s.writer = id;
    this.story.ids = swap(this.story.ids);
    const free = p.color >= 0 && p.color < NUM_COLORS && !Object.entries(this.people).some(([k, q]) => k !== bot && q.color === p.color), color = free ? p.color : this.people[bot].color;
    delete this.people[bot];
    super.removePlayer(bot);
    this.people[id] = { name: p.name, color, skin: p.skin, bot: false };
    this.dress(p, this.people[id]);
    if (this.seats.has(bot)) this.seats.set(bot, id);
    else if (this.trip.now && !this.front) this.trip.now.stake = this.stake();
    this.back(id);
  }
  /** Nothing to keep: the war knows everybody. This only tells the room not to wait for somebody who left. */
  seatOf(): undefined { return undefined; }
  keepSeat(): void {}

  // The bots of a war stay what they are until it is over.
  override setBots(count: number): void { if (this.war) this.state.botCount = count; else super.setBots(count); }
  // Tapping another length or level in the menu may not end a war of three days.
  override setMode(mode: string): void { if (!this.war) super.setMode(mode); }
  override setLevel(level: string): void { if (!this.war) super.setLevel(level); }

  // ---------------------------------------------------------------- the beginning and the end

  override toLobby(): void {
    if (this.war && this.stage !== "over" && !this.battle) this.old = this.snapshot();
    this.war = null; this.front = null; this.trip.clear(); this.last = null; this.offers = []; this.people = {}; this.ships.reset();
    this.state.war = this.state.front = ""; this.state.clock = -1;
    this.state.old = this.old ? `chapter ${this.old.war.chapter} of ${this.old.war.rules.chapters}` : "";
    this.unkept = true;
    const bots = this.state.botCount;
    this.helm.clear(); this.seats.clear(); this.go.clear(); this.waking = false;
    super.toLobby();
    super.setBots(bots);
  }
  override startMatch(): void {
    // After a battle the next one starts right away.
    if (this.war && !(this.battle && this.stage === "over")) return;
    super.startMatch();
    const s = this.state, m = this.mode, ids = [...s.players].filter(([, p]) => p.inGame).map(([id]) => id), pairs = !!this.content.levels[s.level]?.pairs;
    // With fewer than three sides there is no galaxy.
    for (let n = 1; ids.length < (pairs ? 6 : 3) || (pairs && ids.length % 2); n++) { const id = `bot-extra${n}`; if (s.players.get(id)) continue; this.addPlayer(id, ["Kiki", "Bram", "Zoef", "Mop", "Tup"][n % 5], true); ids.push(id); }
    const sides = pairs ? this.pairUp(ids) : ids.map((id) => [id]);
    this.people = Object.fromEntries(ids.map((id) => { const p = s.players.get(id)!; return [id, { name: p.name, color: p.color, skin: p.skin, bot: p.bot }]; }));
    const { games, bigs, works } = this.chosenGames();
    this.trip.clear();
    this.war = Campaign.start(this.rng, sides, this.battle ? { chapters: 1, turns: 1, economy: false, acts: m.acts } : { chapters: m.chapters, turns: m.turns, economy: m.economy, hold: m.hold, acts: m.acts, pace: m.pace, tech: m.tech, leaders: m.leaders, twists: m.twists, ...(m.events ? {} : { turnsOf: { event: [], vote: [], comet: [] } }) }, games.length ? games : [""], works, ids.filter((id) => this.people[id].bot), bigs);
    this.war.state.often = this.rules.bigGames; this.picked = this.wish;
    this.old = null; this.front = null; this.last = null; this.waited = this.short = this.seconds = this.fought = 0; this.gone.clear(); this.go.clear();
    this.story = newStory(ids);
    this.courier.open(JSON.stringify([ids, this.war.state]));
    if (this.battle) this.muster();
    this.note();
    if (this.battle) this.startFinale(); else this.begin("choose");
  }
  /** What the host picked, and what the war that is going on plays with. They differ until the next turn. */
  private get wish(): string { return `${this.rules.without}|${this.rules.bigGames}`; }
  private picked = "";
  /** The games that take part. A list that leaves out everything counts for nothing. */
  private chosenGames(): { games: string[]; bigs: string[]; works: Record<string, Law[]> } {
    const out = new Set(this.rules.without.split(",").map((g) => g.trim())), some = (all: string[]) => { const left = all.filter((g) => !out.has(g)); return left.length ? left : all; };
    const games = some(this.trip.games);
    return { games, bigs: some(this.trip.bigs), works: Object.fromEntries(games.map((g) => [g, this.trip.modeOf(g)!.laws.filter((l): l is Law => l in LAWS)])) };
  }
  private get fight(): Battle { return this.mode as unknown as Battle; }
  /** A battle without a war starts fair: everybody has the planet next to their ship, and the best ones are in the middle. */
  private muster(): void {
    const s = this.war!.state, { fleets, buildings } = this.fight, odd = this.rng() < 0.5 ? 0 : 1, kinds = ["yard", "fort"] as const, edge = kinds[this.rng() < 0.5 ? 0 : 1];
    s.sides.forEach((x, i) => { x.fleets = Array(fleets).fill(-1); x.orders = [...x.fleets]; s.planets[x.seat].owner = i; });
    s.planets.forEach((p, i) => {
      const middle = p.owner < 0;
      if (buildings > (middle ? 0 : 1)) Object.assign(p, { building: middle ? kinds[(i + odd) % 2] : edge, level: buildings });
    });
    s.phase = "finale";
  }
  /** First whoever chose somebody, then the rest in the order they came. */
  private pairUp(ids: string[]): string[][] {
    const left = new Set(ids), out: string[][] = [], take = (a: string, b: string) => { left.delete(a); left.delete(b); out.push([a, b]); }, wish = (id: string) => this.state.players.get(id)!.partner;
    for (const both of [true, false]) for (const a of ids) { const b = wish(a); if (left.has(a) && b !== a && left.has(b) && (!both || wish(b) === a)) take(a, b); }
    const rest = [...left].sort((a, b) => Number(this.state.players.get(a)!.bot) - Number(this.state.players.get(b)!.bot));
    for (let i = 0; i + 1 < rest.length; i += 2) take(rest[i], rest[i + 1]);
    return out;
  }
  protected override forced(): string | undefined {
    if (!this.war || this.stage !== "over") return "";
    const { emperor, sides } = this.war.state;
    return sides[emperor].people.find((id) => this.state.players.get(id)?.inGame) ?? [...this.state.players].find(([, p]) => p.inGame)?.[0];
  }
  /** The end stays on the screen, so that everybody can look at the graphs. */
  private end(): void {
    const { emperor, standing } = this.war!.state;
    Object.assign(this.state, { phase: "results", timer: this.mode.resultsTime, winner: this.battle ? `${this.nameOf(standing)} won the battle` : emperor === standing ? `${this.nameOf(emperor)} won everything` : `${this.nameOf(emperor)} rules the galaxy, ${this.nameOf(standing)} won the last battle` });
  }
  /** Both winners share the first place. The others follow by their stars. */
  protected override result(): MatchResult {
    const { sides, emperor, standing } = this.war!.state, first = new Set([emperor, standing]), rest = sides.map((_, i) => i).filter((i) => !first.has(i)), points = (i: number) => this.battle ? this.front!.state.crowns[i] : sides[i].stars;
    const players: PlayerResult[] = sides.flatMap((x, i) => x.people.map((id) => {
      const p = this.people[id];
      return { id, name: p.name, bot: p.bot, team: 0, place: first.has(i) ? 1 : 1 + first.size + rest.filter((j) => points(j) > points(i)).length, score: Math.round(points(i)), wins: this.battle ? Number(i === standing) : Number(i === emperor) + Number(i === standing), falls: 0 };
    }));
    return { mode: this.state.mode, level: this.state.level, seconds: this.seconds, teams: false, betrayals: this.story.betrayals, allies: sides.filter((s) => s.people.length > 1).map((s) => s.people), players: players.sort((a, b) => a.place - b.place || b.score - a.score) };
  }

  /** For the page and the ship: the names of a side. */
  nameOf(side: number): string { return this.war!.state.sides[side].people.map((id) => this.people[id].name).join(" and "); }

  // ---------------------------------------------------------------- saving

  private snapshot(): Saved {
    // Plain copies, because the war goes on while the file is written.
    return JSON.parse(JSON.stringify({ v: 1, mode: this.state.mode, level: this.state.level, war: this.war!.state, front: this.front?.state ?? null, people: this.people, stage: this.stage, paused: this.paused, left: this.spare || this.left, waited: this.waited, serial: this.serial, last: this.last, offers: this.offers, played: this.seconds, story: this.story, go: [...this.go], pause: this.state.phase === "countdown" ? LOOKING : this.pause, told: this.ships.told, ship: this.ships.now } satisfies Saved)) as Saved;
  }
  /** A battle ends when everybody has gone. A war waits for days. */
  stays(): boolean { return !this.battle; }
  unsaved(): object | undefined {
    if (!this.unkept || this.battle) return undefined;
    this.unkept = false; this.kept = 0;
    return { now: this.war ? this.snapshot() : null, old: this.old, post: this.courier.post };
  }
  restore(saved: unknown): void | false {
    if (!saved || typeof saved !== "object" || !("now" in saved || "old" in saved || "post" in saved)) return false;
    const { now, old, post } = (saved ?? {}) as { now?: Saved | null; old?: Saved | null; post?: Post };
    if ((now != null && now.v !== 1) || (old != null && old.v !== 1)) return false;
    this.courier.restore(post);
    this.old = old?.v === 1 ? old : null;
    if (now?.v === 1) this.goOn(now); else this.toLobby();
  }
  private goOn(from: Saved): void {
    const s = this.state;
    for (const [id, p] of [...s.players]) if (p.bot) super.removePlayer(id);
    s.mode = from.mode; s.level = from.level;
    s.phase = "playing"; s.timer = s.practice = 0; s.winner = "";
    this.matchId++;
    this.people = from.people; this.last = from.last; this.offers = from.offers; this.serial = from.serial; this.waited = from.waited; this.seconds = from.played; this.gone.clear();
    this.ships.reset(from.told, from.ship);
    if (from.war.bigs) from.war.bigs = this.trip.still(from.war.bigs);
    this.war = new Campaign(this.rng, from.war); this.picked = "";
    this.courier.resume(JSON.stringify([from.serial, from.war]));
    this.story = from.story ? withCounts(from.story) : newStory(Object.keys(from.people));
    // Saved before there were graphs: they begin here.
    if (!from.story) this.note();
    this.fought = this.story.crowns.length * STEP; this.opened = this.seconds;
    this.front = from.front ? new Finale(this.rng, from.front) : null;
    this.old = null;
    for (const [id, p] of Object.entries(this.people)) if (p.bot && !p.stand) this.addPlayer(id, p.name, true);
    for (const [id, p] of s.players) if (!p.bot && this.people[id]) { this.dress(p, this.people[id]); p.inGame = p.alive = true; if (this.people[id].stand) this.back(id); }
    this.pause = from.pause ?? 0;
    this.waking = true; this.short = 0;
    if (this.front) this.show();
    this.paused = from.paused;
    this.go.clear();
    for (const id of from.go ?? []) this.go.add(id);
    // The room of that round is gone, so it is played again.
    if (from.stage === "bell" || from.stage === "play") { this.begin("bell"); return; }
    this.stage = from.stage; this.ended = false; this.spare = 0;
    // Give people time to come back to a running clock. A stopped clock keeps its exact time.
    this.left = this.stage === "wait" || (this.stage === "choose" && !this.rules.turnTimer) ? from.left : Math.max(5, from.left);
    // It is already in the list of results.
    if (from.stage === "over") { this.end(); this.publish(); return; }
    this.think();
    this.changed();
  }
  private changed(): void { this.stale = this.unkept = true; }

  // ---------------------------------------------------------------- the clock

  tick(dt: number): void {
    // Whoever is alone and opens the menu can take their time, also before a battle.
    const still = this.held.size > 0 && this.around.length === 1 && this.held.has(this.around[0]);
    if (!still || this.state.phase !== "countdown" || this.state.practice === PRACTICE.on) this.stepPhase(dt);
    // Also after the end, because the last news comes then.
    this.courier.tick(dt);
    this.sent -= dt;
    // Before a battle everybody can see the map already.
    if (this.war && this.state.phase === "countdown") { this.state.clock = -1; this.tidings(); }
    if (!this.war || this.state.phase !== "playing") return;
    this.seconds += dt;
    const flown = this.helm.tick(dt, (id) => (this.isHere(id) ? Object.keys(this.people).indexOf(id) : -1));
    if (flown) this.emit({ k: "helm", all: flown });
    this.presence(dt);
    this.slow -= dt;
    if (this.slow <= 0) { this.slow = 0.25; this.runBots(); }
    const held = still && this.stage !== "play" && !(this.stage === "bell" && this.trip.asked);
    if (!held) { if (!this.patient) this.left -= dt; this.step(dt); }
    this.ships.tick(dt);
    this.kept += dt;
    if (this.stage === "finale" && this.kept > 5) this.unkept = true;
    this.state.clock = this.stage === "play" || this.stage === "over" || this.patient ? -1 : this.stage === "finale" ? Math.max(0, Math.ceil(this.front!.state.left)) : Math.max(0, Math.ceil(this.left));
    this.tidings();
  }
  private tidings(): void { if (this.stale && this.sent <= 0) { this.stale = false; this.sent = 0.1; this.publish(); } }
  /** Turning off the timer pauses only planning. A solo player can also take time to read results and pick a twist. */
  private get patient(): boolean {
    if (this.stage === "wait") return true;
    if (this.stage === "choose" && !this.rules.turnTimer) return !this.ended;
    const [me, more] = this.around, s = this.war!.state;
    if (!me || more) return false;
    return this.stage === "choose" ? !this.ended : this.stage === "twist" ? !!s.sides[s.chooser]?.people.includes(me) : this.stage === "result" || this.stage === "chapter";
  }
  private begin(stage: Stage, left = this.length(stage)): void {
    // A quorum break pauses the same turn, including those who already ended it.
    if (stage !== "wait" && this.stage !== "wait") this.go.clear();
    this.stage = stage; this.left = left; this.ended = false; this.spare = 0;
    if (stage === "choose") {
      for (const id of this.go) if (!(id in this.war!.state.choices)) this.go.delete(id);
      if (this.picked !== this.wish && !Object.keys(this.war!.state.choices).length) {
        const { games, bigs, works } = this.chosenGames();
        if (games.length) this.war!.play(games, works, bigs, this.rules.bigGames);
        this.picked = this.wish;
      }
      this.think(); this.opened = this.seconds;
    }
    if (stage === "bell") this.prepare();
    this.emit({ k: "stage", stage });
    this.changed();
  }
  private length(stage: Stage): number {
    const R = this.rules, s = this.war!.state;
    return { choose: R.choose + (s.rules.economy ? R.think : 0), bell: R.reveal, play: 0, result: R.result, chapter: R.chapter, twist: R.twist, finale: 0, over: 0, wait: 0 }[stage];
  }

  private step(dt: number): void {
    const war = this.war!, s = war.state;
    switch (this.stage) {
      case "choose": {
        // A phone that loses the connection for a moment does not lose its turn.
        const all = this.crowd.filter((id) => this.isHere(id) || (this.gone.get(id) ?? 0) < this.rules.absent).every((id) => id in s.choices && this.go.has(id)) && s.sides.every((x, i) => x.away || !this.idle(i) || x.people.every((id) => !this.people[id].bot || id in s.choices));
        // Nobody waits for the clock when everybody has ended their turn.
        if (all && !this.ended && (!this.rules.turnTimer || this.left > this.rules.ready)) {
          this.spare = this.left; this.left = this.rules.ready; this.emit({ k: "stage", stage: "choose" });
        }
        // Somebody changed their mind, and gets the rest of their time back.
        if (!all && this.spare) { this.left = this.spare; this.spare = 0; }
        this.ended = all;
        if (this.left <= 0 && !this.patient) this.ring();
        break;
      }
      case "bell":
        if (!this.trip.asked && this.left <= 2.5) this.askRound();
        if (this.left <= 0 && this.trip.ready) this.begin("play");
        else if (this.left < -15) this.trip.roll(this.players);
        break;
      case "play":
        if (this.trip.late(dt)) this.trip.roll(this.players);
        if (this.trip.places) this.settle();
        break;
      case "result": if (this.left <= 0 || this.agreed()) this.afterResult(); break;
      case "chapter": if (this.left <= 0 || this.agreed()) { if (s.phase === "finale") this.startFinale(); else this.begin(s.phase === "twist" ? "twist" : "choose"); } break;
      case "twist": if (this.left <= 0) war.pickTwist(s.chooser, s.offer[0]); if (s.phase === "choose") this.begin("choose"); break;
      case "finale": this.stepFinale(dt); break;
      case "wait": {
        const minute = Math.floor(this.waited);
        this.waited += dt / 60;
        if (Math.floor(this.waited) !== minute) this.changed();
        if (war.resume(this.around, this.waited)) {
          this.short = 0; this.waited = 0;
          this.begin(this.paused, this.paused === "choose" && this.left > 0 ? this.left : undefined);
        }
        break;
      }
    }
  }
  /** Everybody who is here tapped "go on". */
  private agreed(): boolean { return (this.around.length > 0 || !this.crowd.length) && this.around.every((id) => this.go.has(id)); }

  /** Who is here, who counts as away, and whether there are enough people to go on. */
  private presence(dt: number): void {
    const war = this.war!;
    for (const id of this.crowd) if (this.isHere(id)) this.gone.delete(id); else { this.gone.set(id, (this.gone.get(id) ?? 0) + dt); count(this.story, id, "away", dt); }
    // After a restart there may be only a fraction of a second left in a battle.
    // Wait before the first tick, even when a round was about to open.
    if (this.waking) {
      this.waking = false;
      if (this.stage !== "wait" && this.around.length < war.minimumActive) return this.waitForPeople();
    }
    if (this.stage === "wait" || this.stage === "over" || this.stage === "play" || this.stage === "bell") return;
    war.state.sides.forEach((x, i) => {
      const away = this.idle(i) && !x.people.some((id) => this.people[id].bot || (this.gone.get(id) ?? 0) < this.rules.absent);
      if (away && !x.away) { war.setAway(i, true); for (const id of x.people) this.go.delete(id); this.changed(); }
    });
    if (this.battle) return;
    // Between two games there is always a moment to wait. During one, whoever is left plays it to the end.
    const few = this.around.length < war.minimumActive;
    this.short = few ? this.short + dt : 0;
    if (this.short < (this.around.length ? PATIENCE : 5)) return;
    this.waitForPeople();
  }
  private waitForPeople(): void {
    this.short = 0; this.waited = 0; this.paused = this.stage;
    if (this.stage === "bell") this.trip.clear();
    // A restart can put a stopped turn into waiting before the first player reconnects.
    this.begin("wait", this.stage === "choose" && !this.rules.turnTimer ? this.spare || this.left : 0);
  }

  // ---------------------------------------------------------------- a turn

  /** The bell. Whoever did not choose goes somewhere anyway, so nobody misses the game. */
  private ring(): void {
    const war = this.war!, s = war.state;
    s.sides.forEach((x, i) => { for (const id of x.people) if (!(id in s.choices) && !x.away && this.isHere(id)) { const r = war.reach(i), own = r.filter((p) => s.planets[p].owner === i); const from = own.length ? own : r; war.choose(id, from[Math.floor(this.rng() * from.length)]); } });
    this.offers = [];
    if (s.writer && this.people[s.writer]) this.write(s.writer, s.cards[0], this.title());
    if (war.bell() < 0) { this.left = this.length("choose"); return; }
    this.begin("bell");
  }
  /** Everybody who writes a law does it here. */
  private write(id: string, law: Law, title: string): boolean {
    const where = planetName(this.war!.state.writes), ok = this.war!.writeLaw(id, law, title);
    if (!ok) return false;
    count(this.story, id, "laws");
    this.courier.tell("law", [id], title || LAWS[law][0], `${title ? `${LAWS[law][0]}, on` : "On"} ${where}`);
    return true;
  }
  /** Everybody who has a planet of their own in the ship, with their name. */
  private get homes(): Record<string, string> { return Object.fromEntries(Object.entries(this.people).filter(([, p]) => !p.bot).map(([id, p]) => [id, p.name])); }
  private title(): string { return TITLES[Math.floor(this.rng() * TITLES.length)]; }

  /** Which game is next, and with which laws. */
  private prepare(): void {
    this.seats.clear();
    const war = this.war!, s = war.state, finale = !!this.front, planet = finale ? null : s.planets[s.host], big = finale ? "" : war.big;
    // Between two acts, whatever was played least.
    const fresh = s.games.filter((g) => g !== this.last?.game), some = fresh.length ? fresh : s.games, least = Math.min(...some.map((g) => war.timesPlayed(g))), all = some.filter((g) => war.timesPlayed(g) === least), game = big || (planet?.game ?? all[Math.floor(this.rng() * all.length)]);
    const written = planet && !big ? war.activeLaws(planet).map((l) => ({ ...l, name: this.people[l.by]?.name ?? "" })) : [], seconds = this.trip.modeOf(game)?.big ?? (finale ? this.rules.shortRound : this.rules.round);
    this.trip.plan(`w${this.matchId}-${++this.serial}-${Math.floor(this.rng() * 1e6)}`, game, written.map((l) => l.law), seconds, written, finale ? { title: `Act ${this.front!.state.act} is over`, prize: "gets the most crowns", about: "The best third gets crowns", color: "#ffc94d" } : this.stake());
  }
  /**
   * What the round is about: the busiest planet for everybody, and for each person the planet they chose with the numbers there.
   * The game only knows places, so Power against Defence becomes: `ahead` is the help of a side in whole places, and `top` the last place that beats the bare Defence.
   */
  private stake(): Stake {
    const war = this.war!, s = war.state, n = war.crowd(), prize = this.rules.prize, rich = s.rules.economy;
    const called = new Set(Object.values(this.people).map((p) => p.name.trim().toLowerCase())), nameOf = (i: number) => (called.has(planetName(i).toLowerCase()) ? `planet ${planetName(i)}` : planetName(i)), big = (t: string) => t[0].toUpperCase() + t.slice(1);
    const sideAt = (id: string) => war.sideOf(id), rests = (id: string) => s.sides[sideAt(id)].plan === "dayoff", size = (id: string) => war.owned(sideAt(id)).length, named = (id: string) => this.people[id]?.name ?? "somebody", owner = (i: number) => s.planets[i].owner;
    const list = (all: string[]) => (all.length > 2 ? `${all.length} others` : all.join(" and ")), signed = (k: number) => (k < 0 ? `−${-k}` : `+${k}`);
    // The same order as in Campaign.settle: whoever has a day off does not count, and of two who are just as strong the smaller side goes first.
    const at = (i: number) => Object.keys(s.choices).filter((id) => s.choices[id] === i && !rests(id)).sort((a, b) => size(a) - size(b) || sideAt(a) - sideAt(b)), wall = (i: number) => war.defence(i).n;
    /** What helps the owner on top of their own result. Read from the numbers themselves: at the best result it counts, unless nothing the owner does can matter. */
    const extra = (i: number) => { const best = war.defence(i, n - 1).n; return best > wall(i) ? best - (n - 1) : -n; };
    const help = (id: string, i: number) => (sideAt(id) === owner(i) ? extra(i) : war.power(sideAt(id), i).n), ahead = (i: number) => Object.fromEntries(at(i).map((id) => [id, help(id, i)] as const).filter(([, k]) => k));
    // A free planet has no Defence at all: whoever is strongest gets it.
    const open = (i: number) => owner(i) < 0 && !s.planets[i].guest, limit = (i: number) => n - 1 - wall(i);
    const goals: Record<string, Goal> = {}, first = prize ? `Play for the win: ${stars(prize)}` : "Just have fun";
    for (const [id, i] of Object.entries(s.choices)) {
      const planet = nameOf(i), Planet = big(planet), mine = sideAt(id), home = owner(i), look = paintOf(s, i);
      // Somebody can come for another planet of yours at the same time.
      const others = s.planets.flatMap((p, j) => (p.owner === mine && (j !== i || rests(id)) && at(j).some((q) => sideAt(q) !== mine) ? [j] : [])), hold = others.filter((j) => war.defence(j).parts.some((p) => p.why === "guards" && p.n > 0)), partner = others.length === 1 ? at(others[0]).find((q) => sideAt(q) === mine) : undefined;
      const calm = rests(id) || (home === mine && !at(i).some((q) => sideAt(q) !== mine));
      const also = others.length ? ` ${big(others.length > 2 ? `${others.length} of your planets` : others.map(nameOf).join(" and "))} ${others.length > 1 ? "are" : "is"} attacked${calm ? "" : " too"}${partner ? `. ${named(partner)} defends it` : hold.length === others.length ? `. Your guards defend ${others.length > 1 ? "them" : "it"}` : others.length === 1 ? ", without guards" : ""}.` : "";
      if (rests(id)) { goals[id] = { title: "Your day off", about: `Nothing to win or lose for you on ${planet}.${also || ` ${first}`}`, planet: look }; continue; }
      const here = at(i), rivals = here.filter((q) => sideAt(q) !== mine), mates = here.filter((q) => q !== id && sideAt(q) === mine), guards = rivals.filter((q) => sideAt(q) === home), foes = [...guards, ...rivals.filter((q) => !guards.includes(q))], own = help(id, i), real = foes.filter((q) => help(q, i) > -n), strong = [...real].sort((a, b) => help(b, i) - help(a, i))[0];
      const even = home === mine ? [] : rivals.filter((q) => sideAt(q) !== home && (size(id) - size(q) || mine - sideAt(q)) < 0);
      const ties = Object.fromEntries(rivals.map((q) => [q, home === mine || sideAt(q) === home ? "Tie: the owner keeps it" : size(q) !== size(id) ? "Tie: the side with fewer planets gets it" : "Tie: first in the list gets it"]));
      // The end of the game only shows places. Whatever else counted is said there.
      const what = (q: string) => (sideAt(q) === home ? "Defence" : "Power"), ours = `${mates.length ? " The best of you counts." : ""}${own > 0 ? ` You had ${signed(own)} ${what(id)}` : strong && help(strong, i) < 0 ? ` ${named(strong)} had ${signed(help(strong, i))} ${what(strong)}` : real.length < foes.length ? " Being there did not help the Defence" : ""}`.replace(/\.$/, "");
      const theirs = strong && help(strong, i) > Math.max(0, own) ? `. ${named(strong)} had ${signed(help(strong, i))} ${what(strong)}` : own < 0 && own > -n ? `. You had ${signed(own)} ${what(id)}` : "";
      const rest = { ...(even.length ? { even } : {}), ...(rivals.length ? { ties } : {}), planet: look, foes, ahead: ahead(i), ...(mates.length ? { mates } : {}) };
      if (home === mine) {
        goals[id] = foes.length ? { ...rest, title: `Defend ${planet}!`, about: `Stop ${list(foes.map(named))}${strong && help(strong, i) > 0 ? ` (${signed(help(strong, i))})` : ""}. Your Defence is ${wall(i)} or more.${also}`, holds: true, top: limit(i), won: `${Planet} stays yours!${ours || (wall(i) ? " Defence {strength} held" : "")}`, lost: `You lose ${planet}${theirs}` }
          : { ...rest, title: `${Planet} is safe`, about: also ? also.trim() : rich ? "Nobody attacks it. A better place gives you more" : `Nobody attacks it. ${first}`, won: `${Planet} stays yours` };
        continue;
      }
      const need = wall(i), goal = { ...rest, ...(open(i) ? {} : { top: limit(i) }), won: `${Planet} is yours!${ours}`, lost: `${foes.length ? `${Planet} is not yours` : `${Planet} holds`}${theirs}` }, start = own ? ` You start with ${signed(own)}.` : "";
      goals[id] = !open(i) && limit(i) + own < 1 ? { ...goal, title: `${Planet} is out of reach`, about: `${s.mood === "peace" && home >= 0 ? "The council wants peace" : `Defence ${need} is too much today`}.${also || ` ${first}`}` }
        : real.length || !(open(i) || own > need) ? { ...goal, title: `Take ${planet}!`, about: `Beat ${[...(real.length ? [list(real.map(named))] : []), ...(open(i) || !need ? [] : [`Defence ${need}`])].join(" and ") || "one player"}.${start}${also}` }
        : { ...goal, title: `${Planet} is yours!`, about: `${open(i) ? "Nobody else wants it" : `You already have more than Defence ${need}`}.${also || ` ${first}`}` };
    }
    const i = s.host, planet = nameOf(i), here = at(i), guards = here.filter((id) => sideAt(id) === owner(i)), raid = here.filter((id) => sideAt(id) !== owner(i));
    return {
      // With two guards only the map can tell.
      title: `Battle for ${planet}`, planet: paintOf(s, i), prize: guards.length < 2 ? `takes ${planet}` : "", keeps: `keeps ${planet}`, wants: raid, ahead: ahead(i), goals, ...(prize ? { spoils: `+${stars(prize)}` } : {}),
      ...(guards.length ? { holder: guards[0] } : {}), ...(open(i) ? {} : { top: limit(i) }),
    };
  }
  /** Asks for the round. Not too early, because it only waits a few seconds for people whose browser is slow. */
  private askRound(): void {
    const s = this.war!.state, { laws } = this.trip.now!, bob = laws.includes("bob") ? s.planets[s.host].laws.findLast((l) => l.law === "bob")!.by : "";
    const away = new Set(s.sides.filter((x) => x.away).flatMap((x) => x.people));
    const look = (id: string) => {
      const mates = s.sides[this.war!.sideOf(id)]?.people.filter((p) => p !== id) ?? [];
      return { id, name: this.people[id].name, color: this.people[id].color, skin: this.people[bob]?.skin ?? this.people[id].skin, ...(mates.length && { mates }) };
    };
    // A phone can briefly lose its connection between the bell and the room opening.
    this.invited = this.front ? this.around : this.crowd.filter((id) => id in s.choices);
    const bots = Object.keys(this.people).filter((id) => this.people[id].bot && !away.has(id));
    for (const id of [...this.invited, ...bots]) this.seats.set(id, id);
    this.trip.ask(this.invited.map(look), bots.map(look), this.front ? undefined : { individual: "War" });
  }
  onRound(r: RoundReport): void {
    if (!this.trip.hear(r, (id) => this.seats.has(id), () => this.players)) return;
    if ("players" in r) for (const p of r.players) if (p.falls > 0 && this.seats.has(p.id)) count(this.story, this.seats.get(p.id)!, "falls", p.falls);
    this.changed();
  }
  private get players(): string[] { return [...this.seats.keys()]; }
  private settle(): void {
    const war = this.war!, s = war.state, { dice } = this.trip, order = this.trip.places!, game = this.trip.now?.game ?? "", id = this.trip.now?.id ?? "";
    // The goals refer to the people in the round. Only the result belongs to their successors.
    const judged = goalOrder(this.trip.now?.stake, order);
    const level = [...new Set(Object.entries(this.trip.now?.stake?.goals ?? {}).flatMap(([id, g]) => (duelOf(g, id, judged).level ? [s.choices[this.seats.get(id)!]] : [])))];
    const places = order.map((p) => ({ ...p, id: this.seats.get(p.id)! }));
    this.seats.clear();
    this.trip.clear();
    if (game && !dice) war.countGame(game);
    this.story.games.push({ game, chapter: s.chapter, turn: this.front ? 0 : s.turn, big: !this.front && !!war.big, places: this.story.ids.map((id) => places.find((p) => p.id === id)?.place ?? 0) });
    if (this.front) return this.settleFinale(game, places);
    for (const [id, i] of Object.entries(s.choices)) { const owner = s.planets[i].owner, side = war.sideOf(id); if (owner >= 0 && owner !== side && war.allied(side, owner)) count(this.story, id, "broken"); }
    const choices = { ...s.choices }, flights = war.flights(), had = s.sides.map((x) => x.stars);
    const chapter = s.chapter, host = s.host;
    const falls = war.settle(Object.fromEntries(places.map((p) => [p.id, p.place])), dice ? 0 : this.rules.prize, (a, b, cost) => {
      const crew = (side: number) => s.sides[side].people.filter((id) => !this.people[id].bot);
      const by = crew(a), against = crew(b);
      if (by.length && against.length) (this.story.betrayals ??= []).push({ by, against, cost });
    });
    const done = s.chapter !== chapter || s.phase === "finale";
    this.last = { game, dice, places, host, choices, flights, falls, held: s.planets.flatMap((p, i) => (p.shield ? [i] : [])), ...(level.length && { level }), gains: done ? s.sides.map((x, i) => r1(x.stars - had[i])) : null };
    if (done) this.chapterDone(id);
    for (const f of falls) this.emit({ k: "fall", ...f });
    for (const f of falls) if (f.from >= 0) { const by = s.sides[f.to].people.filter((id) => choices[id] === f.planet); for (const id of by) count(this.story, id, "taken"); this.courier.tell("planet", by, planetName(f.planet), `Taken from ${this.nameOf(f.from)}`); for (const id of s.sides[f.from].people) count(this.story, id, "lost"); }
    for (const n of s.news) if (n.k === "beat" && n.guest === "monster") for (const id of s.sides[n.side].people) { count(this.story, id, "beaten"); this.courier.tell("planet", [id], planetName(n.planet), "Beat the space monster"); }
    this.note();
    s.sides.forEach((x) => { for (const id of x.people) { const p = this.state.players.get(id); if (p) p.kos = Math.round(x.stars); } });
    this.begin("result");
  }
  /** How many planets and stars everybody has now. */
  private note(): void { const war = this.war!; this.story.planets.push(war.state.sides.map((_, i) => war.owned(i).length)); this.story.stars.push(war.state.sides.map((x) => r1(x.stars))); }
  private afterResult(): void {
    if (this.last?.gains) this.begin("chapter");
    else this.begin("choose");
  }

  // ---------------------------------------------------------------- the ship

  /** The best of the chapter come first. `id` is its last round, so it stays the same after a restart. */
  private chapterDone(id: string): void {
    const { sides } = this.war!.state, gains = this.last!.gains!, order = sides.map((_, i) => i).sort((a, b) => gains[b] - gains[a] || sides[b].stars - sides[a].stars);
    this.ships.chapter(id, order.flatMap((i) => sides[i].people.filter((p) => !this.people[p].bot)));
  }
  onHeard(from: string, id: string, answer: unknown): void {
    if (this.courier.heard(from, id, answer)) return this.changed();
    const war = this.war;
    if (war && this.ships.heard(from, id, answer, war.state.sides.map((x) => x.people), (i, kind, n) => war.shipGift(i, kind, n))) this.changed();
  }

  /** The end of a war, for the planets of the winners and with a prize for everybody. */
  private remember(): void {
    const { sides, emperor, standing, rules } = this.war!.state, s = this.story;
    this.courier.end("Emperor", `A war of ${Object.keys(this.people).length}, ${rules.chapters} chapters`, sides[emperor].people, sides[standing].people, sides.length - 1,
      prizes(s, s.ids.filter((id) => this.people[id] && !this.people[id].bot), (id) => s.hoard[this.war!.sideOf(id)] ?? 0, (g) => this.trip.modeOf(g)?.name ?? g));
  }

  // ---------------------------------------------------------------- the finale

  private startFinale(): void {
    this.front = Finale.from(this.rng, this.war!, this.battle ? this.fight.act : this.rules.act);
    this.offers = [];
    this.fought = 0; this.story.crowns = []; this.story.acts = [];
    this.story.hoard = this.war!.state.sides.map((x) => KINDS.reduce((a, k) => a + x.goods[k], 0));
    // A battle by itself has a countdown to look at the map, and a war gets one after practice.
    this.pause = this.state.phase === "countdown" || this.rehearseFinale() ? 0 : LOOKING;
    this.begin("finale");
    this.show();
  }
  /** Everybody tries the last battle first, for the first time in a war that somebody here has to do it. The war stands still until then. */
  private rehearseFinale(): boolean {
    const r = this.rehearsal, s = this.state, people = [...s.players].filter(([, p]) => p.inGame && !p.bot), knows = (id: string) => r!.when() !== "always" && r!.knows(id);
    if (!r || this.battle || r.when() === "never" || people.every(([id]) => knows(id))) return false;
    s.phase = "countdown";
    this.practise();
    return true;
  }
  /** People practise in the middle of a war. */
  private get rehearsing(): boolean { return !this.battle && this.state.practice === PRACTICE.on; }
  override knew(id: string): void { if (!this.rehearsing) return super.knew(id); const p = this.state.players.get(id); if (p && this.rehearsal?.when() === "first") p.ready = true; }
  private shown = 0;
  private stepFinale(dt: number): void {
    const f = this.front!;
    if (this.pause > 0) { this.pause -= dt; if (this.agreed()) this.pause = 0; }
    else {
      const act = f.state.act;
      if (this.story.acts.length < act) this.story.acts.push(this.fought);
      if (this.fought >= this.story.crowns.length * STEP) this.story.crowns.push(f.state.crowns.map(r1));
      f.tick(dt); this.fought += dt;
      for (let i = 0; i < f.state.sides; i++) if (this.idle(i)) {
        const n = f.state.moves.length;
        if (this.expertSide(i)) commandExpert(f, i, this.rng, dt);
        else command(f, i, this.rng, dt, this.keen);
        if (f.state.moves.length > n) {
          const m = f.state.moves.at(-1)!;
          this.emit({ k: "send", side: i, from: m.from, to: m.to });
          for (const id of this.war!.state.sides[i].people) if (this.isBot(id)) count(this.story, id, "sent");
        }
      }
    }
    this.shown -= dt;
    if (this.shown <= 0) this.show();
    if (f.state.phase === "game") {
      if (!this.battle || this.fight.minigames) { this.show(); this.begin("bell"); }
      else { f.played([]); this.last = null; this.pause = 5; this.begin("finale"); this.show(); }
    }
    if (f.state.phase === "over") {
      this.war!.finish(f.state.winner);
      if (this.battle) this.war!.state.emperor = f.state.winner;
      this.story.crowns.push(f.state.crowns.map(r1));
      this.show();
      this.begin("over");
      if (!this.battle) this.remember();
      this.publish();
      this.stepPhase(0);
      this.end();
    }
  }
  protected show(): void {
    this.shown = 0.2;
    const s = this.front!.state;
    this.state.front = JSON.stringify({
      act: s.act, acts: s.acts, left: r1(s.left), phase: s.phase, winner: s.winner, crowns: s.crowns.map(r1), pause: r1(Math.max(0, this.pause)),
      ...(s.shield && { shield: r1(s.shield) }), tiebreak: this.front!.tiebreak(), swept: s.swept, grip: s.grip && { side: s.grip.side, left: r1(s.grip.left) },
      moves: s.moves.map((m) => ({ ...m, at: Math.round(m.at * 1000) / 1000, army: small(m.army) })),
      nodes: s.nodes.map((n) => ({ ...n, ready: 0, armies: Object.fromEntries(Object.entries(n.armies).filter(([, a]) => sizeOf(a) > 0).map(([i, a]) => [i, mapArmy(a)])) })),
    } as Front);
  }
  private settleFinale(game: string, places: { id: string; place: number }[]): void {
    const war = this.war!, f = this.front!, order = [...new Set([...places].sort((a, b) => a.place - b.place).map((p) => war.sideOf(p.id)))];
    for (let i = 0; i < f.state.sides; i++) if (!order.includes(i)) order.push(i);
    const before = [...f.state.crowns];
    f.played(order);
    this.last = { game, dice: this.trip.dice, places, host: -1, choices: {}, flights: [], falls: [], held: [], gains: f.state.crowns.map((c, i) => r1(c - before[i])) };
    this.pause = 8;
    // Publish the return to the map with the new act, or a fast result can hide the black hole report.
    this.sent = 0;
    this.begin("finale");
    this.show();
  }

  // ---------------------------------------------------------------- bots

  private think(): void { this.war!.state.sides.forEach((_, i) => this.thinking.set(i, 1 + this.rng() * 6)); }
  private expertSide(i: number): boolean {
    return this.rules.expert && this.war!.state.sides[i].people.every((id) => this.free(id));
  }
  private isBot = (id: string) => !!this.people[id]?.bot;
  private runBots(): void {
    const war = this.war!, s = war.state;
    if (s.writer && this.isBot(s.writer) && s.cards.length && this.stage !== "result") { const at = s.writes; this.write(s.writer, s.cards[Math.floor(this.rng() * s.cards.length)], this.title()); this.emit({ k: "law", planet: at }); this.changed(); }
    if (this.stage === "twist" && s.phase === "twist" && this.left < this.rules.twist - 3 && s.sides[s.chooser].people.every(this.isBot)) { war.pickTwist(s.chooser, s.offer[Math.floor(this.rng() * s.offer.length)]); this.changed(); }
    if (this.stage !== "choose") return;
    for (const [i, t] of this.thinking) {
      this.thinking.set(i, t - 0.25);
      if (t > 0) continue;
      this.thinking.delete(i);
      // A paused or restored turn may already include their purchases and orders.
      if (!s.sides[i]?.people.some((id) => this.isBot(id) && !(id in s.choices))) continue;
      // Never spend a human partner's stockpile, even while they reconnect.
      if (this.expertSide(i)) decideExpert(war, i, this.rng);
      else decide(war, i, botStyle(war, i), this.rng, this.isBot);
      for (const id of s.sides[i].people) {
        if (this.isBot(id)) this.emit({ k: "ready", id });
        else this.mine(id); // Their bot partner just picked a planet for the shared tactic.
      }
      this.changed();
    }
    for (const o of [...this.offers]) {
      if (!s.sides[o.to].people.every(this.isBot) || this.rng() > 0.15) continue;
      // They like a good deal, and trust most people.
      this.answer(o, o.pact || o.route ? this.rng() < 0.6 : (o.want?.[1] ?? 0) <= (o.give?.[1] ?? 0));
    }
  }

  // ---------------------------------------------------------------- what people do

  private answer(o: Offer, yes: boolean): boolean {
    const war = this.war!, { sides } = war.state;
    this.offers = this.offers.filter((x) => x !== o);
    this.changed();
    if (!yes) return true;
    if (o.pact) { const ok = war.makePact(o.from, o.to); if (ok) this.emit({ k: "deal", from: o.from, to: o.to }); return ok; }
    if (o.route) { const ok = war.makeRoute(o.from, o.to); if (ok) this.emit({ k: "deal", from: o.from, to: o.to }); return ok; }
    // Both or nothing.
    const can = (from: number, to: number, what: [Kind, number] | null) => !what || (sides[from].goods[what[0]] >= what[1] && sides[to].goods[what[0]] + what[1] <= war.store(to));
    if (!can(o.from, o.to, o.give) || !can(o.to, o.from, o.want)) return false;
    if (o.give) war.give(o.from, o.to, ...o.give);
    if (o.want) war.give(o.to, o.from, ...o.want);
    this.emit({ k: "deal", from: o.from, to: o.to });
    return true;
  }
  private mine(id: string): void {
    const war = this.war, side = war?.sideOf(id) ?? -1;
    if (!war || side < 0) return;
    const { orders, goal, plan, foe, charm } = war.state.sides[side], secrets = war.sees(side) ? Object.fromEntries(war.state.planets.flatMap((p, i) => (p.hidden ? [[i, p.guest ?? ""]] : []))) : undefined;
    this.tell(id, "mine", { planet: war.state.choices[id] ?? -1, orders, goal, plan, foe, charm, secrets, allInBlocked: war.allInBlocked(side) } satisfies Mine);
  }

  order(id: string, o: Order): boolean {
    const p = this.state.players.get(id), war = this.war;
    if (!o || typeof o !== "object" || !p) return false;
    if (!war) {
      if (o.k === "partner" && (o.id === "" || this.state.players.get(o.id)) && o.id !== id) { p.partner = o.id; return true; }
      if (o.k === "revive" && p.host && this.old) { this.goOn(this.old); return true; }
      return false;
    }
    if (o.k === "sync") { this.mine(id); return true; }
    if (o.k === "hold") { if (o.on === true) this.held.add(id); else this.held.delete(id); return true; }
    if (o.k === "stand") return p.host && this.stand(o.id);
    if (o.k === "helm") return !!this.people[id] && this.helm.set(id, o.at);
    const side = war.sideOf(id), s = war.state, good = (x: unknown): [Kind, number] | null => (Array.isArray(x) && KINDS.includes(x[0]) && Number.isInteger(x[1]) && x[1] > 0 && x[1] <= 99 ? [x[0], x[1]] : null);
    if (side < 0 || !p.inGame || this.stage === "wait") return false;
    const done = (ok: boolean): boolean => { if (ok) this.changed(); return ok; };
    switch (o.k) {
      // While people choose, this ends your turn, and once more takes that back.
      case "go": if (this.state.phase === "countdown") { this.setProfile(id, { ready: true }); return true; } if (this.stage === "choose" && (!(id in s.choices) || this.go.has(id))) this.go.delete(id); else this.go.add(id); return done(true);
      case "length": { const before = s.rules.chapters, ok = done(war.voteLength(side, o.chapters)); if (s.rules.chapters !== before) this.emit({ k: "length", chapters: s.rules.chapters }); return ok; }
      case "law": { const at = s.writes, ok = done(typeof o.title === "string" && this.write(id, o.law, o.title || this.title())); if (ok) this.emit({ k: "law", planet: at }); return ok; }
      case "twist": return this.stage === "twist" && done(war.pickTwist(side, o.twist));
      case "send": { if (this.stage !== "finale" || this.pause > 0 || this.state.phase !== "playing") return false; const ok = this.front!.send(side, o.from, o.to, Number(o.share)); if (ok) { count(this.story, id, "sent"); this.emit({ k: "send", side, from: o.from, to: o.to }); } return ok; }
      case "make": return this.stage === "finale" && this.front!.setMake(side, o.planet, o.unit);
    }
    if (this.stage !== "choose") return false;
    // Where your fleets go is not in what everybody sees, so whatever changes that is told to your own side.
    const told = (ok: boolean): boolean => { done(ok); for (const q of s.sides[side].people) this.mine(q); return ok; };
    switch (o.k) {
      case "choose": { const fresh = !(id in s.choices), ok = done(war.choose(id, o.planet)); if (ok && fresh) { count(this.story, id, "picks"); count(this.story, id, "slow", this.seconds - this.opened); this.emit({ k: "ready", id }); } for (const p of s.sides[side].people) this.mine(p); return ok; }
      case "fly": return told(war.fly(side, o.fleet, o.to));
      case "escort": return told(war.escort(side, o.planet));
      case "gate": return done(war.openGate(side, o.planet));
      case "fleet": return told(war.buyFleet(side));
      case "build": { const ok = done(war.build(side, o.planet, o.what)); if (ok) this.emit({ k: "built", planet: o.planet, side }); return ok; }
      case "palace": return done(war.palace(side));
      case "raise": { const ok = done(war.raise(side, o.planet, o.what)); if (ok) { this.emit({ k: "built", planet: o.planet, side }); if (war.done(o.planet)) { this.emit({ k: "wonder", planet: o.planet, side, what: o.what }); this.courier.tell("planet", s.sides[side].people, WONDERS[o.what].name, `Built on ${planetName(o.planet)}`); for (const p of s.sides[side].people) count(this.story, p, "wonders"); } } for (const p of s.sides[side].people) this.mine(p); return ok; }
      case "learn": { const ok = done(war.learn(side, o.idea)); if (ok) count(this.story, id, "learned"); return ok; }
      case "shuffle": return done(war.shuffle(side));
      case "leader": return told(war.pickLeader(side, o.leader));
      case "vote": return done(typeof o.yes === "boolean" && war.vote(side, o.yes));
      case "plan": case "event": case "befriend": {
        const ok = done(o.k === "plan" ? war.setPlan(side, o.plan, o.foe) : o.k === "event" ? war.answer(side, o.n) : war.befriend(side, o.planet));
        for (const p of s.sides[side].people) this.mine(p);
        return ok;
      }
      case "trade": { const ok = done(war.trade(side, o.from, o.to, o.n)); if (ok) count(this.story, id, "traded"); return ok; }
      case "goal": { const ok = done(war.setGoal(side, o.goal)); for (const p of s.sides[side].people) this.mine(p); return ok; }
      case "offer": {
        const give = good(o.give), want = good(o.want), pact = o.pact === true, route = o.route === true && !pact;
        if (!s.sides[o.to] || o.to === side || (!give && !want && !pact && !route) || (pact && !war.has("pacts")) || (!pact && !s.rules.economy) || this.offers.filter((x) => x.from === side).length >= 4) return false;
        // A present needs no answer.
        if (give && !want && !pact && !route) { const ok = done(war.give(side, o.to, ...give)); if (ok) count(this.story, id, "gave", give[1]); return ok; }
        this.offers.push({ id: ++this.serial, from: side, to: o.to, give, want, pact, route });
        return done(true);
      }
      case "answer": {
        const offer = this.offers.find((x) => x.id === o.id);
        if (!offer || (offer.to !== side && offer.from !== side)) return false;
        // Whoever made it can only take it back.
        return this.answer(offer, o.yes === true && offer.to === side);
      }
    }
    return false;
  }

  /** Shown in every other game to whoever is needed here. */
  call(): Call | undefined {
    if (!this.war || this.battle || (this.state.phase !== "playing" && !this.rehearsing)) return undefined;
    const missing = this.crowd.filter((id) => !this.isHere(id));
    if (!missing.length) return undefined;
    const text = this.stage === "wait" ? "is waiting for you" : this.stage === "finale" ? "The finale has started" : this.stage === "choose" && !this.patient && this.left <= this.rules.bell ? `${Math.max(0, Math.ceil(this.left))} seconds to the bell!` : this.stage === "choose" ? "Where do you go? Tap to choose" : "";
    return text ? { text, who: missing } : undefined;
  }

  private publish(): void {
    const seats = [...this.seats].filter(([id, next]) => id !== next);
    const campaign = this.war!, { choices, ...war } = campaign.state, open = (this.stage === "wait" ? this.paused : this.stage) !== "choose";
    const planets = war.planets.map((p) => {
      const laws = campaign.activeLaws(p);
      if (p.hidden) return { ...p, laws, guest: "" as const, find: undefined };
      return laws === p.laws ? p : { ...p, laws };
    });
    this.state.war = JSON.stringify({
      stage: this.stage, war: { ...war, sides: war.sides.map((s) => ({ ...s, stars: r1(s.stars), goal: "", orders: open ? s.orders : [], ...(open ? {} : { plan: "" as const, foe: -1, charm: -1 }) })), planets }, people: this.people, here: Object.keys(this.people).filter((id) => this.isHere(id)), chosen: Object.keys(choices), go: this.state.phase === "countdown" ? [...this.state.players].filter(([, p]) => p.inGame && !p.bot && p.ready).map(([id]) => id) : [...this.go],
      choices: open ? choices : {}, flights: open && this.stage !== "finale" ? this.war!.flights() : [], offers: this.offers, round: this.trip.now && { ...this.trip.now, finale: !!this.front, invited: this.trip.now.room ? this.invited : undefined, ...(seats.length && { seats: Object.fromEntries(seats) }) }, last: this.last, need: this.war!.needed(this.waited), are: this.around.length, waited: Math.floor(this.waited), ...(this.ships.now ? { ship: this.ships.now } : {}), ...(this.courier.known ? { homes: true as const } : {}), ...(this.stage === "over" ? { story: this.story } : {}),
    } satisfies Seen);
  }
}
