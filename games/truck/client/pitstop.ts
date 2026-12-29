import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { head } from "../../../core/client/game-bits.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { better, priceFor, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { titlesOf } from "../titles.ts";
import { gearPicture } from "./pictures.ts";

export const SKY: Record<string, string> = {
  dusk: '<path d="M4 17a8 8 0 0 1 16 0z"/><path d="M0 19h24v3H0zM11 2h2v4h-2zM3 5l1.500-1.300 2.600 3L5.600 8zM21 5l-1.500-1.300-2.600 3L18.400 8z"/>',
  night: '<path d="M14 1a11 11 0 1 0 9 15A9 9 0 0 1 14 1z"/><path d="M19 3l1 2.500L22.500 6.500 20 7.500 19 10l-1-2.500-2.500-1L18 5.500z"/>',
  storm: '<path d="M6 14A5.500 5.500 0 0 1 5.300 3.200 7 7 0 0 1 18.800 4.700 4.800 4.800 0 0 1 18 14z"/><path d="M12 12h6l-4 5h4l-8 7 2.500-6H8z"/>',
  rush: '<path d="M12 1a11 11 0 1 1 0 22 11 11 0 0 1 0-22zm-1.500 4v8l6 4 1.700-2.600-4.700-3V5z" fill-rule="evenodd"/>',
};
/** Who may be on the list: the best, and always you. */
const rowsOf = <T extends { me: boolean }>(all: T[], most: number): T[] => { const mine = all.findIndex((r) => r.me); return mine < most ? all.slice(0, most) : [...all.slice(0, most - 1), all[mine]]; };

/** Between two shifts: who has what, a silly title for everybody so far, and something to buy for your truck. */
export class PitStop {
  readonly root = el("div", { className: "tk-stop", hidden: true });
  /** What somebody just chose, from 1. */
  pick = 0;
  private shift = 0;

  /** Input goes out before update draws the next shop. Only send a choice made in this one. */
  pickFor(shift: number): number { return this.shift === shift ? this.pick : 0; }
  private clock = el("b"); private key = "";
  constructor() { document.body.classList.remove("tk-resting"); }

  update(state: TruckState, content: Content, self: Player | undefined, on: boolean, next: readonly [string, string, string] | undefined): void {
    const shift = on ? state.shift : 0;
    if (this.shift !== shift) { this.shift = shift; this.pick = 0; }
    if (this.root.hidden === on) { this.root.hidden = !on; document.body.classList.toggle("tk-resting", on); if (on) { this.root.classList.remove("in"); void this.root.offsetWidth; this.root.classList.add("in"); } }
    if (!on || !self) { this.key = ""; return; }
    const key = `${state.shift}|${[...state.shop].join()}|${self.picked}|${innerWidth}|${innerHeight}|${[...state.players].map(([id, p]) => `${id}${p.kos}${p.inGame}`).join()}`;
    if (key !== this.key) { this.key = key; this.build(state, content, self, next); }
    setText(this.clock, String(Math.max(1, Math.ceil(state.clock))));
  }
  private build(state: TruckState, content: Content, self: Player, next: readonly [string, string, string] | undefined): void {
    const here = [...state.players].filter(([, p]) => p.inGame), titles = titlesOf(here), flat = innerHeight < 520, tall = innerWidth < innerHeight;
    const all = here.sort((a, b) => better(a[1], b[1])).map(([id, p], i) => ({ id, p, n: i + 1, me: p === self }));
    const rows = rowsOf(all, tall ? 4 : flat ? 5 : 8).map(({ id, p, n, me }) => el("div", { className: `row${me ? " me" : ""}` }, el("u", {}, String(n)), head({ color: colorOf(p), skin: skinOf(content, p) }), el("div", {}, el("b", {}, me ? "You" : p.name), el("small", {}, titles.get(id)!.title)), el("em", {}, `$${p.kos}`), el("i", {}, p.earned ? `+${p.earned}` : "")));
    const things = [...state.shop].map((id, i) => {
      const g = content.gear[id], price = priceFor(g?.price ?? 0, self, state.players.values(), id), free = !price, mine = self.picked === i + 1, had = self.gear === id;
      return el("button", { type: "button", className: `${mine ? "on" : ""}${free && !mine ? " free" : ""}`, ariaLabel: g?.name ?? id, tip: { name: g?.name ?? id, key: String(i + 1), stats: mine ? "Yours!" : had ? "Keep" : free ? "Free for you" : `$${price}`, text: g?.says }, onclick: (e: Event) => { this.pick = i + 1; (e.currentTarget as HTMLElement).blur(); } },
        el("kbd", {}, String(i + 1)), el("i", { className: "pic", innerHTML: gearPicture(id) }), el("b", {}, g?.name ?? id), el("span", {}, had ? "You have this one" : g?.says ?? ""), el("em", {}, mine ? "Yours!" : had ? "Keep" : free ? "Free for you" : `$${price}`));
    });
    this.root.replaceChildren(
      el("div", { className: "top" }, el("h2", {}, `Shift ${state.shift} is over`), el("div", { className: "in" }, sign("wait"), this.clock)),
      el("div", { className: "rows" }, ...rows),
      ...(things.length ? [el("div", { className: "shop" }, el("h3", {}, priceFor(1, self, state.players.values()) ? "Buy one thing for your truck" : "You are behind, so one is for free!"), el("div", { className: "things" }, ...things))] : []),
      ...(next ? [el("div", { className: "next" }, sign(SKY[state.next] ?? SKY.dusk), el("b", {}, `Next: ${next[0]}`), el("span", {}, next[1]))] : []));
    this.root.style.setProperty("--w", next?.[2] ?? "#ffb02e");
  }
}
