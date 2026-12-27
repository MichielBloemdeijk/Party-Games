import { addLaw, dealLaws, nextGame } from "../../core/shared/laws.ts";
import { agreedLength, earliestEnd, quorum } from "../../core/shared/long.ts";
import { KINDS, buildMap, homeAt, type Building, type Kind, type Planet } from "./map.ts";
import { BUILDINGS, GOALS, IDEAS, LIMITS, TWISTS, defaultRules, type Goal, type Goods, type Idea, type Law, type Twist, type WarRules } from "./spec.ts";

/** One person, or a few who win and lose together. */
export interface Side {
  home: number[]; seat: number; people: string[]; stars: number; goods: Goods; fleets: number; goal: Goal | ""; ideas: Idea[]; away: boolean;
  /** Nobody can attack them. This starts the turn after they left, so leaving is no way to dodge an attack. */
  safe: boolean;
  /** The number of chapters they voted for, or 0. */
  wish: number;
  /** Where they built a gate for this turn, or -1. */
  gate: number;
  /** About this chapter: turns they were there, planets at the start, and what counts for their goal. */
  there: number; gifted: boolean; began: number; lost: number; hunted: boolean; brave: boolean;
}
export type Phase = "twist" | "choose" | "play" | "finale" | "over";
export interface WarState {
  rules: WarRules; phase: Phase; chapter: number; turn: number;
  planets: Planet[]; sides: Side[]; twists: Twist[]; offer: Twist[]; chooser: number; gold: number; boom: Kind | "";
  /** Pairs of sides that promised not to attack each other, as "1-4". */
  pacts: string[]; choices: Record<string, number>;
  /** Who takes a fleet along this turn. */
  escorts: string[]; host: number;
  /** The games that can be played, and the laws that do something in each of them. A game that is not in here has them all. */
  games: string[]; works: Record<string, Law[]>;
  /** Long games. The last turn of every chapter is one of these. */
  bigs?: string[];
  /** How often each game was played, so that everything gets its turn. */
  played?: Record<string, number>;
  /** People that the computer plays for. They never have to be waited for, and don't vote. */
  bots: string[];
  /** Who may write a law, where, and with which cards. */
  writer: string; writes: number; cards: Law[];
  /** The two winners: most stars, and whoever wins the finale. They count the same. */
  emperor: number; standing: number;
  /** If the last session had fewer people than normal. */
  small: boolean;
}
export interface Fall { planet: number; from: number; to: number }

const pair = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;

/** The war between the games: who owns what, and what a result changes. The state is plain JSON, so a war can wait for days. */
export class Campaign {
  readonly state: WarState;
  private readonly rng: () => number;
  constructor(rng: () => number, state: WarState) { this.rng = rng; this.state = state; }

  static start(rng: () => number, sides: string[][], rules: Partial<WarRules> = {}, games: string[] = [""], works: Record<string, Law[]> = {}, bots: string[] = [], bigs: string[] = []): Campaign {
    const n = sides.length, planets = buildMap(n, rng);
    const seats = sides.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }
    const c = new Campaign(rng, {
      rules: { ...defaultRules(), ...rules }, phase: "choose", chapter: 1, turn: 1, planets,
      sides: sides.map((people, i) => ({ home: homeAt(seats[i], n).next, seat: seats[i], people: [...people], stars: 0, goods: { energy: 3, minerals: 3, science: 0 }, fleets: rules.economy === false ? 0 : 1, goal: "", ideas: [], away: false, safe: false, wish: 0, gate: -1, there: 0, gifted: false, began: 0, lost: 0, hunted: false, brave: false })),
      twists: [], offer: [], chooser: -1, gold: -1, boom: "", pacts: [], choices: {}, escorts: [], host: -1, games, works, bigs, played: {}, bots: [...bots], writer: "", writes: -1, cards: [], emperor: -1, standing: -1, small: false,
    });
    planets.forEach((_, i) => c.newGame(i));
    return c;
  }
  /** Another game for a planet: what was played least, and if possible nowhere else. */
  private newGame(planet: number): void {
    const { planets, works, games } = this.state, p = planets[planet];
    p.game = nextGame(games, works, p.laws, p.game, planets.map((q) => q.game), this.rng, (g) => this.timesPlayed(g));
  }

  /** The long game that is played this turn, wherever people go. "" in all other turns. */
  get big(): string { const { bigs = [], phase, turn, rules, chapter } = this.state; return bigs.length && turn >= rules.turns && ["choose", "play"].includes(phase) ? bigs[(chapter - 1) % bigs.length] : ""; }
  timesPlayed(game: string): number { return this.state.played?.[game] ?? 0; }
  countGame(game: string): void { (this.state.played ??= {})[game] = this.timesPlayed(game) + 1; }

  get last(): boolean { return this.state.chapter >= this.state.rules.chapters; }
  has(t: Twist): boolean { return this.state.twists.includes(t); }
  owned(side: number): number[] { return this.state.planets.flatMap((p, i) => p.owner === side ? [i] : []); }
  sideOf(id: string): number { return this.state.sides.findIndex((s) => s.people.includes(id)); }
  /** What a chapter is worth compared to the first. */
  worth(chapter = this.state.chapter): number { return 1 + (chapter - 1) * this.state.rules.growth; }

  /** Stars that a side would get if the chapter ended now. */
  income(side: number): number {
    const { planets, rules: { star }, gold } = this.state, mine = this.owned(side);
    let n = mine.length * star.planet;
    if (this.has("regions")) for (const r of new Set(planets.map((p) => p.region))) if (planets.every((p) => p.region !== r || p.owner === side)) n += star.region;
    if (this.has("gold") && mine.includes(gold)) n += star.gold;
    for (const i of mine) n += (planets[i].building === "monument" ? planets[i].level * star.monument : 0) + planets[i].wonder * star.wonder;
    if (this.has("goals") && this.reached(side)) n += star.goal;
    return this.knows(side, "rebels") && mine.length < 2 ? Math.max(n, star.rebels) : n;
  }
  knows(side: number, idea: Idea): boolean { return !!this.state.sides[side]?.ideas.includes(idea); }
  /** An idea is for the rest of the war. Big empires pay more, so small ones keep up. */
  ideaCost(side: number): number { const { cost } = this.state.rules; return cost.idea + this.state.sides[side].ideas.length * cost.ideaMore + Math.max(0, this.owned(side).length - 2) * cost.ideaPlanet; }
  learn(side: number, idea: Idea): boolean {
    const x = this.state.sides[side];
    if (!Object.hasOwn(IDEAS, idea) || x.ideas.includes(idea) || x.ideas.length >= this.state.rules.maxIdeas || !this.pay(side, "science", this.ideaCost(side))) return false;
    x.ideas.push(idea);
    return true;
  }
  reached(side: number): boolean {
    const s = this.state.sides[side], n = this.owned(side).length;
    return s.goal === "grow" ? n >= s.began + 2 : s.goal === "hold" ? s.lost === 0 && n >= 2 : s.goal === "hunter" ? s.hunted : s.goal === "brave" && s.brave;
  }
  /** The side that is ahead, or -1 when that is shared. */
  leader(): number {
    const v = this.state.sides.map((s, i) => [s.stars, this.owned(i).length]), best = v.map((_, i) => i).sort((a, b) => v[b][0] - v[a][0] || v[b][1] - v[a][1]);
    return best.length > 1 && v[best[0]].join() === v[best[1]].join() ? -1 : best[0];
  }
  /** The side that is last. Whoever is away is skipped, because they can't choose anything. */
  behind(): number {
    const { sides } = this.state;
    return sides.map((_, i) => i).filter((i) => !sides[i].away).sort((a, b) => sides[a].stars - sides[b].stars || this.owned(a).length - this.owned(b).length || a - b)[0] ?? 0;
  }

  // Length

  /** The earliest chapter that can still become the last. In simulated wars, whoever could move the end alone won clearly more often. */
  get earliestEnd(): number { return earliestEnd(this.state.chapter, this.state.rules.chapters); }
  /**
   * How long a side wants the war to be. It changes once more than half of the sides that are there want the same.
   * The last chapter stays the last once it has begun, and a chapter that is being played can't suddenly be the last, unless everybody agrees.
   */
  voteLength(side: number, chapters: number): boolean {
    const s = this.state, x = s.sides[side];
    if (!x || x.away || s.phase === "finale" || s.phase === "over") return false;
    if (!Number.isInteger(chapters) || chapters < Math.max(LIMITS.chapters[0], s.chapter) || chapters > LIMITS.chapters[1]) return false;
    x.wish = chapters;
    this.countWishes();
    return true;
  }
  private countWishes(): void {
    const s = this.state, n = agreedLength(s.sides.filter((x) => !x.away && this.human(x)).map((x) => x.wish), s.chapter, s.rules.chapters);
    if (n === undefined) return;
    s.rules.chapters = n;
    for (const x of s.sides) x.wish = 0;
  }

  private human(x: Side): boolean { return x.people.some((id) => !this.state.bots.includes(id)); }
  /** How many people the war needs to go on. After a long wait half is enough, but never twice in a row, so a few night owls can't finish it. */
  needed(minutes: number): number {
    return quorum(this.state.sides.reduce((a, s) => a + s.people.filter((id) => !this.state.bots.includes(id)).length, 0), minutes, this.state.small);
  }
  /** Goes on with the war, with these people. Sides without anybody are away. */
  resume(here: string[], minutes: number): boolean {
    const s = this.state, bots = new Set(s.bots), known = new Set(here.filter((id) => this.sideOf(id) >= 0 && !bots.has(id)));
    if (known.size < this.needed(minutes)) return false;
    s.small = known.size < this.needed(0);
    s.sides.forEach((x, i) => { this.setAway(i, !x.people.some((id) => known.has(id) || bots.has(id))); x.safe = x.away; });
    return true;
  }

  // Between the games

  /** Somebody leaves for a while. From the next turn their planets can't be attacked, but they only earn stars for the turns they were there. */
  setAway(side: number, away: boolean): void {
    this.state.sides[side].away = away;
    if (!away) this.state.sides[side].safe = false;
    if (away) for (const id of this.state.sides[side].people) delete this.state.choices[id];
    // Nobody has to wait for a side that left while it had to choose.
    if (away && this.state.phase === "twist" && this.state.chooser === side) this.state.chooser = this.behind();
  }
  pickTwist(side: number, twist: Twist): boolean {
    const s = this.state;
    if (s.phase !== "twist" || side !== s.chooser || !s.offer.includes(twist)) return false;
    s.twists.push(twist);
    if (s.twists.length > s.rules.maxTwists) this.drop(s.twists.shift()!);
    this.beginChapter();
    return true;
  }
  private drop(t: Twist): void {
    const s = this.state;
    if (t === "pacts") s.pacts = [];
  }
  setGoal(side: number, goal: Goal): boolean {
    const s = this.state;
    if (!this.has("goals") || s.phase !== "choose" || s.turn !== 1 || s.sides[side].goal || !Object.hasOwn(GOALS, goal)) return false;
    s.sides[side].goal = goal;
    return true;
  }
  allied(a: number, b: number): boolean { return this.state.pacts.includes(pair(a, b)); }
  /** Call this when both sides agreed. */
  makePact(a: number, b: number): boolean {
    if (!this.has("pacts") || a === b || this.state.phase !== "choose" || this.allied(a, b)) return false;
    // One promise per side, so that never everybody is against one.
    if (this.state.pacts.some((p) => p.split("-").some((x) => +x === a || +x === b))) return false;
    this.state.pacts.push(pair(a, b));
    return true;
  }

  // Resources

  /** What a side gets every turn. */
  yields(side: number): Goods {
    const { planets, rules: { gives }, boom } = this.state, home = gives.home + (this.knows(side, "settlers") ? 1 : 0), g: Goods = { energy: home, minerals: home, science: home };
    for (const i of this.owned(side)) { const p = planets[i]; g[p.kind] += (gives.planet + (p.building === "mine" ? gives.mine * p.level : 0)) * (p.kind === boom ? 2 : 1); }
    return g;
  }
  upkeep(side: number): number { const n = Math.max(0, this.state.sides[side].fleets - (this.knows(side, "admirals") ? 2 : 1)); return n * (n + 1) / 2 * this.state.rules.cost.upkeep; }
  fleetCost(side: number): number { return Math.max(2, this.state.rules.cost.fleet - this.owned(side).filter((i) => this.state.planets[i].building === "yard").length); }
  /** Everything you pay for happens while people choose. */
  private pay(side: number, kind: Kind, n: number): boolean {
    const g = this.state.sides[side]?.goods;
    if (!g || !this.state.rules.economy || this.state.phase !== "choose" || g[kind] < n) return false;
    g[kind] -= n;
    return true;
  }
  buyFleet(side: number): boolean {
    if (!this.pay(side, "minerals", this.fleetCost(side))) return false;
    this.state.sides[side].fleets++;
    return true;
  }
  buildCost(planet: number, what: Building): number { const p = this.state.planets[planet], { cost } = this.state.rules; return (what === "monument" ? cost.monument : cost.building) * (p.building === what ? p.level + 1 : 1); }
  /** The market always takes everything, at a bad price. A deal with somebody is nearly always better. */
  trade(side: number, from: Kind, to: Kind, n = 1): boolean {
    const g = this.state.sides[side]?.goods;
    if (from === to || !KINDS.includes(from) || !KINDS.includes(to) || !Number.isInteger(n) || n < 1 || !g || g[to] + n > this.state.rules.gives.store || !this.pay(side, from, n * this.state.rules.cost.market)) return false;
    g[to] += n;
    return true;
  }
  /** One building per planet. Building the same again adds a level, and another one replaces it. */
  build(side: number, planet: number, what: Exclude<Building, "">): boolean {
    const p = this.state.planets[planet];
    if (!p || p.owner !== side || !Object.hasOwn(BUILDINGS, what) || (p.building === what && p.level >= this.state.rules.maxLevel) || !this.pay(side, "minerals", this.buildCost(planet, what))) return false;
    p.level = p.building === what ? p.level + 1 : 1; p.building = what;
    return true;
  }
  /** The next part of a wonder. A side builds one at a time, and everybody can see where. */
  raise(side: number, planet: number): boolean {
    const p = this.state.planets[planet], n = this.state.rules.cost.wonder, g = this.state.sides[side]?.goods;
    if (!p || p.owner !== side || p.wonder >= this.state.rules.maxWonder || KINDS.some((k) => g[k] < n) || this.owned(side).some((i) => i !== planet && this.state.planets[i].wonder % this.state.rules.maxWonder > 0)) return false;
    if (!this.pay(side, "energy", n)) return false;
    this.pay(side, "minerals", n); this.pay(side, "science", n);
    p.wonder++;
    return true;
  }
  /** Opens a way to any planet, for this turn. */
  openGate(side: number, planet: number): boolean {
    const p = this.state.planets[planet];
    if (!p || p.owner === side || this.reach(side).includes(planet) || this.closed(planet) || !this.pay(side, "energy", this.state.rules.cost.gate)) return false;
    this.state.sides[side].gate = planet;
    return true;
  }
  /** Gives something to another side: for a deal, a bribe or peace. */
  give(side: number, to: number, kind: Kind, n: number): boolean {
    const other = this.state.sides[to];
    if (!other || to === side || !KINDS.includes(kind) || !Number.isInteger(n) || n < 1 || other.goods[kind] + n > this.state.rules.gives.store || !this.pay(side, kind, n)) return false;
    other.goods[kind] += n;
    return true;
  }
  /** What the ship of a side brings in. Once a chapter, and never much. */
  shipGift(side: number, kind: Kind, n: number): boolean {
    const x = this.state.sides[side];
    if (!x || x.gifted || !this.state.rules.economy || !KINDS.includes(kind)) return false;
    x.gifted = true;
    x.goods[kind] = Math.min(this.state.rules.gives.store, x.goods[kind] + Math.max(0, Math.min(this.state.rules.shipGift, Math.floor(n))));
    return true;
  }
  private harvest(side: number): void {
    const x = this.state.sides[side], g = this.yields(side), store = this.state.rules.gives.store;
    for (const k of KINDS) x.goods[k] = Math.min(store, x.goods[k] + g[k]);
    x.goods.energy -= this.upkeep(side);
    // A fleet without energy drifts away.
    if (x.goods.energy < 0) { x.goods.energy = 0; x.fleets--; }
  }

  private closed(planet: number): boolean { const p = this.state.planets[planet]; return p.dark || (p.owner >= 0 && this.state.sides[p.owner].safe); }
  /** Where the people of a side can go: planets next to their own, and their own to defend. */
  reach(side: number): number[] {
    const { planets, sides } = this.state, near = new Set(sides[side].home), lead = this.has("coalition") ? this.leader() : -1;
    for (const i of this.owned(side)) { near.add(i); for (const j of planets[i].next) near.add(j); }
    if (lead >= 0 && lead !== side) for (const i of this.owned(lead)) near.add(i);
    if (sides[side].gate >= 0) near.add(sides[side].gate);
    if (this.knows(side, "scouts")) for (const i of [...near]) for (const j of planets[i].next) near.add(j);
    const open = [...near].filter((i) => !this.closed(i)), free = open.filter((i) => !planets[i].shield || planets[i].owner === side);
    if (free.length) return free;
    // Never without a choice, even when everything around is closed.
    return open.length ? open : planets.map((_, i) => i).filter((i) => !this.closed(i));
  }
  /** Where somebody goes, and if they take a fleet along. With a fleet you get past the person just ahead of you, but if you lose, it is gone. */
  choose(id: string, planet: number, fleet = false): boolean {
    const side = this.sideOf(id);
    if (this.state.phase !== "choose" || side < 0 || this.state.sides[side].away || !this.reach(side).includes(planet)) return false;
    const s = this.state, others = s.escorts.filter((e) => e !== id);
    if (fleet && others.filter((e) => this.sideOf(e) === side).length >= s.sides[side].fleets) return false;
    s.choices[id] = planet;
    s.escorts = fleet ? [...others, id] : others;
    return true;
  }
  /** The bell. The planet with the most different sides decides the game, and a tie is for the spinner. */
  bell(): number {
    const s = this.state, at = new Map<number, Set<number>>();
    if (s.phase !== "choose") return -1;
    for (const [id, planet] of Object.entries(s.choices)) (at.get(planet) ?? at.set(planet, new Set()).get(planet)!).add(this.sideOf(id));
    if (!at.size) return -1;
    // Whoever does not write their law in time gets the first card.
    if (s.writer && s.cards.length) this.writeLaw(s.writer, s.cards[0], "");
    const most = Math.max(...[...at.values()].map((v) => v.size)), busy = [...at.keys()].filter((i) => at.get(i)!.size === most).sort((a, b) => a - b);
    s.phase = "play";
    return s.host = busy[Math.floor(this.rng() * busy.length)];
  }

  /** What the game decided. `places` has the place of everybody who played, 1 is best, and people may share one. */
  settle(places: Record<string, number>): Fall[] {
    const s = this.state, falls: Fall[] = [];
    if (s.phase !== "play") return falls;
    const played = new Set(Object.keys(s.choices).map((id) => this.sideOf(id))), count = Object.keys(places).length, half = Math.ceil(count / 2), lead = this.leader(), size = s.sides.map((_, i) => this.owned(i).length);
    // Somebody who did not play, for example because their phone died, comes after everybody.
    const placeOf = (id: string) => (places[id] ?? count + 1) - (s.escorts.includes(id) ? 1.5 : 0);
    // One and a half, so that a fleet also gets you past a defender who was just ahead.
    const lose = (ids: string[]) => { for (const id of ids) if (s.escorts.includes(id)) s.sides[this.sideOf(id)].fleets--; };
    for (const p of s.planets) { p.dark = false; p.shield = false; }
    for (const i of new Set(Object.values(s.choices))) {
      const p = s.planets[i], here = Object.keys(s.choices).filter((id) => s.choices[id] === i), from = p.owner;
      const guards = here.filter((id) => this.sideOf(id) === from), raid = here.filter((id) => this.sideOf(id) !== from);
      if (!raid.length) continue;
      for (const o of new Set(raid.map((id) => this.sideOf(id)))) if (from >= 0 && this.allied(o, from)) this.betray(o, from);
      // Equal places go to the smaller side.
      const best = raid.sort((a, b) => placeOf(a) - placeOf(b) || size[this.sideOf(a)] - size[this.sideOf(b)] || this.sideOf(a) - this.sideOf(b))[0], to = this.sideOf(best);
      const weak = (this.has("coalition") && from === lead) || this.knows(to, "raiders");
      // Guards of a side that knows how to defend count as one place better.
      const guard = Math.min(...guards.map(placeOf)) - (this.knows(from, "guards") ? 1 : 0);
      const taken = guards.length ? placeOf(best) < guard && (weak || placeOf(best) <= half) : p.building !== "fort" || weak || placeOf(best) <= half;
      if (!taken) { p.shield = true; lose(raid); continue; }
      lose([...guards, ...raid.filter((id) => this.sideOf(id) !== to)]);
      p.owner = to;
      // The fight damages what stands there, and a fort falls.
      if (p.building && (p.building === "fort" || --p.level < 1)) { p.building = ""; p.level = 0; }
      if (from >= 0) s.sides[from].lost++;
      if (from >= 0 && from === lead) s.sides[to].hunted = true;
      if (guards.length) s.sides[to].brave = true;
      falls.push({ planet: i, from, to });
    }
    s.planets[s.host].dark = true;
    // Also elsewhere, so that everything is played once before something comes back.
    if (!this.big) { const done = s.planets[s.host].game; s.planets.forEach((p, i) => { if (p.game === done) this.newGame(i); }); }
    s.writes = s.host;
    s.writer = Object.keys(s.choices).filter((id) => s.choices[id] === s.host).sort((a, b) => (places[b] ?? count + 1) - (places[a] ?? count + 1))[0] ?? "";
    s.cards = dealLaws(s.works, s.planets[s.host].laws, s.planets[s.host].game, this.rng);
    s.sides.forEach((x, i) => { if (played.has(i)) { x.there++; if (s.rules.economy) this.harvest(i); } x.gate = -1; x.safe = x.away; });
    s.choices = {}; s.escorts = [];
    if (s.turn < s.rules.turns) { s.turn++; s.phase = "choose"; } else this.endChapter();
    return falls;
  }
  /** Last place on the busiest planet writes a law. It stays there for everybody who fights there later. */
  writeLaw(id: string, law: Law, title: string): boolean {
    const s = this.state;
    if (!id || id !== s.writer || !s.cards.includes(law)) return false;
    addLaw(s.planets[s.writes].laws, law, title, id);
    s.writer = ""; s.cards = [];
    return true;
  }
  private betray(a: number, b: number): void {
    const s = this.state, n = Math.min(s.sides[a].stars, s.rules.star.traitor * this.worth());
    s.pacts = s.pacts.filter((p) => p !== pair(a, b));
    s.sides[a].stars -= n; s.sides[b].stars += n;
  }
  private endChapter(): void {
    const s = this.state, gain = s.sides.map((x, i) => this.income(i) * this.worth() * x.there / s.rules.turns);
    s.sides.forEach((x, i) => { x.stars += gain[i]; });
    if (this.last) { s.phase = "finale";
      const rank = (i: number) => s.sides[i].stars * 1e4 + this.owned(i).length * 100 + s.sides[i].fleets;
      s.emperor = s.sides.map((_, i) => i).sort((a, b) => rank(b) - rank(a) || a - b)[0];
      return; }
    s.chapter++; s.turn = 1;
    s.offer = [];
    if (s.rules.twists) {
      const left = (Object.keys(TWISTS) as Twist[]).filter((t) => !s.twists.includes(t) && (t !== "boom" || s.rules.economy));
      while (s.offer.length < 2 && left.length) s.offer.push(left.splice(Math.floor(this.rng() * left.length), 1)[0]);
    }
    if (s.offer.length) { s.phase = "twist"; s.chooser = this.behind(); } else this.beginChapter();
  }
  private beginChapter(): void {
    const s = this.state;
    s.phase = "choose"; s.offer = []; s.chooser = -1; s.pacts = [];
    s.sides.forEach((x, i) => { x.goal = ""; x.there = 0; x.gifted = false; x.began = this.owned(i).length; x.lost = 0; x.hunted = x.brave = false; });
    s.gold = this.has("gold") ? Math.floor(this.rng() * s.planets.length) : -1;
    s.boom = this.has("boom") ? KINDS[Math.floor(this.rng() * 3)] : "";
  }

  /** The end of the finale. */
  finish(standing: number): boolean {
    if (this.state.phase !== "finale" || !this.state.sides[standing]) return false;
    this.state.standing = standing; this.state.phase = "over";
    return true;
  }
}
