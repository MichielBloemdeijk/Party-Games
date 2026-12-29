import { addLaw, dealLaws, nextGame } from "../../core/shared/laws.ts";
import { agreedLength, earliestEnd, quorum } from "../../core/shared/long.ts";
import type { Guest } from "./deck.ts";
import type { Fight, Force } from "./fight.ts";
import { KINDS, buildMap, homeAt, type Building, type Find, type Kind, type Planet } from "./map.ts";
import { EVENTS, EVENT_IDS, FLEET_NAMES, IDEA_IDS, LEADERS, MOTIONS, PLANS, TECHS, TITLE_IDS, WONDERS, WONDER_IDS, type Also, type Branch, type Choice, type EventId, type Idea, type Leader, type Mood, type Motion, type Part, type Plan, type Title, type Wonder } from "./deck.ts";
import { BUILDINGS, GOALS, LIMITS, TWISTS, defaultRules, type Goal, type Goods, type Law, type Twist, type WarRules } from "./spec.ts";

/** A fleet has a name for life, and learns from what it wins. */
export interface Crew { name: number; xp: number }
/** What came of an event. */
export interface Outcome { event: EventId; pick: number; won: boolean }

/** One person, or a few who win and lose together. */
export interface Side {
  home: number[]; seat: number; people: string[]; stars: number; goods: Goods; goal: Goal | ""; ideas: Idea[]; away: boolean;
  /** Where each fleet is: a planet, or -1 for home. */
  fleets: number[];
  /** Where each fleet goes this turn. Nobody else sees this before the bell. */
  orders: number[];
  /** Nobody can attack them. This starts the turn after they left, so leaving is no way to dodge an attack. */
  safe: boolean;
  /** The number of chapters they voted for, or 0. */
  wish: number;
  /** Where they built a gate for this turn, or -1. */
  gate: number;
  /** About this chapter: turns they were there, planets at the start, and what counts for their goal. */
  there: number; gifted: boolean; began: number; lost: number; hunted: boolean; brave: boolean;
  /** Who leads them, and who they can choose from. */
  leader: Leader | ""; leaders: Leader[];
  /** The fleets in the same order as `fleets`. */
  crew: Crew[];
  /** The technologies they can pick from now, and whether the next one is half price. */
  cards: Idea[]; sale: boolean;
  /** What the game of this turn means for them, and against whom. Nobody else sees this before the bell. */
  plan: Plan | ""; foe: number;
  /** The event they have to answer, what came of the last one, and the ones they had. */
  event: EventId | ""; outcome: Outcome | null; past: EventId[];
  /** This turn: a star for the top half, all secrets, and the planet whose natives they pay. */
  dare: boolean; look: boolean; charm: number;
  /** For the council: 1 is yes, 0 no, -1 not yet. */
  vote: number;
  /** For the titles: points in the games of this chapter, and discoveries of the whole war. */
  points: number; found: number;
  /** How often they went to a planet of somebody else this chapter. Whoever never did is a good neighbour. */
  raids: number; /** Chapters in a row without attacking anybody. */ quiet?: number; /** How big their palace at home is. Nobody can take it. */ palace?: number;
  /** Where they tried and failed, so that the next try there is easier, or -1. */ claim?: number;
  /** How they did in all games so far: the sum of their places, each as a share of 0 (first) to 1 (last), and how many. */ form?: [sum: number, games: number];
}
/** Where the stars of a chapter came from, for the show at the end of it. `per` is how much one star was worth. */
export interface Tally { chapter: number; per: number; sides: { before: number; gain: number; from: [Source, number][] }[] }
/** How it went for one side at one planet. `need` is the place they had to reach, and `by` who has it now or who came for it. */
export interface Aim { side: number; planet: number; place: number; need: number; how: "won" | "lost" | "held" | "fell" | "calm"; by: number; /** Places that they counted better, or worse, and what gave them that. */ plus?: Plus; /** The same for whoever has it now or came for it. */ over?: Plus }
/** What makes a side count better or worse at a planet than the place it had in the game. */
export type Boost = "fleet" | "claim" | "tech" | "leader" | "size";
export interface Plus { n: number; from: Boost[] }
export type Phase = "twist" | "choose" | "play" | "finale" | "over";
export interface WarState {
  rules: WarRules; phase: Phase; chapter: number; turn: number;
  planets: Planet[]; sides: Side[]; twists: Twist[]; offer: Twist[]; chooser: number; gold: number; boom: Kind | "";
  /** Pairs of sides that promised not to attack each other, as "1-4". */
  pacts: string[]; choices: Record<string, number>;
  host: number;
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
  /** Trade routes between two sides, as "1-4", and who has each title, or -1. */
  routes: string[]; titles: Record<Title, number>;
  /** What the council votes about this turn, what it decided for this turn, and where a comet comes down, or -1. */
  motion: Motion | ""; mood: Mood; comet: number;
  /** Whose vote counted twice at the bell, even if they win the round or somebody returns. */
  doubleVote?: number;
  /** What the last turn brought, for everybody to see. */
  news: News[];
  /** How the last turn went for everybody at the planet they chose, and what the last chapter paid. */
  aims?: Aim[]; tally?: Tally;
  /** Every planet that somebody came for in the last turn. */
  fights?: Fight[];
}
/** What gives stars at the end of a chapter. */
export type Source = "palace" | "planets" | "wonders" | "titles" | "monuments" | "masterpieces" | "friends" | "kept" | "peace" | "sectors" | "rule" | "rebels";
/** Something that happened, in the order it happened. */
export type News =
  | { k: "found"; side: number; planet: number } | { k: "friends"; side: number; planet: number } | { k: "beat"; side: number; planet: number; guest: "monster" | "pirates" | "natives" } | { k: "robbed"; side: number; planet: number }
  | { k: "plan"; side: number; plan: Plan; ok: boolean; n: number; foe: number } | { k: "dare"; side: number; ok: boolean } | { k: "title"; title: Title; from: number; to: number } | { k: "bounty"; side: number; planet: number } | { k: "stood"; side: number; planet: number; n: number }
  | { k: "comet"; side: number; planet: number } | { k: "council"; motion: Motion; yes: boolean; side: number } | { k: "wonder"; side: number; planet: number; what: Wonder; told?: boolean } | { k: "rank"; side: number; name: number; rank: number }
  | { k: "work"; side: number; planet: number; n: number } | { k: "domino"; side: number; planet: number } | { k: "culture"; side: number; planet: number; from: number } | { k: "gain"; side: number; goods: Goods } | { k: "sunk"; side: number; planet: number; names: number[] } | { k: "lesson"; side: number; planet: number; n: number };
export interface Fall { planet: number; from: number; to: number }
/** A fleet that went somewhere. */
export interface Flight { side: number; from: number; to: number }

type Numbers = { [k: string]: unknown };
/** A war that was saved before a number existed gets it as it is now. */
const fill = (into: Numbers, from: Numbers): void => { for (const [k, v] of Object.entries(from)) if (into[k] === undefined) into[k] = structuredClone(v); else if (v && typeof v === "object" && !Array.isArray(v)) fill(into[k] as Numbers, v as Numbers); };
const noTitles = (): Record<Title, number> => Object.fromEntries(TITLE_IDS.map((t) => [t, -1])) as Record<Title, number>;
/** What a side has at the start of a war besides planets and goods. */
const fresh = () => ({ leader: "" as Leader | "", leaders: [] as Leader[], crew: [] as Crew[], cards: [] as Idea[], sale: false, plan: "" as Plan | "", foe: -1, event: "" as EventId | "", outcome: null as Outcome | null, past: [] as EventId[], dare: false, look: false, charm: -1, vote: -1, points: 0, found: 0, raids: 0 });
const pair = (a: number, b: number) => a < b ? `${a}-${b}` : `${b}-${a}`;

/** The war between the games: who owns what, and what a result changes. The state is plain JSON, so a war can wait for days. */
export class Campaign {
  readonly state: WarState;
  private readonly rng: () => number;
  constructor(rng: () => number, state: WarState) {
    this.rng = rng; this.state = state;
    // Wars from before fleets had a place on the map only know how many there are.
    if (!state.titles) this.upgrade();
    fill(state.rules as unknown as Numbers, defaultRules() as unknown as Numbers);
    for (const x of state.sides) { if (!Array.isArray(x.fleets)) x.fleets = Array(Number(x.fleets) || 0).fill(-1); if (x.orders?.length !== x.fleets.length) x.orders = [...x.fleets]; }
  }

  /** A war from before there were leaders, events and titles goes on with them. */
  private upgrade(): void {
    const s = this.state, { chapters, turns, economy, twists, acts, growth, maxTwists } = s.rules, used = new Set<Wonder>();
    s.rules = { ...defaultRules(), chapters, turns, economy, twists, acts, growth, maxTwists };
    Object.assign(s, { routes: [], titles: noTitles(), motion: "", mood: "", comet: -1, news: [] });
    for (const p of s.planets) if (p.wonder && !p.great) { p.wonder = Math.min(s.rules.maxWonder, p.wonder); p.great = WONDER_IDS.find((w) => !used.has(w)); used.add(p.great!); }
    for (const x of s.sides) Object.assign(x, fresh());
    for (const x of s.sides) if (Array.isArray(x.fleets)) this.man(x, x.fleets.length); else this.man(x, Number(x.fleets) || 0);
    if (economy) { this.dealLeaders(); s.sides.forEach((_, i) => this.deal(i)); }
  }
  /** Three for everybody. The cards you got stay yours, so nothing changes under your finger. The first of the three was given to nobody else, as long as there are enough. */
  private dealLeaders(): void {
    const all = Object.keys(LEADERS) as Leader[], firsts = this.draw(all, all.length), left: Leader[] = [];
    this.state.sides.forEach((x, i) => {
      const mine = [firsts[i % firsts.length]];
      while (mine.length < 3) { if (!left.length) left.push(...this.draw(all, all.length)); const at = left.findIndex((l) => !mine.includes(l)); if (at < 0) { left.length = 0; continue; } mine.push(left.splice(at, 1)[0]); }
      x.leaders = this.draw(mine, 3);
    });
  }
  private draw<T>(from: readonly T[], n: number): T[] { const left = [...from], out: T[] = []; while (out.length < n && left.length) out.push(left.splice(Math.floor(this.rng() * left.length), 1)[0]); return out; }
  private man(x: Side, n: number): void { x.crew = []; for (let i = 0; i < n; i++) x.crew.push(this.recruit()); }
  private recruit(xp = 0): Crew { const used = new Set(this.state.sides.flatMap((x) => (x.crew ?? []).map((c) => c.name))), free = FLEET_NAMES.map((_, i) => i).filter((i) => !used.has(i)); return { name: free.length ? free[Math.floor(this.rng() * free.length)] : Math.floor(this.rng() * 1e3), xp }; }

  static start(rng: () => number, sides: string[][], rules: Partial<WarRules> = {}, games: string[] = [""], works: Record<string, Law[]> = {}, bots: string[] = [], bigs: string[] = []): Campaign {
    const n = sides.length, planets = buildMap(n, rng);
    const seats = sides.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }
    const c = new Campaign(rng, {
      rules: { ...defaultRules(), ...rules }, phase: "choose", chapter: 1, turn: 1, planets,
      sides: sides.map((people, i) => ({ home: homeAt(seats[i], n).next, seat: seats[i], people: [...people], stars: 0, goods: { energy: 3, minerals: 3, science: rules.economy === false ? 0 : 3 }, fleets: rules.economy === false ? [] : [-1, -1], orders: rules.economy === false ? [] : [-1, -1], goal: "", ideas: [], away: false, safe: false, wish: 0, gate: -1, there: 0, gifted: false, began: 0, lost: 0, hunted: false, brave: false, ...fresh() })),
      twists: [], offer: [], chooser: -1, gold: -1, boom: "", pacts: [], choices: {}, host: -1, games, works, bigs, played: {}, bots: [...bots], writer: "", writes: -1, cards: [], emperor: -1, standing: -1, small: false,
      routes: [], titles: noTitles(), motion: "", mood: "", comet: -1, news: [],
    });
    for (const x of c.state.sides) c.man(x, x.fleets.length);
    if (c.state.rules.economy) { c.settleNatives(n); c.dealLeaders(); c.state.sides.forEach((_, i) => c.deal(i)); }
    // A small planet of their own, that nobody can take in the first chapter: something to build on from the first turn.
    if (c.state.rules.economy) c.state.sides.forEach((x, i) => { const p = planets[x.home[0]]; p.owner = i; p.cradle = i; x.began = 1; });
    planets.forEach((_, i) => c.newGame(i));
    return c;
  }
  /** Around the first planets everybody can see who lives there, and everybody has something easy and something hard next door. Further in nobody knows. */
  private settleNatives(n: number): void {
    const { planets } = this.state, bag = <T>(all: readonly T[]) => { const left: T[] = []; return () => { if (!left.length) left.push(...this.draw(all, all.length)); return left.pop()!; }; };
    const hard = bag<Guest>(["monster", "pirates"]), easy = bag<Guest | "">(["natives", ""]), any = bag<Guest | "">(["natives", "monster", "pirates", "natives", "", ""]), odd = Math.floor(this.rng() * 2);
    planets.forEach((p, i) => {
      if (i < n) return;
      p.hidden = i >= n * 2;
      p.guest = p.hidden ? any() : (i + odd) % 2 && !(n % 2 && i === n * 2 - 1) ? hard() : easy();
    });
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
  /** Stars are always whole. */
  private prize(stars: number): number { return Math.round(stars * this.worth()); }
  worth(chapter = this.state.chapter): number { return 1 + (chapter - 1) * this.state.rules.growth; }

  /** Stars that a side would get if the chapter ended now. */
  income(side: number): number { return this.sources(side).reduce((a, [, n]) => a + n, 0); }
  /** Where those stars come from, so that everybody can see what works. */
  sources(side: number): [Source, number][] {
    const { planets, rules: { star, finds, economy }, gold, sides } = this.state, mine = this.owned(side), n = mine.length, out: [Source, number][] = [], add = (what: Source, x: number) => { if (x) out.push([what, x]); };
    add("planets", n * star.planet);
    add("wonders", mine.reduce((a, i) => a + (this.done(i) ? star.wonder + (planets[i].great === "statue" ? 2 : 0) : 0), 0));
    add("palace", (sides[side].palace ?? 0) * star.palace);
    add("titles", this.titlesOf(side).length * (star.title + Number(this.knows(side, "fame"))));
    add("monuments", mine.reduce((a, i) => a + (planets[i].building === "monument" ? planets[i].level * star.monument : 0) + (planets[i].find === "relic" ? finds.relic : 0), 0));
    add("masterpieces", sides[side].ideas.filter((i) => TECHS[i]?.tier === 3).length * star.masterpiece);
    add("friends", this.partners(side).length * star.route + mine.filter((i) => planets[i].friend).length * star.friend);
    add("kept", mine.filter((i) => planets[i].since === side).length * star.kept);
    // Being nice for a short chapter is easier.
    add("peace", economy && n && !sides[side].raids ? Math.floor((star.peace + (sides[side].quiet ?? 0) * star.peaceMore) * Math.min(1, this.state.rules.turns / 6)) : 0);
    add("sectors", (this.has("regions") ? this.sectors(side).length * star.region : 0) + (this.knows(side, "postcards") ? this.sectors(side).length : 0));
    add("rule", (this.has("gold") && mine.includes(gold) ? star.gold : 0) + (this.has("goals") && this.reached(side) ? star.goal : 0));
    add("rebels", this.knows(side, "rebels") && n < 3 ? (star.rebels - n) * star.planet : 0);
    return out;
  }
  /** A whole wonder stands here. Before that it does nothing. */
  done(planet: number): boolean { const p = this.state.planets[planet]; return !!p.great && p.wonder >= this.state.rules.maxWonder; }
  /** If a side has a whole wonder. */
  owns(side: number, w: Wonder): boolean { return this.state.planets.some((p, i) => p.owner === side && p.great === w && this.done(i)); }
  /** Where a wonder is finished, or -1. */
  standsAt(w: Wonder): number { return this.state.planets.findIndex((p, i) => p.great === w && this.done(i)); }
  led(side: number, by: Leader): boolean { return this.state.sides[side]?.leader === by; }
  /** The sectors that are all theirs. */
  sectors(side: number): number[] { const { planets } = this.state; return [...new Set(planets.map((p) => p.region))].filter((r) => planets.every((p) => p.region !== r || p.owner === side)); }
  titlesOf(side: number): Title[] { return TITLE_IDS.filter((t) => this.state.titles[t] === side); }
  rank(crew: Crew): number { return this.state.rules.escort.learn.filter((n) => crew.xp >= n).length; }
  /** How a side does for a title. */
  score(side: number, t: Title): number {
    const x = this.state.sides[side];
    if (t === "champion") return Math.round(x.points * 10) / 10;
    if (t === "brain") return x.ideas.length;
    if (t === "admiral") return x.crew.reduce((a, c) => a + 1 + this.rank(c), 0);
    if (t === "explorer") return x.found;
    if (t === "diplomat") return this.partners(side).length + this.state.pacts.filter((p) => p.split("-").includes(String(side))).length + this.owned(side).filter((i) => this.state.planets[i].friend).length;
    return this.owned(side).reduce((a, i) => a + this.state.planets[i].level + this.state.planets[i].wonder, 0);
  }
  /** Whoever does better than the owner of a title takes it. When two are equally good, nothing changes. */
  private countTitles(): void {
    const s = this.state;
    for (const t of TITLE_IDS) {
      const v = s.sides.map((_, i) => this.score(i, t)), best = Math.max(...v), had = s.titles[t], from = had >= 0 && v[had] > 0 ? had : -1;
      const to = best <= 0 ? -1 : from >= 0 && v[from] === best ? from : v.filter((x) => x === best).length === 1 && best >= (t === "champion" ? 0 : t === "admiral" ? 3 : t === "diplomat" ? 1 : 2) ? v.indexOf(best) : from;
      if (to !== had) { s.titles[t] = to; if (to >= 0) s.news.push({ k: "title", title: t, from: had, to }); }
    }
  }
  /** If a side holds a planet with this on it. */
  finds(side: number, what: Find): boolean { return this.state.planets.some((p) => p.owner === side && p.find === what); }
  knows(side: number, idea: Idea): boolean { return !!this.state.sides[side]?.ideas.includes(idea); }
  /** A technology is for the rest of the war. Big empires pay more, so small ones keep up. It never costs more than you can save up. */
  ideaCost(side: number): number {
    const { cost, finds, gives } = this.state.rules, x = this.state.sides[side], lead = this.led(side, "thunder") ? 3 : this.led(side, "nap") ? 2 : this.led(side, "oops") ? -2 : 0;
    const n = cost.idea + x.ideas.length * cost.ideaMore + Math.max(0, this.owned(side).length - 3) * cost.ideaPlanet - (this.finds(side, "coral") ? finds.coral : 0) + lead;
    return Math.max(1, Math.min(this.store(side) - 2, gives.store - 2, Math.ceil(n * (this.owns(side, "library") ? 2 / 3 : 1) * (x.sale ? 0.5 : 1))));
  }
  /** How many of a branch a side must know for this step. */
  opened(side: number, idea: Idea): boolean { const t = TECHS[idea]; return this.state.sides[side].ideas.filter((i) => TECHS[i]?.branch === t.branch).length >= t.tier - 1; }
  /** New cards: one of every branch if there is one, and more for whoever may see more. */
  private deal(side: number): void {
    const x = this.state.sides[side], open = IDEA_IDS.filter((i) => !x.ideas.includes(i) && this.opened(side, i)), many = this.led(side, "oops") ? 5 : this.owns(side, "library") ? 4 : 3;
    const cards = (["fight", "make", "folk"] as Branch[]).flatMap((b) => this.draw(open.filter((i) => TECHS[i].branch === b), 1));
    x.cards = [...cards, ...this.draw(open.filter((i) => !cards.includes(i)), many - cards.length)];
  }
  learn(side: number, idea: Idea): boolean {
    const x = this.state.sides[side];
    if (!Object.hasOwn(TECHS, idea) || !x.cards.includes(idea) || x.ideas.includes(idea) || x.ideas.length >= this.state.rules.maxIdeas || !this.pay(side, "science", this.ideaCost(side))) return false;
    x.ideas.push(idea); x.sale = false;
    if (idea === "drill") for (const c of x.crew) c.xp = Math.max(c.xp, 1);
    this.deal(side);
    return true;
  }
  /** Three other cards, for a little science. */
  shuffle(side: number): boolean { if (!this.pay(side, "science", this.state.rules.cost.shuffle)) return false; this.deal(side); return true; }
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
  private get humanCount(): number { return this.state.sides.reduce((a, s) => a + s.people.filter((id) => !this.state.bots.includes(id)).length, 0); }
  /** After a long wait half is enough, but never for two sessions in a row. */
  needed(minutes: number): number { return quorum(this.humanCount, minutes, this.state.small); }
  /** The people who could start this session are enough to keep it going. */
  get minimumActive(): number { return quorum(this.humanCount, this.state.small ? Infinity : 0, false); }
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
    if (away && this.state.phase === "choose") for (const id of this.state.sides[side].people) delete this.state.choices[id];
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
  /** Who leads this side, once per war. Fleets come and go right away. */
  pickLeader(side: number, leader: Leader): boolean {
    const s = this.state, x = s.sides[side];
    if (!x || s.phase !== "choose" || !s.rules.economy || x.leader || !x.leaders.includes(leader)) return false;
    x.leader = leader; x.leaders = [];
    if (leader === "waffle") for (let i = 0; i < 2; i++) this.launch(side);
    if (leader === "oops" && x.fleets.length) { x.fleets.pop(); x.orders.pop(); x.crew.pop(); this.deal(side); }
    return true;
  }
  /** What the game of this turn means for this side. "" takes it back. */
  setPlan(side: number, plan: Plan | "", foe = -1): boolean {
    const s = this.state, x = s.sides[side];
    if (!x || x.away || s.phase !== "choose" || !s.rules.economy || (plan && !Object.hasOwn(PLANS, plan))) return false;
    if (plan === "feud" ? !s.sides[foe] || foe === side || s.sides[foe].away : false) return false;
    if (plan === "dayoff" && !this.owned(side).length) return false;
    if (plan === "allin" && x.goods.energy < s.rules.plans.allin) return false;
    x.plan = plan; x.foe = plan === "feud" ? foe : -1;
    return true;
  }
  vote(side: number, yes: boolean): boolean {
    const s = this.state, x = s.sides[side];
    if (!x || x.away || s.phase !== "choose" || !s.motion) return false;
    x.vote = yes ? 1 : 0;
    return true;
  }
  /** Votes for and against. Whoever is last counts double. */
  votes(): [yes: number, no: number] { const last = this.state.doubleVote ?? this.behind(), n = (v: number) => this.state.sides.reduce((a, x, i) => a + (x.vote === v ? (i === last ? 2 : 1) : 0), 0); return [n(1), n(0)]; }

  // Events

  canPay(side: number, part: Part = {}): boolean { return KINDS.every((k) => this.state.sides[side].goods[k] >= (part[k] ?? 0)); }
  private add(side: number, part: Part = {}, times = 1): void { const g = this.state.sides[side].goods, most = this.store(side); for (const k of KINDS) if (part[k]) g[k] = Math.max(0, Math.min(Math.max(most, g[k]), g[k] + part[k]! * times)); }
  /** Answers the event of a side. What comes of it happens right away. */
  answer(side: number, n: number): boolean {
    const s = this.state, x = s.sides[side], id = x?.event, c: Choice | undefined = id ? (EVENTS[id].choices as readonly Choice[])[n] : undefined;
    // What costs more than you have only takes what is there, but only for the last choice, because that one is always possible.
    if (!id || !c || s.phase !== "choose" || (!this.canPay(side, c.pay) && n < EVENTS[id].choices.length - 1)) return false;
    this.add(side, c.pay, -1);
    const won = c.luck === undefined || this.rng() < c.luck;
    if (won) { this.add(side, c.get); if (c.also) this.also(side, c.also); } else this.add(side, c.oops, -1);
    x.outcome = { event: id, pick: n, won }; x.event = "";
    return true;
  }
  private also(side: number, what: Also): void {
    const s = this.state, x = s.sides[side];
    if (what === "fleet") { if (!this.launch(side)) this.add(side, { energy: 4 }); }
    if (what === "train") for (const c of x.crew) this.train(side, c);
    if (what === "star") x.stars += this.prize(1);
    if (what === "mine") { const own = this.owned(side), i = own.find((j) => !s.planets[j].building) ?? own.find((j) => s.planets[j].building === "mine" && s.planets[j].level < s.rules.maxLevel); if (i === undefined) this.add(side, { minerals: 6 }); else { const p = s.planets[i]; p.level = p.building ? p.level + 1 : 1; p.building = "mine"; } }
    if (what === "gate") x.gate = -2;
    if (what === "sale") x.sale = true;
    if (what === "look") x.look = true;
    if (what === "dare") x.dare = true;
    if (what === "lose" && x.fleets.length) { x.fleets.pop(); x.orders.pop(); x.crew.pop(); }
  }
  private train(side: number, c: Crew, n = 1): void {
    const before = this.rank(c);
    c.xp += n * (this.knows(side, "drill") ? 2 : 1);
    if (this.rank(c) > before && this.state.phase === "play") this.state.news.push({ k: "rank", side, name: c.name, rank: this.rank(c) });
  }
  /** A new fleet at home, if there is room. */
  private launch(side: number): boolean {
    const x = this.state.sides[side];
    if (x.fleets.length >= this.state.rules.maxFleets) return false;
    x.fleets.push(-1); x.orders.push(-1); x.crew.push(this.recruit(this.knows(side, "drill") ? 1 : 0));
    return true;
  }

  // Friends

  partners(side: number): number[] { return this.state.routes.flatMap((r) => { const [a, b] = r.split("-").map(Number); return a === side ? [b] : b === side ? [a] : []; }); }
  private canTrade(side: number): boolean { return this.partners(side).length < (this.led(side, "handshake") ? 2 : 1); }
  /** Call this when both sides agreed. It lasts until one of them attacks the other. */
  makeRoute(a: number, b: number): boolean {
    const s = this.state, n = s.rules.cost.route;
    if (a === b || !s.rules.economy || s.phase !== "choose" || !s.sides[a] || !s.sides[b] || this.partners(a).includes(b) || !this.canTrade(a) || !this.canTrade(b) || s.sides[a].goods.energy < n || s.sides[b].goods.energy < n) return false;
    this.pay(a, "energy", n); this.pay(b, "energy", n);
    s.routes.push(pair(a, b));
    return true;
  }
  nativesCost(side: number): number { return Math.ceil(this.state.rules.cost.natives * (this.knows(side, "charm") ? 0.5 : 1) * (this.led(side, "handshake") ? 0.5 : 1)); }
  /** Pays the natives of a planet to join. They decide at the bell, and ask the smallest side if there are more. */
  befriend(side: number, planet: number): boolean {
    const s = this.state, x = s.sides[side], p = s.planets[planet];
    if (!x || !p || p.guest !== "natives" || p.owner >= 0 || x.charm >= 0 || this.led(side, "fang") || !this.reach(side).includes(planet) || (p.hidden && !this.sees(side)) || !this.pay(side, "energy", this.nativesCost(side))) return false;
    x.charm = planet;
    return true;
  }
  /** Knows what is on planets where nobody has been. */
  sees(side: number): boolean { return !!this.state.sides[side]?.look || this.owns(side, "telescope"); }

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

  /** The most a side can keep of each. */
  store(side: number): number { return this.led(side, "sunny") ? Math.min(20, this.state.rules.gives.store) : this.state.rules.gives.store; }
  /** What a planet gives its owner every turn, of what it is made of. */
  planetYield(i: number): number {
    const { planets, rules: { gives }, boom } = this.state, p = planets[i], o = p.owner;
    return (gives.planet + (p.building === "mine" ? gives.mine * p.level + (o >= 0 && this.knows(o, "drills") ? 2 : 0) : 0) + (o >= 0 && this.owns(o, "kettle") ? 1 : 0)) * (p.kind === boom ? 2 : 1);
  }
  /** What a side gets every turn. A planet with a foreign fleet above it gives nothing. */
  yields(side: number, blocked: Set<number> = new Set()): Goods {
    const s = this.state, { planets, rules: { gives, economy } } = s, own = this.owned(side), all = gives.home + (this.knows(side, "settlers") ? 1 : 0), g: Goods = { energy: all - Number(this.led(side, "crumb")), minerals: all, science: all };
    for (const i of own) if (!blocked.has(i)) g[planets[i].kind] += this.planetYield(i);
    if (!economy) return g;
    let more = own.filter((i) => planets[i].friend && !blocked.has(i)).length * gives.natives + this.partners(side).length * (gives.route + Number(this.knows(side, "charm")));
    if (s.chapter > 1 && this.behind() === side) more += gives.aid;
    for (const k of KINDS) g[k] += more;
    if (this.led(side, "soup")) g.science += 2;
    for (const r of this.sectors(side)) g[KINDS[r % 3]] += gives.sector * planets.filter((p) => p.region === r).length;
    return g;
  }
  upkeep(side: number): number { return Math.max(0, this.state.sides[side].fleets.length - 2 - (this.knows(side, "admirals") ? 2 : 0) - Number(this.finds(side, "steel"))) * this.state.rules.cost.upkeep; }
  gateCost(side: number): number { const { cost, finds } = this.state.rules; return this.owns(side, "elevator") ? 0 : Math.max(1, cost.gate - (this.finds(side, "fuel") ? finds.fuel : 0)); }
  marketCost(side: number): number { const { cost, finds } = this.state.rules; return Math.max(1, cost.market - (this.finds(side, "spice") ? finds.spice : 0)); }
  fleetCost(side: number): number { const n = Math.max(2, this.state.rules.cost.fleet - this.owned(side).filter((i) => this.state.planets[i].building === "yard").length + (this.led(side, "glitter") ? 1 : 0)); return this.owns(side, "elevator") ? Math.ceil(n / 2) : n; }
  /** Everything you pay for happens while people choose. */
  private pay(side: number, kind: Kind, n: number): boolean {
    const g = this.state.sides[side]?.goods;
    if (!g || !this.state.rules.economy || this.state.phase !== "choose" || g[kind] < n) return false;
    g[kind] -= n;
    return true;
  }
  buyFleet(side: number): boolean {
    const x = this.state.sides[side];
    if (!x || x.fleets.length >= this.state.rules.maxFleets || !this.pay(side, "minerals", this.fleetCost(side))) return false;
    this.launch(side);
    if (this.knows(side, "copy")) this.launch(side);
    return true;
  }
  buildCost(planet: number, what: Building): number { const p = this.state.planets[planet], { cost } = this.state.rules, o = p.owner; return Math.ceil(((what === "monument" ? cost.monument : cost.building) * (p.building === what ? p.level + 1 : 1) + (o >= 0 && this.led(o, "waffle") ? 2 : 0)) * (o >= 0 && this.knows(o, "robots") ? 2 / 3 : 1)); }
  /** The market always takes everything, at a bad price. A deal with somebody is nearly always better. */
  trade(side: number, from: Kind, to: Kind, n = 1): boolean {
    const g = this.state.sides[side]?.goods;
    if (from === to || !KINDS.includes(from) || !KINDS.includes(to) || !Number.isInteger(n) || n < 1 || !g || g[to] + n > this.store(side) || !this.pay(side, from, n * this.marketCost(side))) return false;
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
  /** What a part of a wonder costs of everything. */
  wonderCost(side: number): number { return Math.ceil(this.state.rules.cost.wonder * (this.led(side, "glitter") ? 2 / 3 : 1) * (this.knows(side, "robots") ? 2 / 3 : 1)); }
  /** Where a side is building a wonder, or -1. */
  site(side: number): number { return this.owned(side).find((i) => { const p = this.state.planets[i]; return p.wonder > 0 && p.wonder < this.state.rules.maxWonder; }) ?? -1; }
  /** The next part of a wonder. A side builds one at a time, and everybody can see where. The first who finishes one has the only one. */
  /** What the next part of a palace costs, of everything. */
  palaceCost(side: number): number { const { palace, palaceMore } = this.state.rules.cost; return Math.ceil((palace + (this.state.sides[side].palace ?? 0) * palaceMore) * (this.led(side, "glitter") ? 2 / 3 : 1) * (this.knows(side, "robots") ? 2 / 3 : 1)); }
  palace(side: number): boolean {
    const s = this.state, x = s.sides[side], n = this.palaceCost(side);
    if (!x || s.phase !== "choose" || !s.rules.economy || (x.palace ?? 0) >= s.rules.maxPalace || KINDS.some((k) => x.goods[k] < n)) return false;
    for (const k of KINDS) x.goods[k] -= n;
    x.palace = (x.palace ?? 0) + 1;
    return true;
  }
  raise(side: number, planet: number, what: Wonder): boolean {
    const p = this.state.planets[planet], n = this.wonderCost(side), s = this.state, site = this.site(side);
    if (!p || p.owner !== side || !s.rules.economy || !Object.hasOwn(WONDERS, what) || this.done(planet) || (site >= 0 && site !== planet) || this.standsAt(what) >= 0 || !this.canPay(side, { energy: n, minerals: n, science: n })) return false;
    if (!this.pay(side, "energy", n)) return false;
    this.pay(side, "minerals", n); this.pay(side, "science", n);
    p.great = what; p.wonder++;
    if (this.done(planet)) {
      s.news.push({ k: "wonder", side, planet, what });
      if (what === "library") this.deal(side);
      // Whoever was building the same one picks another, and keeps what they built.
      s.planets.forEach((q, i) => { if (i !== planet && q.great === what && !this.done(i)) q.great = ""; });
    }
    return true;
  }
  /** Opens a way to any planet, for this turn. */
  openGate(side: number, planet: number): boolean {
    const p = this.state.planets[planet];
    if (!p || p.owner === side || this.reach(side).includes(planet) || this.closed(planet) || !this.pay(side, "energy", this.gateCost(side))) return false;
    this.state.sides[side].gate = planet;
    return true;
  }
  /** Gives something to another side: for a deal, a bribe or peace. */
  give(side: number, to: number, kind: Kind, n: number): boolean {
    const other = this.state.sides[to];
    if (!other || to === side || !KINDS.includes(kind) || !Number.isInteger(n) || n < 1 || other.goods[kind] + n > this.store(to) || !this.pay(side, kind, n)) return false;
    other.goods[kind] += n;
    return true;
  }
  /** What the ship of a side brings in. Once a chapter, and never much. */
  shipGift(side: number, kind: Kind, n: number): boolean {
    const x = this.state.sides[side];
    if (!x || x.gifted || !this.state.rules.economy || !KINDS.includes(kind)) return false;
    x.gifted = true;
    x.goods[kind] = Math.min(this.store(side), x.goods[kind] + Math.max(0, Math.min(this.state.rules.shipGift, Math.floor(n))));
    return true;
  }
  private harvest(side: number, blocked: Set<number>, more = 0): void {
    const x = this.state.sides[side], g = this.yields(side, blocked), store = this.store(side);
    if (more) for (const i of this.owned(side)) g[this.state.planets[i].kind] += more;
    for (const k of KINDS) x.goods[k] = Math.max(x.goods[k], Math.min(store, x.goods[k] + g[k]));
    this.state.news.push({ k: "gain", side, goods: g });
    x.goods.energy -= this.upkeep(side);
    // A fleet without energy drifts away.
    if (x.goods.energy < 0) { x.goods.energy = 0; x.fleets.pop(); x.crew.pop(); }
  }

  private closed(planet: number): boolean { const p = this.state.planets[planet]; return p.dark || this.cradled(planet) || (p.owner >= 0 && this.state.sides[p.owner].safe); }
  /** The first planet of a side can't be taken in the first chapter, so nobody starts with nothing. */
  cradled(planet: number): boolean { const p = this.state.planets[planet]; return this.state.chapter === 1 && p.cradle !== undefined && p.owner === p.cradle; }
  /** Where the people of a side can go: planets next to their own, and their own to defend. */
  reach(side: number): number[] {
    const { planets, sides } = this.state, near = new Set(sides[side].home), lead = this.has("coalition") ? this.leader() : -1;
    for (const i of this.owned(side)) { near.add(i); for (const j of planets[i].next) near.add(j); }
    if (lead >= 0 && lead !== side) for (const i of this.owned(lead)) near.add(i);
    if (sides[side].gate >= 0) near.add(sides[side].gate);
    if (sides[side].gate === -2 || this.owns(side, "telescope")) planets.forEach((_, i) => near.add(i));
    if (this.state.mood === "far") for (const i of [...near]) for (const j of planets[i].next) near.add(j);
    if (this.knows(side, "scouts")) for (const i of [...near]) for (const j of planets[i].next) near.add(j);
    const open = [...near].filter((i) => !this.closed(i) || (!planets[i].dark && planets[i].owner === side)), free = open.filter((i) => !planets[i].shield || planets[i].owner === side);
    if (free.length) return free;
    // Never without a choice, even when everything around is closed.
    return open.length ? open : planets.map((_, i) => i).filter((i) => !this.closed(i));
  }
  /** Where somebody goes. */
  choose(id: string, planet: number): boolean {
    const side = this.sideOf(id);
    if (this.state.phase !== "choose" || side < 0 || this.state.sides[side].away || !this.reach(side).includes(planet)) return false;
    this.state.choices[id] = planet;
    return true;
  }
  /** Sends a fleet home, or anywhere people can go. It stays there when that works out, and guards the planet. */
  fly(side: number, fleet: number, to: number): boolean {
    const x = this.state.sides[side];
    if (this.state.phase !== "choose" || !x || x.away || !(fleet in x.fleets) || (to !== -1 && to !== x.fleets[fleet] && !this.reach(side).includes(to))) return false;
    x.orders[fleet] = to;
    return true;
  }
  /** Sends one more fleet to a planet: one that is home, or else one that has nothing to do. */
  escort(side: number, planet: number): boolean {
    const x = this.state.sides[side], idle = x?.fleets.map((_, i) => i).filter((i) => x.orders[i] === x.fleets[i] && x.fleets[i] !== planet).sort((a, b) => x.fleets[a] - x.fleets[b]);
    return !!idle?.length && this.fly(side, idle[0], planet);
  }
  /** Every fleet that goes somewhere this turn. */
  flights(): Flight[] { return this.state.sides.flatMap((x, side) => x.fleets.flatMap((from, i) => (x.orders[i] !== from ? [{ side, from, to: x.orders[i] }] : []))); }
  /** How many places better the fleets of a side make its people at a planet, and the claim of whoever tried there before. */
  help(side: number, planet: number): number { return this.escorted(side, planet) + (this.state.sides[side].claim === planet && this.state.planets[planet].owner !== side ? this.state.rules.claim : 0); }
  private escorted(side: number, planet: number): number { const x = this.state.sides[side], all = x.orders.flatMap((to, k) => (to === planet ? [k] : [])), { first, more, rank } = this.state.rules.escort; return all.length ? first + (all.length - 1) * (this.knows(side, "cannons") ? 1 : more) + rank * Math.max(...all.map((k) => (x.crew[k] ? this.rank(x.crew[k]) : 0))) : 0; }
  /** The bell. The planet with the most different sides decides the game, and a tie is for the spinner. */
  bell(): number {
    const s = this.state, at = new Map<number, Set<number>>();
    if (s.phase !== "choose") return -1;
    for (const [id, planet] of Object.entries(s.choices)) (at.get(planet) ?? at.set(planet, new Set()).get(planet)!).add(this.sideOf(id));
    if (!at.size) return -1;
    // Whoever does not write their law in time gets the first card.
    if (s.writer && s.cards.length) this.writeLaw(s.writer, s.cards[0], "");
    const most = Math.max(...[...at.values()].map((v) => v.size)), busy = [...at.keys()].filter((i) => at.get(i)!.size === most).sort((a, b) => a - b);
    // Whoever does not answer in time gets the last choice.
    s.sides.forEach((x, i) => {
      if (x.event) this.answer(i, EVENTS[x.event].choices.length - 1);
      if (s.rules.economy && !x.leader && x.leaders.length) this.pickLeader(i, x.leaders[0]);
      if (x.plan === "allin" && !this.pay(i, "energy", s.rules.plans.allin)) x.plan = "";
    });
    if (s.motion) s.doubleVote = this.behind();
    s.phase = "play";
    return s.host = busy[Math.floor(this.rng() * busy.length)];
  }

  /** What the game decided. `places` has the place of everybody who played, 1 is best, and people may share one. */
  settle(places: Record<string, number>, roundPrize = 0, broken?: (by: number, against: number, cost: number) => void): Fall[] {
    const s = this.state, falls: Fall[] = [], blocked = new Set<number>();
    if (s.phase !== "play") return falls;
    const played = new Set(Object.keys(s.choices).map((id) => this.sideOf(id))), count = Object.keys(places).length, half = Math.ceil(count / 2), third = Math.ceil(count / 3), lead = this.leader(), size = s.sides.map((_, i) => this.owned(i).length);
    // What was built since the last turn is news too.
    s.news = s.news.flatMap((n) => (n.k === "wonder" && !n.told ? [{ ...n, told: true }] : []));
    /** The best place of a side in the game itself, without any help. */
    const raw = s.sides.map((_, i) => Math.min(count + 1, ...Object.keys(places).filter((id) => this.sideOf(id) === i).map((id) => places[id])));
    /** Who won a fight, and not only a planet that was lying around. */
    const fought = new Set<number>(), calm = new Set<number>(), refund = new Set<number>(), { economy, star, loot } = s.rules;
    // Somebody who did not play, for example because their phone died, comes after everybody.
    // What everybody needs is fixed at the bell. What happens on one planet does not change it on the next.
    const rule = new Map(Object.entries(s.choices).map(([id, i]) => { const o = this.sideOf(id); return [id, { bonus: this.bonus(o, i), limit: this.limit(o, i, count, this.walled(i)) }] as const; }));
    const plus = new Map(Object.entries(s.choices).map(([id, i]) => { const o = this.sideOf(id); return [`${o}-${i}`, this.plus(o, i)] as const; }));
    // A win can change the leader. Fix the coalition target and every attack limit first, then pay each winning side once.
    if (roundPrize && count) raw.forEach((place, i) => { if (place === 1) s.sides[i].stars += roundPrize; });
    const placeOf = (id: string) => (places[id] ?? count + 1) - rule.get(id)!.bonus;
    /** Fleets above a planet, and what is left of them. */
    const above = (side: number, planet: number) => s.sides[side].orders.flatMap((to, k) => (to === planet && !lost.has(`${side}-${k}`) ? [`${side}-${k}`] : [])), lost = new Set<string>(), stay = new Set<string>();
    const sink = (all: string[], n = all.length) => { for (const k of all.slice(0, n)) if (!this.owns(Number(k.split("-")[0]), "duck")) lost.add(k); };
    const learned = (all: string[]) => { for (const k of all) { const [o, n] = k.split("-").map(Number), c = s.sides[o].crew[n]; if (c) this.train(o, c); } };

    const aims: Aim[] = [];
    /** What everybody at this planet hears about it. */
    const told = (i: number, from: number, by: number, raid: string[], guards: string[], limit: (o: number) => number) => {
      const why = (o: number, foe: number) => { const a = plus.get(`${o}-${i}`), b = plus.get(`${foe}-${i}`); return { ...(a?.n && { plus: a }), ...(b?.n && { over: b }) }; };
      const best = (ids: string[]) => Math.min(...ids.map((id) => places[id] ?? count + 1)), wall = guards.length ? Math.min(...guards.map(placeOf)) : Infinity;
      for (const o of new Set(raid.map((id) => this.sideOf(id)))) {
        const place = best(raid.filter((id) => this.sideOf(id) === o)), off = place - Math.min(...raid.filter((id) => this.sideOf(id) === o).map(placeOf));
        aims.push({ side: o, planet: i, place, need: Math.max(0, Math.min(count, Math.floor(limit(o) + off + 1e-6), Math.ceil(wall + off - 1e-6) - 1)), how: by === o ? "won" : "lost", by, ...why(o, by === o ? from : by) });
      }
      if (from >= 0) aims.push({ side: from, planet: i, place: guards.length ? best(guards) : 0, need: 0, how: by === from ? "held" : "fell", by: by === from ? this.sideOf(raid[0]) : by, ...why(from, by === from ? this.sideOf(raid[0]) : by) });
    };
    for (const p of s.planets) { p.dark = false; p.shield = false; }
    for (const i of new Set([...Object.values(s.choices), ...s.sides.flatMap((x) => x.orders.filter((to) => to >= 0))])) {
      const p = s.planets[i], here = Object.keys(s.choices).filter((id) => s.choices[id] === i && s.sides[this.sideOf(id)].plan !== "dayoff"), from = p.owner;
      const guards = here.filter((id) => this.sideOf(id) === from), raid = here.filter((id) => this.sideOf(id) !== from), wall = from >= 0 ? above(from, i) : [];
      const foes = s.sides.map((_, o) => o).filter((o) => o !== from && (raid.some((id) => this.sideOf(id) === o) || above(o, i).length));
      for (const k of wall) stay.add(k);
      if (!foes.length) {
        // Nobody came, so whoever is at home gets to work. The better they do in the game, the more they get done.
        if (guards.length) calm.add(from);
        if (guards.length) aims.push({ side: from, planet: i, place: Math.min(...guards.map((id) => places[id] ?? count + 1)), need: 0, how: "calm", by: from });
        const best = Math.min(...guards.map((id) => places[id] ?? count + 1));
        if (economy && best <= count) { const w = s.rules.work, n = Math.min(w.most, w.least + count - best) * (p.kind === s.boom ? 2 : 1); this.add(from, { [p.kind]: n }); s.news.push({ k: "work", side: from, planet: i, n }); }
        continue;
      }
      if (from >= 0) for (const o of foes) { s.sides[o].raids++; s.routes = s.routes.filter((x) => x !== pair(o, from)); }
      if (from >= 0) for (const o of foes) if (this.allied(o, from)) {
        const cost = this.betray(o, from);
        broken?.(o, from, cost);
      }
      if (!raid.length) {
        if (from >= 0) {
          // Fleets alone never take a planet from somebody. They fight what is there, one for one, and then nothing leaves the planet.
          if (p.building === "fort") sink(above(foes[0], i), 1);
          for (const o of foes) { const a = above(o, i), b = above(from, i), n = Math.min(a.length, b.length); sink(a, n); sink(b, n); if (a.length > n) blocked.add(i); }
          continue;
        }
        // Whoever lives there does not let fleets land without a fight.
        if (p.guest) continue;
        // A free planet is for the biggest group of fleets. The others take along as many as they had.
        const [first, second] = foes.map((o) => [o, above(o, i).length]).sort((a, b) => b[1] - a[1] || size[a[0]] - size[b[0]]), rest = second?.[1] ?? 0;
        for (const o of foes) sink(above(o, i), o === first[0] ? rest : undefined);
        if (first[1] <= rest) continue;
        for (const k of above(first[0], i)) stay.add(k);
        p.owner = first[0];
        falls.push({ planet: i, from, to: first[0] });
        continue;
      }
      // Equal places go to the smaller side.
      const best = raid.sort((a, b) => placeOf(a) - placeOf(b) || size[this.sideOf(a)] - size[this.sideOf(b)] || this.sideOf(a) - this.sideOf(b))[0], to = this.sideOf(best);
      const guest = from < 0 ? p.guest : "", place = placeOf(best), held = from >= 0 && (this.guarded(i) || wall.length > 0);
      const limits = new Map(raid.map((id) => [this.sideOf(id), rule.get(id)!.limit]));
      const taken = place <= limits.get(to)! && (from < 0 || !guards.length || place < Math.min(...guards.map(placeOf)));
      const raiders = foes.filter((o) => raid.some((id) => this.sideOf(id) === o));
      told(i, from, taken ? to : from, raid, guards, (o) => limits.get(o)!);
      // Whoever tried and failed learned something, and knows the way next time.
      if (economy) for (const o of raiders) { const x = s.sides[o]; if (taken && o === to) { if (x.claim === i) x.claim = -1; } else { x.claim = i; this.add(o, { science: s.rules.lesson }); s.news.push({ k: "lesson", side: o, planet: i, n: s.rules.lesson }); } }
      if (!taken) {
        p.shield = true; learned(wall);
        if (guards.length) {
          fought.add(from);
          if (s.rules.hold) { const n = this.prize(s.rules.hold); s.sides[from].stars += n; s.news.push({ k: "stood", side: from, planet: i, n }); }
        }
        for (const o of raiders) sink(above(o, i));
        continue;
      }
      sink(wall);
      for (const o of raiders) if (o !== to) sink(above(o, i));
      for (const k of above(to, i)) stay.add(k);
      if (from >= 0 || guest || raiders.length > 1) learned(above(to, i));
      // Walking in through an open door is not a fight.
      if (guards.length || held || guest || raiders.length > 1) fought.add(to); else calm.add(to);
      p.owner = to; p.friend = false;
      if (guest) {
        p.guest = "";
        s.news.push({ k: "beat", side: to, planet: i, guest });
        const twice = guest === "monster" && this.led(to, "fang") ? 2 : 1, n = guest === "natives" ? 0 : loot[guest] * twice;
        this.add(to, { energy: n, minerals: n, science: n }); s.sides[to].found++;
        if (guest === "monster") s.sides[to].stars += this.prize(star.monster * twice);
      }
      if (from >= 0 && this.led(to, "crumb")) this.add(to, { [p.kind]: 4 });
      if (economy && from >= 0 && from === lead && s.chapter > 1) { s.sides[to].stars += this.prize(star.bounty); s.news.push({ k: "bounty", side: to, planet: i }); }
      if (this.knows(to, "domino") && place <= third) {
        const j = p.next.find((k) => s.planets[k].owner < 0 && !s.planets[k].guest && !Object.values(s.choices).includes(k));
        if (j !== undefined) { s.planets[j].owner = to; falls.push({ planet: j, from: -1, to }); s.news.push({ k: "domino", side: to, planet: j }); }
      }
      // The fight damages what stands there, and a fort falls.
      if (p.building && (p.building === "fort" || --p.level < 1)) { p.building = ""; p.level = 0; }
      if (from >= 0) s.sides[from].lost++;
      if (from >= 0 && from === lead) s.sides[to].hunted = true;
      if (guards.length) s.sides[to].brave = true;
      falls.push({ planet: i, from, to });
    }
    for (const f of falls) s.planets[f.planet].since = -1;
    // Natives join whoever paid, the smallest side first. If somebody else was faster, the money comes back.
    for (const o of s.sides.map((_, i) => i).filter((i) => s.sides[i].charm >= 0).sort((a, b) => size[a] - size[b] || a - b)) {
      const i = s.sides[o].charm, p = s.planets[i];
      if (p.owner >= 0 || p.guest !== "natives") { refund.add(o); continue; }
      p.owner = o; p.guest = ""; p.friend = true; s.sides[o].found++;
      falls.push({ planet: i, from: -1, to: o }); s.news.push({ k: "friends", side: o, planet: i });
    }
    for (const o of refund) this.add(o, { energy: this.nativesCost(o) });
    if (economy) this.explore(falls);
    // Whoever has nothing to do at a planet flies back to where they came from, if that is still theirs.
    s.sides.forEach((x, o) => {
      for (const i of new Set(x.orders)) { const names = x.crew.flatMap((c, k) => (x.orders[k] === i && lost.has(`${o}-${k}`) ? [c.name] : [])); if (names.length && i >= 0) s.news.push({ k: "sunk", side: o, planet: i, names }); }
      x.crew = x.crew.filter((_, k) => !lost.has(`${o}-${k}`));
      x.fleets = x.fleets.flatMap((post, k) => { if (lost.has(`${o}-${k}`)) return []; const at = stay.has(`${o}-${k}`) ? x.orders[k] : x.orders[k] < 0 ? -1 : post; return [at >= 0 && s.planets[at].owner !== o ? -1 : at]; });
    });
    s.planets[s.host].dark = true;
    // Also elsewhere, so that everything is played once before something comes back.
    if (!this.big) { const done = s.planets[s.host].game; s.planets.forEach((p, i) => { if (p.game === done) this.newGame(i); }); }
    s.writes = s.host;
    s.writer = Object.keys(s.choices).filter((id) => s.choices[id] === s.host).sort((a, b) => (places[b] ?? count + 1) - (places[a] ?? count + 1))[0] ?? "";
    s.cards = dealLaws(s.works, s.planets[s.host].laws, s.planets[s.host].game, this.rng);
    s.sides.forEach((x, i) => { if (played.has(i)) { x.there++; if (economy) this.harvest(i, blocked, this.knows(i, "night") && raw[i] <= half ? 1 : 0); } x.orders = [...x.fleets]; x.gate = -1; x.safe = x.away; });
    if (economy) {
      s.sides.forEach((x, i) => {
        if (!played.has(i) || raw[i] > count) return;
        if (raw[i] === 1 && this.owns(i, "disco")) this.add(i, { energy: 3, minerals: 3, science: 3 });
        if (x.dare) { const ok = raw[i] <= half; if (ok) x.stars += this.prize(1); s.news.push({ k: "dare", side: i, ok }); }
        this.payPlan(i, raw, count, fought.has(i), calm.has(i), lead);
        if (count > 1) { const at = (raw[i] - 1) / (count - 1); x.points += 1 - at; x.form = [(x.form?.[0] ?? 0) + at, (x.form?.[1] ?? 0) + 1]; }
      });
      if (s.comet >= 0) { const o = s.planets[s.comet].owner; if (o >= 0) { s.sides[o].stars += this.prize(star.comet); s.news.push({ k: "comet", side: o, planet: s.comet }); } }
      // Pirates steal from everybody next door, from what their planet is made of.
      s.planets.forEach((p, i) => { if (p.guest === "pirates" && p.owner < 0) for (const o of new Set(p.next.map((j) => s.planets[j].owner))) if (o >= 0 && s.sides[o].goods[p.kind] > 0) { s.sides[o].goods[p.kind]--; s.news.push({ k: "robbed", side: o, planet: i }); } });
      this.decide(raw, lead);
      this.countTitles();
    }
    s.choices = {}; s.aims = aims;
    if (s.turn < s.rules.turns) { s.turn++; s.phase = "choose"; this.beginTurn(); } else this.endChapter();
    return falls;
  }
  /** Places that a side is better or worse, from what it knows and who leads it. */
  edge(side: number, defends: boolean): number {
    return defends ? Number(this.knows(side, "guards")) - Number(this.led(side, "soup")) : Number(this.knows(side, "ambush")) + Number(this.led(side, "thunder"));
  }
  /** Places that an empire is worse when it wants even more than its share of the map. */
  stretched(side: number): number { const { free, each } = this.state.rules.stretch; return this.state.rules.economy ? Math.max(0, this.owned(side).length - free) * each : 0; }
  /** If the owner of a planet looks after it this turn, with a fleet or in person. Only known after the bell. */
  walled(i: number): boolean { const { planets, sides, choices } = this.state, o = planets[i].owner; return o >= 0 && (sides[o].orders.includes(i) || (sides[o].plan !== "dayoff" && Object.keys(choices).some((id) => choices[id] === i && this.sideOf(id) === o))); }
  /** Everything that makes a side better or worse at a planet: fleets, a claim, technologies, its leader and how big it is. */
  bonus(side: number, planet: number): number { const own = this.state.planets[planet].owner === side; return this.help(side, planet) + this.edge(side, own) - (own ? 0 : this.stretched(side)); }
  /** The same with the reasons, for whoever wants to know why. */
  plus(side: number, planet: number): Plus {
    const own = this.state.planets[planet].owner === side, has = this.escorted(side, planet), led = this.led(side, own ? "soup" : "thunder"), knows = this.knows(side, own ? "guards" : "ambush"), n = this.bonus(side, planet);
    const all: [Boost, number][] = [["fleet", has], ["claim", this.help(side, planet) - has], ["tech", Number(knows)], ["leader", own ? -Number(led) : Number(led)], ["size", own ? 0 : -this.stretched(side)]];
    // Only what pushed it the way it went.
    return { n: Math.round(n * 10) / 10, from: all.filter(([, k]) => k * n > 0).map(([k]) => k) };
  }
  /** The place somebody has to reach in the game itself to win a planet, as long as nobody else there does better. 0 when that is impossible. */
  needs(side: number, planet: number, count: number, wall?: boolean): number { return Math.max(0, Math.min(count, Math.floor(this.limit(side, planet, count, wall) + this.bonus(side, planet) + 1e-6))); }
  /** The worst place that still wins this planet for a side, when `count` people play and nobody else of them wants it. Fleets and technologies count on top of the place. */
  limit(side: number, i: number, count: number, wall = this.state.sides[this.state.planets[i].owner]?.fleets.includes(i) ?? false): number {
    const s = this.state, p = s.planets[i], from = p.owner, half = Math.ceil(count / 2), third = Math.ceil(count / 3), brave = this.knows(side, "raiders") ? 1 : 0;
    if (from === side) return 1e3;
    if (from < 0) return p.guest === "monster" ? (this.led(side, "fang") ? half : third) : p.guest ? half + brave : 1e3;
    if (s.mood === "peace") return -1e3;
    if (s.mood === "wild" || (this.has("coalition") && from === this.leader())) return 1e3;
    return Math.max(third, (this.led(side, "handshake") ? third : this.guarded(i) || wall ? half : s.rules.economy ? Math.ceil(count * 2 / 3) : 1e3) - (this.calm(from) ? s.rules.calm : 0)) + brave;
  }
  /** A good neighbour attacked nobody in this chapter. Everybody likes them, so they are harder to attack. */
  calm(side: number): boolean { const s = this.state; return s.rules.economy && !!s.sides[side] && !s.sides[side].raids && (s.turn > 1 || s.chapter > 1); }
  /** How many people play this turn. */
  crowd(): number { return Object.keys(this.state.choices).length || this.state.sides.reduce((n, x) => n + (x.away ? 0 : x.people.length), 0); }
  /** What a side has at a planet it wants, before the game. With `beaten`, how many people it beat, it is what it has after it. */
  power(side: number, planet: number, beaten?: number): Force { const n = this.state.sides[side].orders.filter((to) => to === planet).length, parts: Force["parts"] = [...(beaten !== undefined ? [{ why: "beaten" as const, n: beaten }] : []), ...(n ? [{ why: "fleets" as const, n }] : [])]; return { n: parts.reduce((k, x) => k + x.n, 0), parts }; }
  /** What stands at a planet. `beaten` only when its owner is there: how many people they beat. */
  defence(planet: number, beaten?: number): Force { const p = this.state.planets[planet], n = p.owner < 0 ? 0 : this.state.sides[p.owner].orders.filter((to) => to === planet).length, base = Math.max(0, Math.floor(this.crowd() / 2) - 1), parts: Force["parts"] = [beaten !== undefined && beaten > base ? { why: "beaten", n: beaten } : { why: "base", n: base }, ...(n ? [{ why: "guards" as const, n }] : [])]; return { n: parts.reduce((k, x) => k + x.n, 0), parts }; }
  /** How many more fleets of a side still count at a planet. */
  room(side: number, planet: number): number { return Math.max(0, 2 - this.state.sides[side].orders.filter((to) => to === planet).length); }
  /** If something defends a planet when its owner is not there, besides fleets. */
  guarded(i: number): boolean { const p = this.state.planets[i]; return p.building === "fort" || this.done(i) || (p.owner >= 0 && (this.led(p.owner, "nap") || this.owns(p.owner, "cheese"))); }
  /** Whoever gets a planet sees what is around it, and takes what lies there. */
  private explore(falls: Fall[]): void {
    const s = this.state;
    for (const f of falls) for (const i of [f.planet, ...s.planets[f.planet].next]) {
      const p = s.planets[i];
      if (!p.hidden) continue;
      p.hidden = false; s.sides[f.to].found++;
      this.add(f.to, { [p.kind]: s.rules.loot.look });
      s.news.push({ k: "found", side: f.to, planet: i });
    }
  }
  /** The place somebody has to reach to do better than they usually do. For whoever always wins, that is first again. */
  usual(side: number, count: number): number { const [sum, games] = this.state.sides[side].form ?? [0, 0]; return Math.max(1, Math.min(count, Math.ceil(1 + (games ? sum / games : 0.5) * (count - 1)) - 1)); }
  /** What the result meant for somebody with a plan. */
  private payPlan(side: number, raw: number[], count: number, fought: boolean, calm: boolean, lead: number): void {
    const s = this.state, x = s.sides[side], { plans, star } = s.rules, all = (n: number): Part => ({ energy: n, minerals: n, science: n });
    if (!x.plan) return;
    let ok = true, n = 0;
    if (x.plan === "boast") { ok = raw[side] <= Math.ceil(count / 3); n = ok ? plans.boast : -plans.shame; this.add(side, all(n)); }
    if (x.plan === "study") { ok = raw[side] <= this.usual(side, count); n = ok ? plans.notes : plans.scribble; this.add(side, { science: n }); }
    if (x.plan === "dayoff") { ok = raw[side] <= Math.ceil(count / 2); n = (ok ? plans.rest + plans.tan : plans.rest) * (this.led(side, "sunny") ? 2 : 1); this.add(side, all(n)); }
    if (x.plan === "allin") { ok = fought || raw[side] === 1 || (calm && raw[side] <= Math.ceil(count / 3)); if (ok) { n = star.allin; x.stars += this.prize(n); } }
    if (x.plan === "feud") {
      if (raw[x.foe] > count) return;
      ok = raw[side] < raw[x.foe]; const win = ok ? side : x.foe, lose = ok ? x.foe : side;
      if (raw[side] !== raw[x.foe]) { const most = ok && x.foe === lead ? plans.feudLeader : plans.feud; for (let k = 0; k < most; k++) { const g = s.sides[lose].goods, rich = [...KINDS].sort((a, b) => g[b] - g[a])[0]; if (g[rich] < 1) break; g[rich]--; this.add(win, { [rich]: 1 }); n++; } }
    }
    s.news.push({ k: "plan", side, plan: x.plan, ok, n, foe: x.foe });
  }
  /** The council. More votes for than against, or it is a no. */
  private decide(raw: number[], lead: number): void {
    const s = this.state, m = s.motion;
    s.mood = "";
    if (!m) return;
    const [yes, no] = this.votes(), ok = yes > no, last = s.doubleVote ?? this.behind(), won = s.sides.map((_, i) => i).filter((i) => raw[i] === 1), all = s.sides.map((_, i) => i).filter((i) => !s.sides[i].away);
    let side = -1;
    if (m === "tax") { if (ok) { side = last; if (lead >= 0) for (const k of KINDS) { const n = Math.min(3, s.sides[lead].goods[k]); s.sides[lead].goods[k] -= n; this.add(last, { [k]: n }); } } else for (const i of all) this.add(i, { energy: 2, minerals: 2, science: 2 }); }
    if (m === "parade") for (const i of all) { if (ok) for (const c of s.sides[i].crew) this.train(i, c, 2); else this.launch(i); }
    if (m === "borders") { if (ok) s.mood = "far"; else for (const i of all) this.add(i, { energy: 5 }); }
    if (m === "fair") { for (const i of ok ? all : won) this.add(i, { science: ok ? 5 : 15 }); if (!ok) side = won[0] ?? -1; }
    if (m === "medal") { for (const i of ok ? [last] : won) s.sides[i].stars += this.prize(1); side = ok ? last : won[0] ?? -1; }
    if (m === "holiday") s.mood = ok ? "peace" : "wild";
    delete s.doubleVote;
    s.news.push({ k: "council", motion: m, yes: ok, side });
  }
  /** What is new this turn: an event for everybody, something to vote about, or a comet. */
  private beginTurn(): void {
    const s = this.state, on = s.rules.turnsOf;
    for (const x of s.sides) Object.assign(x, { plan: "", foe: -1, dare: false, look: false, charm: -1, vote: -1, event: "", outcome: null });
    s.motion = ""; s.comet = -1;
    if (!s.rules.economy) return;
    if (on.event.includes(s.turn)) for (const x of s.sides) { const left = EVENT_IDS.filter((e) => !x.past.includes(e)); if (!left.length) x.past = []; x.event = this.draw(left.length ? left : EVENT_IDS, 1)[0]; x.past.push(x.event); }
    if (on.vote.includes(s.turn) && s.chapter > 1) s.motion = this.draw(Object.keys(MOTIONS) as Motion[], 1)[0];
    // It comes down where whoever is behind can get at it.
    if (on.comet.includes(s.turn)) { const near = this.reach(this.behind()).filter((i) => !s.planets[i].hidden), free = near.filter((i) => s.planets[i].owner !== this.behind()); s.comet = this.draw(free.length ? free : near, 1)[0] ?? -1; }
  }
  /** Last place on the busiest planet writes a law. It stays there for everybody who fights there later. */
  writeLaw(id: string, law: Law, title: string): boolean {
    const s = this.state;
    if (!id || id !== s.writer || !s.cards.includes(law)) return false;
    addLaw(s.planets[s.writes].laws, law, title, id);
    s.writer = ""; s.cards = [];
    return true;
  }
  private betray(a: number, b: number): number {
    const s = this.state, n = Math.min(s.sides[a].stars, this.prize(s.rules.star.traitor));
    s.pacts = s.pacts.filter((p) => p !== pair(a, b));
    s.sides[a].stars -= n; s.sides[b].stars += n;
    return n;
  }
  private endChapter(): void {
    const s = this.state, gain = s.sides.map((x, i) => this.prize(this.income(i) * x.there / s.rules.turns));
    s.tally = { chapter: s.chapter, per: this.worth(), sides: s.sides.map((x, i) => ({ before: x.stars, gain: gain[i], from: this.sources(i) })) };
    s.sides.forEach((x, i) => { x.stars += gain[i]; x.quiet = x.raids ? 0 : (x.quiet ?? 0) + 1; });
    if (s.rules.economy) s.sides.forEach((_, i) => { if (this.knows(i, "culture")) this.charmed(i); });
    if (this.last) { s.phase = "finale";
      const rank = (i: number) => s.sides[i].stars * 1e4 + this.owned(i).length * 100 + s.sides[i].fleets.length;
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
  /** One planet next to a side with good music joins it, if nobody looks after it. */
  private charmed(side: number): void {
    const { planets, sides } = this.state, near = new Set(this.owned(side).flatMap((i) => planets[i].next));
    const open = [...near].filter((i) => { const p = planets[i], o = p.owner; return o !== side && !this.guarded(i) && p.guest !== "monster" && p.guest !== "pirates" && (o < 0 || (!sides[o].fleets.includes(i) && !this.allied(side, o) && !sides[o].safe && this.owned(o).length > 1)); });
    const [i] = this.draw(open, 1);
    if (i === undefined) return;
    const from = planets[i].owner, p = planets[i];
    p.friend = p.guest === "natives" || p.friend; p.guest = ""; p.owner = side; p.hidden = false;
    this.state.news.push({ k: "culture", side, planet: i, from });
  }
  private beginChapter(): void {
    const s = this.state;
    s.phase = "choose"; s.offer = []; s.chooser = -1; s.pacts = [];
    s.sides.forEach((x, i) => { x.goal = ""; x.there = 0; x.gifted = false; x.began = this.owned(i).length; x.lost = 0; x.hunted = x.brave = false; x.points = 0; x.raids = 0; });
    if (s.rules.economy) for (const p of s.planets) p.since = p.owner;
    s.gold = this.has("gold") ? Math.floor(this.rng() * s.planets.length) : -1;
    s.boom = this.has("boom") ? KINDS[Math.floor(this.rng() * 3)] : "";
    this.beginTurn();
  }

  /** What a side brings to the last battle, counted in fleets: its fleets, a third for every rank and technology, and one for every wonder. */
  strength(side: number): number { const x = this.state.sides[side]; return x.fleets.length + Math.floor((x.crew.reduce((a, c) => a + this.rank(c), 0) + x.ideas.length) / 3) + WONDER_IDS.filter((w) => this.owns(side, w)).length; }

  /** The end of the finale. */
  finish(standing: number): boolean {
    if (this.state.phase !== "finale" || !this.state.sides[standing]) return false;
    this.state.standing = standing; this.state.phase = "over";
    return true;
  }
}
