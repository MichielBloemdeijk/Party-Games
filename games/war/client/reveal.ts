import "./reveal.css";
import { el } from "../../../core/client/dom.ts";
import { prizePicture } from "../../../core/client/game-bits.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import type { Seen } from "../schema.ts";
import { paintOf } from "../worlds.ts";
import { planetName, type Goods } from "../spec.ts";

import { icon, eachKind, type Icon } from "./icons.ts";
import { stepsOf, tourOf, type Step } from "./recap.ts";
import type { WarView } from "./view.ts";

interface Look { color(side: number): string; name(side: number): string; head(id: string): Element | null }
/** How long each part takes, in seconds, and when the blow falls. With three planets that is eight seconds in all. */
const TIME = { all: 1.35, fight: 1.9, you: 1.8 }, HIT = { all: 0.55, fight: 1.05, you: 0.3 };
type Part = { k: "all" | "fight"; s: Step } | { k: "you" };
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const half = (n: number) => String(Math.round(n * 2) / 2);

/**
 * What a round changed, told like the bell: a dark map, everybody in the order in which they finished, and the camera that goes to
 * the planets that people fought about. Fleets fight there, the losers blow up, a flag falls and the land takes its new colour.
 * It ends at your own home with your stars. A tap goes to the next part.
 */
export class Reveal {
  private root = el("div", { id: "reveal", hidden: true });
  private flags = el("div", { className: "rv-flags" });
  private words = el("div", { className: "rv-words" });
  private row = el("div", { className: "rv-row" });
  private parts: Part[] = [];
  private at = -1;
  /** How long this part has been going on. It goes on with the picture, so on a slow computer nothing is missed. */
  private t = 0;
  private hit = false;
  private built = false;
  private seen: Seen | null = null;
  private me = "";
  /** Stars and planets of every side before the round. */
  private before: { stars: number[]; planets: number[]; goods: Goods[] } | null = null;
  /** The numbers at the end, and what they count from and to. */
  private sums: { e: HTMLElement; from: number; to: number }[] = [];
  /** Something else still covers the map. */
  wait = false;
  constructor() { this.root.append(this.words, this.flags, this.row); document.body.append(this.root); addEventListener("pointerdown", () => { if (this.running && !this.wait && this.t > 0.35) this.next(); }, true); }
  get running(): boolean { return this.at >= 0; }
  /** Keeps how everybody stood, for as long as a turn goes on. */
  note({ war }: Seen): void { this.before = { stars: war.sides.map((s) => s.stars), planets: war.sides.map((_, i) => war.planets.filter((p) => p.owner === i).length), goods: war.sides.map((s) => ({ ...s.goods })) }; }
  start(seen: Seen, me: string): void {
    this.me = me; this.seen = seen; this.at = -1;
    const tour = tourOf(stepsOf(seen, me)), side = this.side;
    this.parts = [...tour.map((s): Part => ({ k: s.all ? "all" : "fight", s })), ...(tour.length && side >= 0 && this.before ? [{ k: "you" } as Part] : [])];
    if (this.parts.length) this.next(); else this.stop();
  }
  private get side(): number { return this.seen?.war.sides.findIndex((s) => s.people.includes(this.me)) ?? -1; }
  stop(view?: WarView): void {
    this.at = -1; this.root.hidden = true; document.body.classList.remove("reveal"); this.flags.replaceChildren(); this.words.replaceChildren(); this.row.replaceChildren();
    if (view) { view.duel(-99, []); view.grab(-1); view.only(null); }
  }
  private next(): void {
    this.at++; this.hit = this.built = false; this.t = 0; this.flags.replaceChildren(); this.words.replaceChildren(); this.root.classList.remove("hit");
    if (this.at >= this.parts.length) return this.stop();
    this.root.hidden = false; document.body.classList.add("reveal");
  }
  /** The map as people still know it: a planet changes colour only when its flag falls. */
  veil(seen: Seen): Seen {
    if (!this.running) return seen;
    const later = new Map(this.parts.slice(this.at + (this.hit ? 1 : 0)).flatMap((p) => (p.k === "you" ? [] : p.s.all ?? [p.s])).map((s) => [s.planet, s.from]));
    return { ...seen, war: { ...seen.war, planets: seen.war.planets.map((p, i) => (later.has(i) ? { ...p, owner: later.get(i)!, shield: false } : p)) } };
  }
  /** Every frame. True when the map has to be drawn again. */
  update(view: WarView, look: Look, dt: number): boolean {
    if (!this.running) return false;
    if (this.wait) this.t = 0; else if (this.built) this.t += Math.min(dt, 0.1);
    let dirty = false;
    if (this.t > TIME[this.parts[this.at].k]) { this.next(); if (!this.running) { this.stop(view); return true; } }
    const part = this.parts[this.at];
    if (!this.built) {
      this.built = true; dirty = true; const W = innerWidth, H = innerHeight; view.walls = [{ x0: W * 0.2, y0: 0, x1: W * 0.8, y1: H * (H < 520 ? 0.36 : 0.13) }, { x0: 0, y0: H * (H < 520 ? 0.8 : 0.86), x1: W, y1: H }];
      if (!this.row.childElementCount) this.faces(look);
      if (part.k === "you") { view.duel(-99, []); view.only([]); view.close(-1 - this.side, 26); this.own(look); }
      else {
        const { s } = part, sides = [...new Set([...(s.from >= 0 ? [s.from] : []), s.to, ...s.by.map((b) => this.sideOf(b.id))])].filter((k) => k >= 0);
        if (s.all) { view.duel(-99, []); view.only(s.all.map((x) => x.planet)); view.show(); } else { view.only([s.planet]); view.watch(s.planet); view.duel(s.planet, sides.slice(0, 4), sides.length > 2 ? 1 : 2); }
        this.build(s, look);
      }
      const here = new Set(part.k === "you" ? [this.me] : part.s.by.map((b) => b.id)); [...this.row.children].forEach((e) => e.classList.toggle("on", here.has((e as HTMLElement).dataset.id!)));
    }
    if (!this.hit && this.t > HIT[part.k]) {
      this.hit = true; dirty = true; this.root.classList.add("hit");
      if (part.k === "you") sounds.fanfare();
      else {
        const { s } = part; view.grab(s.all ? -1 : s.planet);
        for (const x of s.all ?? [s]) view.ripple(x.planet, look.color(x.to));
        if (!s.all) view.duel(s.planet, [s.to]);
        if (s.kept) sounds.versus(); else sounds.stamp();
      }
    }
    if (part.k !== "you") (part.s.all ?? [part.s]).forEach((x, i) => { const p = view.screen(x.planet, 0.9), e = this.flags.children[i] as HTMLElement | undefined; if (e) e.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; });
    else if (this.hit) this.count((this.t - HIT.you) / 0.8);
    return dirty;
  }
  private sideOf(id: string): number { return this.seen!.war.sides.findIndex((s) => s.people.includes(id)); }
  private flag(side: number, id: string | undefined, look: Look, className: string): HTMLElement {
    const head = id ? look.head(id) : null, e = el("div", { className: `rv-flag ${className}` }, el("i", { className: "pole" }), el("i", { className: "cloth" }, ...(head ? [head] : [sign("flag")])));
    e.style.setProperty("--c", look.color(side));
    return e;
  }
  /** Everybody along the bottom, the best one first. They come in from the last one to the first. */
  private faces(look: Look): void {
    const all = [...(this.seen!.last?.places ?? [])].sort((a, b) => a.place - b.place).slice(0, innerWidth < innerHeight ? 8 : 12);
    this.row.replaceChildren(...all.map(({ id, place }, i) => { const e = el("span", { className: id === this.me ? "me" : "" }, look.head(id) ?? "", el("b", {}, nth(place))); e.dataset.id = id; e.style.setProperty("--c", look.color(this.sideOf(id))); e.style.setProperty("--wait", `${(all.length - 1 - i) * 0.05}s`); return e; }));
    this.row.style.setProperty("--n", String(all.length));
  }
  private dots(): HTMLElement { return el("p", { className: "rv-count" }, ...this.parts.map((_, i) => el("i", { className: i < this.at ? "done" : i === this.at ? "now" : "" }))); }
  /** The name of a planet always has its picture in front, because it could be somebody. */
  private name(i: number, after = "!"): HTMLElement { return el("span", { className: "rv-name" }, prizePicture(paintOf(this.seen!.war, i)), `${planetName(i)}${after}`); }
  private build(s: Step, look: Look): void {
    const { war } = this.seen!;
    if (s.all) {
      this.flags.replaceChildren(...s.all.map((x, i) => { const f = this.flag(x.to, x.by[0]?.id ?? war.sides[x.to].people[0], look, x.kept ? "stays" : "lands"); f.style.setProperty("--wait", `${i * 0.06}s`); return el("div", { className: "rv-spot small" }, f); }));
      const own = s.all.find((x) => look.name(x.to) === "You"), kept = s.all.every((x) => x.kept), n = s.all.length;
      this.words.append(this.dots(), el("h2", {}, "All over the map"), el("h1", {}, own ? el("b", {}, "You") : `${n}`, own ? ` ${own.kept ? "hold" : "take"} ${planetName(own.planet)}!` : kept ? ` ${n === 1 ? "planet holds" : "planets hold"}!` : ` new ${n === 1 ? "flag" : "flags"}!`)); this.words.style.setProperty("--c", look.color(own?.to ?? s.to));
      return;
    }
    const spot = el("div", { className: "rv-spot" }), of = (k: number) => s.by.find((b) => this.sideOf(b.id) === k)?.id ?? war.sides[k].people[0], foe = s.by.find((b) => this.sideOf(b.id) !== s.to), you = look.name(s.to) === "You", mine = s.by.find((b) => b.id === this.me);
    this.flags.append(spot);
    if (s.kept) spot.append(this.flag(s.to, of(s.to), look, "stays"), ...(foe ? [this.flag(this.sideOf(foe.id), foe.id, look, "bounces")] : []));
    else spot.append(...(s.from >= 0 ? [this.flag(s.from, of(s.from), look, "falls")] : []), this.flag(s.to, of(s.to), look, "lands"));
    spot.append(el("i", { className: "rv-ring" }));
    const verb = s.kept ? (you ? "hold" : "holds") : you ? "take" : "takes", note = s.tie ? (s.kept ? "Just as far, so it stays" : "Just as far, so the smaller side gets it") : mine && !you ? `You were ${nth(mine.place)}` : !s.by.length ? "With a fleet" : s.from >= 0 && !s.kept ? `From ${look.name(s.from) === "You" ? "you" : look.name(s.from)}` : "";
    this.words.append(this.dots(), el("h2", {}, this.name(s.planet, "")), el("h1", {}, el("b", {}, look.name(s.to)), ` ${verb} `, this.name(s.planet)), ...(note ? [el("p", { className: "rv-note" }, note)] : []));
    this.words.style.setProperty("--c", look.color(s.to));
  }
  /** Your own home, with what the round gave you. */
  private own(look: Look): void {
    const i = this.side, was = this.before!, { war } = this.seen!, side = war.sides[i], planets = war.planets.filter((p) => p.owner === i).length; this.sums = [];
    const box = (what: Icon | "flag", from: number, to: number, word: string) => { const e = el("b", {}, half(from)); this.sums.push({ e, from, to }); return el("div", { className: `${what} ${to > from ? "up" : to < from ? "down" : ""}` }, what === "flag" ? sign("flag") : icon(what), e, el("small", {}, word), ...(to !== from ? [el("em", {}, `${to > from ? "+" : "-"}${half(Math.abs(to - from))}`)] : [])); };
    this.words.append(this.dots(), el("h2", { className: "rv-you" }, "Your turn gave"), el("div", { className: "rv-own" }, box("star", was.stars[i] ?? side.stars, side.stars, side.stars === 1 ? "star" : "stars"), box("flag", was.planets[i] ?? planets, planets, planets === 1 ? "planet" : "planets"), ...(war.rules.economy ? eachKind((k) => box(k, was.goods[i]?.[k] ?? 0, side.goods[k], k)) : [])));
    this.words.style.setProperty("--c", look.color(i));
  }
  private count(k: number): void {
    const e = 1 - (1 - Math.min(1, Math.max(0, k))) ** 3; let more = false;
    for (const x of this.sums) { const s = String(Math.abs(x.to - x.from) >= 1 && e < 1 ? Math.round(x.from + (x.to - x.from) * e) : half(e < 1 ? x.from : x.to)); if (x.e.textContent !== s) { x.e.textContent = s; more ||= x.to > x.from; } }
    if (more) sounds.tick(10);
  }
}
