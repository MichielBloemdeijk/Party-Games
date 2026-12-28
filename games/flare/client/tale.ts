import { el } from "../../../core/client/dom.ts";
import { TILES } from "../../../core/shared/hex.ts";
import { LAND } from "../map.ts";
import { unpack, type Film } from "../film.ts";
import { clamp, ease } from "./look.ts";
import type { Known } from "./replay.ts";
import type { Seen } from "./view.ts";

interface Page { round: number; owners: number[]; builds: number[]; wrecks: number[]; land: number[]; lanes: number[]; size: number[]; /** Stars that suns took in the round after this, by owner. */ burnt: number[]; bursts: number }
interface Asks { color(owner: number): string; name(owner: number): string; dirty(): void; tone(name: "count" | "take" | "reveal", loud?: number, high?: number): void }
const PLAY = 4, HALT = 1.5, NONE: number[] = [];

/** The whole match once more in a few seconds: the map as it was after every round, how big everybody was, and the moment that decided it. */
export class Tale {
  active = false;
  private pages: Page[] = []; private t = 0; private at = 0; private turn = -1; private said = false; private words = ""; private heads: SVGElement[] = []; private lines: SVGElement[] = []; private mark: SVGElement | null = null; private note = el("b"); private me = 0;
  private readonly box = document.getElementById("tale")!;
  constructor(private s: Asks) {}
  clear(): void { this.pages = []; this.stop(); }
  add(f: Film, known: Known): void {
    if (this.pages.length && this.pages.at(-1)!.round >= f.round) this.pages = this.pages.filter((p) => p.round < f.round);
    if (this.pages.length) this.pages.pop();
    const page = (s: Film["before"], round: number, land: number[], lanes: number[]): Page => { const owners = unpack(s.owners), size: number[] = []; for (const o of owners) size[o] = (size[o] ?? 0) + 1; return { round, owners, builds: unpack(s.builds), wrecks: unpack(s.wrecks), land, lanes, size, burnt: [], bursts: 0 }; };
    const before = page(f.before, f.round - 1, [...known.land], [...known.lanes]), land = [...known.land]; before.bursts = f.bursts.length; for (const b of f.bursts) { land[b.at] = LAND.VOID; for (const i of [b.at, ...b.burnt]) { const o = before.owners[i]; if (o) before.burnt[o] = (before.burnt[o] ?? 0) + 1; } }
    this.pages.push(before, page(f.after, f.round, land, [...known.lanes]));
  }
  /** False when there is too little to tell, for whoever came in late. */
  start(me: number, side: (owner: number) => number, draw: boolean): boolean {
    const n = this.pages.length; if (n < 5) return false;
    this.active = true; this.t = 0; this.at = 0; this.said = false; this.me = me;
    // Who won, and the last time that somebody else was still in front.
    const seats = Math.max(...this.pages.map((p) => p.size.length)) - 1, sizes = (p: Page) => { const out = new Map<number, number>(); for (let o = 1; o <= seats; o++) out.set(side(o), (out.get(side(o)) ?? 0) + (p.size[o] ?? 0)); return out; }, first = (p: Page) => [...sizes(p)].sort((a, b) => b[1] - a[1])[0][0], champion = first(this.pages[n - 1]);
    this.turn = this.pages.findLastIndex((p) => first(p) !== champion);
    const biggest = (g: number, p: Page) => Array.from({ length: seats }, (_, k) => k + 1).filter((o) => side(o) === g).sort((a, b) => (p.size[b] ?? 0) - (p.size[a] ?? 0))[0], who = (o: number) => (o === me ? "You" : this.s.name(o));
    const final = [...sizes(this.pages[n - 1]).values()];
    if (final.filter((v) => v === Math.max(...final)).length > 1) {
      this.turn = -1;
      this.words = draw ? "Stars and energy tied!" : "Equal stars! Energy breaks the tie";
    } else if (this.turn >= 0) {
      const p = this.pages[this.turn], rival = biggest(first(p), p), lost = p.burnt[rival] ?? 0, king = biggest(champion, this.pages[n - 1]);
      this.words = `Round ${p.round + 1}: ${lost > 1 ? `${p.bursts > 1 ? "suns take" : "a sun takes"} ${lost} stars from ${rival === me ? "you" : this.s.name(rival)}` : king === me ? "you take the lead" : `${who(king)} takes the lead`}`;
    } else { const king = biggest(champion, this.pages[n - 1]); this.words = king === me ? "You led from start to finish" : `${who(king)} led from start to finish`; }
    // The lines.
    const W = 600, H = 150, most = Math.max(...this.pages.flatMap((p) => p.size.slice(1))), X = (i: number) => 14 + (i / (n - 1)) * (W - 28), Y = (v: number) => H - 12 - (v / most) * (H - 30), svg = (tag: string, a: Record<string, string | number>) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in a) e.setAttribute(k, String(a[k])); return e; };
    const root = svg("svg", { viewBox: `0 0 ${W} ${H}` }) as SVGSVGElement, order = Array.from({ length: seats }, (_, k) => k + 1).sort((a, b) => Number(a === me) - Number(b === me)); this.heads = []; this.lines = [];
    for (let i = 0; i < n; i++) root.append(svg("line", { x1: X(i), x2: X(i), y1: 8, y2: H - 8, stroke: "#ffffff", "stroke-opacity": 0.09, "stroke-width": 2 }));
    this.mark = svg("g", { opacity: 0 }); if (this.turn >= 0) { const x = (X(this.turn) + X(this.turn + 1)) / 2; this.mark.append(svg("rect", { x: x - 16, y: 2, width: 32, height: H - 4, rx: 8, fill: "#ffd23f", "fill-opacity": 0.32, stroke: "#ffd23f", "stroke-width": 3 })); } root.append(this.mark);
    for (const o of order) {
      const pts = this.pages.map((p, i) => [X(i), Y(p.size[o] ?? 0)]), d = `M${pts.map((q) => q.map((v) => v.toFixed(1)).join(" ")).join("L")}`, wide = o === me ? 8 : 5;
      const dark = svg("path", { d, fill: "none", stroke: "#0b1030", "stroke-width": wide + 6, "stroke-linejoin": "round", "stroke-linecap": "round", pathLength: 1 }), line = svg("path", { d, fill: "none", stroke: this.s.color(o), "stroke-width": wide, "stroke-linejoin": "round", "stroke-linecap": "round", pathLength: 1 }), head = svg("circle", { r: o === me ? 10 : 7.5, fill: this.s.color(o), stroke: o === me ? "#fff" : "#0b1030", "stroke-width": 4 });
      (head as unknown as { pts: number[][] }).pts = pts; root.append(dark, line); this.lines.push(dark, line); this.heads.push(head);
    }
    root.append(...this.heads); this.note.className = "off"; this.note.textContent = this.words; this.box.replaceChildren(this.note, root); this.box.hidden = false; this.place(0); this.s.tone("reveal", 0.5); this.s.dirty();
    return true;
  }
  stop(): void { this.active = false; this.box.hidden = true; }
  private place(u: number): void {
    const n = this.pages.length - 1, x = clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
    for (const h of this.heads) { const p = (h as unknown as { pts: number[][] }).pts, a = p[i], b = p[i + 1]; h.setAttribute("cx", String(a[0] + (b[0] - a[0]) * f)); h.setAttribute("cy", String(a[1] + (b[1] - a[1]) * f)); }
    // The front of every line goes as far as its head: everything after it is cut off.
    const cut = this.heads.length ? Number(this.heads[0].getAttribute("cx")) : 0; for (const l of this.lines) l.setAttribute("style", `clip-path: polygon(0 -20px, ${cut.toFixed(1)}px -20px, ${cut.toFixed(1)}px 200px, 0 200px)`);
  }
  /** Returns false when it is over. */
  render(dt: number): boolean {
    this.t += dt; const n = this.pages.length - 1, stop = this.turn < 0 ? 1 : (this.turn + 1) / n, first = PLAY * stop, u = this.t < first ? this.t / PLAY : this.t < first + HALT ? stop : stop + (this.t - first - HALT) / PLAY;
    this.place(u);
    const at = Math.min(n, Math.floor(clamp(u) * n + 1e-6)); if (at !== this.at) { this.at = at; this.s.dirty(); this.s.tone("count", 0.25, 1 + at * 0.05); }
    if (this.t >= first && !this.said) { this.said = true; this.note.className = ""; this.s.tone("take", 0.6); }
    this.mark?.setAttribute("opacity", String(ease((this.t - first) * 4)));
    return this.t < PLAY + HALT + 0.5;
  }
  get seen(): Seen { const p = this.pages[this.at]; return { owners: p.owners, ships: Array(TILES.length).fill(0), builds: p.builds, wrecks: p.wrecks, done: NONE } as unknown as Seen; }
  get known(): Known { const p = this.pages[this.at]; return { land: p.land, lanes: p.lanes, suns: NONE, calm: NONE }; }
}
