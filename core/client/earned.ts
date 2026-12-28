import type { Earned } from "../shared/achievements.ts";
import { play } from "./audio.ts";
import { COLORS, teams } from "./character.ts";
import { $, el } from "./dom.ts";

/** Seconds that a popup stays. */
const POPUP = 3;
/** What a popup may not cover: everything on the screen, and the middle, where the fight is. */
function taken(): DOMRect[] {
  const all = [new DOMRect(innerWidth * 0.3, innerHeight * 0.3, innerWidth * 0.4, innerHeight * 0.4)];
  for (const e of document.querySelectorAll<HTMLElement>("#hud *, #touch *, #toast.show, .act, .stick")) {
    // A text can be much smaller than the element around it.
    const range = document.createRange(), box = e.getBoundingClientRect();
    range.selectNodeContents(e);
    const r = e.childElementCount || !e.textContent || e.matches("button, .act") ? box : range.getBoundingClientRect();
    if (r.width && r.height && r.width * r.height < innerWidth * innerHeight * 0.2) all.push(r);
  }
  return all;
}

/** Tells you at once that you earned something, and nobody else. It never blocks a click or tap. */
export class EarnedPopup {
  private root = el("div", { id: "popup", role: "status", hidden: true });
  private waiting: string[] = [];
  private timer = 0;
  constructor() { document.body.append(this.root); addEventListener("resize", () => { if (!this.root.hidden) this.place(); }); }

  show(title: string): void { this.waiting.push(title); if (!this.timer) this.next(); }
  /** The card after the round tells the same. */
  clear(): void { this.waiting = []; clearTimeout(this.timer); this.next(); }
  private next(): void {
    const title = this.waiting.shift();
    this.timer = 0;
    this.root.hidden = !title;
    if (!title) return;
    this.root.replaceChildren(el("b", {}, title));
    this.place();
    play("earned", 0.4);
    this.timer = window.setTimeout(() => this.next(), POPUP * 1000);
  }
  /** Every game has its buttons somewhere else, so look for the lowest free place: in the middle, or else at a side. */
  private place(): void {
    const w = this.root.offsetWidth, h = this.root.offsetHeight, full = taken(), gap = 6;
    const free = (x: number, y: number) => full.every((r) => x + w + gap < r.left || x - gap > r.right || y + h + gap < r.top || y - gap > r.bottom);
    let at = [(innerWidth - w) / 2, innerHeight * 0.72];
    search: for (const x of [(innerWidth - w) / 2, 12, innerWidth - w - 12]) for (let y = innerHeight - h - 12; y > 8; y -= 6) if (free(x, y)) { at = [x, y]; break search; }
    Object.assign(this.root.style, { left: `${Math.round(at[0])}px`, top: `${Math.round(at[1])}px` });
  }
}

/** How many achievements fit under the winner on a phone. */
const ROWS = 4;

/** Shows after a round who earned an achievement. It never blocks a click or tap. */
export class EarnedCard {
  private root = el("div", { id: "earned", role: "status", hidden: true });
  private timers: number[] = [];
  private list: Earned[] = [];
  constructor() { document.body.append(this.root); }

  /** Yours come first. People who did the same thing share a row. At the end of a match there can be two lists right after each other. */
  show(more: Earned[], me: string): void {
    const list = this.list = this.root.hidden ? more : [...this.list, ...more];
    const rows = new Map<string, Earned[]>();
    for (const e of [...list].sort((a, b) => +(b.player === me) - +(a.player === me))) rows.set(e.title, [...rows.get(e.title) ?? [], e]);
    const all = [...rows.values()], fits = all.length > ROWS ? ROWS - 1 : ROWS;
    this.root.replaceChildren(...all.slice(0, fits).map((who) => el("div", { className: who.some((e) => e.player === me) ? "me" : "" },
      el("span", {}, ...who.map((e) => {
        const dot = el("i", { hidden: teams.count > 0 });
        dot.style.background = COLORS[e.color];
        return el("em", {}, dot, e.player === me ? "You" : e.name);
      }), el("b", {}, who[0].title)), el("small", {}, who[0].about))), ...(all.length > fits ? [el("p", {}, `and ${all.length - fits} more`)] : []));
    this.root.hidden = false;
    this.place();
    this.clear();
    // After the sound for the winner.
    this.timers = [window.setTimeout(() => play("earned"), 900), window.setTimeout(() => this.hide(), 12_000)];
  }
  hide(): void { this.root.hidden = true; this.clear(); }
  /** Call every frame: stays right under the winner, however many lines that takes. */
  place(): void {
    if (this.root.hidden) return;
    const top = `${Math.round(Math.max(0, $("banner").getBoundingClientRect().bottom)) + 10}px`;
    if (this.root.style.top !== top) this.root.style.top = top;
  }
  private clear(): void { for (const t of this.timers.splice(0)) clearTimeout(t); }
}
