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
  /** The list first shows how it was, then everybody gets their money, and only then they change places. */
  private rows: { e: HTMLElement; pay: HTMLElement; plus: HTMLElement; was: number; now: number; down: number; rank: HTMLElement; n: number; old: number }[] = []; private t = 0; private at = 0; private done = false;

  /** Input goes out before update draws the next shop. Only send a choice made in this one. */
  pickFor(shift: number): number { return this.shift === shift ? this.pick : 0; }
  private clock = el("b"); private key = "";
  constructor() { document.body.classList.remove("tk-resting"); }

  update(state: TruckState, content: Content, self: Player | undefined, on: boolean, next: readonly [string, string, string] | undefined): void {
    const shift = on ? state.shift : 0;
    if (this.shift !== shift) { this.shift = shift; this.pick = 0; }
    if (this.root.hidden === on) { this.root.hidden = !on; document.body.classList.toggle("tk-resting", on); if (on) { this.t = 0; this.done = false; this.at = performance.now(); this.root.classList.add("in"); } }
    if (!on || !self) { this.key = ""; return; }
    const key = `${state.shift}|${[...state.shop].join()}|${self.picked}|${innerWidth}|${innerHeight}|${[...state.players].map(([id, p]) => `${id}${p.kos}${p.inGame}`).join()}`;
    if (key !== this.key) { this.key = key; this.build(state, content, self, next); }
    setText(this.clock, String(Math.max(1, Math.ceil(state.clock))));
    const now = performance.now(); this.t += Math.min(0.05, (now - this.at) / 1000); this.at = now; if (this.t > 0.8) this.root.classList.remove("in"); this.play();
  }
  private play(): void {
    if (this.done) return;
    const n = Math.max(0, Math.min(1, (this.t - 0.45) / 0.9)), count = 1 - (1 - n) ** 2, k = Math.max(0, Math.min(1, (this.t - 1.45) / 0.45)) - 1, there = 1 + 2.4 * k * k * k + 1.4 * k * k; this.done = this.t > 2;
    for (const r of this.rows) {
      setText(r.rank, String(this.t < 1.55 ? r.old : r.n));
      setText(r.pay, `$${Math.round(r.was + (r.now - r.was) * count)}`); r.plus.style.opacity = String(Math.min(1, n * 5)); r.pay.style.scale = n > 0 && n < 1 && r.now > r.was ? "1.14" : "";
      r.e.style.transform = this.done || !r.down ? "" : `translateY(${((1 - there) * r.down * 100).toFixed(1)}%)`; r.e.style.zIndex = r.down > 0 && !this.done ? "2" : "";
    }
    if (this.t > 1.45 && !this.root.classList.contains("told")) this.root.classList.add("told");
  }
  /** What this shift will be remembered for. */
  private story(all: { p: Player; me: boolean; n: number; old: number }[]): string {
    const top = [...all].sort((a, b) => b.p.earned - a.p.earned)[0], up = [...all].sort((a, b) => b.old - b.n - (a.old - a.n))[0], mine = all.find((a) => a.me), name = (a: { p: Player; me: boolean }) => (a.me ? "You" : a.p.name);
    if (mine && mine.old - mine.n >= 2) return `You climbed ${mine.old - mine.n} places!`;
    if (all[0]?.old > 1) return `${name(all[0])} ${all[0].me ? "are" : "is"} in front now`;
    if (up && up.old - up.n >= 3) return `${name(up)} climbed ${up.old - up.n} places`;
    return top?.p.earned ? `${name(top)} made the most: $${top.p.earned}` : "Nobody made a cent";
  }
  private build(state: TruckState, content: Content, self: Player, next: readonly [string, string, string] | undefined): void {
    const here = [...state.players].filter(([, p]) => p.inGame), titles = titlesOf(here), flat = innerHeight < 520, tall = innerWidth < innerHeight;
    const all = here.sort((a, b) => better(a[1], b[1])).map(([id, p], i) => ({ id, p, n: i + 1, me: p === self, old: 0 }));
    [...all].sort((a, b) => b.p.kos - b.p.earned - (a.p.kos - a.p.earned) || a.n - b.n).forEach((a, i) => { a.old = i + 1; });
    const list = rowsOf(all, tall ? 4 : flat ? 5 : 8), before = [...list].sort((a, b) => a.old - b.old); this.rows = [];
    const rows = list.map(({ id, p, n, me, old }, i) => { const rank = el("u", {}, String(n)); const pay = el("em", {}, `$${p.kos}`), plus = el("i", {}, p.earned ? `+${p.earned}` : ""), e = el("div", { className: `row${me ? " me" : ""}` }, rank, head({ color: colorOf(p), skin: skinOf(content, p) }), el("div", {}, el("b", {}, me ? "You" : p.name), el("small", {}, titles.get(id)!.title)), pay, plus); this.rows.push({ e, pay, plus, rank, n, old, was: Math.max(0, p.kos - p.earned), now: p.kos, down: (before.findIndex((q) => q.id === id) - i) * 1.14 }); return e; });
    const things = [...state.shop].map((id, i) => {
      const g = content.gear[id], price = priceFor(g?.price ?? 0, self, state.players.values(), id), free = !price, mine = self.picked === i + 1, had = self.gear === id;
      return el("button", { type: "button", className: `${mine ? "on" : ""}${free && !mine ? " free" : ""}`, ariaLabel: g?.name ?? id, tip: { name: g?.name ?? id, key: String(i + 1), stats: mine ? "Yours!" : had ? "Keep" : free ? "Free for you" : `$${price}`, text: g?.says }, onclick: (e: Event) => { this.pick = i + 1; (e.currentTarget as HTMLElement).blur(); } },
        el("kbd", {}, String(i + 1)), el("i", { className: "pic", innerHTML: gearPicture(id) }), el("b", {}, g?.name ?? id), el("span", {}, had ? "You have this one" : g?.says ?? ""), el("em", {}, mine ? "Yours!" : had ? "Keep" : free ? "Free for you" : `$${price}`));
    });
    this.root.replaceChildren(
      el("div", { className: "top" }, el("h2", {}, `Shift ${state.shift} is over`), el("div", { className: "in" }, sign("wait"), this.clock)),
      el("div", { className: "rows" }, ...rows, el("p", {}, this.story(all))),
      ...(things.length ? [el("div", { className: "shop" }, el("h3", {}, priceFor(1, self, state.players.values()) ? "Buy one thing for your truck" : "You are behind, so one is for free!"), el("div", { className: "things" }, ...things))] : []),
      ...(next ? [el("div", { className: "next" }, sign(SKY[state.next] ?? SKY.dusk), el("b", {}, `Next: ${next[0]}`), el("span", {}, next[1]))] : []));
    this.root.style.setProperty("--w", next?.[2] ?? "#ffb02e"); this.root.classList.toggle("told", this.t > 1.45); this.done = false; this.play();
  }
}
