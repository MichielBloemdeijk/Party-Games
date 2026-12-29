import "./ending.css";
import { software } from "../../../core/client/device.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { again, head, nth, type Someone } from "../../../core/client/game-bits.ts";
import { Triumph, type Shot } from "../../../core/client/game-hero.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { closeNight, nightButton } from "../../../core/client/night.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { FINALE } from "../finale.ts";
import type { Front, Seen } from "../schema.ts";
import { tagged } from "./commands.ts";
import { behindBy, between, champions, comeback, legsOf, standings, turning, type Leg } from "./recap.ts";

type Page = "stars" | "battle" | "prizes";
/** Seconds: the names before the race starts, one stretch of it, how long its winner shines, the champion alone, and until the prizes open by themselves. */
const WAIT = 0.7, RUN = [3.4, 5.2] as const, SHINE = 0.9, ALONE = 2.6, READ = 14;
const still = matchMedia("(prefers-reduced-motion: reduce)");
/** Everything the ending needs to know. It stays the same once the game is over, apart from who is the host. */
interface Told { seen: Seen; front: Front; battle: boolean; me: string; side: number; watch: boolean; people(side: number): Someone[]; name(side: number): string }

/**
 * The end of a battle or of a war, in three steps: the race once more from start to finish, the winner alone, and then everybody in order with your
 * own place on top. One tap goes on to the next step. The picture of the winner and the clothes are those of the other games.
 */
export class Victory {
  readonly root = el("section", { id: "victory", hidden: true });
  /** The winner is there, so the music may start. */
  won = false;
  private readonly race = el("div", { className: "we-race" });
  private readonly left = el("div", { className: "we-left" });
  private readonly side = el("div", { className: "we-side" });
  private readonly foot = el("footer");
  /** The ways out, in the corner. */
  private readonly ways = el("nav", { className: "we-ways", ariaLabel: "Leave" });
  private readonly end = el("div", { className: "gh-end we-end" });
  private readonly shot: Shot = { left: 0, right: 1, top: 0, feet: 1 };
  private hero?: Triumph;
  private act: "" | "race" | "alone" | "list" = "";
  private t = 0; private leg = 0; private host = false; private told?: Told; private legs: Leg[] = []; private timer = 0;
  private rows: { box: HTMLElement; bar: HTMLElement; score: HTMLElement; rank: HTMLElement; at: number }[] = [];
  private first: Someone[] = []; private others: Someone[] = [];
  private leader = -1; private said = 0;

  /** `lobby` takes everybody back to the lobby, and `leave` only you to the main menu. */
  constructor(private open: (page: Page) => void, private map: () => void, private again: () => void, private lobby: () => void, private leave: () => void) {
    const gh = el("div", { id: "gh" }, this.race, this.end, this.ways, this.foot);
    this.root.append(gh);
    this.root.addEventListener("click", (e) => { if (!(e.target as Element).closest("button")) this.skip(); });
    // Whoever does something reads this page, so it does not turn by itself any more.
    for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { this.timer = -Infinity; }, { passive: true });
    document.getElementById("hud")!.append(this.root);
  }

  /** The winner covers the whole map, so that does not have to be drawn. */
  get covers(): boolean { return this.act === "list" || (this.act === "alone" && this.t > 0.6); }
  show(): void { this.root.hidden = false; this.timer = -Infinity; }
  start(): void { this.root.hidden = false; this.timer = 0; }
  clear(): void {
    closeNight();
    this.root.hidden = true; this.act = ""; this.won = false; this.told = undefined; this.hero?.paper.clear();
    document.body.classList.remove("gh-over");
  }

  /** The next step at once. */
  skip(): void {
    if (this.act === "race") { if (this.leg < this.legs.length - 1) this.stretch(this.leg + 1); else this.crown(); }
    else if (this.act === "alone") this.list();
  }

  update(seen: Seen, front: Front, battle: boolean, me: string, watch: boolean, host: boolean, face: (id: string) => string, skins: Record<string, SkinDef>): void {
    const { war } = seen;
    const people = (side: number): Someone[] => war.sides[side].people.map((id) => ({ id, name: id === me ? "You" : seen.people[id].name, color: face(id), skin: skins[seen.people[id].skin] ?? Object.values(skins)[0] })).sort((a, b) => Number(b.id === me) - Number(a.id === me));
    this.told = { seen, front, battle, me, watch, side: war.sides.findIndex((s) => s.people.includes(me)), people, name: (side) => people(side).map((p) => p.name).join(" & ") };
    if (this.act && host === this.host) return;
    this.host = host;
    if (this.act) { this.buttons(); return; }
    this.legs = seen.story && !still.matches ? legsOf(seen.story, battle) : [];
    this.hero ??= new Triumph(); this.cast();
    if (this.legs.length) this.stretch(0); else this.crown();
  }

  /** Call every frame while it is on the screen. */
  frame(dt: number): void {
    if (!this.told || !this.act) return;
    this.t += dt;
    if (this.act === "race") {
      // The winner gets dressed behind the curtain during the race. That takes a moment, and here nobody sees it.
      if (this.leg === 0 && this.t < WAIT) this.hero!.draw(this.first, this.others, this.first[0].color, this.where(innerWidth, innerHeight), dt);
      this.run(); return;
    }
    if (this.act === "alone" && this.t > ALONE) this.list();
    // The race stays until the winner covers it, so the bright map never shows in between.
    if (this.covers) this.race.hidden = true;
    this.hero!.draw(this.first, this.others, this.first[0].color, this.where(innerWidth, innerHeight), dt);
    if (this.act !== "list") return;
    this.timer += dt;
    if (this.timer > READ) { this.timer = -Infinity; this.open("prizes"); }
  }

  // ---------------------------------------------------------------- the race

  private stretch(n: number): void {
    const { seen, people, name, side, watch } = this.told!, leg = this.legs[n];
    this.act = "race"; this.leg = n; this.t = 0; this.leader = -1; this.said = -9;
    const every = seen.war.sides.length;
    this.rows = seen.war.sides.map((_, i) => {
      const bar = el("i"), score = el("b", { className: "how" }), rank = el("b", { className: "nr" }), who = people(i);
      const box = el("div", { className: `we-row${i === side && !watch ? " me" : ""}` }, rank, el("span", { className: "faces" }, ...who.map(head)), el("div", { className: "bar" }, bar, el("span", {}, name(i))), score);
      box.style.setProperty("--c", who[0].color);
      return { box, bar, score, rank, at: -1 };
    });
    this.race.replaceChildren(el("h1", {}, leg.kind === "star" ? "The race for the stars" : "How the battle went"), el("p", { className: "we-part" }), el("p", { className: "we-news" }), el("div", { className: "we-lanes" }, ...this.rows.map((r) => r.box)));
    this.race.style.setProperty("--n", String(every)); this.race.classList.remove("done");
    this.end.hidden = false; this.end.className = "gh-end we-end warm"; this.end.replaceChildren(this.hero!.root); this.race.hidden = false;
    this.place(leg.rows[0]);
    this.buttons();
    if (n === 0) sounds.card(); else sounds.stamp();
  }
  private run(): void {
    const leg = this.legs[this.leg], last = leg.rows.length - 1, long = Math.max(RUN[0], Math.min(RUN[1], last * 0.22)), k = Math.max(0, Math.min(1, (this.t - WAIT) / long));
    // Slower towards the finish, where it was decided.
    const at = (k < 0.6 ? k * 1.25 : 0.75 + (1 - (1 - (k - 0.6) / 0.4) ** 1.7) * 0.25) * last;
    // Whoever held every planet goes to the top at the end, whatever the crowns say.
    const swept = leg.kind === "crown" && this.told!.front.swept;
    this.place(between(leg.rows, at), k >= 1 && swept ? this.told!.front.winner : -1);
    const part = leg.parts.findLast((p) => p.at <= at + 0.01)?.text ?? "", [, label, news] = this.race.children;
    if (label.textContent !== part) { setText(label, part); again(label as HTMLElement, "new"); }
    if (this.t - this.said > 1.1 && news.textContent && k < 1) setText(news, "");
    if (k < 1) return;
    if (!this.race.classList.contains("done")) {
      this.race.classList.add("done"); sounds.stamp();
      const { front, name, side, people } = this.told!, w = front.winner;
      if (swept) { setText(news, `${name(w)} ${w === side || people(w).length > 1 ? "hold" : "holds"} every planet!`); (news as HTMLElement).style.setProperty("--c", people(w)[0].color); again(news as HTMLElement, "new"); }
    }
    if (this.t > WAIT + long + SHINE + (swept ? 0.7 : 0)) this.skip();
  }
  private place(scores: number[], sweeper = -1): void {
    const order = scores.map((_, i) => i).sort((a, b) => Number(b === sweeper) - Number(a === sweeper) || scores[b] - scores[a] || (this.rows[a].at < 0 ? a - b : this.rows[a].at - this.rows[b].at)), top = Math.max(1, ...scores);
    order.forEach((s, i) => {
      const r = this.rows[s];
      if (r.at !== i) { r.at = i; r.box.style.setProperty("--at", String(i)); setText(r.rank, String(i + 1)); r.box.classList.toggle("first", i === 0); }
      r.bar.style.transform = `skewX(-9deg) scaleX(${Math.max(0.02, scores[s] / top).toFixed(3)})`;
      setText(r.score, String(Math.round(scores[s])));
    });
    const now = order[0];
    if (sweeper >= 0 || now === this.leader || scores[now] <= (scores[order[1]] ?? 0)) return;
    const before = this.leader; this.leader = now;
    if (before < 0 || this.t - this.said < 0.5) return;
    this.said = this.t; const { name, side } = this.told!, news = this.race.children[2] as HTMLElement;
    setText(news, now === side ? "You take the lead!" : `${name(now)} ${this.told!.people(now).length > 1 ? "take" : "takes"} the lead!`); news.style.setProperty("--c", this.told!.people(now)[0].color); again(news, "new"); sounds.pass();
  }

  // ---------------------------------------------------------------- the winner

  /** Who stands on the stage. */
  private cast(): void {
    const { seen: { war }, front, battle, side, people } = this.told!, teams = champions(war, battle), rows = standings(war, front.crowns, battle);
    this.first = teams.flatMap((t) => people(t.side)).slice(0, 4);
    const rest = rows.filter((r) => r.place > 1 && r.place <= 3), ownFirst = (r: typeof rest[number]) => Number(r.side !== side);
    // One person for a side. From people who share a place it is you who stands there.
    this.others = teams.length > 1 ? [] : [2, 3].flatMap((n) => rest.filter((r) => r.place === n).sort((a, b) => ownFirst(a) - ownFirst(b))).slice(0, 2).map((r) => ({ ...people(r.side)[0], place: r.place }));
  }
  private crown(): void {
    const { seen, front, battle, me, name, people } = this.told!, { war, story } = seen, teams = champions(war, battle);
    this.act = "alone"; this.t = 0; this.won = true;
    const many = this.first.length > 1 || this.first[0].id === me;
    const names = teams.map((t) => name(t.side)).sort((a, b) => Number(b.startsWith("You")) - Number(a.startsWith("You"))), who = names.join(" & ");
    const rise = story && comeback(war, story, battle), turn = story ? turning(story, war.standing) : "", they = name(war.standing), say = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    const lead = Math.round((front.crowns[war.standing] - Math.max(...front.crowns.filter((_, i) => i !== war.standing))) * 10) / 10;
    const how = front.swept ? `${teams.length > 1 ? `${they} held` : "Held"} every planet for ${FINALE.grip} seconds`
      : front.tiebreak === "draw" ? `Crowns and fleets were level, so a draw decided it for ${they}`
      : front.tiebreak === "ships" ? `Level on crowns, but ${they} had the strongest fleet`
      : front.tiebreak === "fraction" ? "Won by less than a tenth of a crown"
      : lead > 0 ? `${teams.length > 1 ? `${they} won` : "Won"} the battle by ${lead} ${lead === 1 ? "crown" : "crowns"}` : "";
    const story1 = rise ? `${teams.length > 1 ? `${name(rise.side)}: from` : "From"} ${nth(rise.from)} to 1st in the last ${rise.during}` : turn ? `${teams.length > 1 ? `${they} ` : ""}${turn}` : "";
    const score = (kind: "star" | "crown", v: number) => el("span", { className: kind }, sign(kind), String(Math.round(v * 10) / 10));
    const titles = battle ? [] : teams.map((t) => { const e = el("p", {}, ...(teams.length > 1 ? [el("b", {}, name(t.side))] : []), ...t.titles.flatMap((x) => [score(x === "stars" ? "star" : "crown", x === "stars" ? war.sides[t.side].stars : front.crowns[t.side]), x === "stars" ? "most stars" : "won the last battle"])); e.style.setProperty("--c", people(t.side)[0].color); return e; });
    const word = el("div", { className: "gh-name" }, sign("crown"), el("b", { className: who.length > 14 ? "long" : who.length > 8 ? "mid" : "" }, who), el("em", {}, many ? "win!" : "wins!"));
    word.style.setProperty("--letters", String(who.length));
    this.left.replaceChildren(word, ...(titles.length ? [el("div", { className: "we-titles" }, ...titles)] : []), el("div", { className: "we-hows" }, ...[story1, how].filter(Boolean).slice(0, titles.length > 1 ? 1 : 2).map((s) => el("p", { className: "we-how" }, say(s)))));
    this.end.replaceChildren(this.hero!.root, el("p", { className: "we-what" }, battle ? "Last battle" : teams.length > 1 ? "Two champions of the galaxy" : "Double victory"), this.left, this.side);
    this.side.hidden = true;
    this.end.hidden = false; this.end.classList.remove("listed", "warm"); again(this.end, "in");
    this.hero!.begin(this.first[0].color, !software); document.body.classList.add("gh-over");
    this.buttons();
    sounds.fanfare();
  }
  /** Pull back when the order slides in. */
  private where(W: number, H: number): Shot {
    const s = this.shot, tall = W < H, listed = this.act === "list", low = H < 480, war = !this.told!.battle;
    s.left = 0; s.right = listed && !tall ? W * 0.48 : W; s.hang = tall && listed;
    s.top = H * (tall ? (listed ? 0.05 : 0.09) : 0.075); s.feet = s.top + H * (tall ? (listed ? (war ? 0.17 : 0.19) : 0.46) : listed ? (low ? 0.4 : war ? 0.42 : 0.46) : war ? 0.48 : 0.54);
    return s;
  }

  // ---------------------------------------------------------------- everybody in order

  private list(): void {
    const { seen, front, battle, side, watch, people, name } = this.told!, { war } = seen, rows = standings(war, front.crowns, battle), top = Math.max(1, ...rows.map((r) => r.score)), kind = battle ? "crown" : "star", mine = watch ? undefined : rows.find((r) => r.side === side);
    this.act = "list"; this.t = 0; this.hero!.paper.calm();
    const lines = rows.map((r, i) => {
      const who = people(r.side), e = el("div", { className: `we-row${r === mine ? " me" : ""}${r.place === 1 ? " first" : ""}` }, el("b", { className: "nr" }, String(r.place)), el("span", { className: "faces" }, ...who.map(head)),
        el("div", { className: "bar" }, el("i"), el("span", {}, name(r.side))), el("b", { className: "how" }, ...(battle ? [] : [el("small", {}, sign("crown"), String(Math.round(r.crowns)))]), sign(kind), String(battle ? Math.round(r.score * 10) / 10 : r.score)));
      e.style.setProperty("--c", who[0].color); e.style.setProperty("--i", String(i)); e.style.setProperty("--w", Math.max(0.03, r.score / top).toFixed(3));
      return e;
    });
    const gap = mine && behindBy(rows, side, battle, name), own = mine && el("div", { className: `we-own${mine.place === 1 ? " first" : ""}` }, head(people(side)[0]), el("b", {}, nth(mine.place)), el("span", {}, mine.place === 1 ? (battle ? "You won the battle" : "You rule the galaxy") : `You, of ${rows.length}`, ...(gap ? [el("small", {}, gap)] : [])));
    if (own) own.style.setProperty("--c", people(side)[0].color);
    this.side.replaceChildren(...(own ? [own] : []), el("div", { className: "we-order" }, ...lines)); this.side.hidden = false;
    this.side.style.setProperty("--n", String(rows.length));
    this.end.classList.add("listed");
    this.buttons();
    sounds.stamp(); lines.slice(0, 6).forEach((_, i) => setTimeout(() => { if (this.act === "list" && !this.root.hidden) sounds.row(i); }, 80 + i * 60));
  }

  private buttons(): void {
    const { watch, battle } = this.told!;
    this.foot.classList.toggle("ready", this.act === "list");
    this.ways.replaceChildren(...(watch || this.act !== "list" ? [] : [el("button", { onclick: this.leave }, "Main menu"), ...(this.host ? [el("button", { onclick: this.lobby }, "Lobby")] : [])]));
    if (watch) { this.foot.replaceChildren(); return; }
    if (this.act !== "list") { this.foot.replaceChildren(tagged(el("button", { onclick: () => this.skip() }, "Skip"), "S")); return; }
    this.foot.replaceChildren(
      tagged(el("button", { onclick: () => { this.root.hidden = true; this.map(); } }, "Map"), "C"), nightButton(),
      ...(battle && this.host ? [tagged(el("button", { onclick: this.again }, "Another battle"), "Shift+N")] : []),
      tagged(el("button", { className: "main", onclick: () => this.open("prizes") }, "Prizes and graphs"), "P"));
  }
}
