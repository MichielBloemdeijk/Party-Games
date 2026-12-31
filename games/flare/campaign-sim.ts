import type { Call, TVCue } from "../../core/shared/game.ts";
import { Finale, UNIT_IDS, command, sizeOf, type FinaleState, type Unit } from "../../core/shared/finale.ts";
import { LAWS, TITLES, type Law } from "../../core/shared/laws.ts";
import type { MatchMeta, Profile } from "../../core/shared/match.ts";
import type { MatchResult, PlayerResult } from "../../core/shared/result.ts";
import type { RoundModes, RoundOrder, RoundReport } from "../../core/shared/round.ts";
import { Courier, type Post } from "../../core/shared/news.ts";
import { ShipTalk, type Goods, type Harbour, type Told } from "../../core/shared/ship.ts";
import { STEP, count } from "../../core/shared/story.ts";
import { RoundTrip, type Trip } from "../../core/shared/trip.ts";
import { wishes } from "./campaign-bots.ts";
import { layFinale } from "./campaign-finale.ts";
import { newStory, note, noteBattles, prizes, type CampaignStory, type Counts } from "./campaign-story.ts";
import { Campaign, type CampaignState, type Stars } from "./campaign.ts";
import { merge, type Draft, type Layers } from "./drafts.ts";
import { SIZE } from "./map.ts";
import type { Claim, Edge } from "./resolve.ts";
import { powerCache, type Extra, type Order } from "./rules.ts";
import type { Fx, Player } from "./schema.ts";
import { FlareSim, type Planning } from "./sim.ts";
import { KINDS, type CampaignSettings, type Content, type Goal, type Idea, type Kind, type Twist } from "./spec.ts";

/**
 * plan: everybody plans, as in every mode of Flare. bell: which game, and where. play: that game. result: who fights stronger. Then all battles happen.
 * chapter: stars, and a good moment for a break. twist: the last empire picks a new rule. finale: units on the same map. wait: too few people are here.
 */
export type Stage = "plan" | "bell" | "play" | "result" | "chapter" | "twist" | "finale" | "over" | "wait";
/** Who an empire belongs to, also while they are away. By seat. */
export interface Person { id: string; name: string; color: number; skin: string; bot: boolean }
export interface Offer { id: number; from: number; to: number; give: [Kind, number] | null; want: [Kind, number] | null; pact: boolean }
/** The last game: who came where, by seat, and who fought stronger. */
export interface Last { game: string; dice: boolean; places: { seat: number; place: number }[]; strong: number[]; host: number }
export interface Seen {
  stage: Stage; camp: CampaignState; people: Person[]; here: number[]; go: number[]; offers: Offer[]; trip: Trip<Law> | null; last: Last | null;
  /** What the last chapter brought, and what everybody would get now. */
  got: Stars[] | null; now: Stars[];
  /** How many people the campaign needs, how many there are, and for how many minutes it has been waiting. */
  need: number; are: number; waited: number;
  /** What the ships brought after the last chapter. */
  ship?: Harbour;
  /** The ship knows everybody here, so their planets can be visited. */
  homes?: true;
  /** For the graphs, once it is over. */
  story?: CampaignStory;
}
/** What only you get to see. */
export interface Mine { goal: Goal | ""; reached: boolean }
/** The finale in short, to send it often. */
export interface Front { act: number; acts: number; left: number; phase: string; winner: number; crowns: number[]; moves: FinaleState["moves"]; nodes: FinaleState["nodes"]; tiles: number[]; pause: number; swept?: true; grip?: FinaleState["grip"] }
export type CampaignOrder =
  | { k: "learn"; idea: Idea } | { k: "raise"; at: number } | { k: "trade"; from: Kind; to: Kind; n: number } | { k: "goal"; goal: Goal }
  | { k: "offer"; to: number; give?: [Kind, number] | null; want?: [Kind, number] | null; pact?: boolean } | { k: "answer"; id: number; yes: boolean } | { k: "break"; with: number }
  | { k: "length"; chapters: number } | { k: "twist"; twist: Twist } | { k: "law"; law: Law; title: string } | { k: "go" } | { k: "revive" }
  | { k: "send"; from: number; to: number; share: number } | { k: "make"; at: number; unit: Unit };

/** Everything needed to go on after a restart. Plain JSON. */
interface Saved {
  v: 1; mode: string; level: string; land: number[]; lanes: number[]; layers: Omit<Layers, "done">; old: number[]; young: number[]; round: number; lit: number; flareIn: number; flareDir: number; energy: number[];
  camp: CampaignState; front: FinaleState | null; tiles: number[]; pause: number; people: Person[]; stage: Stage; left: number; clock: number; waited: number; serial: number; last: Last | null; got: Stars[] | null; offers: Offer[]; played: number;
  /** Not in campaigns from before there were graphs and ships. */
  tag?: string; story?: CampaignStory; told?: Told[]; ship?: Harbour | null; held?: number[];
  drafts: (Layers & { seat: number; energy: number; minerals?: number; from: [number, number][]; log: { from: number; to: number }[]; locked: boolean })[];
}
/** Seconds with too few people before the campaign waits. */
const PATIENCE = 15;
const LAYERS = ["owners", "ships", "builds", "wrecks"] as const;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Flare with a campaign around it: who may do what and when. In every other mode this is exactly FlareSim. The rules are in campaign.ts. */
export class CampaignSim extends FlareSim {
  camp: Campaign | null = null;
  front: Finale | null = null;
  stage: Stage = "plan";
  /** Seconds left in this stage. Planning has a clock of its own. */
  left = 0;
  people: Person[] = [];
  trip: RoundTrip<Law>;
  last: Last | null = null;
  got: Stars[] | null = null;
  offers: Offer[] = [];
  story = newStory([]);
  private readonly ships: ShipTalk;
  /** What the planets of everybody in the ship still have to hear. */
  readonly courier: Courier;
  /** Who had more than half of every sector after the last chapter, or -1. */
  private held: number[] = [];
  /** Makes the chapters of this campaign different from those of every other one, for the ship. */
  private tag = "";
  /** When this planning began, and the seconds of fighting in the finale. */
  private opened = 0;
  private fought = 0;
  private tiles: number[] = [];
  private paused: Stage = "plan";
  private go = new Set<number>();
  private short = 0;
  private waited = 0;
  private serial = 0;
  private seconds = 0;
  /** Before the finale goes on, to look at what changed. */
  private pause = 0;
  private shown = 0;
  private slow = 0;
  private thought = false;
  private news = true;
  private sent = 0;
  private unkept = false;
  private kept_ = 0;
  /** The campaign before this one, in case somebody ended it by accident. */
  private older: Saved | null = null;
  private keepOld(old: Saved | null): void { this.older = old; if (old || this.state.old !== undefined) this.state.old = old ? `chapter ${old.camp.chapter} of ${old.camp.chapters}` : undefined; }

  constructor(opts: { content?: Content; emit?: (f: Fx) => void; tell?: (id: string, type: string, data: unknown) => void; rng?: () => number; ask?: (o: RoundOrder) => void; say?: (to: string, id: string, what: unknown) => void; rounds?: Record<string, RoundModes> } = {}) {
    super(opts);
    this.trip = new RoundTrip(() => this.rng(), opts.ask, opts.rounds);
    this.ships = new ShipTalk(opts.say, () => ({ who: (id) => this.people.find((p) => p.id === id), laws: (this.camp?.state.sectors ?? []).flatMap((x) => x.laws.map((l) => ({ by: this.people[l.by === "" ? -1 : +l.by]?.id ?? "", title: l.title }))) }));
    this.courier = new Courier(() => Object.fromEntries(this.people.filter((p) => !p.bot).map((p) => [p.id, p.name])), opts.say);
  }

  playingRound(): boolean { return this.state.phase === "playing" && this.stage === "play" && !!this.trip.now?.room; }

  tvCue(): TVCue | undefined {
    // A regular game can follow a paused campaign. Use only its shared planning clock.
    if (!this.camp || this.stage === "plan") return this.state.clock > 0 && this.state.clock <= 7 ? "action" : undefined;
    if (this.stage === "wait") return "quiet";
    if (this.stage === "bell" || this.stage === "play") return "round";
    if (this.stage === "result" || this.stage === "chapter" || this.stage === "twist") return "break";
    if (this.stage === "finale") {
      const f = this.front?.state;
      if (f && f.act === f.acts && Math.min(f.left, f.grip?.left ?? Infinity) <= 15) return "finish";
      return "action";
    }
  }

  private get rules(): CampaignSettings { return this.content.campaign.main; }
  /** A campaign is going on, so nothing in the menu may end it by accident. */
  private get busy(): boolean { return !!this.camp && this.state.phase === "playing"; }

  /** Also while everybody looks at how it ended. Then people still get their own empire back. */
  private get known(): boolean { return this.busy || (!!this.camp && this.stage === "over" && this.state.phase === "results"); }

  // ---------------------------------------------------------------- what the board has to know

  protected override extra(d: Layers & { minerals?: number }): Extra | undefined { return this.camp?.extra(() => d.minerals ?? 0); }
  protected override mineralsOf(seat: number): number | undefined { return this.camp?.state.empires[seat].minerals; }
  protected override spent(seat: number, d: Draft): void { if (this.camp && d.minerals !== undefined) this.camp.state.empires[seat].minerals = d.minerals; }
  /** Empires with a pact are friends: they can't attack each other, and may fly through. */
  protected override teamOf(owner: number): number { return this.camp ? this.camp.state.pacts.findIndex((p) => p.split("-").some((x) => +x === owner - 1)) + 1 : super.teamOf(owner); }
  protected override edge(): Edge | undefined {
    const s = this.camp?.state;
    return s && s.host >= 0 ? { strong: (o) => s.strong.includes(o - 1), rank: (o) => s.rank[o - 1] ?? 0 } : undefined;
  }
  protected override get shows(): boolean { return !this.camp; }
  protected override get flareEvery(): number { return this.camp ? (this.camp.has("flares") ? 3 : 0) : super.flareEvery; }

  // ---------------------------------------------------------------- who is here

  private isHere(seat: number): boolean { const p = this.people[seat]; return !p.bot && this.state.seats[seat] === p.id && !!this.state.players.get(p.id)?.inGame; }
  private get crowd(): number[] { return this.people.flatMap((p, i) => (p.bot ? [] : [i])); }
  get around(): number[] { return this.crowd.filter((i) => this.isHere(i)); }
  private get robots(): number[] { return this.people.flatMap((p, i) => (p.bot ? [i] : [])); }
  private seat(id: string): number { return this.people.findIndex((p) => p.id === id); }

  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot), seat = this.known ? this.seat(id) : -1;
    if (seat >= 0 && this.state.seats[seat] !== id) { this.keepSeat(id, seat); this.enter(id); }
    return p;
  }
  private dress(p: Player, as: Person): void {
    const other = [...this.state.players.values()].find((q) => q !== p && q.color === as.color);
    if (other) other.color = p.color;
    Object.assign(p, { name: as.name, color: as.color, skin: as.skin });
  }
  override setProfile(id: string, c: Profile): void {
    const seat = this.busy ? this.seat(id) : -1, taken = seat >= 0 && this.people.some((p, i) => i !== seat && p.color === c?.color);
    super.setProfile(id, taken ? { ...c, color: undefined } : c);
    const p = this.state.players.get(id), mine = this.people[seat];
    if (!mine || !p || (mine.name === p.name && mine.color === p.color && mine.skin === p.skin)) return;
    Object.assign(mine, { name: p.name, color: p.color, skin: p.skin });
    this.changed();
  }
  /** Into the campaign from the menu. Somebody new takes over the empire of a bot, if there is one. */
  override enter(id: string): void {
    const s = this.state, p = s.players.get(id);
    if (!this.known || !p || p.bot) return super.enter(id);
    let seat = this.seat(id);
    if (seat < 0) {
      if (!this.busy) return super.enter(id);
      const free = this.robots.sort((a, b) => this.camp!.state.empires[a].stars - this.camp!.state.empires[b].stars)[0];
      if (free === undefined) return super.enter(id);
      const old = this.people[free], color = this.people.some((q, i) => i !== free && q.color === p.color) ? old.color : p.color;
      this.people[free] = { id, name: p.name, color, skin: p.skin, bot: false };
      this.away.set(old.id, 0);
      this.story.ids[free] = id;
      seat = free;
    }
    if (s.seats[seat] === id) { p.inGame = p.alive = true; return; }
    this.kept.set(id, seat);
    super.enter(id);
    this.dress(p, this.people[seat]);
    this.whisper(seat);
    this.changed();
  }
  override removePlayer(id: string): void { super.removePlayer(id); if (this.busy) this.changed(); }
  override leaveMatch(id: string): void { super.leaveMatch(id); if (this.busy) this.changed(); }
  override setMode(mode: string): void { if (!this.busy) super.setMode(mode); }
  override setSplit(split: number, mode?: string): void { if (!this.busy) super.setSplit(split, mode); }
  override setLevel(level: string): void { if (!this.busy) super.setLevel(level); }

  // ---------------------------------------------------------------- the beginning and the end

  override startMatch(): void {
    if (this.busy) return;
    const ids = [...this.state.players].filter(([, p]) => p.inGame || this.state.phase === "lobby");
    // With fewer than four empires there is not much of a galaxy.
    if (this.mode.chapters) for (let n = ids.length; n < 4; n++) this.addPlayer(`bot-extra${n}`, ["Kiki", "Bram", "Zoef", "Mop"][n % 4], true);
    super.startMatch();
  }
  override loadLevel(): void { this.camp = null; super.loadLevel(); }
  override toLobby(): void {
    if (this.busy) this.keepOld(this.snapshot());
    this.camp = null; this.front = null; this.people = []; this.last = null; this.got = null; this.offers = [];
    this.trip?.clear(); this.ships?.reset();
    if (this.state.campaign !== undefined) this.unkept = true;
    this.state.campaign = this.state.front = undefined;
    super.toLobby();
  }
  protected override layout(): void {
    this.camp = null; this.front = null;
    super.layout();
  }
  protected override beginPlanning(pay = true): void {
    if (Math.round(this.mode.chapters) > 0 && !this.camp) this.found();
    super.beginPlanning(pay);
    if (!this.camp) return;
    this.stage = "plan"; this.left = 0; this.thought = false; this.go.clear(); this.opened = this.seconds;
    this.emit({ k: "stage", stage: "plan" });
    this.changed();
  }
  private found(): void {
    const s = this.state, other = (g: string) => !g.startsWith("flare/"), games = this.trip.games.filter(other), works = Object.fromEntries(games.map((g) => [g, this.trip.modeOf(g)!.laws.filter((l): l is Law => l in LAWS)]));
    this.people = [...s.seats].map((id) => { const p = s.players.get(id)!; return { id, name: p.name, color: p.color, skin: p.skin, bot: p.bot }; });
    this.camp = Campaign.start(this.rng, () => this.rules, this.world.board, s.seats.length, { chapters: Math.round(this.mode.chapters), acts: Math.round(this.mode.acts) }, games.length ? games : [""], works, this.trip.bigs.filter(other));
    this.last = null; this.got = null; this.offers = []; this.waited = this.short = this.seconds = 0; this.stage = "plan";
    this.tag = `c${Math.floor(this.rng() * 1e9)}`; this.story = newStory(this.people.map((p) => p.id)); this.ships.reset(); this.note();
    this.held = []; this.courier.open(`${this.tag} ${this.people.map((p) => p.id)}`);
    if (s.phase !== "lobby") this.keepOld(null);
  }
  protected override forced(): string | undefined {
    if (!this.camp) return super.forced();
    if (this.stage !== "over") return "";
    const { emperor } = this.camp.state;
    return this.state.players.get(this.state.seats[emperor])?.inGame ? this.state.seats[emperor] : [...this.state.players].find(([, p]) => p.inGame)?.[0];
  }
  /** Both winners share the first place. The others follow by their stars. */
  protected override result(): MatchResult {
    if (!this.camp) return super.result();
    const { empires, emperor, standing } = this.camp.state, first = new Set([emperor, standing]), rest = empires.map((_, i) => i).filter((i) => !first.has(i));
    const players: PlayerResult[] = this.people.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, team: 0, place: first.has(i) ? 1 : 1 + first.size + rest.filter((j) => empires[j].stars > empires[i].stars).length, score: Math.round(empires[i].stars), wins: Number(i === emperor) + Number(i === standing), falls: 0 }));
    return { mode: this.state.mode, level: this.state.level, seconds: this.seconds, teams: false, players: players.sort((a, b) => a.place - b.place || b.score - a.score) };
  }

  // ---------------------------------------------------------------- saving

  private snapshot(): Saved {
    const s = this.state, c = this.camp!;
    return JSON.parse(JSON.stringify({
      v: 1, mode: s.mode, level: s.level, land: this.land, lanes: this.lanes, layers: { owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks] }, old: [...this.old], young: [...this.young], round: s.round, lit: s.lit, flareIn: s.flareIn, flareDir: s.flareDir,
      energy: this.people.map((_, i) => this.empire(i + 1)?.energy ?? 0), camp: c.state, front: this.front?.state ?? null, tiles: this.tiles, pause: this.pause, people: this.people, stage: this.stage === "wait" ? this.paused : this.stage, left: this.left, clock: this.clock, waited: this.waited, serial: this.serial, last: this.last, got: this.got, offers: this.offers, played: this.seconds, tag: this.tag, held: this.held, story: this.story, told: this.ships.told, ship: this.ships.now,
      drafts: [...this.drafts].map(([seat, d]) => ({ seat, owners: d.owners, ships: d.ships, builds: d.builds, wrecks: d.wrecks, done: d.done, energy: d.energy, minerals: d.minerals, from: [...d.from], log: d.log, locked: d.locked })),
    } satisfies Saved)) as Saved;
  }
  /** Asked after every step. Plans are saved too, but not at every tap. */
  unsaved(): object | undefined {
    if (!this.unkept || (this.camp && this.stage !== "over" && this.kept_ < 2)) return undefined;
    this.unkept = false; this.kept_ = 0;
    return { now: this.busy || (this.camp && this.stage === "over") ? this.snapshot() : null, old: this.older, post: this.courier.post };
  }
  restore(saved: unknown): void | false {
    if (!saved || typeof saved !== "object" || !("now" in saved || "old" in saved || "post" in saved)) return false;
    const { now, old, post } = (saved ?? {}) as { now?: Saved | null; old?: Saved | null; post?: Post };
    if ((now != null && now.v !== 1) || (old != null && old.v !== 1)) return false;
    this.courier.restore(post);
    this.keepOld(old?.v === 1 ? old : null);
    if (now?.v === 1) this.goOn(now);
  }
  /** Whether the room keeps this going without anybody there. */
  stays(): boolean { return this.busy; }
  private goOn(from: Saved): void {
    const s = this.state;
    if (s.breakthroughs.length) s.breakthroughs.clear();
    for (const [id, p] of [...s.players]) if (p.bot) super.removePlayer(id);
    s.mode = from.mode; s.level = from.level; s.phase = "playing"; s.timer = 0; s.winner = "";
    this.matchId++; this.nextId = Math.max(this.nextId, 1000);
    this.stale = false; this.contestants = from.people.length;
    this.away.clear(); this.kept.clear(); this.trip.clear();
    this.land = from.land; this.lanes = from.lanes;
    for (let i = 0; i < SIZE; i++) { s.land[i] = from.land[i]; s.lanes[i] = from.lanes[i]; for (const k of LAYERS) s[k][i] = from.layers[k][i]; }
    this.old = new Set(from.old); this.young = new Set(from.young);
    Object.assign(s, { round: from.round, lit: from.lit, flareIn: from.flareIn, flareDir: from.flareDir, turn: 0 });
    this.people = from.people; if (from.camp.bigs) from.camp.bigs = this.trip.still(from.camp.bigs); this.camp = new Campaign(this.rng, () => this.rules, from.camp); this.keepOld(null);
    this.front = from.front ? new Finale(this.rng, from.front) : null; this.tiles = from.tiles; this.pause = from.pause;
    this.last = from.last; this.got = from.got; this.offers = from.offers; this.serial = from.serial; this.seconds = from.played;
    this.tag = from.tag ?? `c${from.serial}`; this.ships.reset(from.told, from.ship); this.held = from.held ?? []; this.courier.resume(this.tag);
    this.story = from.story ?? newStory(from.people.map((p) => p.id));
    this.fought = this.story.crowns.length * STEP;
    // Everybody starts as somebody who is away, until they are back.
    s.seats.splice(0, s.seats.length);
    this.people.forEach((p, n) => {
      const id = p.bot ? p.id : `away${this.nextId++}`, q = this.newPlayer();
      Object.assign(q, { name: p.name, color: p.color, skin: p.skin, cls: Object.keys(this.content.classes)[0], energy: from.energy[n], bot: true, inGame: true, alive: true });
      this.meta.set(id, this.newMeta(q.cls) as MatchMeta);
      s.players.set(id, q); s.seats.push(id);
      if (!p.bot) this.away.set(id, 10);
    });
    super.beginPlanning(false);
    this.tally();
    for (const { seat, from: f, ...d } of from.drafts) { const mine = this.drafts.get(seat); if (mine) { Object.assign(mine, d, { from: new Map(f) }); this.empire(seat + 1)!.locked = d.locked; } }
    if (!from.story) this.note();
    this.clock = Math.max(15, from.clock);
    // The room of that round is gone, so it is played again.
    this.paused = from.stage === "play" ? "bell" : from.stage; this.stage = "wait"; this.left = from.left; this.waited = from.waited;
    if (from.stage === "over") { this.stage = "over"; this.left = 0; this.end(); if (this.front) this.show(); this.publish(); }
    for (const [id, p] of [...s.players]) if (!p.bot && this.seat(id) >= 0) { p.inGame = false; this.enter(id); }
    this.changed();
  }
  /** The end stays on the screen, so that everybody can look at the prizes and graphs. */
  private end(): void {
    const { emperor, standing } = this.camp!.state, name = (i: number) => this.people[i].name;
    Object.assign(this.state, { phase: "results", timer: this.rules.end, winner: emperor === standing ? `${name(emperor)} won everything` : `${name(emperor)} rules the galaxy, ${name(standing)} won the last battle` });
  }
  /** How many systems and stars everybody has now. */
  private note(chapter = 0, round = 0): void { const c = this.camp!; note(this.story, chapter, round, this.people.map((_, i) => c.owned(this.world.board, i).length), c.state.empires.map((e) => r1(e.stars))); }
  private changed(): void { this.news = this.unkept = true; }

  // ---------------------------------------------------------------- the clock

  override tick(dt: number): void {
    // Also after the end, because the last news comes then.
    this.courier.tick(dt);
    if (!this.busy || this.stale) {
      if (this.camp && this.stage === "over" && this.state.timer <= dt) return this.toLobby();
      super.tick(dt);
      if (this.camp && this.news) { this.news = false; this.publish(); }
      return;
    }
    this.seconds += dt; this.kept_ += dt;
    this.presence(dt);
    this.ships.tick(dt);
    this.slow -= dt;
    if (this.slow <= 0) { this.slow = 0.25; this.think(); }
    if (this.stage === "plan") super.tick(dt);
    else { this.stepPhase(dt); this.left -= dt; this.step(dt); }
    if (this.stage !== "plan") { const shown = this.stage === "finale" ? Math.ceil(this.front!.state.left) : Math.max(0, Math.ceil(this.left)); if (this.state.clock !== shown) this.state.clock = shown; }
    this.sent -= dt;
    if (this.camp && this.news && this.sent <= 0) { this.news = false; this.sent = 0.1; this.publish(); }
  }
  private begin(stage: Stage): void {
    const R = this.rules;
    this.stage = stage; this.go.clear();
    this.left = { bell: R.bell, result: R.result, chapter: R.chapter, twist: R.twist, plan: 0, play: 0, finale: 0, over: 0, wait: 0 }[stage];
    this.emit({ k: "stage", stage });
    this.changed();
  }
  /** Everybody who is here tapped "go on". */
  private agreed(): boolean { const here = this.around; return here.every((i) => this.go.has(i)); }
  private step(dt: number): void {
    const c = this.camp!, s = c.state, all = () => [...this.around, ...this.robots].map((i) => this.people[i].id);
    switch (this.stage) {
      case "bell":
        if (!this.trip.now) this.prepare();
        if (!this.trip.asked && this.left <= 2.5) this.askRound();
        if (this.left <= 0 && this.trip.ready) this.begin("play");
        else if (this.left < -15) this.trip.roll(all());
        break;
      case "play": if (this.trip.late(dt)) this.trip.roll(all()); if (this.trip.places) this.scored(); break;
      case "result": if (this.left <= 0 || this.agreed()) this.fight(); break;
      case "chapter": if (this.left <= 0 || this.agreed()) { if (s.phase === "finale") this.startFinale(); else if (s.phase === "twist") this.begin("twist"); else this.beginPlanning(); } break;
      case "twist": if (this.left <= 0) c.pickTwist(s.chooser, s.offer[0], this.world.board); if (s.phase === "plan") { this.aimFlare(); this.beginPlanning(); } break;
      case "finale": this.stepFinale(dt); break;
      case "wait": {
        const minute = Math.floor(this.waited);
        this.waited += dt / 60;
        if (Math.floor(this.waited) !== minute) this.changed();
        if (this.around.length >= c.needed(this.crowd.length, this.waited)) this.resume();
        break;
      }
    }
  }
  private resume(): void {
    const c = this.camp!, stage = this.paused, left = this.left;
    c.state.small = this.around.length < c.needed(this.crowd.length, 0);
    this.short = this.waited = 0;
    if (stage === "bell") this.trip.clear();
    this.begin(stage);
    if (stage === "twist" || stage === "chapter" || stage === "result") this.left = Math.max(5, left);
    for (const i of this.around) this.sync(this.people[i].id);
  }
  /** Whether there are enough people to go on. The computer plays for everybody else, as in every mode of Flare. */
  private presence(dt: number): void {
    if (this.stage !== "wait") for (const i of this.crowd) if (!this.isHere(i)) this.count(i, "away", dt);
    const c = this.camp!, n = this.around.length;
    if (["wait", "over", "play", "bell"].includes(this.stage)) return;
    const few = n < c.minimumActive(this.crowd.length);
    this.short = few ? this.short + dt : 0;
    if (this.short < (n ? PATIENCE : 5)) return;
    this.short = this.waited = 0; this.paused = this.stage;
    const left = this.left;
    this.begin("wait");
    this.left = left;
  }

  // ---------------------------------------------------------------- a round

  /** What everybody planned outside their own space. */
  private claims(): Claim[] {
    const s = this.state, now: Layers = { owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: [] };
    return [...this.drafts].flatMap(([n, d]) => merge(this.began, now, d, n + 1));
  }
  /** Everybody is done planning. With a game first there is somewhere to go, otherwise all battles happen now. */
  override finish(): void {
    const c = this.camp;
    if (!c || this.state.phase !== "playing") return super.finish();
    if (this.stage !== "plan") return;
    if (c.state.writer >= 0) this.write(c.state.writer, c.state.cards[0], this.title());
    this.offers = [];
    for (const [n, d] of this.drafts) if (!d.locked) { d.locked = true; this.planned(n); const p = this.empire(n + 1); if (p) p.locked = true; this.sync(this.state.seats[n]); }
    if (c.plays) { this.prepare(); this.begin("bell"); } else this.fight();
  }
  private count(seat: number, what: keyof Counts, n = 1): void { count(this.story, this.story.ids[seat], what, n); }
  private planned(seat: number): void { if (this.isHere(seat)) { this.count(seat, "picks"); this.count(seat, "slow", this.seconds - this.opened); } }
  /** Everybody who writes a law does it here. */
  private write(seat: number, law: Law, title: string): boolean {
    const { sectors, writes } = this.camp!.state, ok = this.camp!.writeLaw(seat, law, title);
    if (!ok) return false;
    this.count(seat, "laws");
    this.courier.tell("law", [this.people[seat].id], title || LAWS[law][0], `${title ? `${LAWS[law][0]}, in` : "In"} ${sectors[writes].name}`);
    return true;
  }
  private title(): string { return TITLES[Math.floor(this.rng() * TITLES.length)]; }
  /** Which game is next, and with which laws. */
  private prepare(): void {
    const c = this.camp!, s = c.state, k = this.front ? -1 : (s.host = c.contested({ owner: this.began }, this.claims())), x = s.sectors[k], big = x ? c.big : "", rare = c.rarest(this.last?.game ?? "");
    const game = big || (x?.game ?? rare[Math.floor(this.rng() * rare.length)]);
    const written = (big ? [] : x?.laws ?? []).map((l) => { const p = l.by === "" ? undefined : this.people[+l.by]; return { ...l, by: p?.id ?? "", name: p?.name ?? "" }; });
    this.trip.plan(`c${this.matchId}-${++this.serial}-${Math.floor(this.rng() * 1e6)}`, game, written.map((l) => l.law), this.trip.modeOf(game)?.big ?? (this.front ? this.rules.shortRound : this.rules.round), written);
  }
  private askRound(): void {
    const { laws } = this.trip.now!, k = this.camp!.state.host, bob = laws.includes("bob") && k >= 0 ? this.people[+this.camp!.state.sectors[k].laws.findLast((l) => l.law === "bob")!.by] : undefined;
    const look = (i: number) => { const p = this.people[i]; return { id: p.id, name: p.name, color: p.color, skin: bob?.skin ?? p.skin }; };
    this.trip.ask(this.around.map(look), this.robots.map(look));
  }
  onRound(r: RoundReport): void {
    if (!this.camp || !this.trip.hear(r, (id) => this.seat(id) >= 0, () => [...this.around, ...this.robots].map((i) => this.people[i].id))) return;
    if ("players" in r) for (const p of r.players) if (p.falls > 0) count(this.story, p.id, "falls", p.falls);
    this.changed();
  }
  private scored(): void {
    const c = this.camp!, s = c.state, game = this.trip.now?.game ?? "", { dice } = this.trip, places = this.trip.places!.map((p) => ({ seat: this.seat(p.id), place: p.place })).sort((a, b) => a.place - b.place), host = s.host;
    this.trip.clear();
    if (game && !dice) c.countGame(game);
    this.story.games.push({ game, chapter: s.chapter, turn: this.front ? 0 : s.turn, big: !this.front && !!c.big, places: this.people.map((_, i) => places.find((p) => p.seat === i)?.place ?? 0) });
    if (this.front) {
      this.last = { game, dice, places, strong: [], host: -1 };
      const order = [...new Set(places.map((p) => p.seat))];
      for (let i = 0; i < s.empires.length; i++) if (!order.includes(i)) order.push(i);
      this.front.played(order);
      this.pause = 8; this.begin("finale"); this.show();
      return;
    }
    c.played(host, Object.fromEntries(places.map((p) => [p.seat, p.place])));
    this.last = { game, dice, places, strong: [...s.strong], host };
    this.begin("result");
  }
  private fight(): void { this.got = null; super.finish(); }
  /** All battles are over: resources come in, and perhaps a chapter ends. */
  protected override next(): void {
    if (!this.camp || this.state.phase !== "playing") return super.next();
    const w = this.world, { chapter, turn } = this.camp.state;
    noteBattles(this.story, this.began, w.board.owner);
    const got = this.camp.settle(w, this.began, powerCache(w));
    this.note(chapter, turn);
    if (got) this.ships.chapter(`${this.tag}-${chapter}`, this.crowd.sort((a, b) => got[b].total - got[a].total || this.camp!.state.empires[b].stars - this.camp!.state.empires[a].stars).map((i) => this.people[i].id));
    if (got) this.tellSectors(chapter);
    this.drafts.clear();
    for (const p of this.state.players.values()) p.locked = false;
    if (got) { this.got = got; this.begin("chapter"); } else this.beginPlanning();
  }
  /** A flag for everybody who has a sector now that was not theirs after the last chapter. */
  private tellSectors(chapter: number): void {
    const { sectors, chapters } = this.camp!.state, now = sectors.map((_, k) => this.camp!.ruler(this.world.board, k));
    now.forEach((i, k) => { if (i >= 0 && i !== this.held[k]) this.courier.tell("planet", [this.people[i].id], sectors[k].name, `A sector, won in chapter ${chapter} of ${chapters}`); });
    this.held = now;
  }
  /** The end of a campaign, for the planets of the winners and with a prize for everybody. */
  private remember(): void {
    const { emperor, standing, chapters } = this.camp!.state, all = this.people, id = (i: number) => [all[i].id];
    this.courier.end("Ruler of the galaxy", `A campaign of ${all.length}, ${chapters} chapters`, id(emperor), id(standing), all.length - 1, prizes(this.story, all.filter((p) => !p.bot).map((p) => p.id), (g) => this.trip.modeOf(g)?.name ?? g));
  }

  // ---------------------------------------------------------------- the finale

  private startFinale(): void {
    const s = this.camp!.state, { state, tiles } = layFinale(this.world.board, s.empires.length, s.acts, this.rules.act, this.rng, { places: this.rules.lastPlaces, fleets: this.rules.lastFleets });
    this.front = new Finale(this.rng, state); this.tiles = tiles; this.offers = []; this.pause = 12;
    this.fought = 0; this.story.crowns = []; this.story.acts = []; this.story.hoard = s.empires.map((e) => e.minerals + e.science);
    this.begin("finale"); this.show();
  }
  private stepFinale(dt: number): void {
    const f = this.front!, s = f.state;
    if (this.pause > 0) { this.pause -= dt; if (this.around.length && this.agreed()) this.pause = 0; }
    else {
      if (this.story.acts.length < s.act) this.story.acts.push(this.fought);
      if (this.fought >= this.story.crowns.length * STEP) this.story.crowns.push(s.crowns.map(r1));
      f.tick(dt); this.fought += dt;
      for (let i = 0; i < s.sides; i++) if (!this.isHere(i)) command(f, i, this.rng, dt, 0.35);
    }
    this.shown -= dt;
    if (this.shown <= 0) this.show();
    if (s.phase === "game") { this.show(); this.prepare(); this.begin("bell"); }
    if (s.phase !== "over") return;
    this.camp!.finish(s.winner); this.story.crowns.push(s.crowns.map(r1));
    this.show(); this.begin("over"); this.remember(); this.publish();
    this.stepPhase(0); this.end();
  }
  private show(): void {
    this.shown = 0.2; this.unkept = true;
    const s = this.front!.state, small = (a: Record<string, number>) => Object.fromEntries(UNIT_IDS.map((u) => [u, r1(a[u])])) as Record<Unit, number>;
    this.state.front = JSON.stringify({
      act: s.act, acts: s.acts, left: r1(s.left), phase: s.phase, winner: s.winner, crowns: s.crowns.map(r1), pause: r1(Math.max(0, this.pause)), tiles: this.tiles, swept: s.swept, grip: s.grip && { side: s.grip.side, left: r1(s.grip.left) },
      moves: s.moves.map((m) => ({ ...m, at: Math.round(m.at * 1000) / 1000, army: small(m.army) })),
      nodes: s.nodes.map((n) => ({ ...n, x: r1(n.x), y: r1(n.y), ready: 0, armies: Object.fromEntries(Object.entries(n.armies).filter(([, a]) => sizeOf(a) > 0).map(([i, a]) => [i, small(a)])) })),
    } satisfies Front);
  }

  // ---------------------------------------------------------------- the computer

  private think(): void {
    const c = this.camp!, s = c.state;
    if (this.stage === "wait") return;
    if (s.writer >= 0 && this.people[s.writer].bot && s.cards.length && this.stage !== "result") { this.write(s.writer, s.cards[Math.floor(this.rng() * s.cards.length)], this.title()); this.changed(); }
    if (this.stage === "twist" && s.chooser >= 0 && !this.isHere(s.chooser) && this.left < this.rules.twist - 3) { c.pickTwist(s.chooser, s.offer[Math.floor(this.rng() * s.offer.length)], this.world.board); this.changed(); }
    if (this.stage !== "plan") return;
    if (!this.thought) {
      this.thought = true;
      for (const i of this.robots) for (const o of wishes(c, this.world.board, i, this.purse(i), this.rng)) this.order(this.state.seats[i], o);
    }
    for (const o of [...this.offers]) {
      if (!this.people[o.to].bot || this.rng() > 0.2) continue;
      // They like a good deal, and trust most people.
      this.answer(o, o.pact ? this.rng() < 0.6 : (o.want?.[1] ?? 0) <= (o.give?.[1] ?? 0) && (!o.want || this.purse(o.to)[o.want[0]] > o.want[1] + 8));
    }
  }

  // ---------------------------------------------------------------- what people do

  /** What an empire can spend now, after what it planned. */
  purse(seat: number): Record<Kind, number> { const e = this.camp!.state.empires[seat], d = this.drafts.get(seat); return { energy: d?.energy ?? 0, minerals: d?.minerals ?? 0, science: e.science }; }
  private can(seat: number, what: [Kind, number] | null | undefined): boolean { return !what || this.purse(seat)[what[0]] >= what[1]; }
  /** Pays at once, or gets something with a negative number. What was planned before can't be undone after that. */
  private pay(seat: number, kind: Kind, n: number): void {
    const e = this.camp!.state.empires[seat], d = this.drafts.get(seat), p = this.empire(seat + 1), full = (v: number) => (n < 0 ? Math.max(v, Math.min(this.rules.store, v - n)) : v - n);
    if (kind === "science") e.science = full(e.science);
    if (kind === "minerals" && d) { const v = full(d.minerals!); e.minerals += v - d.minerals!; d.minerals = v; }
    if (kind === "energy" && d && p) { d.energy -= n; p.energy -= n; }
    if (d) d.history = [];
    this.sync(this.state.seats[seat]);
  }
  /** Throws away a plan, so that somebody starts from the galaxy as it is. */
  private again(seat: number): void {
    const s = this.state, d = this.drafts.get(seat)!, id = s.seats[seat], p = this.empire(seat + 1)!;
    Object.assign(d, { owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: Array(SIZE).fill(0), energy: p.energy, minerals: this.mineralsOf(seat), from: new Map(), log: [], history: [], locked: false, moves: 0, decided: undefined });
    p.locked = false;
    this.sync(id);
  }
  private answer(o: Offer, yes: boolean): boolean {
    const c = this.camp!;
    this.offers = this.offers.filter((x) => x !== o);
    this.changed();
    if (!yes) return true;
    if (o.pact) {
      if (!c.makePact(o.from, o.to)) return false;
      // Whoever had already planned an attack on their new friend has to plan again.
      for (const [me, friend] of [[o.from, o.to], [o.to, o.from]]) if (this.drafts.get(me)?.owners.some((x, i) => x === me + 1 && this.began[i] === friend + 1)) this.again(me);
      this.emit({ k: "deal", from: o.from, to: o.to, pact: true });
      return true;
    }
    if (!this.can(o.from, o.give) || !this.can(o.to, o.want)) return false;
    for (const [from, to, what] of [[o.from, o.to, o.give], [o.to, o.from, o.want]] as const) if (what) { this.pay(from, ...what); this.pay(to, what[0], -what[1]); }
    this.emit({ k: "deal", from: o.from, to: o.to });
    return true;
  }
  /** What only this empire may know. */
  private whisper(seat: number): void {
    const c = this.camp, id = this.state.seats[seat];
    if (c && id && c.state.empires[seat]) this.tell(id, "mine", { goal: c.state.empires[seat].goal, reached: c.reached(this.world.board, seat) } satisfies Mine);
  }

  override order(id: string, o: Order | CampaignOrder): boolean {
    const c = this.camp, s = this.state, base = !!o && typeof o === "object" && ["move", "build", "undo", "end", "open", "sync"].includes(o.k);
    if (!o || typeof o !== "object") return false;
    if (o.k === "revive" && !this.busy && this.older && s.players.get(id)?.host) { this.goOn(this.older); return true; }
    if (!c || !this.busy) return super.order(id, o as Order);
    const seat = s.seats.indexOf(id), x = c.state;
    if (o.k === "sync") this.whisper(seat);
    if (base) { const ok = (this.stage === "plan" || o.k === "sync") && super.order(id, o as Order); if (ok && o.k !== "sync") this.unkept = true; if (ok && o.k === "end") this.planned(seat); return ok; }
    if (seat < 0 || this.stage === "wait") return false;
    const done = (ok: boolean) => { if (ok) this.changed(); return ok; }, kind = (k: unknown): k is Kind => KINDS.includes(k as Kind), good = (v: unknown): [Kind, number] | null => (Array.isArray(v) && kind(v[0]) && Number.isInteger(v[1]) && v[1] > 0 && v[1] <= 200 ? [v[0], v[1]] : null);
    switch (o.k) {
      case "go": this.go.add(seat); return done(true);
      case "length": { const before = x.chapters, ok = done(c.voteLength(seat, o.chapters, this.around)); if (x.chapters !== before) this.emit({ k: "length", chapters: x.chapters }); return ok; }
      case "law": { const at = x.writes, ok = done(typeof o.title === "string" && this.write(seat, o.law, o.title || this.title())); if (ok) this.emit({ k: "law", sector: at }); return ok; }
      case "twist": return this.stage === "twist" && done(c.pickTwist(seat, o.twist, this.world.board));
      case "send": { const ok = this.stage === "finale" && this.pause <= 0 && this.front!.send(seat, o.from, o.to, Number(o.share)); if (ok) this.count(seat, "sent"); return ok; }
      case "make": return this.stage === "finale" && this.front!.setMake(seat, o.at, o.unit);
    }
    const d = this.drafts.get(seat) as Planning | undefined;
    if (this.stage !== "plan" || !d) return false;
    switch (o.k) {
      case "goal": { const ok = done(c.setGoal(seat, o.goal)); this.whisper(seat); return ok; }
      case "learn": { const ok = done(c.learn(seat, o.idea, c.owned(this.world.board, seat).length)); if (ok) this.count(seat, "ideas"); return ok; }
      case "raise": {
        const cost = c.wonderCost(this.world.board, seat);
        if (!Number.isInteger(o.at) || KINDS.some((k) => !this.can(seat, [k, cost[k]])) || !c.raise(this.world.board, seat, o.at)) return false;
        for (const k of KINDS) this.pay(seat, k, cost[k]);
        this.count(seat, "wonders");
        this.emit({ k: "wonder", at: o.at, by: seat + 1, n: x.wonders[o.at] });
        if (x.wonders[o.at] === Math.round(this.rules.wonderParts)) this.courier.tell("prize", [this.people[seat].id], "A whole wonder", `Finished in chapter ${x.chapter}. It took ${x.wonders[o.at]} parts.`, "🏛️");
        return done(true);
      }
      case "trade": {
        const n = o.n, price = Math.round(n * this.rules.market);
        if (!c.open("deals") || !kind(o.from) || !kind(o.to) || o.from === o.to || !Number.isInteger(n) || n < 1 || n > 99 || !this.can(seat, [o.from, price]) || (o.to !== "energy" && this.purse(seat)[o.to] + n > this.rules.store)) return false;
        this.pay(seat, o.from, price); this.pay(seat, o.to, -n);
        this.count(seat, "traded");
        return done(true);
      }
      case "break": {
        if (!c.allied(seat, o.with)) return false;
        c.betray(seat, o.with);
        this.count(seat, "broken");
        this.emit({ k: "betray", from: seat, to: o.with });
        return done(true);
      }
      case "offer": {
        const give = good(o.give), want = good(o.want), pact = o.pact === true;
        if (!x.empires[o.to] || o.to === seat || (!give && !want && !pact) || (pact ? !c.has("pacts") : !c.open("deals")) || this.offers.filter((q) => q.from === seat).length >= 4 || !this.can(seat, give)) return false;
        this.offers.push({ id: ++this.serial, from: seat, to: o.to, give: pact ? null : give, want: pact ? null : want, pact });
        // A present needs no answer.
        if (give && !want && !pact) { const ok = this.answer(this.offers.at(-1)!, true); if (ok) this.count(seat, "gave", give[1]); return ok; }
        return done(true);
      }
      case "answer": {
        const offer = this.offers.find((q) => q.id === o.id);
        // Whoever made it can only take it back.
        return !!offer && (offer.to === seat || offer.from === seat) && this.answer(offer, o.yes === true && offer.to === seat);
      }
    }
    return false;
  }
  onHeard(from: string, id: string, answer: unknown): void {
    if (this.courier.heard(from, id, answer)) { this.unkept = true; if (this.camp) this.changed(); return; }
    if (this.camp && this.ships.heard(from, id, answer, this.people.map((p) => (p.bot ? [] : [p.id])), (seat, kind, n) => this.shipBrings(seat, kind, n))) this.changed();
  }
  /** Something small for the empire of whoever owns the ship. */
  private shipBrings(seat: number, kind: Goods, most: number): boolean {
    const n = this.busy ? this.camp!.shipGift(seat, most) : 0, e = this.camp!.state.empires[seat], p = this.empire(seat + 1);
    if (!n) return false;
    if (this.drafts.has(seat)) this.pay(seat, kind, -n);
    else if (kind !== "energy") e[kind] = Math.max(e[kind], Math.min(this.rules.store, e[kind] + n));
    else if (p) p.energy += n;
    return true;
  }

  /** Shown in every other game to whoever is needed here. */
  call(): Call | undefined {
    if (!this.busy || this.stage === "over") return undefined;
    const missing = this.crowd.filter((i) => !this.isHere(i)).map((i) => this.people[i].id);
    const text = this.stage === "wait" ? "is waiting for you" : this.stage === "finale" ? "The finale has started" : this.stage === "plan" ? "Everybody is planning. The computer plays for you" : "";
    return text && missing.length ? { text, who: missing } : undefined;
  }

  private publish(): void {
    const c = this.camp!, b = this.world.board, x = c.state, n = this.around.length;
    this.state.campaign = JSON.stringify({
      stage: this.stage, camp: { ...x, empires: x.empires.map((e) => ({ ...e, goal: "" as const })), strong: this.stage === "plan" ? [] : x.strong }, people: this.people, here: this.around, go: [...this.go], offers: this.offers, trip: this.trip.now, last: this.last, got: this.got,
      // A secret goal stays secret, so what it would bring is not in here.
      now: x.empires.map((_, i) => { const v = c.income(b, i); return { ...v, total: r1(v.total - v.goal), goal: 0 }; }),
      need: c.needed(this.crowd.length, this.waited), are: n, waited: Math.floor(this.waited),
      ...(this.ships.now ? { ship: this.ships.now } : {}), ...(this.courier.known ? { homes: true as const } : {}), ...(this.stage === "over" ? { story: this.story } : {}),
    } satisfies Seen);
    for (const i of this.around) this.whisper(i);
  }
}
