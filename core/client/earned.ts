import type { Earned } from "../shared/achievements.ts";
import { play } from "./audio.ts";
import { COLORS, teams } from "./character.ts";
import { $, el } from "./dom.ts";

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
