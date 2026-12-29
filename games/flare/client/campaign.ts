import { colorOf } from "../../../core/client/character.ts";
import { $, el } from "../../../core/client/dom.ts";
import { RoundFrame, gameIcon, gameName } from "../../../core/client/long.ts";
import { StoryView, type Tale } from "../../../core/client/story.ts";
import { VisitBar } from "../../../core/client/visit.ts";
import { TILES } from "../../../core/shared/hex.ts";
import { sizeOf } from "../../../core/shared/finale.ts";
import { SHIP } from "../../../core/shared/ship.ts";
import { Campaign, goodsOf } from "../campaign.ts";
import type { CampaignOrder, Front, Mine, Seen, Stage } from "../campaign-sim.ts";
import { prizes } from "../campaign-story.ts";
import { SIZE } from "../map.ts";
import { BUILD, budget, linked, powerCache, powered, type Extra, type World } from "../rules.ts";
import type { FlareState, Fx, Plan } from "../schema.ts";
import type { Content, Kind } from "../spec.ts";
import { CampaignHud, gripOf, stars, type Head, type Now } from "./campaign-hud.ts";
import { CampaignLayer } from "./campaign-view.ts";
import { tone } from "./sounds.ts";
import type { FlareView } from "./view.ts";

export interface Needs { state: FlareState; view: FlareView; me: string; watch: boolean; send(o: CampaignOrder): void; /** Ends the campaign for everybody. Only the host can. */ again(): void; content(): Content; plan(): Plan | null; redraw(): void; clear(): void }

/** Everything on the screen that only a campaign has. It is empty in every other mode. */
export class CampaignScreen {
  seen: Seen | null = null;
  front: Front | null = null;
  mine: Mine = { goal: "", reached: false };
  /** The next tap builds a part of a wonder. */
  raising = false;
  selected = -1;
  /** The empire whose Capital you tapped during a break, or -1. */
  house = -1;
  share = 0.5;
  readonly hud: CampaignHud;
  readonly round: RoundFrame;
  private readonly story: StoryView;
  private readonly visit: VisitBar;
  private rules: Campaign | null = null;
  private layer = new CampaignLayer();
  private texts = { seen: "", front: "" };
  private stage: Stage | "" = "";
  private labels = new Map<string, { box: HTMLElement; key: string }>();
  private near: number[] = [];
  private nearKey = "";
  private lastTick = -1;
  private readonly n: Needs;

  constructor(n: Needs) {
    this.n = n;
    this.round = new RoundFrame(n.redraw);
    this.visit = new VisitBar(this.round, "campaign");
    this.story = new StoryView({ again: "New campaign", back: "Back to the map", stars: "Stars during the campaign", lands: "Systems", map: "Systems of everybody" }, n.again);
    n.view.scene.add(this.layer.obj);
    this.hud = new CampaignHud({ send: n.send, share: (x) => { this.share = x; n.redraw(); }, sector: (k) => n.view.focus(this.seen!.camp.sectors[k].at, 20), board: (at = "") => { this.round.visiting = SHIP; this.round.at = at; this.house = -1; n.redraw(); }, house: (seat) => { this.house = seat; n.redraw(); }, story: () => { this.story.show(); } });
    addEventListener("click", n.redraw);
  }

  get on(): boolean { return !!this.seen; }
  get planning(): boolean { return this.seen?.stage === "plan"; }
  /** There is time to walk around in the ship. */
  get breather(): boolean { return this.stage === "chapter" || this.stage === "wait"; }
  get finale(): boolean { return !!this.front && ["finale", "bell", "play", "over"].includes(this.seen?.stage ?? ""); }
  get seat(): number { return this.n.watch ? -1 : this.n.state.seats.indexOf(this.n.me); }
  /** What the rules of the board have to know, see campaign.ts. */
  extra(): Extra | undefined { return this.rules?.extra(() => this.n.plan()?.minerals ?? this.seen!.camp.empires[this.seat]?.minerals ?? 0); }
  /** Empires with a pact are friends. */
  team(owner: number): number { return this.seen!.camp.pacts.findIndex((p) => p.split("-").some((x) => +x === owner - 1)) + 1; }
  get canWonder(): boolean { return !!this.rules?.open("wonders"); }
  purse(): Record<Kind, number> { const e = this.seen!.camp.empires[this.seat], p = this.n.plan(); return { energy: p?.energy ?? this.n.state.players.get(this.n.me)?.energy ?? 0, minerals: p?.minerals ?? e?.minerals ?? 0, science: e?.science ?? 0 }; }
  wonder(w: World): { cost: Record<Kind, number>; can: boolean; sites: number[] } { const cost = this.rules!.wonderCost(w.board, this.seat), have = this.purse(); return { cost, can: (["energy", "minerals", "science"] as const).every((k) => have[k] >= cost[k]), sites: this.rules!.wonderSites(w.board, this.seat) }; }

  /** Reads what the server says. Call it every frame. */
  read(): void {
    const { state } = this.n, text = state.campaign ?? "", front = state.front ?? "";
    if (text !== this.texts.seen) {
      this.texts.seen = text;
      this.seen = text ? JSON.parse(text) as Seen : null;
      this.rules = this.seen ? new Campaign(() => 0, () => this.n.content().campaign.main, this.seen.camp) : null;
      if (!this.seen) { this.now = null; this.stage = ""; this.raising = false; this.hud.hide(); this.drawLabels(); this.layer.setWonders({}, true); this.layer.setFront(null, [], -1, new Set()); }
      document.body.classList.toggle("campaign", !!this.seen);
      this.n.redraw();
    }
    if (front !== this.texts.front) { this.texts.front = front; const held = gripOf(this.front); this.front = front ? JSON.parse(front) as Front : null; if (this.stage === "finale" && !!held !== !!gripOf(this.front)) tone(held ? "bell" : "flare", 0.6); if (this.front?.nodes[this.selected]?.gone) this.selected = -1; this.n.redraw(); }
    const stage = this.seen?.stage ?? "";
    if (stage !== this.stage) { const before = this.stage; this.stage = stage; this.changed(before); }
    const s = this.seen;
    // The map takes over again when the campaign goes on.
    if (!this.breather || this.seat < 0) this.round.visiting = "";
    this.visit.update(state.clock, s?.go.filter((i) => s.here.includes(i)).length ?? 0, s?.are ?? 0, stage === "wait" ? s?.need : 0);
    if (stage === "over" || this.story.open) this.story.update(this.tale(), !!state.players.get(this.n.me)?.host);
    this.round.show(s && stage === "play" && (this.n.watch || s.here.includes(this.seat)) ? s.trip : null);
    if (state.clock !== this.lastTick) { this.lastTick = state.clock; if (stage === "finale") { this.n.redraw(); if (state.clock === 20 && this.front?.nodes.some((v) => v.doomed && !v.gone)) tone("flare", 0.6); } }
  }
  private changed(before: Stage | ""): void {
    const s = this.seen, { view } = this.n;
    this.raising = false; this.selected = this.house = -1;
    document.body.dataset.stage = this.stage;
    // On a phone held sideways the title would lie over the top of the galaxy.
    view.lift = s && innerHeight < 520 && !this.n.watch ? 0.04 : 0.16;
    this.n.clear();
    if (!s) return;
    if (this.stage === "bell") { tone("bell", 0.6); this.hud.panel = ""; const at = s.camp.sectors[s.camp.host]?.at; if (!this.front && at !== undefined) view.focus(at, 24); else view.overview(); }
    if (this.stage === "result" || this.stage === "chapter" || (this.stage === "finale" && before !== "bell")) view.overview();
    // First you see what happened everywhere, and then your own empire again.
    if (this.stage === "plan" && before && before !== "wait") setTimeout(() => { if (this.planning) this.home(); }, before === "result" ? 2200 : 0);
    if (this.stage === "chapter") tone("turn", 0.7);
    // First everybody sees who won, and then how it went.
    if (this.stage === "over") { tone("bell", 0.6); view.overview(); setTimeout(() => { if (this.stage === "over") this.story.show(); }, before ? 7000 : 1500); }
  }
  /** Everything for the prizes and graphs, once it is over. */
  private tale(): Tale | null {
    const s = this.seen, t = s?.story;
    if (!s || !t) return null;
    const { empires, emperor, standing } = s.camp, of = (id: string) => t.counts[t.ids.indexOf(id)], games = new Map(t.games.filter((g) => g.turn).map((g) => [`${g.chapter}.${g.turn}`, gameName(g.game)]));
    return {
      story: t, people: Object.fromEntries(s.people.map((p) => [p.id, p])), sides: s.people.map((p, i) => ({ people: [p.id], stars: empires[i].stars, color: colorOf({ color: p.color, team: 0 }) })), lands: t.systems, winners: [emperor, standing],
      turns: t.rounds.map(([chapter, turn]) => ({ chapter, turn, text: games.get(`${chapter}.${turn}`) ?? "" })), prizes: (who) => prizes(t, who, gameName), me: this.n.me, side: s.people.findIndex((p) => p.id === this.n.me), watch: this.n.watch,
      counted: [["Systems taken", (id) => of(id)?.taken ?? 0], ["Systems lost", (id) => of(id)?.lost ?? 0], ["Wonder parts", (id) => of(id)?.wonders ?? 0], ["Ideas", (id) => of(id)?.ideas ?? 0], ["Laws", (id) => of(id)?.laws ?? 0], ["Falls", (id) => of(id)?.falls ?? 0]],
    };
  }
  private home(): void {
    const { state, view } = this.n, o = this.seat + 1;
    if (o) for (let i = 0; i < SIZE; i++) if (state.owners[i] === o && state.builds[i] & BUILD.CORE) return view.focus(i, 17);
  }
  /** During a break a tap near a Capital shows whose it is, and the way to their planet in the ship. True when that is what happened. */
  tapHouse(x: number, y: number): boolean {
    if (!this.breather || !this.seen?.homes || this.seat < 0) return false;
    const { state, view } = this.n;
    let best = -1, close = 40;
    for (let i = 0; i < SIZE; i++) if (state.builds[i] & BUILD.CORE && state.owners[i]) { const p = view.project(i), d = Math.hypot(p.x - x, p.y - y); if (d < close) { close = d; best = state.owners[i] - 1; } }
    if (best < 0 && this.house < 0) return false;
    this.house = best === this.house ? -1 : best;
    tone("select"); this.n.redraw();
    return true;
  }
  /** Plays the sound of something that happened, and says what it was. */
  heard(f: Fx): string {
    const s = this.seen, name = (i: number) => s?.people[i]?.name ?? "Somebody";
    if (!s) return "";
    if (f.k === "law") { tone("law", 0.6); return `A new law for ${s.camp.sectors[f.sector]?.name}`; }
    if (f.k === "deal") { tone("deal", 0.5); return `${name(f.from)} and ${name(f.to)} have a ${f.pact ? "pact" : "deal"}`; }
    if (f.k === "betray") { tone("no", 0.7); return `${name(f.from)} broke the pact with ${name(f.to)}`; }
    if (f.k === "wonder") { tone("build", 0.6); const all = this.n.content().campaign.main.wonderParts; return f.n < 2 ? `${name(f.by - 1)} started a wonder` : f.n < all ? `The wonder of ${name(f.by - 1)} now has ${f.n} of ${all} parts` : `${name(f.by - 1)} finished a wonder`; }
    if (f.k === "length") return `The campaign now has ${f.chapters} chapters`;
    return "";
  }

  // ---------------------------------------------------------------- the finale

  /** Where the ships of the selected place can go. */
  /** What you can take back from whoever holds everything, next to wherever you have ships. */
  private waysBack(): Set<number> { const f = this.front, grip = gripOf(f); return new Set(grip && grip.side !== this.seat ? f!.nodes.flatMap((v) => (!v.gone && v.armies[this.seat] ? v.next.filter((i) => !f!.nodes[i].gone && !f!.nodes[i].home && f!.nodes[i].owner === grip.side) : [])) : []); }
  targets(): Set<number> { const f = this.front, v = f?.nodes[this.selected]; return new Set(v?.armies[this.seat] ? v.next.filter((i) => !f!.nodes[i].gone && (!f!.nodes[i].home || f!.nodes[i].owner === this.seat)) : []); }
  /** The place under a finger. */
  pick(x: number, y: number): number {
    if (!this.front) return -1;
    let best = -1, close = 1e9;
    this.front.nodes.forEach((v, i) => { if (v.gone) return; const p = this.n.view.project(this.front!.tiles[i]), d = Math.hypot(p.x - x, p.y - y); if (d < close) { close = d; best = i; } });
    return close < 46 ? best : -1;
  }
  tap(i: number): void {
    if (this.stage !== "finale") return;
    this.hud.panel = "";
    if (i >= 0 && this.targets().has(i)) { this.n.send({ k: "send", from: this.selected, to: i, share: this.share }); tone("move", 0.4); }
    else { this.selected = i === this.selected ? -1 : i; tone("select"); }
    this.n.redraw();
  }
  /** Ships of yours that a drag can start from. */
  holds(i: number): boolean { return this.stage === "finale" && !!this.front?.nodes[i]?.armies[this.seat]; }
  drag(from: number, to: number): void { this.selected = from; if (this.targets().has(to)) { this.n.send({ k: "send", from, to, share: this.share }); tone("move", 0.4); } this.n.redraw(); }
  /** In the finale everything belongs to whoever has the closest place. */
  owners(): number[] {
    const f = this.front!, s = this.n.state;
    if (this.nearKey !== f.tiles.join()) { this.nearKey = f.tiles.join(); this.near = Array.from({ length: SIZE }, (_, i) => { let best = 0, d = 1e9; f.tiles.forEach((t, k) => { const x = Math.hypot(TILES[i].x - TILES[t].x, TILES[i].y - TILES[t].y) - (f.nodes[k].home ? 0.6 : 0); if (x < d) { d = x; best = k; } }); return best; }); }
    return this.near.map((k, i) => (s.land[i] && !f.nodes[k].gone ? f.nodes[k].owner + 1 : 0));
  }
  /** Which systems the black hole will eat, and which are gone. */
  lost(): Set<number> { return new Set(this.near.flatMap((k, i) => (this.front!.nodes[k].gone ? [i] : []))); }

  // ---------------------------------------------------------------- what you see

  head(): Head | null { return this.now ? this.hud.head(this.now) : null; }
  private now: Now | null = null;
  update(w: World, colors: string[], planning: boolean): void {
    if (!this.seen || !this.rules) return;
    const { seat } = this, mine = seat >= 0 ? powered(w, seat + 1) : new Set<number>(), y = seat >= 0 ? this.rules.yields(w, seat, mine) : { minerals: 0, science: 0 };
    this.now = { seen: this.seen, front: this.front, mine: this.mine, rules: this.rules, set: this.n.content().campaign.main, world: w, seat, clock: this.n.state.clock, colors, watch: this.n.watch, purse: this.purse(), yields: { energy: seat >= 0 ? budget(w, seat + 1, mine).net : 0, ...y }, planning, selected: this.selected, house: this.house, share: this.share };
    this.hud.update(this.now);
    this.layer.setWonders(this.seen.camp.wonders, this.finale);
    this.layer.setFront(this.finale ? this.front : null, colors, this.selected, this.stage === "finale" ? (this.selected < 0 && !this.n.watch ? this.waysBack() : this.targets()) : new Set());
  }
  /** What comes in every round. Empty for somebody who only looks. */
  get goods(): { purse: Record<Kind, number>; yields: Record<Kind, number>; science: boolean } | null { return this.now ? { purse: this.now.purse, yields: this.now.yields, science: this.rules!.open("science") } : null; }
  /** By seat: what the list of empires shows. */
  score(seat: number): string { return this.front ? `${Math.floor(this.front.crowns[seat] ?? 0)}👑` : `${stars(this.seen!.camp.empires[seat]?.stars ?? 0)}★`; }
  note(seat: number): string { const s = this.seen!; return s.camp.pacts.some((p) => p.split("-").includes(String(seat)) && p.split("-").includes(String(this.seat)) && seat !== this.seat) ? "🤝" : s.camp.strong.includes(seat) ? "▲" : ""; }
  /** More about a system, below what Flare says about it. */
  tip(w: World, i: number): string[] {
    const s = this.seen!, k = s.camp.sector[i], x = s.camp.sectors[k], c = this.rules!, g = goodsOf(w, i), own = w.board.owner[i] > 0 && powerCache(w)(w.board.owner[i]).has(i), out: string[] = [];
    if (own && (g.minerals || g.science)) out.push([g.minerals ? `${g.minerals} minerals` : "", g.science ? `${g.science} science` : ""].filter(Boolean).join(" and ") + " per round");
    if (w.extra?.homes && own && isHome(w, i)) out.push("Nobody can take this");
    if (s.camp.wonders[i]) out.push(`Wonder with ${s.camp.wonders[i]} of ${this.n.content().campaign.main.wonderParts} parts: ${stars(s.camp.wonders[i] * this.n.content().campaign.main.starWonder * c.worth())}★ after this chapter`);
    if (x) { const { by, all } = c.shares({ owner: w.start as number[] }, k); out.push(`${x.name}${this.seat >= 0 ? `: you have ${by[this.seat]} of ${all}` : ""}`); }
    return out;
  }
  sectors(): number[] { return this.seen!.camp.sector; }
  get host(): number { return this.stage === "bell" || this.stage === "play" || this.stage === "result" ? this.seen!.camp.host : -1; }

  /** Names of the sectors, or the armies of the finale. */
  drawLabels(): void {
    const used = new Set<string>(), root = $("labels"), { view } = this.n, s = this.seen;
    const put = (id: string, tile: number, key: string, cls: string, build: () => (Node | string)[], up = 0) => {
      used.add(id);
      let l = this.labels.get(id);
      if (!l) { l = { box: el("div"), key: "" }; root.append(l.box); this.labels.set(id, l); }
      if (l.key !== key + cls) { l.key = key + cls; l.box.className = `mark ${cls}`; l.box.replaceChildren(...build()); }
      const p = view.project(tile), out = p.x < -40 || p.x > innerWidth + 40 || p.y < -20 || p.y > innerHeight + 20;
      l.box.hidden = out; if (!out) l.box.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y + up)}px) translate(-50%, -50%)`;
    };
    if (s && this.finale && this.stage !== "over") this.front!.nodes.forEach((v, i) => {
      if (v.gone) return;
      const armies = Object.entries(v.armies).map(([k, a]) => [+k, Math.round(sizeOf(a))] as const).filter(([, n]) => n > 0);
      put(`n${i}`, this.front!.tiles[i], JSON.stringify([armies, v.home && v.owner]), v.doomed ? "doomed" : "", () => [...armies.map(([k, n]) => { const b = el("b", { className: "army" }, String(n)); b.style.background = this.now?.colors[k] ?? "#fff"; return b; }), ...(v.home ? [el("small", {}, v.owner === this.seat ? "You" : s.people[v.owner]?.name ?? "")] : [])], -26);
    });
    else if (s && this.stage !== "over") s.camp.sectors.forEach((x, k) => {
      const r = this.rules!.ruler({ owner: this.n.state.owners as unknown as number[] }, k), host = this.host === k, color = r >= 0 ? this.now?.colors[r] ?? "" : "";
      put(`s${k}`, x.at, JSON.stringify([x.name, x.game, x.laws.length, color, s.camp.gold === k]), `sector-name${host ? " busy" : ""}`, () => { const b = el("b", {}, x.name); if (color) b.style.color = color; return [gameIcon(x.game), b, ...(x.laws.length ? [el("em", {}, `§${x.laws.length}`)] : []), ...(s.camp.gold === k ? ["✨"] : [])]; });
    });
    for (const [id, l] of this.labels) if (!used.has(id)) { l.box.remove(); this.labels.delete(id); }
  }
  render(dt: number): void { this.layer.render(dt); this.drawLabels(); }
}
/** A Capital and the systems next to it can't be taken. */
const isHome = (w: World, i: number) => !!(w.board.build[i] & BUILD.CORE) || linked(w.board, i).some((j) => w.board.owner[j] === w.board.owner[i] && w.board.build[j] & BUILD.CORE);
