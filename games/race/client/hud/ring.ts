import { el } from "../../../../core/client/dom.ts";
import { BOLT } from "./icons.ts";

// The battery, right next to your car, so that you never have to look away from the road. The second arc is what the drift you are in will pay.

const R = 24, LONG = 2 * Math.PI * R;
export class Ring {
  readonly root = el("div", { className: "race-ring", innerHTML: `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${R}" class="rim"/><circle cx="32" cy="32" r="${R}" class="hole"/><g transform="rotate(-90 32 32)"><circle cx="32" cy="32" r="${R}" class="pays"/><circle cx="32" cy="32" r="${R}" class="full"/></g><g transform="translate(18 18) scale(1.17)" class="bolt">${BOLT}</g></svg>` });
  private full = this.root.querySelector<SVGElement>(".full")!; private pays = this.root.querySelector<SVGElement>(".pays")!;
  private x = 0; private y = 0; private was = 0; private pop = 0; private wrote = "";
  /** `power` and `pays` from 0 to 100, and where it is on the screen. */
  update(x: number, y: number, power: number, pays: number, dt: number): void {
    // It follows with a little weight, so that a shaking car does not make it shake.
    const far = Math.hypot(x - this.x, y - this.y), k = far > 200 ? 1 : 1 - Math.exp(-dt * 16); this.x += (x - this.x) * k; this.y += (y - this.y) * k;
    if (power - this.was > 3) this.pop = 1; this.was = power; this.pop *= Math.exp(-dt * 7);
    this.root.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) translate(-50%, -50%) scale(${(1 + this.pop * 0.3).toFixed(3)})`;
    const all = `${Math.round(power * 2)}|${Math.round(Math.min(100, power + pays) * 2)}`; if (all === this.wrote) return; this.wrote = all;
    this.full.style.strokeDasharray = `${((power / 100) * LONG).toFixed(1)} 999`; this.pays.style.strokeDasharray = `${((Math.min(100, power + pays) / 100) * LONG).toFixed(1)} 999`;
  }
}
