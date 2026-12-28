import "./reveal.css";
import { el } from "../../../core/client/dom.ts";
import { prizePicture } from "../../../core/client/game-bits.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { paintOf } from "../worlds.ts";
import { stepsOf, type Step } from "./recap.ts";
import type { WarView } from "./view.ts";

interface Look { color(side: number): string; name(side: number): string; head(id: string): Element | null }
/** At most this long in all, so that there is time left to read and to go on. */
const ALL = 10, LONGEST = 2.8, SHORTEST = 1.15, HIT = 0.8;
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** What a round changed, planet by planet: the camera goes there, and a flag falls or holds. Only after that the other windows open. */
export class Reveal {
  private root = el("div", { id: "reveal", hidden: true });
  private flags = el("div", { className: "rv-flags" });
  private words = el("div", { className: "rv-words" });
  private steps: Step[] = [];
  private at = -1;
  private began = 0;
  private hit = false;
  private long = 2;
  private seen: Seen | null = null;
  constructor() { this.root.append(this.words, this.flags); document.body.append(this.root); addEventListener("pointerdown", () => { if (this.running && performance.now() - this.began > 350) this.next(); }, true); }
  get running(): boolean { return this.at >= 0; }
  start(seen: Seen, me: string): void {
    this.steps = stepsOf(seen, me); this.seen = seen; this.at = -1;
    this.long = Math.max(SHORTEST, Math.min(LONGEST, ALL / Math.max(1, this.steps.length)));
    if (this.steps.length) this.next(); else this.stop();
  }
  stop(): void { this.at = -1; this.root.hidden = true; document.body.classList.remove("reveal"); this.flags.replaceChildren(); this.words.replaceChildren(); }
  private next(): void {
    this.at++; this.hit = false; this.began = performance.now(); this.flags.replaceChildren(); this.words.replaceChildren();
    if (this.at >= this.steps.length) return this.stop();
    this.root.hidden = false; document.body.classList.add("reveal");
  }
  /** The map as people still know it: a planet changes colour only when its flag falls. */
  veil(seen: Seen): Seen {
    if (!this.running) return seen;
    const later = new Map(this.steps.slice(this.at + (this.hit ? 1 : 0)).flatMap((s) => s.all ?? [s]).map((s) => [s.planet, s.from]));
    return { ...seen, war: { ...seen.war, planets: seen.war.planets.map((p, i) => (later.has(i) ? { ...p, owner: later.get(i)!, shield: false } : p)) } };
  }
  /** Every frame. True when the map has to be drawn again. */
  update(view: WarView, look: Look): boolean {
    if (!this.running) return false;
    let dirty = false; const t = (performance.now() - this.began) / 1000;
    if (t > this.long) { this.next(); if (!this.running) return true; }
    const s = this.steps[this.at];
    if (!this.words.childElementCount) {
      this.build(s, look); dirty = true;
      // The text is measured as it will be once the flag is down. The planet and its flag get the middle of what is left below it, and the dark goes as far as the text.
      this.root.classList.add("hit"); const low = this.words.getBoundingClientRect().bottom, flag = this.flags.querySelector(".rv-flag")?.clientHeight ?? 0; this.root.classList.remove("hit");
      this.root.style.setProperty("--low", `${low.toFixed(0)}px`);
      view.inset = { left: 0, right: 0, top: Math.min(innerHeight * 0.72, low + flag * (s.all ? 0.6 : 1)), bottom: innerHeight * (s.all ? 0.04 : 0.02) }; view.show(s.all ? undefined : [s.planet]);
    }
    if (!this.hit && t > Math.min(HIT, this.long * 0.6)) {
      this.hit = true; dirty = true;
      this.root.classList.remove("hit"); void this.root.offsetWidth; this.root.classList.add("hit");
      for (const x of s.all ?? [s]) view.ripple(x.planet, look.color(x.to)); if (s.kept) sounds.versus(); else sounds.stamp();
      if (this.at === this.steps.length - 1) sounds.fanfare();
    } else if (!this.hit) this.root.classList.remove("hit");
    (s.all ?? [s]).forEach((x, i) => { const p = view.screen(x.planet, 0.9), e = this.flags.children[i] as HTMLElement | undefined; if (e) e.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; });
    return dirty;
  }
  private flag(side: number, id: string | undefined, look: Look, className: string): HTMLElement {
    const head = id ? look.head(id) : null, e = el("div", { className: `rv-flag ${className}` }, el("i", { className: "pole" }), el("i", { className: "cloth" }, ...(head ? [head] : [sign("flag")])));
    e.style.setProperty("--c", look.color(side));
    return e;
  }
  /** The name of a planet always has its picture in front, because it could be somebody. */
  private name(i: number, after = "!"): HTMLElement { return el("span", { className: "rv-name" }, prizePicture(paintOf(this.seen!.war, i)), `${planetName(i)}${after}`); }
  private build(s: Step, look: Look): void {
    const { war } = this.seen!, dots = el("p", { className: "rv-count" }, ...this.steps.map((_, i) => el("i", { className: i < this.at ? "done" : i === this.at ? "now" : "" })));
    if (s.all) {
      this.flags.replaceChildren(...s.all.map((x, i) => { const f = this.flag(x.to, x.by[0]?.id ?? war.sides[x.to].people[0], look, "lands"); f.style.setProperty("--wait", `${i * 0.09}s`); return el("div", { className: "rv-spot small" }, f); }));
      const own = s.all.find((x) => look.name(x.to) === "You");
      this.words.append(dots, el("h2", {}, "New flags"), el("h1", {}, own ? el("b", {}, "You") : `${s.all.length}`, ...(own ? [" take ", this.name(own.planet)] : [" new flags!"]))); this.words.style.setProperty("--c", look.color(own?.to ?? s.to));
      return;
    }
    const spot = el("div", { className: "rv-spot" }), side = (id: string) => war.sides.findIndex((x) => x.people.includes(id)), of = (k: number) => s.by.find((b) => side(b.id) === k)?.id ?? war.sides[k].people[0], foe = s.by.find((b) => side(b.id) !== s.to), you = look.name(s.to) === "You";
    this.flags.append(spot);
    if (s.kept) spot.append(this.flag(s.to, of(s.to), look, "stays"), ...(foe ? [this.flag(side(foe.id), foe.id, look, "bounces")] : []));
    else spot.append(...(s.from >= 0 ? [this.flag(s.from, of(s.from), look, "falls")] : []), this.flag(s.to, of(s.to), look, "lands"));
    spot.append(el("i", { className: "rv-ring" }));
    const verb = s.kept ? (you ? "keep" : "keeps") : you ? "take" : "takes", winner = s.by.find((b) => side(b.id) === s.to)?.id;
    this.words.append(dots, el("h2", {}, this.name(s.planet, "")), el("h1", {}, el("b", {}, look.name(s.to)), ` ${verb} `, this.name(s.planet)),
      el("div", { className: "rv-by" }, ...(s.by.length ? s.by.slice(0, 6).map((b) => { const e = el("span", { className: b.id === winner ? "best" : "" }, look.head(b.id) ?? "", el("b", {}, nth(b.place))); e.style.setProperty("--c", look.color(side(b.id))); return e; }) : [el("span", { className: "best" }, el("b", {}, "with a fleet"))])), ...(s.tie ? [el("p", { className: "rv-tie" }, s.kept ? "Just as far, so it stays" : "Just as far, so the smaller side gets it")] : []));
    this.words.style.setProperty("--c", look.color(s.to));
  }
}
