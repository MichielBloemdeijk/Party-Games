import { el } from "../../../../core/client/dom.ts";
import { BOLT } from "./icons.ts";

// The battery: a bar that bends around your own car, so that you never have to look away from the road. The other colour is what the drift you are in
// will pay. It is on the side where nobody drives and nothing lies.

/** Half of the bend, in degrees, and how round it is. */
const HALF = 50, R = 44;
const point = (a: number) => `${(R * Math.cos((a * Math.PI) / 180)).toFixed(2)} ${(R * Math.sin((a * Math.PI) / 180)).toFixed(2)}`, BOW = `d="M${point(HALF)}A${R} ${R} 0 0 0 ${point(-HALF)}" pathLength="100"`;
/** It stays at least this long on one side. */
const STAYS = 1.5;
export class Ring {
  readonly root = el("div", { className: "race-ring", innerHTML: `<svg viewBox="-50 -50 100 100" aria-hidden="true"><path ${BOW} class="rim"/><path ${BOW} class="hole"/><path ${BOW} class="pays"/><path ${BOW} class="full"/><path ${BOW} class="shine"/></svg><i class="bolt"><svg viewBox="0 0 24 24" aria-hidden="true">${BOLT}</svg></i>` });
  private full = this.root.querySelector<SVGElement>(".full")!; private pays = this.root.querySelector<SVGElement>(".pays")!; private bolt = this.root.querySelector<HTMLElement>(".bolt")!;
  private x = 0; private y = 0; private was = 0; private pop = 0; private wrote = ""; private side = 1; private turn = 1; private since = 9;
  /** Something flew into it. */
  hit(): void { this.pop = 1; }
  /** Where its lower end is on the screen: that is where small batteries fly to. */
  end(size: number): { x: number; y: number } { return { x: this.x + this.side * size * 0.36, y: this.y + size * 0.2 }; }
  /** `power` and `pays` from 0 to 100, where the car is and how large the bend is in pixels, and which side is free. */
  update(x: number, y: number, size: number, power: number, pays: number, free: number, dt: number): void {
    // It follows with a little weight, so that a shaking car does not make it shake.
    const far = Math.hypot(x - this.x, y - this.y), k = far > 200 ? 1 : 1 - Math.exp(-dt * 16); this.x += (x - this.x) * k; this.y += (y - this.y) * k;
    this.since += dt; if (free && free !== this.side && this.since > STAYS) { this.side = free; this.since = 0; } this.turn += (this.side - this.turn) * (1 - Math.exp(-dt * 18));
    if (power - this.was > 4) this.pop = 1; this.was = power; this.pop *= Math.exp(-dt * 8); const big = 1 + this.pop * 0.22, t = Math.abs(this.turn) < 0.05 ? 0.05 : this.turn;
    this.root.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) scale(${((size / 100) * big * t).toFixed(3)}, ${((size / 100) * big).toFixed(3)})`; this.bolt.style.scale = `${Math.sign(t)} 1`;
    this.root.classList.toggle("top", power > 97);
    const all = `${Math.round(power * 2)}|${Math.round(Math.min(100, power + pays) * 2)}`; if (all === this.wrote) return; this.wrote = all;
    this.full.style.strokeDasharray = `${power.toFixed(1)} 999`; this.pays.style.strokeDasharray = `${Math.min(100, power + pays).toFixed(1)} 999`;
  }
}
