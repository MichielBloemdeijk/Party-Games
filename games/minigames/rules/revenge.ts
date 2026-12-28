import type { PartySim } from "../sim.ts";
import type { Player } from "../schema.ts";
import { Mini, inReach } from "./mini.ts";

/**
 * A minigame with hearts that you can win back. Hit somebody who has more hearts than you, and you take one.
 * A ghost that gets somebody hit is alive again, once.
 */
export abstract class Revenge extends Mini {
  /** Its settings: `backUntil`, `haunted` and `hauntSooner`. */
  private get V(): { backUntil: number; haunted: number; hauntSooner: number } { return this.sim.content[this.s.mode as "rocket" | "sheep" | "shade"].main; }
  private back = new Set<string>();
  private marks = new Map<string, { by: string; at: number }>();
  private haunted = new Map<string, { by: string; at: number }>();
  constructor(sim: PartySim) { super(sim); }

  /** `by` did something to `id` that may cost them a heart. */
  protected mark(id: string, by: string): void { if (id !== by) (this.s.players.get(by)?.ghost ? this.haunted : this.marks).set(id, { by, at: this.s.timer }); }
  private recent(from: Map<string, { by: string; at: number }>, id: string, within: number): string { const m = from.get(id); return m && this.s.timer - m.at < within ? m.by : ""; }
  /** Who did something to them in the last seconds: somebody alive, or else a ghost. */
  protected culprit(id: string, within: number): string { return this.recent(this.marks, id, within) || this.recent(this.haunted, id, this.V.haunted); }

  /** Somebody loses a heart, and `by` gets what they earned. `sure` = also when they have fewer hearts. */
  protected lose(id: string, by: string, how: "up" | "down" | "poof" | "away", a = 0, sure = false): boolean {
    const p = this.s.players.get(id)!, w = by && by !== id ? this.s.players.get(by) : undefined, more = !!w && (sure || p.lives > w.lives), ghost = this.recent(this.haunted, id, this.V.haunted);
    if (!this.sim.out(id, by, how, a)) return false;
    this.marks.delete(id); this.haunted.delete(id);
    if (w?.inGame) {
      w.score++;
      if (w.lives > 0 && more) { w.lives++; this.sim.say(w.x, w.y, "+1 ♥", true, by); }
      this.revive(by);
    }
    // A ghost that helped a little has earned it too.
    if (ghost !== by) this.revive(ghost);
    return true;
  }
  private revive(id: string): void {
    const g = this.s.players.get(id); if (!g?.ghost || g.lives > 0 || this.back.has(id) || this.limit - this.s.timer < this.V.backUntil) return;
    this.back.add(id); g.lives = 1; g.ghost = false;
    this.sim.do("revenge", id, g.x, g.y); this.sim.say(g.x, g.y, "Back again!", true, id);
  }
  /** Whoever a ghost pushes is on its account for a moment. */
  override haunt(id: string, p: Player): void {
    for (const [o, q] of this.sim.up()) if (inReach(p, q, this.sim.W.ghostRange)) this.mark(o, id);
    p.barrierCd = this.sim.W.ghostCooldown * this.V.hauntSooner; this.sim.boo(id, p);
  }
  /** Whoever came back may still be here at the end. */
  override rank(id: string, p: Player): number[] { return [p.lives > 0 ? Infinity : this.sim.outAt(id), p.lives, p.score]; }
}
