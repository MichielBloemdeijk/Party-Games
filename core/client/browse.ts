import "./browse.css";
import type { Overview } from "../shared/game.ts";
import { el, setText } from "./dom.ts";
import { GAMES, count, roundImage } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";
import { MACHINES } from "./places.ts";
import { save, saved } from "./player.ts";
import type { Way } from "./steer.ts";
import { LEFT, icon } from "./wardrobe.ts";

/** Something to play from the menu: a big game, or one round of a collection. */
export interface Pick { /** How it is remembered. */ key: string; /** Its room, to see who is there. */ room: string; name: string; about: string; image: string; href: string }
interface Group { name: string; say: string; picks: Pick[]; /** The last tile, for whoever can't choose. */ extra: Extra }
interface Extra { name: string; about: string; image: string; act(): void }
interface Doing { /** The machine with this one comes to the front. */ show(list: Pick[], i: number, at: boolean): void; enter(p: Pick): void; party(): void; back(): void }

const small = Object.keys(GAMES).filter((id) => GAMES[id].collection && !GAMES[id].hidden);
const BIG: Pick[] = MACHINES.map((id) => ({ key: id, room: id, name: GAMES[id].name, about: GAMES[id].about ?? "", image: GAMES[id].image, href: GAMES[id].href }));
/** The lobby opens with this one on the card. */
const SMALL: Pick[] = small.flatMap((id) => Object.entries(GAMES[id].rounds ?? {}).map(([mode, r]) => ({ key: `${id}/${mode}`, room: id, name: r.name, about: r.about ?? "", image: roundImage(`${id}/${mode}`), href: `${GAMES[id].href}${GAMES[id].href.includes("?") ? "&" : "?"}play=${mode}` })));

/** Every game at once in two groups, and the one that you point at large next to them. */
export class Browser {
  readonly root: HTMLElement;
  private groups: Group[]; private group = 0; private at = [0, 0];
  private tabs: HTMLButtonElement[]; private people: HTMLElement[];
  private tiles: HTMLElement[] = []; private extra!: HTMLButtonElement;
  private shelf = el("div", { className: "cards" });
  private name = el("h1"); private about = el("p"); private busy = el("p", { className: "busy" }); private cover = el("img", { alt: "", className: "large" });
  private play = el("a", { className: "candy gold play", onclick: (e: MouseEvent) => this.follow(e, this.pick) }, "Play");
  private now: Overview | null = null; private turning = 0;

  constructor(private readonly on: Doing) {
    this.groups = [
      { name: "Big games", say: "Longer matches", picks: BIG, extra: { name: "Can't choose?", about: "Party: you all vote", image: GAMES.party?.image ?? "", act: () => on.party() } },
      { name: "Minigames", say: "About a minute each", picks: SMALL, extra: { name: "Surprise me", about: "Any minigame", image: GAMES[small[0]]?.image ?? "", act: () => this.surprise() } },
    ].filter((g) => g.picks.length);
    const before = saved("machine");
    this.groups.forEach((g, i) => { const k = g.picks.findIndex((p) => p.key === before); if (k >= 0) { this.group = i; this.at[i] = k; } });
    this.people = this.groups.map(() => el("i"));
    this.tabs = this.groups.map((g, i) => el("button", { className: "set", onclick: () => { if (i === this.group) return; menuSounds.press(); this.turnTo(i); } }, el("b", {}, g.name), el("small", {}, g.say), this.people[i]));
    this.root = el("section", { className: "free" },
      el("header", {}, el("button", { className: "candy round back", ariaLabel: "Back", tip: "Main menu", onclick: () => on.back() }, icon(LEFT)), el("nav", { className: "sets" }, ...this.tabs)),
      this.shelf, el("div", { className: "chosen" }, this.cover, el("div", { className: "about" }, this.name, this.about, this.busy), this.play));
    this.fill();
    addEventListener("resize", () => this.pave());
  }
  private get list(): Pick[] { return this.groups[this.group].picks; }
  private get pick(): Pick { return this.list[this.at[this.group]]; }
  /** Where the arrow keys start. */
  get first(): HTMLElement { return this.tiles[this.at[this.group]]; }

  /** The page came into view. */
  open(): void { this.pave(); this.choose(this.at[this.group], true); this.first.scrollIntoView({ block: "nearest" }); this.first.focus({ preventScroll: true }); }
  /** The machines moved by hand. */
  step(steps: number, go: boolean): void { if (go) this.on.enter(this.pick); else { const n = this.list.length; this.choose((((this.at[this.group] + steps) % n) + n) % n); this.first.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }
  news(now: Overview | null): void {
    this.now = now;
    const there = (p: Pick) => now?.games[p.room]?.people ?? 0;
    this.groups.forEach((g, i) => { const n = g.picks === SMALL ? small.reduce((a, id) => a + (now?.games[id]?.people ?? 0), 0) : g.picks.reduce((a, p) => a + there(p), 0); setText(this.people[i], n ? String(n) : ""); });
    // Nobody knows from here which minigame it is, so the tab says it for all of them.
    if (this.list === BIG) this.tiles.forEach((t, i) => { const n = there(BIG[i]); setText(t.querySelector("i")!, n ? count(n) : ""); });
    this.state();
  }
  private state(): void {
    const g = this.now?.games[this.pick.room], playing = g?.phase === "playing" || g?.phase === "countdown";
    setText(this.busy, !this.now ? "" : !g ? "Not running on this computer" : g.people ? `${count(g.people)} ${this.list === SMALL ? `in ${GAMES[this.pick.room].name} now, join them` : playing ? "playing now" : "in the lobby"}` : "");
  }

  /** To the group next to this one. */
  turn(d: -1 | 1): boolean { const i = this.group + d; if (!this.tabs[i]) return false; const there = this.root.contains(document.activeElement); menuSounds.press(); this.turnTo(i); if (there) (this.tabs.includes(document.activeElement as HTMLButtonElement) ? this.tabs[i] : this.first).focus({ preventScroll: true }); return true; }
  /** Left and right on the names of the groups go to the other one, where the nearest button would be a game. Up from the first row goes to them, and down goes back to the one you chose. */
  way(w: Way): boolean {
    const now = document.activeElement as HTMLElement, i = this.tiles.indexOf(now);
    if (w === "up" && i >= 0 && i < this.columns) { this.tabs[this.group].focus({ preventScroll: true }); return true; }
    if (!this.tabs.includes(now as HTMLButtonElement)) return false;
    if (w === "down") { this.first.focus({ preventScroll: true }); this.first.scrollIntoView({ block: "nearest" }); return true; }
    return w === "left" ? this.turn(-1) : w === "right" && (this.turn(1) || true);
  }
  private turnTo(i: number): void { this.group = i; this.fill(); this.pave(); this.shelf.scrollTop = 0; this.choose(this.at[i]); this.first.scrollIntoView({ block: "nearest" }); this.news(this.now); }
  /** The first click or tap chooses, so the way to Play may lead over other games. The second one starts. */
  private fill(): void {
    const g = this.groups[this.group];
    this.tabs.forEach((t, i) => { t.classList.toggle("on", i === this.group); t.ariaPressed = String(i === this.group); });
    this.root.dataset.group = this.list === SMALL ? "small" : "big";
    this.tiles = g.picks.map((p, i) => {
      const a = el("a", { className: "game", href: p.href, tip: { name: p.name, text: p.about }, onclick: (e: MouseEvent) => { if (i === this.at[this.group]) this.follow(e, p); else if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); this.choose(i); } } }, el("img", { src: p.image, alt: "" }), el("i"), el("b", {}, p.name));
      a.style.animationDelay = `${Math.min(i, 14) * 18}ms`;
      a.onpointerenter = (e) => { if (e.pointerType === "mouse") menuSounds.hover(i % 8); };
      a.onfocus = () => { if (document.body.classList.contains("steered")) this.choose(i); };
      return a;
    });
    this.extra = el("button", { className: "game extra", onclick: () => { menuSounds.press(); g.extra.act(); } }, el("img", { src: g.extra.image, alt: "" }), el("b", {}, g.extra.name), el("span", {}, g.extra.about));
    this.shelf.replaceChildren(...this.tiles, this.extra);
  }
  private get columns(): number { return getComputedStyle(this.shelf).gridTemplateColumns.split(" ").length; }
  /** The last tile takes what is left of its row, so the rows are always full. */
  private pave(): void {
    const cols = this.columns, left = this.tiles.length % cols;
    this.extra.style.gridColumn = `span ${cols - left}`;
  }
  private choose(i: number, quiet = false): void {
    const other = i !== this.at[this.group] || this.name.textContent !== this.list[i].name; this.at[this.group] = i;
    this.tiles.forEach((t, k) => t.classList.toggle("on", k === i));
    const p = this.pick, list = this.list; save("machine", p.key);
    // The arrow keys may pass many of them on their way. The machines only turn when they stop.
    clearTimeout(this.turning); if (quiet) this.on.show(list, i, true); else this.turning = window.setTimeout(() => this.on.show(list, i, false), 70);
    if (!other) return;
    if (!quiet) menuSounds.hover(i % 8);
    setText(this.name, p.name); setText(this.about, p.about); this.play.href = p.href; this.cover.src = p.image; this.state();
    if (!quiet) for (const e of [this.name, this.about]) { e.getAnimations().forEach((a) => a.cancel()); e.animate([{ opacity: 0, transform: "translateX(34px) skewX(-8deg)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,1.5,.4,1)" }); }
  }
  private follow(e: MouseEvent, p: Pick): void { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); this.on.enter(p); }
  private surprise(): void { const n = this.list.length, i = (this.at[this.group] + 1 + Math.floor(Math.random() * (n - 1))) % n; this.choose(i); this.on.enter(this.pick); }
}
