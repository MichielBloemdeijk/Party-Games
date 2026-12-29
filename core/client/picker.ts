import "./picker.css";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";
import { icon } from "./wardrobe.ts";

export type Step = "game" | "round" | "place";
export interface Choice { id: string; name: string; about: string; /** A picture of it, or something to draw when there is none. */ image?: string; draw?: () => Node; /** Inside of a small drawing. */ sign?: string; /** What people want to know before they choose, in a few words each, like "8 rounds". */ facts?: string[] }
interface Selection { game: string; mode: string; level: string; /** Whether everybody can go to another game. */ travel: boolean }
interface Choices { modes: Choice[]; levels: Choice[] }
export type Picked = Selection & Choices;
const HEAD: Record<Step, string> = { game: "Game", round: "Round", place: "Place" };
const CHECK = '<path d="M9.300 20.500L1.800 13l3.500-3.500 4 4L18.700 4l3.500 3.500z"/>';

/**
 * What do we play? Three tabs with what is chosen now, and below them a wall of pictures that always fits on the screen.
 * Only the chosen one tells more about itself, in the bar at the bottom.
 */
export class Picker {
  readonly root = el("div", { className: "picker" });
  private content?: object;
  private step: Step = "round"; private now!: Picked; private other = ""; private fresh = true; private key = "";
  private tabs = el("div", { className: "steps" }); private wall = el("div", { className: "wall" }); private bar = el("div", { className: "tell" });
  private act: { mode(id: string): void; level(id: string): void; travel(game: string): void; done(): void };

  constructor(act: Picker["act"], private labels: Partial<Record<Step, string>> = {}) { this.act = act; this.root.append(this.tabs, this.wall, this.bar); new ResizeObserver(() => this.fit()).observe(this.wall); }
  /** Starts at the first thing that there is to choose. */
  open(): void { this.other = ""; this.key = ""; this.fresh = true; }

  // Session replaces the content object on every edit. Between edits only the selection can change from outside.
  update(content: object, selection: Selection, choices: () => Choices): void {
    const p = this.now;
    if (!this.fresh && content === this.content && p.game === selection.game &&
      p.mode === selection.mode && p.level === selection.level && p.travel === selection.travel) return;
    this.content = content;
    this.show({ ...selection, ...choices() });
  }

  private show(p: Picked): void {
    this.now = p; if (this.fresh) { this.fresh = false; this.step = p.modes.length > 1 ? "round" : p.levels.length > 1 ? "place" : "game"; }
    const steps = (["game", "round", "place"] as const).filter((s) => (s === "game" ? p.travel : s === "round" ? p.modes.length > 1 : p.levels.length > 1)); if (!steps.length) steps.push("place");
    if (!steps.includes(this.step)) this.step = steps[0];
    const key = JSON.stringify([p, this.step, this.other]); if (key === this.key) return; this.key = key;
    /* Your ship is a place to be, so it is no answer to "What do we play?", unless you are there. */ const games: Choice[] = Object.entries(GAMES).filter(([id, g]) => (id !== "ship" && !g.hidden) || id === p.game).map(([id, g]) => ({ id, name: g.name, about: g.about, image: g.image })), all = this.step === "game" ? games : this.step === "round" ? p.modes : p.levels, on = this.step === "game" ? this.other || p.game : this.step === "round" ? p.mode : p.level;
    const of = { game: games.find((g) => g.id === p.game), round: p.modes.find((m) => m.id === p.mode), place: p.levels.find((l) => l.id === p.level) };
    this.tabs.replaceChildren(...steps.map((s) => el("button", { ariaPressed: String(s === this.step), className: "pick-step" + (s === this.step ? " on" : ""), onclick: () => { menuSounds.press(); this.step = s; this.other = ""; this.show(this.now); } }, this.picture(of[s]), el("span", {}, this.labels[s] ?? HEAD[s]), el("b", {}, of[s]?.name ?? ""))));
    const had = this.wall.contains(document.activeElement);
    this.wall.dataset.step = this.step;
    this.wall.replaceChildren(...all.map((c, i) => { const b = el("button", { className: "pic" + (c.id === on ? " on" : ""), tip: { name: c.name, stats: c.facts?.join(" · "), text: c.about }, ariaLabel: [c.name, ...(c.facts ?? [])].join(", "), ariaPressed: String(c.id === on), onclick: () => { menuSounds.hover(i); if (this.step === "game") { this.other = c.id === this.now.game ? "" : c.id; this.show(this.now); } else if (this.step === "round") this.act.mode(c.id); else this.act.level(c.id); } }, this.picture(c), ...(c.sign ? [this.sign(c.sign)] : []), el("b", {}, c.name, ...(c.facts?.length ? [el("span", {}, ...c.facts.map((f) => el("u", {}, f)))] : [])), ...(c.id === on ? [icon(CHECK)] : [])); b.style.setProperty("--i", String(i)); b.dataset.id = c.id; return b; }));
    this.fit(); if (had) this.wall.querySelector<HTMLElement>(".on")?.focus({ preventScroll: true });
    const c = all.find((x) => x.id === on), last = steps.indexOf(this.step) === steps.length - 1, go = !!this.other;
    this.bar.replaceChildren(el("div", {}, el("h2", {}, c?.name ?? ""), el("p", {}, c?.about ?? "")),
      el("button", { className: "candy gold", onclick: () => { if (go) { this.act.travel(this.other); return; } menuSounds.press(); if (last || this.step === "game") this.act.done(); else { this.step = steps[steps.indexOf(this.step) + 1]; this.show(this.now); } } }, go ? "Go there" : last || this.step === "game" ? "Done" : "Next"));
  }
  private picture(c?: Choice): HTMLElement { return el("i", {}, ...(c?.image ? [el("img", { src: c.image, alt: "", decoding: "async" })] : c?.draw ? [c.draw()] : [])); }
  private sign(inner: string): HTMLElement { return el("em", { innerHTML: `<svg viewBox="0 0 24 24">${inner}</svg>` }); }
  /** As many columns as give the largest cards that all fit. Very many cards on a small screen scroll. */
  private fit(): void {
    const n = this.wall.childElementCount, W = this.wall.clientWidth - 16, H = this.wall.clientHeight - 20, gap = Math.max(9, Math.min(20, W * 0.012)); if (!n || W < 50 || H < 50) return;
    let best = 0, cols = 1; for (let k = 1; k <= n; k++) { const rows = Math.ceil(n / k), w = Math.min((W - (k - 1) * gap) / k, ((H - (rows - 1) * gap) / rows) * 1.6); if (w > best + 1) { best = w; cols = k; } }
    const least = Math.min(W / 2 - gap, W < 700 ? 104 : 150); if (best < least) { cols = Math.max(2, Math.floor((W + gap) / (least + gap))); best = (W - (cols - 1) * gap) / cols; }
    this.wall.style.setProperty("--w", `${Math.floor(Math.min(best, 460))}px`); this.wall.style.setProperty("--gap", `${gap}px`); this.wall.style.gridTemplateColumns = `repeat(${cols}, var(--w))`;
  }
}
