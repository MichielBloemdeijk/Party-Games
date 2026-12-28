import { el } from "../../../core/client/dom.ts";
import { C } from "../parts.ts";
import { ROOF } from "../pieces.ts";
import type { Player, Ship } from "../schema.ts";
import { note } from "./sounds.ts";
import type { Orbit, ShipView } from "./view.ts";

// Who comes in through their own door: first your ship from outside with your name on it, then yourself inside, and then through your own eyes. Any key or tap goes straight in.

/** Seconds: how long you see the ship, how long the circle closes and opens, how long you see yourself, and how long the camera takes to your eyes. */
const OUT = 2.1, WIPE = 0.24, SELF = 1.1, GLIDE = 0.9;

export class Welcome {
  private t = -1;
  private inside = false;
  private name = el("b"); private sign = el("div", { id: "welcome", hidden: true }, el("p", {}, "Welcome aboard"), this.name);
  private view: ShipView; private canvas: HTMLElement;
  constructor(view: ShipView, canvas: HTMLElement) {
    this.view = view; this.canvas = canvas; document.body.append(this.sign);
    for (const k of ["pointerdown", "keydown"]) addEventListener(k, () => { if (this.t >= 0) this.stop(); }, true);
  }
  start(self: Player, color: string): void {
    // The whole way once in an evening, and after that only the last part.
    let again = false; try { again = !!sessionStorage.getItem("ship-welcome"); sessionStorage.setItem("ship-welcome", "1"); } catch { /* private browsing */ }
    this.t = again ? OUT : 0; this.inside = false; this.name.textContent = self.name; this.sign.style.setProperty("--you", color); this.sign.style.setProperty("--n", `${Math.max(1, self.name.length)}`); this.sign.hidden = again; document.body.classList.add("welcomes");
    [392, 523, 659].forEach((hz, i) => setTimeout(() => note(hz, 0.22, "triangle"), 260 + i * 130));
  }
  private stop(): void { this.t = -1; this.view.greet = 0; this.sign.hidden = true; document.body.classList.remove("welcomes"); }
  /** Where the camera is while you are still outside. */
  update(dt: number, ship: Ship, calm: boolean): Orbit | null {
    if (this.t < 0) return null;
    if (!calm) { this.stop(); return null; }
    const before = this.t, t = (this.t += dt), wipe = (from: string, to: string) => this.canvas.animate([{ clipPath: `circle(${from} at 50% 50%)` }, { clipPath: `circle(${to} at 50% 50%)` }], { duration: WIPE * 1000, easing: "ease-in-out", fill: from === "0%" ? "none" : "forwards" });
    if (before < OUT - WIPE && t >= OUT - WIPE) wipe("110%", "0%");
    if (t < OUT) return this.frame(ship, t / OUT);
    if (!this.inside) { this.inside = true; this.sign.hidden = true; this.canvas.getAnimations().forEach((a) => a.cancel()); wipe("0%", "110%"); note(330, 0.3, "sine", 660); }
    const k = Math.max(0, t - OUT - SELF) / GLIDE; this.view.greet = 1 - k * k * (3 - 2 * k);
    if (k >= 1) this.stop();
    return null;
  }
  private frame(ship: Ship, k: number): Orbit {
    const xs = [...ship.rooms.values()].map((r) => r.x), ys = [...ship.rooms.values()].map((r) => r.y), mid = (l: number[]) => (Math.min(...l) + Math.max(...l)) / 2, x = mid(xs), y = mid(ys), wide = Math.max(...xs) - Math.min(...xs) + 1, deep = Math.max(...ys) - Math.min(...ys) + 1, tall = innerHeight > innerWidth, ease = 1 - (1 - k) ** 2;
    return { yaw: 0.62 + ease * 0.2, pitch: 0.2, far: (Math.hypot(wide, deep) * C * (tall ? 1.32 : 0.74) + 2) * (1.2 - ease * 0.2), x: x * C, y: y * C, z: ROOF * 0.5 - (tall ? 0.2 : 1.1) };
  }
}
