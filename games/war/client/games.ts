import { el, setText } from "../../../core/client/dom.ts";
import { GAMES, roundImage } from "../../../core/client/games.ts";
import { gameName } from "../../../core/client/long.ts";
import { menuSounds } from "../../../core/client/menu-sounds.ts";
import { bigTurn } from "../spec.ts";
import { SetupPart, type Setup } from "./setup.ts";
import "./games.css";

/** Every round of every game that people can find, the same list as in RoundTrip. */
const all = Object.entries(GAMES).filter(([, g]) => !g.table && !g.hidden).flatMap(([id, g]) => Object.entries(g.rounds ?? {}).map(([mode, r]) => ({ id: `${id}/${mode}`, big: !!r.big })));
const LISTS = [["Small games", all.filter((g) => !g.big)], ["Big games", all.filter((g) => g.big)]] as const;
interface Choice { without: string; bigGames: number; turns: number }
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** The host sets up the war: how long it is and what is in it, which games take part, and how many turns of a chapter have a big one. While a war goes on only the games can change. */
export class GamesWindow {
  /** For the lobby and the menu of the war. */
  readonly button = el("button", { className: "candy", onclick: () => { menuSounds.press(); this.open(); } });
  readonly hint = el("p", { className: "note2" });
  private title = el("h2"); private setup: SetupPart;
  private turns = el("div", { className: "wg-turns", ariaHidden: "true" }); private ratio = el("b", { role: "status" });
  private less = el("button", { ariaLabel: "Fewer big games", onclick: () => this.often(-1) }, "−"); private more = el("button", { ariaLabel: "More big games", onclick: () => this.often(1) }, "+");
  private lists = LISTS.map(([name, games]) => {
    const count = el("small"), every = el("button", { onclick: () => { menuSounds.press(); this.set(games.map((g) => g.id), true); } }, "All on");
    const tiles = games.map((g) => el("button", { className: "wg-game", onclick: () => this.flip(g.id) }, el("img", { src: roundImage(g.id), alt: "", loading: "lazy" }), el("span", {}, gameName(g.id)), el("i")));
    return { games, count, every, tiles, box: el("section", {}, el("header", {}, el("h3", {}, name), count, every), el("div", { className: "wg-list" }, ...tiles)) };
  });
  private readonly root = el("dialog", { className: "war-games", },
    el("header", {}, this.title, el("button", { className: "candy small", onclick: () => { menuSounds.back(); this.root.close(); } }, "Done")),
    el("div", { className: "wg-body" }, el("section", { className: "wg-ratio" }, el("h3", {}, "One chapter"), this.turns, el("div", { className: "wg-step" }, this.less, this.ratio, this.more)), ...this.lists.map((l) => l.box)));
  private now: Choice = { without: "", bigGames: 1, turns: 6 };
  private edit: (key: "without" | "bigGames", value: string | number) => void;
  constructor(edit: (key: "without" | "bigGames", value: string | number) => void, change: (changes: Partial<Setup>, own: boolean) => void) {
    this.edit = edit; this.setup = new SetupPart(change); this.root.querySelector(".wg-body")!.prepend(this.setup.root); document.body.append(this.root);
    // Shortcuts of the war stay out of it.
    this.root.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
  }
  private get out(): Set<string> { return new Set(this.now.without.split(",").map((g) => g.trim()).filter(Boolean)); }
  private often(by: number): void { menuSounds.press(); this.edit("bigGames", Math.max(0, Math.min(this.now.turns, Math.min(this.now.turns, this.now.bigGames) + by))); }
  private set(games: string[], on: boolean): void { const out = this.out; for (const g of games) if (on) out.delete(g); else out.add(g); this.edit("without", [...out].join(",")); }
  private flip(id: string): void {
    const out = this.out, list = this.lists.find((l) => l.games.some((g) => g.id === id))!, on = !out.has(id);
    // One of each kind always stays, or there is nothing to play.
    if (on && list.games.filter((g) => !out.has(g.id)).length < 2) { menuSounds.back(); return; }
    menuSounds.press(); this.set([id], !on);
  }
  open(): void { if (!this.root.open) this.root.showModal(); }
  update(choice: Choice, war: { setup: Setup; id: string; name: string; lobby: boolean }): void {
    this.setup.update(war.setup, war.id, war.name, choice.bigGames); this.setup.root.hidden = !war.lobby;
    const name = war.lobby ? "Set up the war" : "Games in the war"; setText(this.title, name); this.root.ariaLabel = name; setText(this.button, war.lobby ? name : "Pick the games");
    this.now = choice; const { turns } = choice, often = Math.min(turns, choice.bigGames), out = this.out, small = turns - often;
    this.turns.replaceChildren(...Array.from({ length: turns }, (_, i) => el("i", { className: bigTurn(i + 1, turns, often) ? "big" : "" }, String(i + 1))));
    setText(this.ratio, !often ? "Only small games" : !small ? "Only big games" : `${small} small, ${often} big`); this.less.disabled = often <= 0; this.more.disabled = often >= turns;
    const left = this.lists.map(({ games, count, every, tiles, box }, k) => {
      const on = games.filter((g) => !out.has(g.id)); setText(count, `${on.length} of ${games.length}`); every.hidden = on.length === games.length;
      tiles.forEach((t, i) => { const yes = !out.has(games[i].id); t.ariaPressed = String(yes); t.classList.toggle("last", yes && on.length === 1); });
      box.classList.toggle("idle", k ? !often : !small);
      return on.length;
    });
    setText(this.hint, `${war.lobby ? `${this.setup.text} ` : ""}${many(left[0], "small game")}${often ? ` and ${many(left[1], "big game")}` : ""}. Every chapter: ${!often ? "only small games" : !small ? "only big games" : `${small} small, ${often} big`}.`);
  }
}
