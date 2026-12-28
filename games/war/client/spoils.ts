import { el } from "../../../core/client/dom.ts";
import { icon } from "./icons.ts";
import "./spoils.css";

type Spot = { x: number; y: number };
const POOL = 18, FLIGHT = 900, still = matchMedia("(prefers-reduced-motion: reduce)");
/** Crowns that fly from somebody who lost a planet to whoever took it. With many people only your own have a number, and never more than a few at once. */
export class Spoils {
  private box = el("div", { className: "spoils" }); private free: HTMLElement[] = []; private last = 0;
  constructor(parent: HTMLElement) { parent.append(this.box); for (let i = 0; i < POOL; i++) { const c = el("i", {}, icon("crown")); this.box.append(c); this.free.push(c); } }
  /** `mine` is 1 when you get them, and -1 when they were yours. */
  fly(from: Spot, to: Spot, crowns: number, mine: number, quiet: boolean): void {
    const now = performance.now(), n = Math.min(this.free.length, mine ? 3 + Math.min(4, Math.ceil(crowns)) : 2);
    if (document.hidden || (!mine && now - this.last < 350)) return;
    if (!mine) this.last = now;
    if (!still.matches) for (let i = 0; i < n; i++) {
      const c = this.free.pop()!, side = (i - (n - 1) / 2) * 13, mx = (from.x + to.x) / 2 + side * 2, my = Math.min(from.y, to.y) * 0.4 + (from.y + to.y) * 0.3 - 46 - Math.abs(side), at = (x: number, y: number, k: number) => `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%) scale(${k})`, big = mine ? 1.25 : 0.8;
      c.classList.add("on");
      c.animate([{ transform: at(from.x + side, from.y, 0.2), opacity: 0 }, { transform: at(from.x + side * 1.6, from.y - 30, big), opacity: 1, offset: 0.18 }, { transform: at(mx, my, big), opacity: 1, offset: 0.6 }, { transform: at(to.x, to.y, 0.5), opacity: 0.9 }], { duration: FLIGHT, delay: i * 55, easing: "cubic-bezier(.45,.05,.6,1)", fill: "backwards" }).onfinish = () => { c.classList.remove("on"); this.free.push(c); };
    }
    if (quiet && !mine) return;
    if (mine <= 0) this.sum(from, -crowns, 0);
    if (mine >= 0) this.sum(to, crowns, still.matches ? 0 : FLIGHT - 80);
  }
  /** Everything that is still flying is there at once, because the map changes. */
  clear(): void { for (const a of this.box.getAnimations({ subtree: true })) a.finish(); }
  private sum(at: Spot, crowns: number, delay: number): void {
    const e = el("b", { className: crowns > 0 ? "plus" : "minus" }, `${crowns > 0 ? "+" : "−"}${Math.abs(crowns)}`, icon("crown")); this.box.append(e);
    const go = (y: number, k: number) => `translate(${Math.min(innerWidth - 60, Math.max(60, at.x)).toFixed(0)}px,${Math.max(92, at.y + y).toFixed(0)}px) translate(-50%,-50%) scale(${k})`;
    e.animate([{ transform: go(-14, 0.4), opacity: 0 }, { transform: go(-30, 1.15), opacity: 1, offset: 0.14 }, { transform: go(-34, 1), opacity: 1, offset: 0.75 }, { transform: go(-48, 1), opacity: 0 }], { duration: 1700, delay, fill: "both", easing: "ease-out" }).onfinish = () => e.remove();
  }
}
