import "./picker.css";
import { choice } from "./lobby.ts";
import { el } from "./dom.ts";
import { GAMES, MACHINES, count, isSmall, overview, roundImage, smallGames } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";
import { icon } from "./wardrobe.ts";

export type Step = "game" | "round" | "place";
export interface Choice { id: string; name: string; about: string; /** A picture of it, or something to draw when there is none. */ image?: string; draw?: () => Node; /** Inside of a small drawing. */ sign?: string; /** What people want to know before they choose, in a few words each, like "8 rounds". */ facts?: string[] }
interface Selection {
  game: string; /** The card that is chosen. */ mode: string; /** Empty: the game chooses. */ level: string;
  /** Whether everybody can go to another game. */ travel: boolean; /** Whoever may not choose can still look at everything. */ may: boolean; host: string;
  /** Short or long, when this mode has both. */ long?: { all: [id: string, name: string][]; on: string };
}
interface Lists { modes: Choice[]; levels: Choice[]; /** May the game choose the place? */ random: boolean }
interface Act { mode(id: string): void; level(id: string): void; random(): void; long(id: string): void; /** Everybody goes to another game, and maybe to one round of it. */ travel(game: string, mode?: string): void; done(): void }
const HEAD: Record<Step, string> = { game: "Game", round: "Mode", place: "Map" };
const CHECK = '<path d="M9.300 20.500L1.800 13l3.500-3.500 4 4L18.700 4l3.500 3.500z"/>';
export const DICE = '<path fill-rule="evenodd" d="M5 1.500h14A3.500 3.500 0 0 1 22.500 5v14a3.500 3.500 0 0 1-3.500 3.500H5A3.500 3.500 0 0 1 1.500 19V5A3.500 3.500 0 0 1 5 1.500zM7.300 5a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600zM16.700 5a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600zM12 9.700a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600zM7.300 14.400a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600zM16.700 14.400a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600z"/>';

/** What do we play? One list at a time: the game, then the mode, then the map. One click chooses and goes on, and the last one closes. The line at the bottom tells about what you point at. */
export class Picker {
  readonly root = el("div", { className: "picker" });
  private content?: object; private step: Step = "round"; private now!: Selection & Lists; private fresh = true; private came = false; private want?: Step; private key = "";
  private tabs = el("div", { className: "steps pad-tabs" }); private buttons: Partial<Record<Step, HTMLButtonElement>> = {}; private wall = el("div", { className: "wall" });
  private name = el("h2"); private about = el("p"); private long = el("div", { className: "long" }); private bar: HTMLElement; /** Which of several matches this is about. The menu fills it. */ readonly plan = el("div", { className: "plan" });
  /** Whoever may not choose looks at this one. */ private looked = ""; /** Where other people are playing. */ private there: Record<string, number> = {};

  constructor(private act: Act, private labels: Partial<Record<Step, string>> = {}) {
    this.bar = el("div", { className: "tell" }, el("div", {}, this.name, this.about), this.long, this.plan, el("button", { className: "candy gold", onclick: () => { menuSounds.press(); this.act.done(); } }, "Done"));
    this.root.append(this.tabs, this.wall, this.bar); new ResizeObserver(() => this.fit()).observe(this.wall);
  }
  /** Starts at the first thing that there is to choose. Whoever just came to this game has chosen that already. */
  open(came = false, step?: Step): void { this.key = this.looked = ""; this.fresh = true; this.came = came; this.want = step;
    void overview().then((o) => { this.there = Object.fromEntries(Object.entries(o?.games ?? {}).map(([id, g]) => [id, g.people])); if (this.step === "game" && this.root.isConnected && !this.fresh) { this.key = ""; this.show(this.now); } });
  }
  /** Where the keys start. */
  get first(): HTMLElement | null { return this.wall.querySelector<HTMLElement>(".on") ?? this.wall.querySelector("button"); }

  // Session replaces the content object on every edit. Between edits only the selection can change from outside.
  update(content: object, now: Selection, lists: () => Lists): void {
    const p = this.now, same = !this.fresh && content === this.content && p.game === now.game && p.mode === now.mode && p.level === now.level && p.travel === now.travel && p.may === now.may && p.host === now.host && p.long?.on === now.long?.on;
    if (same) return; this.content = content; this.show({ ...now, ...lists() });
  }
  private get steps(): Step[] {
    const p = this.now;
    // Every round of a collection stands between the games, so it is no step of its own.
    return (["game", "round", "place"] as const).filter((s) => (s === "game" ? p.travel : s === "round" ? p.modes.length > 1 && !(p.travel && isSmall(p.game)) : p.levels.length > 1));
  }
  private next(): void { const all = this.steps, s = all[all.indexOf(this.step) + 1]; if (s) { this.step = s; this.show(this.now); } else this.act.done(); }

  private show(p: Selection & Lists): void {
    this.now = p; const steps = this.steps;
    if (this.fresh) { this.fresh = false; this.step = this.want ?? (this.came ? "round" : "game"); }
    if (!steps.includes(this.step)) this.step = steps[this.came ? steps.length - 1 : 0] ?? "round";
    const key = JSON.stringify([p, this.step, this.looked]); if (key === this.key) return; this.key = key;
    const game = GAMES[p.game], mode = p.modes.find((m) => m.id === p.mode), little = p.travel && isSmall(p.game);
    const of: Record<Step, Choice | undefined> = { game: little && mode ? mode : { id: p.game, name: game.name, about: game.about, image: game.image }, round: mode, place: p.levels.find((l) => l.id === p.level) ?? (p.random ? this.dice(p.levels) : undefined) };
    // The buttons stay, because a click on one that is replaced while it is pressed does nothing.
    const tabs = steps.map((s) => (this.buttons[s] ??= el("button", { onclick: () => { menuSounds.press(); this.step = s; this.looked = ""; this.show(this.now); } })));
    steps.forEach((s, i) => { const b = tabs[i]; b.className = "pick-step" + (s === this.step ? " on" : ""); b.ariaPressed = String(s === this.step); b.replaceChildren(this.picture(of[s]), el("span", {}, this.labels[s] ?? HEAD[s]), el("b", {}, of[s]?.name ?? "")); });
    if (tabs.length !== this.tabs.childElementCount || tabs.some((b, i) => b !== this.tabs.children[i])) this.tabs.replaceChildren(...tabs); this.tabs.hidden = steps.length < 2;
    const had = this.wall.contains(document.activeElement), old = this.wall.dataset.step; this.root.dataset.step = this.wall.dataset.step = this.step;
    this.wall.replaceChildren(...(this.step === "game" ? this.gameList(little ? `${p.game}/${p.mode}` : p.game) : this.step === "round" ? p.modes.map((c, i) => this.tile(c, i, c.id === p.mode, () => this.act.mode(c.id)))
      : [...(p.random ? [this.dice(p.levels)] : []), ...p.levels].map((c, i) => this.tile(c, i, c.id === p.level, () => (c.id ? this.act.level(c.id) : this.act.random())))));
    this.fit(); if (had) this.first?.focus({ preventScroll: true }); if (had || old !== this.step) this.first?.scrollIntoView({ block: "nearest" });
    this.tell(this.at(this.looked) ?? of[this.step]);
    this.long.replaceChildren(...(this.step === "round" && p.long ? [choice("How long", p.long.all, p.long.on, p.may, (id) => this.act.long(id))] : []));
  }
  private at(id: string): Choice | undefined { return id ? [...this.now.modes, ...this.now.levels, ...this.games().flatMap(([, l]) => l)].find((c) => c.id === id) : undefined; }
  private tell(c?: Choice): void { this.name.textContent = c?.name ?? ""; this.about.textContent = !this.now.may && this.looked ? `${c?.about ?? ""} Only ${this.now.host} can choose.`.trim() : c?.about ?? ""; }
  private dice(levels: Choice[]): Choice { return { id: "", name: "Random", about: `Another one of these ${levels.length} every time.`, draw: () => icon(DICE) }; }

  private tile(c: Choice, i: number, on: boolean, choose: () => void): HTMLElement {
    const facts = c.facts ?? [], look = () => this.tell(c);
    const b = el("button", { className: "pic" + (on ? " on" : "") + (c.id && c.id === this.looked ? " asked" : "") + (c.id ? "" : " dice"), ariaLabel: [c.name, ...facts].join(", "), ariaPressed: String(on), onclick: () => {
      menuSounds.hover(i % 8); if (!this.now.may) { this.looked = c.id; this.show(this.now); return; }
      if (!on) choose(); this.next();
    } }, this.picture(c), ...(c.sign ? [el("em", { innerHTML: `<svg viewBox="0 0 24 24">${c.sign}</svg>` })] : []), el("b", {}, c.name, ...(facts.length ? [el("span", {}, ...facts.map((f) => el("u", {}, f)))] : [])), ...(on ? [icon(CHECK)] : []));
    b.onpointerenter = b.onfocus = look; b.style.setProperty("--i", String(i % 24)); b.dataset.id = c.id; return b;
  }
  private games(): [string, Choice[]][] {
    const card = (id: string): Choice => ({ id, name: GAMES[id].name, about: GAMES[id].about, image: GAMES[id].image, facts: id !== this.now.game && this.there[id] ? [count(this.there[id])] : [] }), there = (id: string) => GAMES[id] && !GAMES[id].hidden, here = this.now.game;
    const evening = ["party", "war"].filter(there), big = MACHINES.filter(there); if (!evening.includes(here) && !big.includes(here) && !isSmall(here)) big.unshift(here);
    const little = smallGames().flatMap((id) => Object.entries(GAMES[id].rounds ?? {}).map(([mode, r]): Choice => ({ id: `${id}/${mode}`, name: r.name, about: r.about ?? "", image: roundImage(`${id}/${mode}`) })));
    return ([["Whole evening", evening.map(card)], ["Big games", big.map(card)], ["Minigames", little]] as [string, Choice[]][]).filter(([, l]) => l.length);
  }
  /** Every game that there is. Another game than this one takes everybody along at once. */
  private gameList(here: string): HTMLElement[] {
    let i = 0;
    const go = (id: string) => { const [game, mode] = id.split("/"); if (game === this.now.game && mode) this.act.mode(mode); else this.act.travel(game, mode); };
    return this.games().flatMap(([name, list]) => [el("h3", {}, name), ...list.map((c) => { const t = this.tile(c, i++, c.id === here, () => go(c.id)); if (c.id !== here && !c.id.startsWith(`${this.now.game}/`)) { const old = t.onclick!; t.onclick = (e) => { if (this.now.may) { menuSounds.press(); go(c.id); } else old.call(t, e); }; } return t; }),
      ...(name === "Minigames" && list.length > 3 && this.now.may ? [this.surprise(list, here, i++, go)] : [])]);
  }
  private surprise(list: Choice[], here: string, i: number, go: (id: string) => void): HTMLElement {
    const c: Choice = { id: "", name: "Surprise me", about: "Any minigame.", draw: () => icon(DICE) }, b = this.tile(c, i, false, () => {});
    b.onclick = () => { menuSounds.press(); const others = list.filter((g) => g.id !== here); go(others[Math.floor(Math.random() * others.length)].id); if (this.now.game === here.split("/")[0]) this.next(); }; return b;
  }
  private picture(c?: Choice): HTMLElement { return el("i", {}, ...(c?.image ? [el("img", { src: c.image, alt: "", decoding: "async" })] : c?.draw ? [c.draw()] : [])); }
  /** As many columns as give the largest cards that all fit. Very many cards, and those on a small screen, scroll. */
  private fit(): void {
    const n = this.wall.querySelectorAll(".pic").length, W = this.wall.clientWidth - 16, H = this.wall.clientHeight - 20, gap = Math.max(9, Math.min(20, W * 0.012)); if (!n || W < 50 || H < 50) return;
    let best = 0, cols = 1; const heads = this.wall.querySelectorAll("h3").length;
    if (!heads) for (let k = 1; k <= n; k++) { const rows = Math.ceil(n / k), w = Math.min((W - (k - 1) * gap) / k, ((H - (rows - 1) * gap) / rows) * 1.6); if (w > best + 1) { best = w; cols = k; } }
    const least = Math.min(W / 2 - gap, W < 700 ? 150 : 172); if (best < least) { cols = Math.max(2, Math.floor((W + gap) / (least + gap))); best = (W - (cols - 1) * gap) / cols; }
    this.wall.style.setProperty("--w", `${Math.floor(Math.min(best, heads ? 230 : 380))}px`); this.wall.style.setProperty("--gap", `${gap}px`); this.wall.style.gridTemplateColumns = `repeat(${cols}, var(--w))`;
  }
}
