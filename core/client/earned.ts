import type { Earned } from "../shared/achievements.ts";
import { play } from "./audio.ts";
import { COLORS, teams } from "./character.ts";
import { el } from "./dom.ts";
import "./earned.css";
import { sign } from "./game-signs.ts";

/** Seconds that a popup stays. */
const POPUP = 3;
/** What a popup may not cover: everything on the screen, and the middle, where the fight is. */
function taken(): DOMRect[] {
  const half = Math.min(innerHeight, innerWidth) * 0.2;
  const all = [new DOMRect(innerWidth * 0.3, innerHeight / 2 - half, innerWidth * 0.4, half * 2)];
  for (const e of document.querySelectorAll<HTMLElement>("#hud *, #touch *, #toast.show, .act, .stick, #earned, #gh > *, .gh-row, .gh-call, .gh-versus")) {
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
  private waiting: (string | HTMLElement)[] = [];
  private duel = false;
  private timer = 0;
  constructor() { document.body.append(this.root); addEventListener("resize", () => { if (!this.root.hidden) this.place(); }); }

  show(title: string): void { this.waiting.push(title); if (!this.timer) this.next(); }
  /** A big hit can decide several duels. Keep only the latest score. */
  rival(notice: HTMLElement): void {
    this.waiting = this.waiting.filter((e) => typeof e === "string");
    this.waiting.unshift(notice);
    if (!this.timer || this.duel) { clearTimeout(this.timer); this.next(); }
  }
  /** Achievements come back on the card. Let the last duel play out. */
  end(): void {
    this.waiting = this.waiting.filter((e) => typeof e !== "string");
    if (!this.duel) { clearTimeout(this.timer); this.next(); }
  }
  clear(): void { this.waiting = []; clearTimeout(this.timer); this.next(); }
  private next(): void {
    const title = this.waiting.shift();
    this.timer = 0;
    this.root.hidden = !title;
    this.duel = title instanceof HTMLElement;
    if (!title) return;
    this.root.replaceChildren(typeof title === "string" ? el("b", {}, title) : title);
    this.place();
    if (typeof title === "string") play("earned", 0.4);
    this.timer = window.setTimeout(() => this.next(), POPUP * 1000);
  }
  /** Every game has its buttons somewhere else, so look for the lowest free place: in the middle, or else at a side. */
  private place(): void {
    const w = this.root.offsetWidth, h = this.root.offsetHeight, full = taken(), gap = 6;
    const free = (x: number, y: number) => full.every((r) => x + w + gap < r.left || x - gap > r.right || y + h + gap < r.top || y - gap > r.bottom);
    let at = [(innerWidth - w) / 2, innerHeight * 0.72];
    search: for (let y = innerHeight - h - 12; y > 8; y -= 6) for (const x of [(innerWidth - w) / 2, 12, innerWidth - w - 12]) if (free(x, y)) { at = [x, y]; break search; }
    Object.assign(this.root.style, { left: `${Math.round(at[0])}px`, top: `${Math.round(at[1])}px` });
  }
}

/** Seconds that the card stays, and how long it waits for an ending: a replay or slow motion comes first. */
const CARD = 6, WAIT = 7;
let below = 0;
/** How much of the top of the screen the card takes, in pixels. The podium stays under it, so it never covers a winner. */
export const earnedRoom = (): number => below;

/** Shows at the end who earned an achievement, in the corner next to the menu. It never blocks a click or tap. */
export class EarnedCard {
  private root = el("div", { id: "earned", role: "status", hidden: true });
  private timer = 0; private since = 0;
  private list: Earned[] = [];
  constructor() { document.body.append(this.root); addEventListener("resize", () => this.measure()); }

  /** Yours come first. People who did the same thing share a row. At the end of a match there can be two lists right after each other. */
  show(more: Earned[], me: string): void {
    const list = this.list = [...this.list, ...more];
    if (!this.since) this.since = performance.now();
    const rows = new Map<string, Earned[]>();
    for (const e of [...list].sort((a, b) => +(b.player === me) - +(a.player === me))) rows.set(e.title, [...rows.get(e.title) ?? [], e]);
    const all = [...rows.values()], fits = Math.min(innerWidth, innerHeight) < 520 ? 1 : 2;
    this.root.replaceChildren(el("i", { className: "badge" }, sign("star")), el("div", {}, ...all.slice(0, fits).map((who) => { const own = who.some((e) => e.player === me); return el("p", { className: own ? "me" : "" },
      ...who.slice(0, 3).map((e) => {
        const name = el("em", {}, e.player === me ? "You" : e.name);
        if (!teams.count) name.style.setProperty("--c", COLORS[e.color]);
        return name;
      }), el("b", {}, who[0].title), ...(own ? [el("small", {}, who[0].about)] : [])); }), ...(all.length > fits ? [el("small", {}, `and ${all.length - fits} more`)] : [])));
    this.measure();
  }
  hide(): void { clearTimeout(this.timer); this.timer = this.since = 0; this.list = []; this.root.hidden = true; below = 0; }
  /** Call every frame: the card comes together with the ending. */
  place(): void {
    if (!this.since || this.timer) return;
    const { classList } = document.body;
    if (!classList.contains("gh-over") && !classList.contains("blocks") && performance.now() - this.since < WAIT * 1000) return;
    this.root.hidden = false; this.measure();
    // After the sound for the winner.
    setTimeout(() => { if (!this.root.hidden) play("earned"); }, 900);
    this.timer = window.setTimeout(() => { this.root.hidden = true; below = 0; }, CARD * 1000);
  }
  private measure(): void { if (!this.root.hidden) below = Math.round(this.root.offsetTop + this.root.offsetHeight + 6); }
}
