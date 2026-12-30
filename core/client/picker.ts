import "./picker.css";
import { Browser, isSmall } from "./browse.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";
import { fixName, splitBar, type Clash, type Sides } from "./split-bar.ts";
import { icon } from "./wardrobe.ts";

export type Step = "game" | "round" | "place";
export interface Choice { id: string; name: string; about: string; /** A picture of it, or something to draw when there is none. */ image?: string; draw?: () => Node; /** Inside of a small drawing. */ sign?: string; /** What people want to know before they choose, in a few words each, like "8 rounds". */ facts?: string[] }
interface Selection { game: string; mode: string; level: string; /** Whether everybody can go to another game. */ travel: boolean; /** The teams that are chosen, and what goes with them. */ sides: Sides; /** During a match. */ live: boolean; /** Where to choose again, because it does not go with the teams. */ wrong?: Step }
interface Choices { modes: Choice[]; levels: Choice[] }
export type Picked = Selection & Choices;
const HEAD: Record<Step, string> = { game: "Game", round: "Round", place: "Place" };
const CHECK = '<path d="M9.300 20.500L1.800 13l3.500-3.500 4 4L18.700 4l3.500 3.500z"/>';

/**
 * What do we play? Three tabs with what is chosen now, and below them a wall of pictures that always fits on the screen.
 * The games are the same screen as in the main menu: browse.ts.
 * Only the chosen one tells more about itself, in the bar at the bottom.
 */
export class Picker {
  readonly root = el("div", { className: "picker" });
  private content?: object;
  private step: Step = "round"; private now!: Picked; private fresh = true; private came = false; /** The same screen as in the main menu. */ private browser?: Browser; private key = "";
  private tabs = el("div", { className: "steps pad-tabs" }); private buttons: Partial<Record<Step, HTMLButtonElement>> = {}; private wall = el("div", { className: "wall" }); private bar = el("div", { className: "tell" }); private teams = el("div", { className: "sides" }); /** A card that does not go with the teams, and that somebody wants to know more about. */ private asked = "";
  private act: { mode(id: string): void; level(id: string): void; /** Everybody goes to another game, and maybe to one round of it. */ travel(game: string, mode?: string): void; /** Other teams, and maybe what somebody wants to play with those. */ split(split: number, more?: { mode?: string; level?: string }): void; done(): void };

  constructor(act: Picker["act"], private labels: Partial<Record<Step, string>> = {}) { this.act = act; this.root.append(this.tabs, this.teams, this.wall, this.bar); new ResizeObserver(() => this.fit()).observe(this.wall); }
  /** Starts at the first thing that there is to choose. Whoever just came to this game has chosen that already. */
  open(came = false, step?: Step): void { this.key = this.asked = ""; this.fresh = true; this.came = came; this.want = step; }
  private want?: Step;
  /** Where the keys start. */
  get first(): HTMLElement | null { return this.step === "game" && this.browser ? this.browser.first : this.wall.querySelector<HTMLElement>(".on"); }
  /** All games, when the keys steer those. */
  get games(): Browser | undefined { return this.step === "game" ? this.browser : undefined; }

  // Session replaces the content object on every edit. Between edits only the selection can change from outside.
  update(content: object, selection: Selection, choices: () => Choices): void {
    const p = this.now;
    if (!this.fresh && content === this.content && p.game === selection.game &&
      p.mode === selection.mode && p.level === selection.level && p.travel === selection.travel && p.sides.split === selection.sides.split && p.live === selection.live) return;
    this.content = content;
    this.show({ ...selection, ...choices() });
  }

  private show(p: Picked): void {
    this.now = p; if (this.fresh) { this.fresh = false; this.step = p.wrong ?? this.want ?? ( p.travel && !this.came ? "game" : p.modes.length > 1 ? "round" : p.levels.length > 1 ? "place" : "game"); }
    // Every round of a collection stands between the games, so it is no step of its own.
    const little = p.travel && isSmall(p.game);
    const steps = (["game", "round", "place"] as const).filter((s) => (s === "game" ? p.travel : s === "round" ? p.modes.length > 1 && !little : p.levels.length > 1)); if (!steps.length) steps.push("place");
    if (!steps.includes(this.step)) this.step = steps[0];
    const key = JSON.stringify([{ ...p, sides: p.sides.id }, this.step, this.asked]); if (key === this.key) return; this.key = key;
    const game = GAMES[p.game], round = p.modes.find((m) => m.id === p.mode), all = this.step === "round" ? p.modes : p.levels, on = this.step === "round" ? p.mode : p.level;
    const clash = (s: Step, id: string): Clash | undefined => (s === "round" ? p.sides.mode(id) : s === "place" ? p.sides.level(id, p.mode) : undefined);
    if (!all.some((c) => c.id === this.asked && clash(this.step, c.id))) this.asked = "";
    // Whoever goes through it with keys stays on the same button.
    const held = [...this.teams.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement);
    this.teams.replaceChildren(splitBar(p.sides, true, (n) => this.act.split(n))); if (held >= 0) this.teams.querySelectorAll("button")[held]?.focus({ preventScroll: true });
    const of = { game: little && round ? round : { id: p.game, name: game.name, about: game.about, image: game.image }, round, place: p.levels.find((l) => l.id === p.level) };
    // The buttons stay, because a click on one that is replaced while it is pressed does nothing.
    const tabs = steps.map((s) => (this.buttons[s] ??= el("button", { onclick: () => { menuSounds.press(); this.step = s; this.show(this.now); } })));
    steps.forEach((s, i) => { const b = tabs[i]; b.className = "pick-step" + (s === this.step ? " on" : "") + (clash(s, s === "round" ? p.mode : p.level) ? " clash" : ""); b.ariaPressed = String(s === this.step); b.replaceChildren(this.picture(of[s]), el("span", {}, this.labels[s] ?? HEAD[s]), el("b", {}, of[s]?.name ?? "")); });
    if (tabs.length !== this.tabs.childElementCount || tabs.some((b, i) => b !== this.tabs.children[i])) this.tabs.replaceChildren(...tabs);
    const next = () => { menuSounds.press(); const s = steps[steps.indexOf(this.step) + 1]; if (!s) { this.act.done(); return; } this.step = s; this.show(this.now); }, last = steps.indexOf(this.step) === steps.length - 1;
    this.root.dataset.step = this.step; this.wall.hidden = this.bar.hidden = this.step === "game";
    if (this.step === "game") { this.browse(little ? `${p.game}/${p.mode}` : p.game, last, next); return; }
    this.browser?.root.remove();
    const had = this.wall.contains(document.activeElement);
    this.wall.dataset.step = this.step;
    this.wall.replaceChildren(...all.map((c, i) => { const no = clash(this.step, c.id), facts = no ? [no.who] : c.facts ?? [], b = el("button", { className: "pic" + (c.id === on ? " on" : "") + (no ? " off" : "") + (c.id === this.asked ? " asked" : ""), tip: { name: c.name, stats: facts.join(" · "), text: no?.why ?? c.about }, ariaLabel: [c.name, ...facts].join(", "), ariaPressed: String(c.id === on), onclick: () => { menuSounds.hover(i); this.asked = no ? c.id : ""; if (no || c.id === on) this.show(this.now); else if (this.step === "round") this.act.mode(c.id); else this.act.level(c.id); } }, this.picture(c), ...(c.sign ? [this.sign(c.sign)] : []), el("b", {}, c.name, ...(facts.length ? [el("span", {}, ...facts.map((f) => el("u", {}, f)))] : [])), ...(c.id === on ? [icon(CHECK)] : [])); b.style.setProperty("--i", String(i)); b.dataset.id = c.id; return b; }));
    this.fit(); if (had) this.wall.querySelector<HTMLElement>(".on")?.focus({ preventScroll: true });
    const c = all.find((x) => x.id === (this.asked || on)), no = c && clash(this.step, c.id);
    // Not chosen yet: first say what it needs, with one button that does that.
    if (c && no) { this.bar.replaceChildren(el("div", {}, el("h2", {}, c.name), el("p", {}, `${no.why} Pick another one, or change the teams.`)), el("button", { className: "candy gold", onclick: () => { menuSounds.press(); this.act.split(no.fix, c.id === on ? {} : { [this.step === "round" ? "mode" : "level"]: c.id }); } }, fixName(no.fix))); return; }
    this.bar.replaceChildren(el("div", {}, el("h2", {}, c?.name ?? ""), el("p", {}, c?.about ?? "")), el("button", { className: "candy gold", onclick: next }, last ? "Done" : "Next"));
  }
  /** Everything there is to play, just as in the main menu. Only the large button brings everybody there. */
  private browse(here: string, last: boolean, next: () => void): void {
    const go = (p: { key: string; room: string }) => { const mode = p.key.split("/")[1]; if (p.key === this.here) this.next(); else if (mode && p.room === this.now.game) { menuSounds.press(); this.act.mode(mode); this.next(); } else this.act.travel(p.room, mode); };
    this.next = next; this.here = here; this.last = last;
    if (this.browser) this.browser.mark(here); else this.browser = new Browser({ enter: go, button: (p) => (p.key === this.here ? (this.last ? "Done" : "Next") : p.key.includes("/") && p.room === this.now.game ? "Choose" : "Go there") }, here);
    // There is only one, however often somebody looks.
    if (!this.browser.root.isConnected) this.root.append(this.browser.root);
    this.browser.open();
  }
  private here = ""; private last = true; private next = () => {};
  private picture(c?: Choice): HTMLElement { return el("i", {}, ...(c?.image ? [el("img", { src: c.image, alt: "", decoding: "async" })] : c?.draw ? [c.draw()] : [])); }
  private sign(inner: string): HTMLElement { return el("em", { innerHTML: `<svg viewBox="0 0 24 24">${inner}</svg>` }); }
  /** As many columns as give the largest cards that all fit. Very many cards on a small screen scroll. */
  private fit(): void {
    const n = this.wall.childElementCount, W = this.wall.clientWidth - 16, H = this.wall.clientHeight - 20, gap = Math.max(9, Math.min(20, W * 0.012)); if (!n || W < 50 || H < 50) return;
    let best = 0, cols = 1; for (let k = 1; k <= n; k++) { const rows = Math.ceil(n / k), w = Math.min((W - (k - 1) * gap) / k, ((H - (rows - 1) * gap) / rows) * 1.6); if (w > best + 1) { best = w; cols = k; } }
    const least = Math.min(W / 2 - gap, W < 700 ? 104 : 136); if (best < least) { cols = Math.max(2, Math.floor((W + gap) / (least + gap))); best = (W - (cols - 1) * gap) / cols; }
    this.wall.style.setProperty("--w", `${Math.floor(Math.min(best, 460))}px`); this.wall.style.setProperty("--gap", `${gap}px`); this.wall.style.gridTemplateColumns = `repeat(${cols}, var(--w))`;
  }
}
