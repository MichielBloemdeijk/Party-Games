import { el } from "../../../core/client/dom.ts";
import { save, saved } from "../../../core/client/session.ts";

/** What the first turn looks like now. Places are systems. */
export interface Lesson { planning: boolean; suns: boolean; round: number; /** A fleet of yours that can still move, or -1. */ fleet: number; selected: number; /** The best place for it to go. */ goal: number; moved: boolean; canBuy: boolean; bought: boolean; chosen: boolean; site: number; hand: boolean; sun: number; left: number }

/** Shows somebody new what to tap, one thing at a time. It is gone as soon as they did it, and never comes back. */
export class Coach {
  private box = el("div", { id: "coach", hidden: true }, el("i"), el("b"));
  private stage = Number(saved("flare-coach")) || 0; private began = false; private text = ""; private until = 0;
  constructor() { document.body.append(this.box); }
  private keep(n: number): void { this.stage = n; save("flare-coach", String(n)); }
  /** `project` says where a system is on the screen. */
  update(l: Lesson, project: (i: number) => { x: number; y: number }): void {
    let text = "", at: { x: number; y: number } | null = null, cls = "", under = false;
    const button = (q: string) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && r.width ? { x: r.left + r.width / 2, y: r.top } : null; };
    if (l.suns && !l.hand && this.stage < 1) {
      if (l.planning) {
        this.began = true;
        if (l.chosen && !l.bought && l.site >= 0) { text = "Put it here"; at = project(l.site); }
        else if (!l.moved && l.selected >= 0 && l.goal >= 0) { text = "Fly to a star that lights up"; at = project(l.goal); under = at.y > project(l.selected).y - 20 && at.y < innerHeight - 260; }
        else if (!l.moved && l.fleet >= 0) { text = "This is your fleet. Tap it!"; at = project(l.fleet); }
        else if (!l.bought && l.canBuy) { text = "Buy a new fleet"; at = button("#bar .item.ship1"); }
        else if (l.fleet >= 0 && l.selected < 0) { text = "You have more fleets"; at = project(l.fleet); }
        else if (l.fleet < 0) { text = "Now everybody moves at once!"; at = button("#bar .end"); }
      } else if (this.began) this.keep(1);
    } else if (l.suns && l.planning && l.sun >= 0 && this.stage < 2) {
      if (!this.until) this.until = performance.now() + 9000;
      if (performance.now() > this.until || (this.until && l.moved)) this.keep(2);
      else { text = `This sun bursts in ${l.left} rounds and burns all around it`; at = project(l.sun); cls = "hot"; }
    }
    this.box.hidden = !text || !at;
    if (!text || !at) return;
    if (text !== this.text) { this.text = text; this.box.lastElementChild!.textContent = text; this.box.className = cls; this.box.style.animation = "none"; void this.box.offsetWidth; this.box.style.animation = ""; }
    const w = (this.box.lastElementChild as HTMLElement).offsetWidth / 2 + 8, x = Math.max(w, Math.min(innerWidth - w, at.x)), low = at.y < 130 || under;
    this.box.classList.toggle("below", low);
    this.box.style.setProperty("--dx", `${(at.x - x).toFixed(0)}px`);
    this.box.style.transform = `translate(${x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
  }
}
