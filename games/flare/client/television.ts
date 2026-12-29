import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { sizeOf } from "../../../core/shared/finale.ts";
import type { Front } from "../campaign-sim.ts";
import { BUILD } from "../rules.ts";
import type { FlareState } from "../schema.ts";
import type { FlareView } from "./view.ts";

/** Empire size on the public board. A side in Burning Sides shares a score. */
export function standings(s: FlareState, counts: readonly number[], together: boolean) {
  const rows = new Map<number, { name: string; seat: number; score: number }>();
  s.seats.forEach((id, i) => {
    const p = s.players.get(id);
    if (!p) return;
    const seat = i + 1, team = together && p.team, key = team || seat;
    const row = rows.get(key) ?? { name: team ? TEAM_NAMES[team] ?? `Team ${team}` : p.name, seat, score: 0 };
    if (p.alive) row.score += counts[seat] ?? 0;
    rows.set(key, row);
  });
  return [...rows.values()].sort((a, b) => b.score - a.score);
}

/** Pick a visible clash, or follow a real fleet before it arrives. */
export function fight(front: Front): number[] {
  const at = front.nodes.findIndex(v => !v.gone && Object.values(v.armies).filter(a => sizeOf(a) > 0).length > 1);
  if (at >= 0) return [front.tiles[at]];
  const first = front.moves.filter(m => !front.nodes[m.to].gone).sort((a, b) => sizeOf(b.army) - sizeOf(a.army))[0];
  return first ? [front.tiles[first.from], front.tiles[first.to]] : [];
}

/** The map yields to each film, then comes back wide. The player camera and private plans stay separate. */
export class Television {
  private still = matchMedia("(prefers-reduced-motion: reduce)");
  private manual = 0;
  private next = 0;
  private turn = 0;
  private close = false;
  constructor(canvas: HTMLCanvasElement, private view: FlareView) {
    const hold = () => { this.manual = performance.now() + 12000; };
    canvas.addEventListener("pointerdown", hold);
    canvas.addEventListener("wheel", hold, { passive: true });
    addEventListener("resize", () => { this.next = 0; });
  }

  update(s: FlareState, stage: string, front: Front | null, film: boolean, dragging: boolean, now: number): void {
    const battle = stage === "finale" && front?.phase === "map" && front.pause <= 0;
    const map = s.phase === "playing" && (!stage || stage === "plan" || battle);
    if (dragging) this.manual = now + 12000;
    if (!map || film || this.still.matches || now < this.manual) {
      this.next = 0; this.close = false;
      return;
    }
    const wide = s.clock > 0 && s.clock <= 5;
    if (now < this.next && !(wide && this.close)) return;
    this.view.speed = 2.35;
    if (this.next && !this.close && !wide) {
      // Visit capitals in map order, regardless of who is taking a turn or where their fleets will go.
      const tiles = front ? fight(front) : [...s.builds].flatMap((b, i) => b & BUILD.CORE && s.owners[i] ? [i] : []);
      if (tiles.length) {
        const at = front ? tiles : [tiles[this.turn++ % tiles.length]];
        const goal = this.view.frame(at, front ? 6 : 7);
        this.view.shot({ ...goal, steep: 0.4, turn: this.turn % 2 ? 0.32 : -0.32 });
        this.close = true; this.next = now + 4500;
        return;
      }
    }
    this.view.overview(); this.close = false; this.next = now + (front ? 3000 : 5200);
  }
}
