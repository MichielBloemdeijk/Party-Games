import { el, setText } from "../../../../core/client/dom.ts";
import { head, type Someone } from "../../../../core/client/game-bits.ts";
import { sounds } from "../../../../core/client/game-sounds.ts";
import { cupOf, nextLevel } from "../../cups.ts";
import type { Player, RaceState } from "../../schema.ts";
import { pointsFor, type Content } from "../../spec.ts";
import { levelMap } from "./map.ts";
import { clockOf, exactGap, gapOf } from "./times.ts";

/** Seconds that the order of this race is shown, before everybody moves to where they are in the whole Grand Prix. */
const RACE = 2.7;
/** The order of the race itself. `place` is the overall standing. */
const cameOf = (q: Player): number => Math.abs(q.came);
interface Row { e: HTMLElement; n: HTMLElement; total: HTMLElement; came: number; place: number; first: number; then: number; before: number; now: number }

/** After a race: how it went, then what that means for the points, and what comes next. */
export class Table {
  readonly root = el("div", { className: "race-table" });
  private title = el("h2"); private list = el("div", { className: "rows" }); private next = el("div", { className: "next" });
  private rows: Row[] = []; private key = ""; private t = 0; private turned = false;
  constructor() { this.root.append(this.title, this.list, this.next); }
  clear(): void { this.key = ""; }

  /** `more`: there is another race after this one, or a total to show. */
  update(s: RaceState, content: Content, people: readonly Someone[], me: string, dt: number): void {
    const key = `${s.race}|${people.map((p) => p.id).sort().join()}`;
    if (key !== this.key) { this.key = key; this.build(s, content, people, me); }
    this.t += dt;
    const long = s.races > 1, turn = long && this.t > RACE;
    if (turn && !this.turned) { this.turned = true; const cup = cupOf(s.track)?.name; setText(this.title, s.race + 1 < s.races ? (cup ? `${cup}: ${s.race + 1} of ${s.races}` : `After ${s.race + 1} of ${s.races} races`) : cup ?? "Grand Prix"); this.root.classList.add("sum"); sounds.up(); }
    for (const r of this.rows) {
      r.e.style.setProperty("--n", String(turn ? r.then : r.first)); setText(r.n, String(turn ? r.place : r.came));
      // First the points of this race, and then they go into the total while everybody moves.
      const k = Math.max(0, Math.min(1, (this.t - RACE - 0.25) / 0.7)); setText(r.total, long ? String(Math.round(r.before + (r.now - r.before) * k)) : "");
    }
  }
  private build(s: RaceState, content: Content, people: readonly Someone[], me: string): void {
    this.t = 0; this.turned = false; this.root.classList.remove("sum");
    const all = people.map((p) => ({ p, q: s.players.get(p.id)! })), order = [...all].sort((a, b) => cameOf(a.q) - cameOf(b.q)), sum = [...all].sort((a, b) => a.q.place - b.q.place), level = content.levels[s.track], first = Math.min(...all.map(({ q }) => q.time || Infinity)), after = s.race + 1 < s.races;
    setText(this.title, s.races > 1 ? `Race ${s.race + 1}: ${level?.name ?? ""}` : level?.name ?? "");
    this.root.style.setProperty("--count", String(all.length)); this.root.classList.toggle("many", all.length > 8); this.root.classList.toggle("points", s.races > 1);
    this.rows = order.map(({ p, q }, i) => {
      const got = pointsFor(cameOf(q), s.recordBy === p.id), n = el("b"), total = el("strong"), when = !q.time ? "" : q.came < 0 ? gapOf(Math.round(q.time - first)) : q.time === first ? clockOf(q.time) : exactGap(q.time - first), e = el("div", { className: `${p.id === me ? "mine" : ""}${s.recordBy === p.id ? " fast" : ""}` }, n, head(p), el("span", {}, p.name), el("i", { className: "lap" }, s.recordBy === p.id ? `Fastest lap ${clockOf(s.record)}` : ""), el("em", {}, when), el("u", {}, `+${got}`), total);
      e.style.setProperty("--c", p.color); e.style.setProperty("--i", String(i));
      return { e, n, total, came: cameOf(q), place: q.place, first: i, then: sum.findIndex((o) => o.p === p), before: q.kos - got, now: q.kos };
    });
    this.list.replaceChildren(...this.rows.map((r) => r.e));
    const to = after ? this.after(s, content) : undefined;
    this.next.hidden = !to; if (to) this.next.replaceChildren(levelMap(to), el("div", {}, el("small", {}, "Next"), el("b", {}, to.name)));
  }
  private after(s: RaceState, content: Content) { return content.levels[nextLevel(content.levels, s.track)]; }
}
