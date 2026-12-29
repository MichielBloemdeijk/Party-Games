import "./reveal.css";
import { el, setText } from "../../../core/client/dom.ts";
import { prizePicture } from "../../../core/client/game-bits.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import type { Fight } from "../fight.ts";
import type { Seen } from "../schema.ts";
import { paintOf } from "../worlds.ts";
import { planetName } from "../spec.ts";
import { fightWords, fightsOf, partWords, steps, type FightWords, type Plate } from "./aim.ts";
import { elsewhere, type Step } from "./recap.ts";
import type { WarView } from "./view.ts";

interface Look { color(side: number): string; name(side: number): string; head(id: string): Element | null }
/** When what happens in a part, in seconds: the numbers start, the blow falls, and the next part comes. */
const TIME = { fight: { from: 0.75, hit: 2.7, end: 5.2 }, alone: { from: 0.4, hit: 0.9, end: 2.6 }, all: { from: 0, hit: 0.6, end: 2.2 } } as const;
type Part = { k: "fight" | "alone"; f: Fight; w: FightWords } | { k: "all"; all: Step[] };
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
/**
 * How your own fights went. The camera is at the planet, both numbers count up at the same pace, and whoever still counts when the
 * other one stops has it. Then the flag, and the one reason. After that one picture of the map with everything else.
 * A tap goes to the result first, and then to the next part.
 */
export class Reveal {
  private root = el("div", { id: "reveal", hidden: true });
  private flags = el("div", { className: "rv-flags" });
  private words = el("div", { className: "rv-words" });
  private duel = el("div", { className: "rv-duel" });
  private why = el("p", { className: "rv-why" });
  private parts: Part[] = [];
  private at = -1;
  /** How long this part has been going on. It goes on with the picture, so on a slow computer nothing is missed. */
  private t = 0;
  private hit = false;
  private built = false;
  private seen: Seen | null = null;
  private counts: { e: HTMLElement; chips: HTMLElement[]; steps: ReturnType<typeof steps> }[] = [];
  private beat = 0;
  /** Something else still covers the map. */
  wait = false;
  constructor() { this.root.append(this.words, this.flags, this.duel, this.why); document.body.append(this.root); addEventListener("pointerdown", () => { if (this.running && !this.wait && this.t > 0.35) { if (this.hit) this.next(); else this.t = Math.max(this.t, this.time.hit); } }, true); }
  get running(): boolean { return this.at >= 0; }
  private get time() { return TIME[this.parts[this.at].k]; }
  /** Nothing is kept from before a round any more: a fight brings all its own numbers. */
  note(_: Seen): void { /* main.ts still calls this */ }
  start(seen: Seen, me: string): void {
    this.seen = seen; this.at = -1;
    const side = seen.war.sides.findIndex((s) => s.people.includes(me)), own = fightsOf(seen, side, me), rest = elsewhere(seen, own.map((f) => f.planet)), name = (k: number) => (k === side ? "You" : seen.war.sides[k].people.map((id) => seen.people[id]?.name ?? "").join(" and "));
    this.parts = [...own.map((f): Part => { const w = fightWords(f, side, name); return { k: w.plates.length > 1 ? "fight" : "alone", f, w }; }), ...(rest.length ? [{ k: "all", all: rest } as Part] : [])];
    if (this.parts.length) this.next(); else this.stop();
  }
  stop(view?: WarView): void {
    this.at = -1; this.root.hidden = true; document.body.classList.remove("reveal"); this.clear();
    if (view) { view.duel(-99, []); view.grab(-1); view.only(null); }
  }
  private clear(): void { for (const e of [this.flags, this.words, this.duel, this.why]) e.replaceChildren(); this.counts = []; this.root.classList.remove("hit"); }
  private next(): void {
    this.at++; this.hit = this.built = false; this.t = this.beat = 0; this.clear();
    if (this.at >= this.parts.length) return this.stop();
    this.root.hidden = false; document.body.classList.add("reveal");
  }
  /** The map as people still know it: a planet changes colour only when its flag falls. */
  veil(seen: Seen): Seen {
    if (!this.running) return seen;
    const later = new Map(this.parts.slice(this.at + (this.hit ? 1 : 0)).flatMap((p) => (p.k === "all" ? p.all.map((x) => [x.planet, x.from] as const) : [[p.f.planet, p.f.from] as const])));
    return { ...seen, war: { ...seen.war, planets: seen.war.planets.map((p, i) => (later.has(i) ? { ...p, owner: later.get(i)!, shield: false } : p)) } };
  }
  /** Every frame. True when the map has to be drawn again. */
  update(view: WarView, look: Look, dt: number): boolean {
    if (!this.running) return false;
    if (this.wait) this.t = 0; else if (this.built) this.t += Math.min(dt, 0.1);
    let dirty = false;
    if (this.t > this.time.end) { this.next(); if (!this.running) { this.stop(view); return true; } }
    const part = this.parts[this.at];
    if (!this.built) {
      this.built = dirty = true; const W = innerWidth, H = innerHeight; view.walls = [{ x0: W * 0.2, y0: 0, x1: W * 0.8, y1: H * (H < 520 ? 0.3 : 0.16) }];
      this.root.className = part.k;
      if (part.k === "all") { view.duel(-99, []); view.only(part.all.map((x) => x.planet)); view.show(); this.map(part.all, look); }
      else {
        const { f } = part, sides = [...new Set([...part.w.plates.map((p) => p.side), ...f.raids.map((r) => r.side)])].filter((k) => k >= 0);
        view.only([f.planet]); view.watch(f.planet); if (H > W) { const { x, z, yaw } = view.goal; view.goal = { ...view.goal, x: x + Math.sin(yaw) * 4.5, z: z + Math.cos(yaw) * 4.5 }; } view.duel(f.planet, sides.slice(0, 4), sides.length > 2 ? 1 : 2); this.fight(part, look);
      }
    }
    if (!this.hit) this.count(this.t);
    if (!this.hit && this.t >= this.time.hit) {
      this.hit = dirty = true; this.count(Infinity); this.root.classList.add("hit");
      if (part.k === "all") { view.grab(-1); for (const x of part.all) view.ripple(x.planet, look.color(x.to)); sounds.stamp(); }
      else { const { f, w } = part; view.grab(f.planet); if (f.to >= 0) view.ripple(f.planet, look.color(f.to)); view.duel(f.planet, f.to >= 0 ? [f.to] : []); sounds.duel(w.good); }
    }
    (part.k === "all" ? part.all : [part.f]).forEach((x, i) => { const p = view.screen(x.planet, 0.9), e = this.flags.children[i] as HTMLElement | undefined; if (e) e.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; });
    return dirty;
  }
  /** Both numbers go up at the same pace, and slower towards the end: the last ones decide. */
  private count(t: number): void {
    const { from, hit } = this.time, most = Math.max(0, ...this.counts.map((c) => c.steps.length)), k = quiet.matches ? 1 : Math.min(1, Math.max(0, (t - from) / (hit - from - 0.35))), beat = Math.floor((1 - (1 - k) ** 1.7) * most + 1e-6);
    if (!most || (beat === this.beat && t !== Infinity)) return;
    for (const c of this.counts) {
      const now = c.steps[Math.min(beat, c.steps.length) - 1], going = beat <= c.steps.length && t !== Infinity; setText(c.e, String(now?.n ?? 0)); c.chips.forEach((e, i) => e.classList.toggle("on", t === Infinity || c.steps.slice(0, beat).some((s) => s.part === i)));
      if (going && !quiet.matches) { c.e.classList.remove("tick"); void c.e.offsetWidth; c.e.classList.add("tick"); }
      c.e.closest(".rv-plate")?.classList.toggle("done", !going && t !== Infinity);
    }
    this.beat = beat; if (t !== Infinity && !quiet.matches) sounds.row(beat);
  }
  private sideOf(id: string): number { return this.seen!.war.sides.findIndex((s) => s.people.includes(id)); }
  private flag(side: number, id: string | undefined, look: Look, className: string): HTMLElement {
    const head = id ? look.head(id) : null, e = el("div", { className: `rv-flag ${className}` }, el("i", { className: "pole" }), el("i", { className: "cloth" }, ...(head ? [head] : [sign("flag")])));
    e.style.setProperty("--c", look.color(side));
    return e;
  }
  private dots(): HTMLElement[] { return this.parts.length < 2 ? [] : [el("p", { className: "rv-count" }, ...this.parts.map((_, i) => el("i", { className: i < this.at ? "done" : i === this.at ? "now" : "" })))]; }
  /** Everything where you were not, at once. */
  private map(all: Step[], look: Look): void {
    this.flags.replaceChildren(...all.map((x, i) => { const f = this.flag(x.to, x.id, look, x.kept ? "stays" : "lands"); f.style.setProperty("--wait", `${Math.min(0.5, i * 0.06)}s`); return el("div", { className: "rv-spot small" }, f); }));
    const won = all.filter((x) => !x.kept).length;
    this.words.append(...this.dots(), el("h2", {}, "Around the galaxy"), el("h1", {}, won ? `${won} ${won === 1 ? "planet" : "planets"} changed hands` : `${all.length === 1 ? "One planet" : `${all.length} planets`} held`));
  }
  private fight({ f, w }: { f: Fight; w: FightWords }, look: Look): void {
    const { war } = this.seen!, spot = el("div", { className: "rv-spot" }), won = f.to !== f.from, of = (k: number) => f.raids.find((r) => r.side === k)?.id || (f.home && this.sideOf(f.home) === k ? f.home : war.sides[k].people[0]);
    this.flags.append(spot);
    if (f.from >= 0) spot.append(this.flag(f.from, of(f.from), look, won ? "falls" : "stays"));
    if (won && f.to >= 0) spot.append(this.flag(f.to, of(f.to), look, "lands")); else if (f.raids[0]) spot.append(this.flag(f.raids[0].side, of(f.raids[0].side), look, "bounces"));
    spot.append(el("i", { className: "rv-ring" }));
    this.words.append(...this.dots(), el("h2", {}, el("span", { className: "rv-name" }, prizePicture(paintOf(war, f.planet)), planetName(f.planet))), el("h1", { className: w.good ? "good" : "ouch" }, w.title));
    // The one who got it, or kept it. With two attackers that can be neither of the two that you see count.
    const wins = (p: Plate) => p.side === f.to || (f.to < 0 && p.side < 0);
    const plate = (p: Plate) => {
      const list = p.force.parts.filter((x) => x.n), chips = list.map((x) => el("i", {}, partWords(x, f.guest))), n = el("b", {}, "0"), e = el("div", { className: `rv-plate ${wins(p) ? "wins" : "loses"}` }, el("div", { className: "who" }, p.side >= 0 ? look.head(of(p.side)) ?? "" : prizePicture(paintOf(war, f.planet)), el("span", {}, p.who)), n, el("small", {}, p.side === f.from ? "Defence" : "Power"), el("div", { className: "made" }, ...chips));
      e.style.setProperty("--c", p.side >= 0 ? look.color(p.side) : "#8892aa"); this.counts.push({ e: n, chips, steps: steps(p.force) }); return e;
    };
    this.duel.append(...w.plates.flatMap((p, i) => (i ? [el("em", {}, ":"), plate(p)] : [plate(p)]))); setText(this.why, w.reason);
  }
}
