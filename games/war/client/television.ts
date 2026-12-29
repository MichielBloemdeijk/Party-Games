import { sizeOf } from "../finale.ts";
import type { Front, Seen } from "../schema.ts";
import type { WarView } from "./view.ts";

/** Only launches that are already in flight and armies visible on the public map count. */
export function battleAt(front: Front): number {
  let best = -1, weight = 0;
  const incoming = new Map<number, number>();
  for (const m of front.moves) {
    const target = front.nodes[m.to];
    if (!target || target.gone || target.home) continue;
    const contested = target.owner >= 0 && target.owner !== m.side;
    incoming.set(m.to, (incoming.get(m.to) ?? 0) + (contested ? 2 : 1) * sizeOf(m.army) * (1 + m.at));
  }
  front.nodes.forEach((v, i) => {
    if (v.gone || v.home) return;
    const armies = Object.values(v.armies).map(sizeOf).filter(n => n > 0);
    const total = (incoming.get(i) ?? 0) + (armies.length > 1 ? 20 + armies.reduce((a, n) => a + n, 0) : 0);
    if (total > weight) { best = i; weight = total; }
  });
  return best;
}

/** Between wide shots, let a battle play out up close. Touching the map keeps the camera for a while. */
export class Television {
  private still = matchMedia("(prefers-reduced-motion: reduce)");
  private manual = 0;
  private next = performance.now() + 2800;
  private planet = -1;
  private turn = 0;
  constructor(canvas: HTMLCanvasElement, private view: WarView) {
    const hold = () => { this.manual = performance.now() + 12000; this.planet = -1; this.view.filming = false; };
    canvas.addEventListener("pointerdown", hold);
    canvas.addEventListener("wheel", hold, { passive: true });
    addEventListener("resize", () => { this.next = performance.now() + 2800; this.planet = -1; });
  }

  update(seen: Seen | null, front: Front | null, clock: number, now: number, dt: number, dragging: boolean): void {
    const battle = seen?.stage === "finale" && front?.phase === "map" && front.pause <= 0;
    const map = seen?.stage === "choose" && !front;
    if (dragging) this.manual = now + 12000;
    if (!seen || !(battle || map) || this.still.matches || now < this.manual) {
      this.view.filming = false;
      this.next = now + 2800; this.planet = -1;
      return;
    }
    if (this.manual) {
      this.manual = 0; this.view.show(); this.next = now + 2800;
      return;
    }
    const wide = clock >= 0 && clock <= 7;
    if (this.planet >= 0) {
      if (now < this.next && !wide && !front?.nodes[this.planet]?.gone) {
        this.view.turn(dt * 0.045);
        return;
      }
      this.view.away(); this.planet = -1; this.next = now + (battle ? 3300 : 6200);
      return;
    }
    if (wide || now < this.next) return;
    // In a planning turn the tour follows the map in order, independently of anyone's choices.
    const n = seen.war.planets.length;
    this.planet = front ? battleAt(front) : n ? this.turn++ % n : -1;
    if (this.planet < 0) { this.next = now + 700; return; }
    this.view.filming = true;
    this.view.watch(this.planet);
    this.next = now + 4700;
  }
}
