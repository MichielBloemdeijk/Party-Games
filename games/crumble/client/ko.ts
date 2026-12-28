import { play } from "../../../core/client/audio.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { face } from "../../../core/client/portraits.ts";
import type { GameState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";

/** What a row of knockouts is called. */
const ROWS = ["KO!", "KO!", "Double KO!", "Triple KO!", "Quad KO!", "Rampage!"], ROW_TIME = 4.5, BEFORE = 0.2, SHOWN = 1.25;

/** The big card under the clock: whom you just knocked off, or who did it to you. */
export class Knockouts {
  readonly root = el("div", { className: "kos" });
  private t = 0; private row = 0; private rowAt = -9; private busy = -9;
  private wait: { at: number; id: string; n: number; mine: string | null }[] = []; private extra = new Map<string, number>();
  /** Your own points wait until the card is there. */
  get holds(): boolean { return this.wait.length > 0 || this.t < this.busy; }
  clear(): void { this.wait = []; this.extra.clear(); this.row = 0; this.rowAt = -9; this.busy = -9; this.root.replaceChildren(); }
  /** You knocked somebody off. */
  got(id: string): void { this.wait.push({ at: this.t + BEFORE, id, n: 0, mine: null }); }
  /** That knockout was worth more than one. */
  worth(id: string, n: number): void { this.extra.set(id, n); }
  /** You fell, and `by` did it. "" for nobody. */
  lost(by: string): void { this.row = 0; this.rowAt = -9; this.wait.push({ at: this.t + BEFORE, id: by, n: 0, mine: by }); }
  update(state: GameState, content: Content, dt: number): void {
    this.t += dt; if (!this.wait.length || this.t < this.wait[0].at) return;
    const w = this.wait.shift()!, p = state.players.get(w.id);
    if (w.mine !== null) { this.show(p ? el("div", { className: "ko lost" }, el("span", {}, "Pushed by"), this.head(p, content), el("b", {}, p.name)) : el("div", { className: "ko lost" }, el("b", {}, "Oops!"))); return; }
    if (!p) return;
    this.row = this.t - this.rowAt < ROW_TIME ? this.row + 1 : 1; this.rowAt = this.t; this.busy = this.t + 0.8;
    const n = this.extra.get(w.id) ?? 1; this.extra.delete(w.id);
    this.show(el("div", { className: `ko got${this.row > 1 ? " more" : ""}` }, this.head(p, content), el("b", {}, ROWS[Math.min(this.row, ROWS.length - 1)]), el("em", {}, `+${n}`))); sounds.stamp(); play("ko"); for (let i = 1; i < Math.min(this.row, 5); i++) sounds.coin(i * 3 + 2);
  }
  private head(p: Player, content: Content): HTMLElement { const i = el("i", {}, face(colorOf(p), skinOf(content, p))); i.style.setProperty("--c", colorOf(p)); return i; }
  private show(e: HTMLElement): void { this.root.replaceChildren(e); setTimeout(() => e.classList.add("off"), SHOWN * 1000); setTimeout(() => e.remove(), SHOWN * 1000 + 260); }
}
