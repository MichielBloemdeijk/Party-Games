import { addLaw, dealLaws, nextGame, type Law, type Works, type WrittenLaw } from "../../core/shared/laws.ts";
import { agreedLength, earliestEnd, quorum } from "../../core/shared/long.ts";
import { LAND, SIZE, distance, isOpen } from "./map.ts";
import { BUILD, linked, type Board, type Extra, type Perks, type World } from "./rules.ts";
import { GOALS, IDEAS, SECTOR_NAMES, TWISTS, type CampaignSettings, type Goal, type Idea, type Kind, type Twist } from "./spec.ts";

/** One empire of the campaign, by seat. The systems and fleets are on the board, and energy is with the player. */
export interface Empire {
  stars: number; minerals: number; science: number; ideas: Idea[]; goal: Goal | "";
  /** The number of chapters they voted for, or 0. */
  wish: number;
  /** About this chapter: systems at the start, systems lost, taken from the leader, games in which they fought stronger, and if their ship brought something. */
  began: number; lost: number; hunted: number; won: number; gifted: boolean;
}
export interface Sector {
  name: string;
  /** The system in its middle. */
  at: number;
  /** What you play when most empires fight here, and the laws that then count. */
  game: string; laws: WrittenLaw[];
}
export type Phase = "plan" | "twist" | "finale" | "over";
export interface CampaignState {
  phase: Phase; chapter: number; chapters: number; acts: number; turn: number;
  sectors: Sector[];
  /** For every tile the number of its sector, or -1. */
  sector: number[];
  empires: Empire[]; twists: Twist[]; offer: Twist[]; chooser: number;
  /** A sector that is worth more in this chapter, and the resource that comes in double. */
  gold: number; boom: Kind | "";
  /** Pairs of seats that promised not to attack each other, as "1-4". */
  pacts: string[];
  /** Finished parts of a wonder, by system. Whoever takes the system takes the wonder. */
  wonders: Record<number, number>;
  games: string[]; works: Works;
  /** The games that take minutes: one of them at the end of some chapters. And how often each game was played, so that everything gets its turn. */
  bigs?: string[]; played?: Record<string, number>;
  /** The sector whose game is played this round, and what it decided: who fights stronger, and the order of everybody (0 = best). */
  host: number; strong: number[]; rank: number[];
  /** The seat that may write a law, in which sector, and with which cards. */
  writer: number; writes: number; cards: Law[];
  /** The two winners, by seat. They count the same. */
  emperor: number; standing: number; small: boolean;
}
export interface Claimed { by: number; to: number }
/** What every empire gets at the end of a chapter, by what for. */
export interface Stars { land: number; sectors: number; wonders: number; goal: number; total: number }

const pair = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`), r1 = (n: number) => Math.round(n * 10) / 10;
export const kindOf = (land: number): Kind | "" => (land === LAND.SUN || land === LAND.GIANT ? "energy" : land === LAND.DWARF ? "minerals" : land === LAND.NEBULA ? "science" : "");

/** Divides the galaxy into about as many sectors as there are empires: compact, connected, and of a similar size. */
export function makeSectors(board: Pick<Board, "land" | "lanes">, n: number, rng: () => number): { at: number[]; sector: number[] } {
  const open = Array.from({ length: SIZE }, (_, i) => i).filter((i) => isOpen(board.land[i])), at = [open[Math.floor(rng() * open.length)]];
  while (at.length < Math.min(n, open.length)) at.push(open.reduce((a, b) => (Math.min(...at.map((c) => distance(c, b))) > Math.min(...at.map((c) => distance(c, a))) ? b : a)));
  let sector: number[] = [];
  for (let round = 0; ; round++) {
    // Everything grows outwards over the lanes, one lane at a time, and the smallest goes first.
    sector = Array(SIZE).fill(-1);
    const size = at.map(() => 1), edge = at.map((c) => [c]);
    at.forEach((c, k) => { sector[c] = k; });
    for (let left = open.length - at.length; left > 0;) {
      const k = [...at.keys()].filter((x) => edge[x].length).sort((a, b) => size[a] - size[b] || a - b)[0];
      if (k === undefined) break;
      const next = edge[k].flatMap((i) => linked(board as Board, i).filter((j) => sector[j] < 0)).sort((a, b) => distance(a, at[k]) - distance(b, at[k]) || a - b)[0];
      if (next === undefined) { edge[k] = []; continue; }
      sector[next] = k; size[k]++; edge[k].push(next); left--;
    }
    if (round === 5) { even(board as Board, open, sector, size); at.forEach((c, k) => { if (sector[c] !== k) at[k] = middle(open.filter((i) => sector[i] === k)); }); return { at, sector }; }
    at.forEach((_, k) => { at[k] = middle(open.filter((i) => sector[i] === k)); });
  }
}

const middle = (mine: number[]): number => { const d = (x: number) => mine.reduce((t, i) => t + distance(x, i), 0); return mine.reduce((a, b) => (d(b) < d(a) ? b : a)); };
/** Large sectors give systems on their border to smaller neighbours, as long as they stay in one piece. */
function even(b: Board, open: number[], sector: number[], size: number[]): void {
  const whole = (k: number, without: number) => {
    const first = open.find((i) => sector[i] === k && i !== without);
    if (first === undefined) return false;
    const seen = new Set([first]);
    for (const i of seen) for (const j of linked(b, i)) if (sector[j] === k && j !== without) seen.add(j);
    return seen.size === size[k] - 1;
  };
  for (let n = 0; n < SIZE; n++) {
    const give = open.flatMap((i) => linked(b, i).filter((j) => size[sector[i]] - size[sector[j]] > 1).map((j) => ({ i, to: sector[j], gap: size[sector[i]] - size[sector[j]] }))).sort((x, y) => y.gap - x.gap || x.i - y.i || x.to - y.to).find((g) => whole(sector[g.i], g.i));
    if (!give) return;
    size[sector[give.i]]--; size[give.to]++; sector[give.i] = give.to;
  }
}

/** Everything around the battles: sectors with games and laws, stars, chapters, ideas, pacts and votes. The state is plain JSON, so a campaign can wait for days. */
export class Campaign {
  readonly state: CampaignState;
  private readonly rng: () => number;
  private readonly set: () => CampaignSettings;
  constructor(rng: () => number, set: () => CampaignSettings, state: CampaignState) { this.rng = rng; this.set = set; this.state = state; }

  static start(rng: () => number, set: () => CampaignSettings, board: Board, empires: number, length: { chapters: number; acts: number }, games: string[] = [""], works: Works = {}, bigs: string[] = []): Campaign {
    const { at, sector } = makeSectors(board, Math.max(4, empires), rng), names = [...SECTOR_NAMES], R = set();
    const c = new Campaign(rng, set, {
      phase: "plan", chapter: 1, turn: 1, ...length, sector, sectors: at.map((i) => ({ name: names.splice(Math.floor(rng() * names.length), 1)[0], at: i, game: "", laws: [] })),
      empires: Array.from({ length: empires }, () => ({ stars: 0, minerals: R.startMinerals, science: 0, ideas: [], goal: "", wish: 0, began: 0, lost: 0, hunted: 0, won: 0, gifted: false })),
      twists: [], offer: [], chooser: -1, gold: -1, boom: "", pacts: [], wonders: {}, games, works, bigs, played: {}, host: -1, strong: [], rank: [], writer: -1, writes: -1, cards: [], emperor: -1, standing: -1, small: false,
    });
    c.state.sectors.forEach((_, k) => c.newGame(k));
    c.beginChapter(board);
    return c;
  }
  /** Another game for a sector: what was played least, and if possible nowhere else. */
  private newGame(k: number): void {
    const { sectors, games, works } = this.state, x = sectors[k];
    x.game = nextGame(games, works, x.laws, x.game, sectors.map((q) => q.game), this.rng, (g) => this.timesPlayed(g));
  }

  /** The long game of this round, wherever people fight. "" in all other rounds. */
  get big(): string {
    const { bigs = [], chapter, turn, phase } = this.state, R = this.set(), some = Math.round(R.bigEvery), last = Math.floor(R.rounds / Math.max(1, Math.round(R.every))) * Math.max(1, Math.round(R.every));
    return phase === "plan" && bigs.length && some > 0 && chapter % some === 0 && turn === last ? bigs[(chapter / some - 1) % bigs.length] : "";
  }
  timesPlayed(game: string): number { return this.state.played?.[game] ?? 0; }
  countGame(game: string): void { (this.state.played ??= {})[game] = this.timesPlayed(game) + 1; }
  /** Games for the finale: whatever was played least, and never the same twice in a row. */
  rarest(before: string): string[] {
    const { games } = this.state, fresh = games.filter((g) => g !== before), all = fresh.length ? fresh : games, least = Math.min(...all.map((g) => this.timesPlayed(g)));
    return all.filter((g) => this.timesPlayed(g) === least);
  }

  get last(): boolean { return this.state.chapter >= this.state.chapters; }
  has(t: Twist): boolean { return this.state.twists.includes(t); }
  knows(seat: number, idea: Idea): boolean { return !!this.state.empires[seat]?.ideas.includes(idea); }
  /** Parts of the economy appear chapter by chapter, so that nobody has to learn everything at once. */
  open(part: "science" | "deals" | "wonders"): boolean { return this.state.chapter >= this.set()[`${part}From`]; }
  /** What a chapter is worth compared to the first. */
  worth(chapter = this.state.chapter): number { return 1 + (chapter - 1) * this.set().growth; }
  /** Every so many rounds there is a game between planning and fighting. */
  get plays(): boolean { return this.state.turn % Math.max(1, Math.round(this.set().every)) === 0; }

  // ---------------------------------------------------------------- the board

  owned(b: Pick<Board, "owner">, seat: number): number[] { const out: number[] = []; for (let i = 0; i < SIZE; i++) if (b.owner[i] === seat + 1) out.push(i); return out; }
  /** What the ideas of an empire bring, for the rules of the board. */
  perks(seat: number): Perks {
    const has = (i: Idea) => (this.knows(seat, i) ? 1 : 0), R = this.set();
    return { rangeBonus: has("warp"), industryDiscount: has("guild") * R.guild, shieldBonus: has("wardens"), raidEnergy: has("raiders") * R.raid, flareEnergy: 0, upkeepDiscount: has("quarters") * R.quarters, coreBonus: has("settlers") * R.settlers };
  }
  /** What the board rules have to know. `minerals` belongs to whoever is planning. */
  extra(minerals: () => number): Extra {
    const R = this.set(), lead = this.has("coalition") ? this.leader() : -1, perks = this.state.empires.map((_, i) => this.perks(i));
    return { get minerals() { return minerals(); }, perks: (owner) => perks[owner - 1], weak: lead + 1, homes: R.safeHomes, boom: this.state.boom, science: this.open("science"), dwarf: R.dwarfMinerals, nebula: R.nebulaScience, core: R.coreGives, mineMinerals: R.mineMinerals, mineScience: R.mineScience };
  }
  /** The empire with the most stars, or -1 when that is shared. */
  leader(): number {
    const v = this.state.empires.map((e) => e.stars), best = Math.max(...v);
    return v.filter((x) => x === best).length > 1 ? -1 : v.indexOf(best);
  }
  /** The empire that is last. `away` is skipped, because they can't choose anything. */
  behind(away: ReadonlySet<number> = new Set()): number {
    const all = this.state.empires.map((_, i) => i), here = all.filter((i) => !away.has(i));
    return (here.length ? here : all).sort((a, b) => this.state.empires[a].stars - this.state.empires[b].stars || a - b)[0];
  }
  /** How many systems of a sector everybody has, by seat, and how many there are. */
  shares(b: Pick<Board, "owner">, k: number): { by: number[]; all: number } {
    const by = this.state.empires.map(() => 0);
    let all = 0;
    for (let i = 0; i < SIZE; i++) if (this.state.sector[i] === k) { all++; if (b.owner[i]) by[b.owner[i] - 1]++; }
    return { by, all };
  }
  /** Who has more than half of a sector, or -1. */
  ruler(b: Pick<Board, "owner">, k: number): number { const { by, all } = this.shares(b, k); return by.findIndex((n) => n * 2 > all); }
  reached(b: Pick<Board, "owner">, seat: number): boolean {
    const e = this.state.empires[seat], R = this.set();
    return e.goal === "grow" ? this.owned(b, seat).length >= e.began + R.goalGrow : e.goal === "hold" ? e.lost <= R.goalHold : e.goal === "hunter" ? e.hunted >= R.goalHunt : e.goal === "champion" && e.won >= R.goalWin;
  }
  /** What an empire would get if the chapter ended now. */
  income(b: Pick<Board, "owner">, seat: number): Stars {
    const R = this.set(), s = this.state, w = this.worth();
    let sectors = 0, wonders = 0;
    s.sectors.forEach((_, k) => {
      const { by, all } = this.shares(b, k);
      if (by[seat] * 2 > all) sectors += R.starSector + (by[seat] === all ? R.starWhole : 0) + (s.gold === k ? R.starGold : 0);
    });
    for (const [i, n] of Object.entries(s.wonders)) if (b.owner[+i] === seat + 1) wonders += n * R.starWonder;
    const land = this.owned(b, seat).length / Math.max(1, R.starSystems), goal = this.has("goals") && this.reached(b, seat) ? R.starGoal : 0;
    return { land: r1(land * w), sectors: r1(sectors * w), wonders: r1(wonders * w), goal: r1(goal * w), total: r1((land + sectors + wonders + goal) * w) };
  }

  // ---------------------------------------------------------------- one round

  /** The sector where most empires fight, by what everybody planned. A tie is for the one with most attacks, and then for luck. */
  contested(b: Pick<Board, "owner">, claims: readonly Claimed[]): number {
    const s = this.state, who = s.sectors.map(() => new Set<number>()), n = s.sectors.map(() => 0);
    for (const c of claims) { const k = s.sector[c.to]; if (k < 0) continue; who[k].add(c.by); if (b.owner[c.to]) { who[k].add(b.owner[c.to]); n[k] += 100; } n[k]++; }
    const v = s.sectors.map((_, k) => who[k].size * 1e5 + n[k]), top = Math.max(...v), best = [...v.keys()].filter((k) => v[k] === top);
    return best[Math.floor(this.rng() * best.length)];
  }
  /** What the game decided, by seat: 1 is best, and people may share a place. Whoever did not play comes last. */
  played(host: number, places: Record<number, number>): void {
    const s = this.state, n = s.empires.length, place = (i: number) => places[i] ?? n + 1, all = [...s.empires.keys()].sort((a, b) => place(a) - place(b)), third = Math.ceil(n * this.set().best), half = Math.ceil(n / 2);
    s.host = host;
    s.rank = s.empires.map((_, i) => all.filter((j) => place(j) < place(i)).length);
    s.strong = all.filter((i) => i in places && s.rank[i] < (this.knows(i, "champions") ? Math.max(half, third) : third));
    for (const i of s.strong) s.empires[i].won++;
    s.writes = host;
    // The last one who really played, so a law is never written by somebody who isn't there.
    s.writer = all.filter((i) => i in places).at(-1) ?? -1;
    // Also elsewhere, so that everything is played once before something comes back.
    if (!this.big) { const done = s.sectors[host].game; s.sectors.forEach((x, k) => { if (x.game === done) this.newGame(k); }); }
    s.cards = dealLaws(s.works, s.sectors[host].laws, s.sectors[host].game, this.rng);
  }
  /** Last place writes a law. It stays in that sector for everybody who fights there later. */
  writeLaw(seat: number, law: Law, title: string): boolean {
    const s = this.state;
    if (seat < 0 || seat !== s.writer || !s.cards.includes(law)) return false;
    addLaw(s.sectors[s.writes].laws, law, title, String(seat));
    s.writer = -1; s.cards = [];
    return true;
  }
  /** The battles are over. `before` is who owned what. Returns the stars by seat when that was the end of a chapter. */
  settle(w: World, before: ArrayLike<number>, power: (owner: number) => ReadonlySet<number>): Stars[] | null {
    const s = this.state, b = w.board, lead = this.leader(), second = lead < 0 ? -1 : [...s.empires.keys()].filter((i) => i !== lead).sort((x, y) => s.empires[y].stars - s.empires[x].stars)[0];
    for (let i = 0; i < SIZE; i++) {
      const from = before[i], to = b.owner[i];
      if (from === to || !from) continue;
      s.empires[from - 1].lost++;
      if (to && (from - 1 === lead || (to - 1 === lead && from - 1 === second))) s.empires[to - 1].hunted++;
      if (to && s.pacts.includes(pair(from - 1, to - 1))) this.betray(to - 1, from - 1);
    }
    s.empires.forEach((_, i) => this.harvest(w, i, power(i + 1)));
    s.strong = []; s.rank = []; s.host = -1;
    if (s.turn < this.set().rounds) { s.turn++; return null; }
    return this.endChapter(b);
  }
  /** From the second chapter the half with the fewest stars gets help. Whoever shares the first place never does. */
  helped(seat: number): boolean {
    const all = this.state.empires.map((e) => e.stars), mine = all[seat];
    return this.state.chapter > 1 && mine < Math.max(...all) && all.filter((v) => v < mine).length < Math.floor(all.length / 2);
  }
  /** Minerals and science that come in every round. */
  yields(w: World, seat: number, power: ReadonlySet<number>): { minerals: number; science: number } {
    let minerals = 0, science = 0;
    for (const i of power) { const g = goodsOf(w, i); minerals += g.minerals; science += g.science; }
    if (this.helped(seat)) { const { aid } = this.set(); minerals += aid; if (this.open("science")) science += Math.floor(aid / 2); }
    return { minerals, science };
  }
  private harvest(w: World, seat: number, power: ReadonlySet<number>): void {
    const e = this.state.empires[seat], g = this.yields(w, seat, power), store = this.set().store;
    e.minerals = Math.max(e.minerals, Math.min(store, e.minerals + g.minerals)); e.science = Math.max(e.science, Math.min(store, e.science + g.science));
  }
  /** Breaks a pact, for a price. */
  betray(a: number, v: number): void {
    const s = this.state, n = r1(Math.min(s.empires[a].stars, this.set().traitor * this.worth()));
    s.pacts = s.pacts.filter((p) => p !== pair(a, v));
    s.empires[a].stars = r1(s.empires[a].stars - n); s.empires[v].stars = r1(s.empires[v].stars + n);
  }

  // ---------------------------------------------------------------- chapters

  private endChapter(b: Board): Stars[] {
    const s = this.state, got = s.empires.map((_, i) => this.income(b, i));
    s.empires.forEach((e, i) => { e.stars = r1(e.stars + got[i].total); e.gifted = false; });
    if (this.last) {
      s.phase = "finale";
      s.emperor = [...s.empires.keys()].sort((x, y) => s.empires[y].stars - s.empires[x].stars || this.owned(b, y).length - this.owned(b, x).length || x - y)[0];
      return got;
    }
    s.chapter++; s.turn = 1;
    const left = (Object.keys(TWISTS) as Twist[]).filter((t) => !s.twists.includes(t));
    s.offer = [];
    while (s.offer.length < 2 && left.length) s.offer.push(left.splice(Math.floor(this.rng() * left.length), 1)[0]);
    s.phase = "twist"; s.chooser = this.behind();
    return got;
  }
  /** The last empire picks the new rule. With too many, the oldest one makes room. */
  pickTwist(seat: number, twist: Twist, b: Board): boolean {
    const s = this.state;
    if (s.phase !== "twist" || seat !== s.chooser || !s.offer.includes(twist)) return false;
    s.twists.push(twist);
    if (s.twists.length > this.set().maxTwists) s.twists.shift();
    this.beginChapter(b);
    return true;
  }
  private beginChapter(b: Board): void {
    const s = this.state, kinds: Kind[] = this.open("science") ? ["energy", "minerals", "science"] : ["energy", "minerals"];
    s.phase = "plan"; s.offer = []; s.chooser = -1; s.pacts = [];
    s.empires.forEach((e, i) => Object.assign(e, { goal: "", began: this.owned(b, i).length, lost: 0, hunted: 0, won: 0 }));
    s.gold = this.has("gold") ? Math.floor(this.rng() * s.sectors.length) : -1;
    s.boom = this.has("boom") ? kinds[Math.floor(this.rng() * kinds.length)] : "";
  }
  finish(standing: number): boolean {
    const s = this.state;
    if (s.phase !== "finale" || !s.empires[standing]) return false;
    s.standing = standing; s.phase = "over";
    return true;
  }

  // ---------------------------------------------------------------- what an empire can do besides fleets

  setGoal(seat: number, goal: Goal): boolean {
    const s = this.state, e = s.empires[seat];
    if (!e || !this.has("goals") || s.phase !== "plan" || s.turn !== 1 || e.goal || !Object.hasOwn(GOALS, goal)) return false;
    e.goal = goal;
    return true;
  }
  allied(a: number, b: number): boolean { return this.state.pacts.includes(pair(a, b)); }
  /** Call this when both agreed. One promise per empire, so that never everybody is against one. */
  makePact(a: number, b: number): boolean {
    const s = this.state;
    if (!this.has("pacts") || a === b || !s.empires[a] || !s.empires[b] || s.pacts.some((p) => p.split("-").some((x) => +x === a || +x === b))) return false;
    s.pacts.push(pair(a, b));
    return true;
  }
  /** An idea is for the rest of the campaign. Big empires pay more, so small ones keep up. */
  ideaCost(seat: number, systems: number): number { const R = this.set(); return Math.round(R.ideaCost + this.state.empires[seat].ideas.length * R.ideaMore + Math.max(0, systems - R.ideaFree) * R.ideaSystem); }
  learn(seat: number, idea: Idea, systems: number): boolean {
    const e = this.state.empires[seat], cost = e ? this.ideaCost(seat, systems) : 0;
    if (!e || !this.open("science") || !Object.hasOwn(IDEAS, idea) || e.ideas.includes(idea) || e.ideas.length >= this.set().maxIdeas || e.science < cost) return false;
    e.science -= cost; e.ideas.push(idea);
    return true;
  }
  /** Where the next part of a wonder can go: one wonder at a time, and never in the Capital, because that one can't be taken. */
  wonderSites(b: Board, seat: number): number[] {
    const { wonders } = this.state, max = this.set().wonderParts, busy = Object.keys(wonders).map(Number).find((i) => b.owner[i] === seat + 1 && wonders[i] < max);
    return busy !== undefined ? [busy] : this.owned(b, seat).filter((i) => !(b.build[i] & BUILD.CORE) && !b.wreck[i] && !wonders[i]);
  }
  /** What the next part of a wonder costs of every resource. Every part you have makes the next one more expensive. */
  wonderCost(b: Pick<Board, "owner">, seat: number): Record<Kind, number> {
    const R = this.set(), have = Object.entries(this.state.wonders).reduce((t, [i, n]) => t + (b.owner[+i] === seat + 1 ? n : 0), 0), x = 1 + have * R.wonderMore;
    return { energy: Math.round(R.wonderEnergy * x), minerals: Math.round(R.wonderMinerals * x), science: Math.round(R.wonderScience * x) };
  }
  /** Builds a part. Whoever calls this checks and takes the price. */
  raise(b: Board, seat: number, at: number): boolean {
    if (!this.open("wonders") || !this.state.empires[seat] || !this.wonderSites(b, seat).includes(at)) return false;
    this.state.wonders[at] = (this.state.wonders[at] ?? 0) + 1;
    return true;
  }
  /** How much the ship of somebody may bring now. Once a chapter, and never much. In the finale it would be of no use. */
  shipGift(seat: number, n: number): number {
    const e = this.state.empires[seat];
    if (!e || e.gifted || !["plan", "twist"].includes(this.state.phase)) return 0;
    e.gifted = true;
    return Math.max(0, Math.min(this.set().shipGift, Math.floor(n)));
  }

  // ---------------------------------------------------------------- the length, and who is there

  get earliestEnd(): number { return earliestEnd(this.state.chapter, this.state.chapters); }
  /** `voters` are the seats of the people who are here. Bots don't vote. */
  voteLength(seat: number, chapters: number, voters: number[]): boolean {
    const s = this.state, e = s.empires[seat];
    if (!e || !voters.includes(seat) || s.phase === "finale" || s.phase === "over" || !Number.isInteger(chapters) || chapters < s.chapter || chapters > 40) return false;
    e.wish = chapters;
    const n = agreedLength(voters.map((v) => s.empires[v].wish), s.chapter, s.chapters);
    if (n !== undefined) { s.chapters = n; for (const x of s.empires) x.wish = 0; }
    return true;
  }
  needed(people: number, minutes: number): number { return quorum(people, minutes, this.state.small); }
  /** The smaller group may keep playing. The two-thirds rule returns at the next pause. */
  minimumActive(people: number): number { return quorum(people, this.state.small ? Infinity : 0, false); }
}

/** Minerals and science from one system that is connected to its Capital. The energy is in systemYield(). */
export function goodsOf(w: World, i: number): { minerals: number; science: number } {
  const b = w.board, x = w.extra, out = { minerals: 0, science: 0 };
  if (!x || b.wreck[i]) return out;
  const kind = kindOf(b.land[i]), mine = b.build[i] & BUILD.MINE;
  if (kind === "minerals") out.minerals = (x.dwarf + (mine ? x.mineMinerals : 0)) * (x.boom === kind ? 2 : 1);
  if (kind === "science" && x.science) out.science = (x.nebula + (mine ? x.mineScience : 0)) * (x.boom === kind ? 2 : 1);
  if (b.build[i] & BUILD.CORE) { const n = x.core + x.perks(b.owner[i]).coreBonus; out.minerals += n; if (x.science) out.science += n; }
  return out;
}
