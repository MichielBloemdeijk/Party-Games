import { NUM_COLORS, TEAM_NAMES } from "../../core/shared/config.ts";
import type { Call, TVCue } from "../../core/shared/game.ts";
import { LAWS, TITLES, type Law } from "../../core/shared/laws.ts";
import { Match, type MatchMeta, type Profile } from "../../core/shared/match.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { payOf, type Goal, type RoundModes, type RoundOrder, type RoundReport, type Stake } from "../../core/shared/round.ts";
import { Slot } from "../../core/shared/schema.ts";
import { RoundTrip } from "../../core/shared/trip.ts";
import { defaultContent } from "./library.ts";
import { entry, gameOf, modeOf, settingsOf, standard, type Settings } from "./playlist.ts";
import { PartyState, Player, type Fx, type Guest, type Order, type Seen, type Stage } from "./schema.ts";
import { worth, type Content } from "./spec.ts";
import { kickoff, playable, problem, scoreTeams, seatTeams, standings, Tournaments, type Tournament } from "./tournament.ts";

/** Seconds after the vote in which somebody can still come in or leave before the invitations go out. */
const SETTLE = 0.5;

/** Round after round out of all games. The other games run by themselves, this only knows who came where. */
export class PartySim extends Match<Player, Content, MatchMeta> {
  readonly state = new PartyState();
  content: Content;
  readonly rng: () => number;
  /** Everybody who took part, also while they are away. Empty in the lobby. */
  guests: Record<string, Guest> = {};
  stage: Stage | "" = "";
  round = 0;
  options: string[] = [];
  votes: Record<string, number> = {};
  writer = ""; cards: Law[] = [];
  /** Who is last, and how many times this round counts for them on top. */
  behind = ""; boost = 1;
  private written: Law | "" = "";
  private title = "";
  private chosen = -1;
  private readonly editor: Tournaments;
  private tournament?: Tournament;
  private seats: string[] = [];
  private readonly trip: RoundTrip<Law>;
  private left = 0;
  private times = new Map<string, number>();
  private last = "";
  private invited: string[] = [];
  /** A bot keeps playing in the round room until it reports back. Its seat may already belong to a guest. */
  private replacements = new Map<string, string>();
  private dice = false;
  private go = new Set<string>();
  /** The host who is changing the round that won the vote. */
  private adjusting = "";
  /** Decides between people with as many points. */
  private luck = new Map<string, number>();
  private serial = 0;
  private stale = false;
  private readonly emit: (f: Fx) => void;

  constructor(opts: { content?: Content; emit?: (f: Fx) => void; rng?: () => number; ask?: (o: RoundOrder) => void; rounds?: Record<string, RoundModes> } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.editor = new Tournaments(opts.rounds);
    this.trip = new RoundTrip(() => this.rng(), opts.ask, opts.rounds);
    this.contentChanged();
    this.toLobby();
  }

  tvCue(): TVCue | undefined {
    if (this.stage === "draw" || this.stage === "adjust" || this.stage === "play") return "round";
    if (this.stage === "vote" || this.stage === "points") return "break";
  }

  private get rules() { return this.content.world.main; }
  private get selected() { return this.tournament?.games[this.round - 1]; }
  private get voting(): boolean { return !this.tournament || !!this.tournament.voting; }
  private get excluded(): string[] { return this.rules.skip.split(",").map((g) => g.trim()); }
  /** The host, when they take part. */
  private get host(): string { return this.people.find((id) => this.state.players.get(id)?.host) ?? ""; }
  private get on(): boolean { return this.stage !== ""; }
  /** Announce the tournament to the main menu without replacing the selected Party settings. */
  override get mode() { return this.tournament || this.editor.draft ? { ...super.mode, name: "Tournament" } : super.mode; }
  override get teams(): number { return this.tournament?.teams ?? 0; }
  get rounds(): number { return this.tournament?.voting?.rounds ?? this.tournament?.games.length ?? Math.max(this.round, Math.round(this.mode.rounds)); }
  private get worthTimes(): number { return this.round >= this.rounds && this.rounds > 1 ? this.rules.final : 1; }

  /** What whoever is last gets on top. In a small group everybody comes back by themselves. */
  private get extra(): number { const n = this.teams ? 0 : this.here.length; return n < 6 ? 0 : this.rules.behind / (n < 8 ? 2 : 1); }

  // ---------------------------------------------------------------- tournaments

  /** Save named presets with this server, without keeping an empty party running. */
  unsaved(): object | undefined { return this.editor.unsaved(); }
  restore(saved: unknown): void | false { return this.editor.restore(saved); }
  stays(): boolean { return false; }
  override contentChanged(): void { super.contentChanged(); this.syncSetup(); }
  private syncSetup(): void {
    if (!this.editor.draft) return;
    const ids = [...this.state.players].sort(([, a], [, b]) => Number(a.bot) - Number(b.bot)).map(([id]) => id);
    this.editor.sync(ids, this.rules.skip);
    this.state.setup = JSON.stringify(this.editor.draft);
  }
  private closeSetup(): void { this.editor.close(); if (this.state.setup) this.state.setup = ""; }
  private edit(id: string, o: Order & { k: "tournament" }): boolean {
    const p = this.state.players.get(id), d = this.editor.draft;
    if (!p || p.bot || this.on || this.state.phase !== "lobby") return false;
    if (o.op === "start" || o.op === "close") {
      if (!p.host || !d || (o.op === "start" && problem(d))) return false;
      this.closeSetup();
      if (o.op === "start") {
        const vote = d.voting.pick !== "host";
        this.tournament = { games: vote ? [] : playable(d), teams: d.teams, sides: d.sides, scores: [], ...(vote && { voting: d.voting }) };
        this.startMatch();
      }
    } else {
      if (!this.editor.edit(id, p.host, o)) return false;
      this.syncSetup();
    }
    return true;
  }
  /** Keep tournament seats, including bots. Only fill new seats. */
  override balanceTeams(): void {
    const t = this.tournament;
    if (!t?.teams) return;
    const seats = seatTeams([...this.state.players.keys()], t.teams, t.sides);
    for (const [id, p] of this.state.players) p.team = seats[id];
  }
  private get finish(): string[] {
    const t = this.tournament;
    if (!t?.teams) return this.ranking;
    const order = standings(t).map((s) => s.team);
    return this.ranking.sort((a, b) => order.indexOf(t.sides[a]) - order.indexOf(t.sides[b]));
  }

  // ---------------------------------------------------------------- players

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string): MatchMeta { return { respawnIn: 0, nextClass: cls }; }
  active(p: Player): boolean { return p.alive; }
  spawn(id: string): void { const p = this.state.players.get(id); if (p) p.alive = true; }
  loadLevel(): void {}
  /** Nothing moves by itself here. */
  apply(): void {}

  private isHere(id: string): boolean { return !!this.guests[id]?.bot || !!this.state.players.get(id)?.inGame; }
  private get here(): string[] { return Object.keys(this.guests).filter((id) => this.isHere(id)); }
  private get people(): string[] { return this.here.filter((id) => !this.guests[id].bot); }
  /** Only people decide when to move on. Once most are ready, give the others a few seconds. */
  private hurry(ready: (id: string) => boolean, whenAll: number): void {
    const people = this.people, count = people.filter(ready).length;
    if (count > people.length / 2) this.left = Math.min(this.left, this.rules.hurry);
    if (count > 0 && count === people.length) this.left = Math.min(this.left, whenAll);
  }
  /** The best first. */
  get ranking(): string[] {
    const g = this.guests;
    return Object.keys(g).sort((a, b) => g[b].points - g[a].points || g[b].won - g[a].won || (g[a].place || 99) - (g[b].place || 99) || (this.luck.get(a) ?? 0) - (this.luck.get(b) ?? 0));
  }

  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot), known = this.guests[id];
    this.syncSetup();
    if (!known) return p;
    // Back at the party, with the points from before.
    this.dress(p, known);
    p.inGame = p.alive = true;
    this.stale = true;
    return p;
  }
  private dress(p: Player, as: Guest): void {
    const other = [...this.state.players].find(([, q]) => q !== p && q.color === as.color);
    if (other) {
      const [id, player] = other;
      player.color = p.color;
      if (this.guests[id]) this.guests[id].color = p.color;
    }
    Object.assign(p, { name: as.name, color: as.color, skin: as.skin });
  }
  override setProfile(id: string, c: Profile): void {
    const mine = this.guests[id], taken = this.on && Object.entries(this.guests).some(([k, g]) => k !== id && g.color === c?.color);
    super.setProfile(id, taken ? { ...c, color: undefined } : c);
    const p = this.state.players.get(id);
    if (mine && p) { Object.assign(mine, { name: p.name, color: p.color, skin: p.skin }); this.stale = true; }
  }
  private departed(id: string): void {
    // Once the wheel starts, its tickets and result stay together.
    if (this.stage === "vote") delete this.votes[id];
    this.stale = true;
  }
  override leaveMatch(id: string): void { super.leaveMatch(id); this.departed(id); }
  override removePlayer(id: string): void {
    super.removePlayer(id); this.departed(id);
    if (this.editor.draft && ![...this.state.players.values()].some((p) => !p.bot)) this.closeSetup();
    else this.syncSetup();
  }
  /** Into the party while it goes on. Somebody new takes over from the bot with the fewest points, if there is one. */
  override enter(id: string): void {
    super.enter(id);
    const p = this.state.players.get(id);
    if (!p || !this.on || p.bot) return;
    p.alive = true; this.stale = true;
    if (this.guests[id] || this.stage === "over") return;
    const all = this.ranking, bot = all.findLast((b) => this.guests[b].bot), least = this.guests[all.at(-1) ?? ""]?.points ?? 0;
    const free = p.color < NUM_COLORS && !Object.entries(this.guests).some(([k, g]) => k !== bot && g.color === p.color);
    this.guests[id] = { name: p.name, color: p.color, skin: p.skin, bot: false, points: least, won: 0, place: 0, gain: 0 };
    this.luck.set(id, this.rng());
    if (this.tournament?.teams) {
      const sides = this.tournament.sides;
      sides[id] = p.team = bot ? sides[bot] : p.team;
      if (bot) delete sides[bot];
    }
    if (!bot) return;
    const { points, won, place, gain, color } = this.guests[bot];
    Object.assign(this.guests[id], { points, won, place, gain, color: free ? p.color : color });
    if (this.trip.now && this.trip.asked) this.replacements.set(bot, id);
    if (this.writer === bot) this.writer = id;
    if (this.behind === bot) this.behind = id;
    delete this.guests[bot];
    super.removePlayer(bot);
    this.dress(p, this.guests[id]);
  }
  /** Nothing to keep, because the party knows everybody. This only tells the room not to wait for somebody who left. */
  seatOf(): undefined { return undefined; }
  keepSeat(): void {}

  // Another length or collection from the menu counts from the next round on, and does not end the party.
  override setBots(count: number): void { if (this.on) this.state.botCount = count; else super.setBots(count); }
  override setMode(mode: string): void { if (this.editor.draft || this.tournament) return; if (!this.on) super.setMode(mode); else if (Object.hasOwn(this.content.modes, mode)) { this.state.mode = mode; this.stale = true; } }
  override setLevel(level: string): void { if (this.editor.draft || this.tournament) return; if (!this.on) super.setLevel(level); else if (Object.hasOwn(this.content.levels, level)) this.state.level = level; }

  // ---------------------------------------------------------------- the beginning and the end

  override toLobby(): void {
    this.closeSetup();
    if (this.tournament) for (const p of this.state.players.values()) p.team = 0;
    this.tournament = undefined;
    this.stage = ""; this.guests = {}; this.trip.clear();
    this.state.party = ""; this.state.clock = -1;
    const bots = this.state.botCount;
    super.toLobby();
    super.setBots(bots);
  }
  override startMatch(): void {
    if (this.editor.draft) return;
    this.stage = ""; this.guests = {}; this.dice = false;
    super.setBots(this.state.botCount);
    if (this.tournament) {
      const { voting } = this.tournament, excluded = this.excluded;
      const games = voting ? [] : this.tournament.games.filter((item) => this.editor.allowed(item, excluded));
      if (!games.length && !voting) return this.toLobby();
      const ids = [...this.state.players].filter(([, p]) => this.state.phase === "lobby" || p.inGame).map(([id]) => id);
      const n = Math.min(this.teams, Math.max(2, ids.length));
      const keep = seatTeams(ids, n, this.tournament.sides);
      const sides = new Set(Object.values(keep)).size === n ? keep : seatTeams(ids, n);
      this.tournament = kickoff({ games, teams: n, sides, voting }, this.rng);
    }
    super.startMatch();
    const s = this.state, ids = [...s.players].filter(([, p]) => p.inGame).map(([id]) => id);
    // A party of one is no party.
    for (let n = 1; ids.length < 2; n++) { const id = `bot-extra${n}`; this.addPlayer(id, ["Kiki", "Bram"][n % 2], true); ids.push(id); }
    if (this.tournament?.teams) {
      this.tournament.sides = seatTeams(ids, this.teams, this.tournament.sides);
      this.balanceTeams();
    }
    this.guests = Object.fromEntries(ids.map((id) => { const p = s.players.get(id)!; return [id, { name: p.name, color: p.color, skin: p.skin, bot: p.bot, points: 0, won: 0, place: 0, gain: 0 }]; }));
    this.luck = new Map(ids.map((id) => [id, this.rng()]));
    this.times.clear(); this.trip.clear();
    this.round = 0; this.last = "";
    this.nextRound();
  }
  /** Over once the last points are given: the best who is here gets the trophy, and result() has the real order. */
  protected override forced(): string | undefined { return this.stage === "over" ? this.finish.find((id) => this.state.players.get(id)?.inGame) : ""; }
  protected override result(): MatchResult {
    const r = super.result(), order = this.finish, sides = this.teams ? standings(this.tournament!).map((s) => s.team) : [];
    // Keep the arrival time and the separate list of leavers from the match.
    const finishers = r.players.filter((p) => this.guests[p.id]).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return { ...r, ...(this.tournament && { mode: "tournament" }), players: finishers.map((p, i) => ({ ...p, place: this.teams ? sides.indexOf(p.team) + 1 : i + 1, score: this.guests[p.id].points, wins: this.guests[p.id].won })) };
  }

  // ---------------------------------------------------------------- one round

  private begin(stage: Stage, seconds: number): void {
    this.stage = stage; this.left = seconds;
    this.go.clear(); this.adjusting = "";
    this.emit({ k: "stage", stage });
    this.stale = true;
  }
  private nextRound(): void {
    this.round++; this.replacements.clear(); this.seats = [];
    this.votes = {}; this.chosen = -1; this.written = ""; this.title = ""; this.trip.clear();
    this.options = this.selected ? [gameOf(this.selected)] : this.deal();
    const last = this.finish.findLast((id) => this.isHere(id)) ?? "";
    const noLaw = this.selected && settingsOf(this.selected)?.noLaw;
    this.cards = this.mode.laws && this.round > 1 && !noLaw ? this.dealLaws() : [];
    this.writer = this.cards.length ? last : "";
    this.behind = this.extra > 0 && last && this.guests[last].points < this.guests[this.ranking[0]].points ? last : "";
    this.boost = this.behind ? 1 + this.extra : 1;
    if (!this.voting) {
      if (!this.writer || this.guests[this.writer].bot) this.spin();
      else this.begin("vote", this.rules.vote);
      return;
    }
    this.begin("vote", this.tournament?.voting?.pick === "all" ? this.rules.browse : this.rules.vote);
  }
  /** What to vote for: what was played least. Now and then one of them is a long game. */
  private deal(): string[] {
    const voting = this.tournament?.voting, kind = voting?.long ?? this.content.levels[this.state.level]?.long ?? "some", out = new Set(this.excluded), fair = (g: string) => !out.has(g), short = this.trip.games.filter(fair), long = this.trip.bigs.filter(fair), n = Math.round(this.rules.choices);
    const draw = (from: string[], count: number) => from.filter((g) => g !== this.last || from.length === 1).map((g) => ({ g, k: (this.times.get(g) ?? 0) + this.rng() })).sort((a, b) => a.k - b.k).slice(0, count).map(({ g }) => g);
    if (voting?.pick === "all") {
      // Nothing comes back before every game had its turn.
      const all = [...(kind === "only" && long.length ? [] : short), ...(kind === "none" && short.length ? [] : long)], least = Math.min(...all.map((g) => this.times.get(g) ?? 0));
      return all.length ? all.filter((g) => (this.times.get(g) ?? 0) === least) : ["luck/luck"];
    }
    if (kind === "only" && long.length) return draw(long, n);
    const big = kind === "some" && this.round % Math.round(this.rules.every) === 0 ? draw(long, 1) : [];
    const all = [...draw(short, n - big.length), ...big];
    // When no other game is running, luck decides. See RoundTrip.
    return all.length ? all : ["luck/luck"];
  }
  private dealLaws(): Law[] {
    const works = this.options.map((g) => this.trip.modeOf(g)?.laws ?? []).filter((l) => l.length), deck = (Object.keys(LAWS) as Law[]).filter((l) => works.length && works.filter((w) => w.includes(l)).length >= works.length * (this.tournament?.voting?.pick === "all" ? 0.8 : 1)), cards: Law[] = [];
    while (cards.length < 3 && deck.length) cards.push(deck.splice(Math.floor(this.rng() * deck.length), 1)[0]);
    return cards;
  }

  private get seconds(): number { return (this.selected ? settingsOf(this.selected)?.seconds : undefined) ?? this.trip.modeOf(this.options[this.chosen])?.big ?? this.rules.round; }

  /** Every vote is a ticket, so the most wanted game has the best chance and nothing is certain. */
  private spin(): void {
    const tickets = Object.values(this.votes);
    this.chosen = tickets.length ? tickets[Math.floor(this.rng() * tickets.length)] : Math.floor(this.rng() * this.options.length);
    const game = this.options[this.chosen], by = this.guests[this.writer], mode = this.trip.modeOf(game);
    if (by) {
      if (!this.written) this.write(this.cards[Math.floor(this.rng() * this.cards.length)]);
      if (!mode?.laws.includes(this.written)) this.written = "";
    }
    this.last = game;
    this.times.set(game, (this.times.get(game) ?? 0) + 1);
    if (this.tournament?.voting) this.tournament.games[this.round - 1] = standard(game, mode, this.teams, this.excluded);
    this.trip.plan(`p${this.matchId}-${++this.serial}-${Math.floor(this.rng() * 1e6)}`, game, this.written ? [this.written] : [], this.seconds, this.written ? [{ law: this.written, title: this.title, by: this.writer, name: by.name }] : [], this.stake());
    this.begin("draw", this.rules.draw);
  }
  /** What this round is about: the points, who can take the lead with them, and for everybody whom they can pass. */
  private stake(): Stake {
    const g = this.guests, all = this.ranking, [first, ...rest] = all, pays = this.pays(all.length), win = pays[0], last = this.round >= this.rounds, lead = g[first]?.points ?? 0;
    const multipliers = this.multipliers(), maximum = (id: string) => Math.round(win * (multipliers?.[id] ?? 1));
    const near = rest.filter((id) => g[id].points + maximum(id) > lead).length;
    const points = (n: number) => `${n} ${n === 1 ? "point" : "points"}`, goals: Record<string, Goal> = {};
    if (this.tournament?.teams) {
      // A minigame sees individual places. Only Party can settle the team averages.
      const t = this.tournament, own: Record<string, string> = {};
      for (const id of this.here) {
        const team = t.sides[id], score = t.scores.find((s) => s.team === team)!;
        own[id] = `${TEAM_NAMES[team]} · ${points(score.points)} so far. Your team's average counts.`;
      }
      return { title: `Round ${this.round} of ${this.rounds}`, prize: "", spoils: `+${points(win)}`, pays, own };
    }
    if (lead) for (const [i, id] of all.entries()) {
      // The lead when one win is enough for it, and otherwise the next one above.
      const top = i > 0 && lead - g[id].points < maximum(id) - (pays[1] ?? 0) + 1, foe = i === 0 ? all[1] : top ? first : all[i - 1], gap = g[foe].points - g[id].points, them = g[foe].name;
      // For the lead everybody counts who can still end above you.
      const foes = i === 0 || top ? [foe, ...all.filter((o) => o !== foe && o !== id && g[o].points + maximum(o) > g[id].points)] : [foe], behind = Object.fromEntries(foes.map((o) => [o, g[o].points - g[id].points]));
      const tied = last ? "Level with {foe}: most games won decides" : gap ? "Now you are level with {foe}" : "Still level with {foe}";
      goals[id] = i === 0
        ? { title: last ? "Win the party!" : gap ? "Keep the lead!" : "Take the lead!", about: gap ? `${them} is ${points(-gap)} behind you` : `${them} has just as many points`, foes, behind, pays, multipliers, won: last ? "You win the party!" : gap ? "You still lead!" : "The lead is yours!", lost: "{foe} passes you", tied }
        : { title: top ? (last ? "Win the party!" : "Take the lead!") : `Pass ${them}!`, about: gap ? `You are ${points(gap)} behind ${top ? them : ""}`.trim() : `You have as many points as ${them}`, foes, behind, pays, multipliers, won: top ? (last ? "You win the party!" : "You take the lead!") : `You pass ${them}!`, lost: gap ? "{foe} stays in front of you" : "{foe} passes you", tied };
    }
    return {
      title: last && this.rounds > 1 ? "The last round!" : `Round ${this.round} of ${this.rounds}`, prize: "", spoils: `+${points(win)}`, pays, multipliers, color: last ? "#ff8a5c" : "#ffc94d", ...(lead ? { goals } : {}),
      about: !lead ? `The winner gets ${win} points` : !near ? `${g[first].name} leads by a lot. Stop them!` : last ? `${near + 1} people can still win the party` : `${g[first].name} leads. ${near === 1 ? "1 person" : `${near} people`} can pass them now`,
    };
  }
  private multipliers(): Record<string, number> | undefined { return this.behind ? { [this.behind]: this.boost } : undefined; }
  /** What every place of this round is worth. */
  private pays(n: number): number[] { return Array.from({ length: n }, (_, i) => Math.round(worth(this.rules.prizes, i + 1) * this.worthTimes)); }
  private write(law: Law): void {
    this.written = law; this.title = TITLES[Math.floor(this.rng() * TITLES.length)];
    this.emit({ k: "law", id: this.writer, law });
    this.stale = true;
  }
  private ask(): void {
    this.invited = this.people; this.seats = this.here;
    // A seat can change hands while the wheel turns.
    this.trip.now!.stake = this.stake();
    const model = this.written === "bob" ? this.guests[this.writer]?.skin : undefined;
    const sides = this.tournament?.teams ? this.tournament.sides : null;
    const item = this.selected;
    const teams = item && this.trip.modeOf(gameOf(item))?.tournament?.modes?.[modeOf(item)]?.teams;
    const together = sides && teams === this.teams && new Set(this.seats.map((id) => sides[id])).size === teams;
    const look = (id: string) => ({
      id, name: this.guests[id].name, color: this.guests[id].color, skin: model ?? this.guests[id].skin,
      ...(together && { team: sides[id] }),
      ...(sides && { mates: this.seats.filter((other) => other !== id && sides[other] === sides[id]) }),
    });
    this.trip.ask(this.invited.map(look), this.seats.filter((id) => this.guests[id].bot).map(look), item ? settingsOf(item) : undefined);
    this.stale = true;
  }
  onRound(r: RoundReport): void { if (this.on && this.trip.hear(r, (id) => this.seats.includes(id), () => this.seats, !!this.tournament)) this.stale = true; }

  private score(): void {
    this.dice = this.trip.dice;
    for (const g of Object.values(this.guests)) { g.gain = 0; g.place = 0; }
    const order = this.trip.places!.map((p) => ({ ...p, id: this.replacements.get(p.id) ?? p.id }));
    const pays = this.pays(order.length), multipliers = this.multipliers();
    for (const came of order) {
      const { id, place } = came, g = this.guests[id];
      if (!g) continue;
      g.place = came.none ? 0 : place; g.gain = payOf(pays, came, order, multipliers); g.points += g.gain;
      if (g.place === 1) g.won++;
      const p = this.state.players.get(id);
      if (p) { p.kos = g.points; p.wins = g.won; }
    }
    if (this.tournament?.teams) scoreTeams(this.tournament, this.guests, this.seats.map((id) => this.replacements.get(id) ?? id));
    this.trip.clear();
    this.begin("points", this.rules.points);
  }

  // ---------------------------------------------------------------- time

  tick(dt: number): void {
    // Settle the roster on the same tick as the official result. A guest can
    // still leave or come back between the countdown and this tick.
    if (this.stage === "over" && this.state.phase === "playing") {
      const here = this.here;
      if (!here.length) return this.toLobby();
      for (const id of Object.keys(this.guests)) if (!here.includes(id)) delete this.guests[id];
      const t = this.tournament;
      if (t?.teams) t.scores = t.scores.filter((s) => here.some((id) => t.sides[id] === s.team));
    }
    this.stepPhase(dt);
    if (this.stage === "over" && this.state.phase === "results") {
      const best = this.guests[this.finish[0]];
      if (this.tournament?.teams) this.state.winner = `${TEAM_NAMES[standings(this.tournament)[0].team]} wins!`;
      else if (best) this.state.winner = `${best.name} wins${this.tournament ? "" : " the party"}!`;
    }
    if (!this.on) return;
    if (this.stage !== "over") { this.left -= dt; this.step(dt); }
    // The ceremony schedules its reveals once, using the final number of teams.
    if (this.stage === "over" && this.state.phase !== "results") return;
    const clock = this.stage === "vote" || this.stage === "points" || (this.stage === "adjust" && !this.trip.asked) ? Math.max(0, Math.ceil(this.left)) : -1;
    if (this.state.clock !== clock) this.state.clock = clock;
    if (this.stale && this.on) { this.stale = false; this.publish(); }
  }
  /** Whether the host can still change the game that won: only after a vote in a tournament, and only a game with something to choose. */
  private get adjustable(): boolean { return !!this.tournament?.voting && !this.trip.asked && this.rules.adjust > 0 && !!this.host && !!this.trip.modeOf(this.options[this.chosen])?.tournament; }
  private launch(): void {
    if (!this.trip.asked) {
      // A round with no players cannot finish or invite anybody who comes back.
      if (!this.here.length) { this.left = Math.max(this.left, 2.5); return; }
      this.adjusting = "";
      this.ask();
    }
    if (this.left <= 0 && this.trip.ready) this.begin("play", 0);
    else if (this.left < -15) this.trip.roll(this.seats);
  }
  private adjust(id: string, o: Order & { k: "adjust" }): boolean {
    if (this.stage !== "adjust" || this.trip.asked || id !== this.host) return false;
    if (o.op === "open") { this.adjusting = id; this.left = this.rules.adjusting; }
    else if (o.op === "back" && this.adjusting) { this.adjusting = ""; this.left = this.rules.adjust; }
    else if (o.op === "play") this.left = 0;
    else if (o.op === "set") {
      // The laws were already chosen, before the vote was over.
      const { noLaw: _, ...s } = (o.settings ?? {}) as Settings, item = entry(gameOf(this.selected!), s);
      if (!item || !this.editor.allowed(item, this.excluded)) return false;
      this.tournament!.games[this.round - 1] = item;
      this.trip.now!.seconds = this.seconds;
      this.left = 0;
    } else return false;
    return (this.stale = true);
  }
  private step(dt: number): void {
    switch (this.stage) {
      case "vote":
        if (!this.voting) {
          if (this.written || !this.isHere(this.writer) || this.left <= 0) this.spin();
          break;
        }
        // A moment to see the last ticket land. A bot's law is drawn at the spin.
        this.hurry((id) => id in this.votes && (id !== this.writer || !!this.written), 1.2);
        if (this.left <= 0) this.spin();
        break;
      case "draw":
        // Once a game is loading its settings are fixed, so the host gets a moment first.
        if (this.adjustable) { if (this.left <= 0) this.begin("adjust", this.rules.adjust); break; }
        // The game loads while the wheel turns. Not at once, because a seat can still change hands when the vote ends.
        if (this.left <= this.rules.draw - SETTLE) this.launch();
        break;
      case "adjust":
        if (this.adjusting && this.adjusting !== this.host) { this.adjusting = ""; this.left = Math.min(this.left, this.rules.hurry); this.stale = true; }
        if (!this.host) this.left = Math.min(this.left, 0);
        if (this.left <= 0) this.launch();
        break;
      case "play":
        if (this.trip.late(dt)) this.trip.roll(this.seats);
        if (this.trip.places) this.score();
        break;
      case "points":
        this.hurry((id) => this.go.has(id), 0);
        if (this.left <= 0) { if (this.round >= this.rounds) this.begin("over", 0); else this.nextRound(); }
        break;
    }
  }

  // ---------------------------------------------------------------- what players do

  order(id: string, o: Order): boolean {
    if (!o || typeof o !== "object") return false;
    if (o.k === "tournament") return this.edit(id, o);
    if (!this.on || !this.guests[id] || !this.isHere(id)) return false;
    if (o.k === "vote" && !this.guests[id].bot && this.voting && this.stage === "vote" && Number.isInteger(o.n) && this.options[o.n]) {
      if (this.votes[id] === o.n) return false;
      this.votes[id] = o.n; this.emit({ k: "vote", id, n: o.n });
    } else if (o.k === "law" && this.stage === "vote" && id === this.writer && this.cards.includes(o.law)) this.write(o.law);
    else if (o.k === "adjust") return this.adjust(id, o);
    else if (o.k === "go" && this.stage === "points") this.go.add(id);
    else return false;
    return (this.stale = true);
  }

  call(): Call | undefined {
    if (!this.on || this.stage === "over" || this.stage === "play") return undefined;
    const missing = Object.keys(this.guests).filter((id) => !this.isHere(id));
    return missing.length ? { text: this.stage === "vote" && this.voting ? "Vote for the next game" : "The party goes on without you", who: missing } : undefined;
  }

  private publish(): void {
    this.state.party = JSON.stringify({
      ...(this.tournament && { tournament: { ...this.tournament, scores: standings(this.tournament) } }),
      stage: this.stage as Stage, round: this.round, rounds: this.rounds, times: this.worthTimes, boost: this.behind ? { id: this.behind, times: this.boost } : null, guests: this.guests, here: this.here, order: this.stage === "over" ? this.finish : this.ranking,
      options: this.options, votes: this.votes, won: this.chosen, writer: this.writer, cards: this.cards, law: this.written, title: this.title,
      trip: this.trip.now && { ...this.trip.now }, invited: this.trip.now?.room ? this.invited.filter((id) => this.isHere(id)) : [], dice: this.dice, go: [...this.go],
      ...(this.stage === "adjust" && !this.trip.asked && { adjusting: this.adjusting }),
    } satisfies Seen);
  }
}
