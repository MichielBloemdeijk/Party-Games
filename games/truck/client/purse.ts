import { el } from "../../../core/client/dom.ts";
import { say } from "./sounds.ts";

/** Seconds from when you earn something until the coins are at your name, and how long they take to count. */
const FLY = 0.52, COUNT = 0.5;
interface Sum { n: number; left: number; at: number }
/** Your money on the board. What you earn is already yours in the game, but here it first flies over, and only then the number goes up and you climb. */
export class Purse {
  private sums: Sum[] = []; private t = 0; private shown = -1;
  clear(): void { this.sums = []; this.shown = -1; for (const e of document.querySelectorAll(".tk-coin")) e.remove(); }
  /** Something you earned, at this place on the screen. `later` is how long it stays in the world first. */
  take(n: number, from: { x: number; y: number } | null, later = 0): void {
    if (n <= 0) return;
    this.sums.push({ n, left: n, at: this.t + later + FLY });
    const row = document.querySelector("#gh .gh-row.me .pic")?.getBoundingClientRect(); if (!from || !row?.width) return;
    const to = { x: row.x + row.width / 2, y: row.y + row.height / 2 }, many = Math.max(3, Math.min(10, Math.round(n / 40))), hud = document.getElementById("hud")!, u = Math.min(innerWidth, innerHeight) / 720;
    for (let i = 0; i < many; i++) {
      const e = el("i", { className: "tk-coin" }), a = (i / many) * Math.PI * 2, r = (46 + (i % 3) * 22) * u, x = from.x + Math.cos(a) * r, y = from.y + Math.sin(a) * r * 0.8; hud.append(e);
      const at = (px: number, py: number, s: number) => `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px) translate(-50%, -50%) scale(${s})`;
      // First they burst out, and then they all want to go home.
      const go = e.animate([{ transform: at(from.x, from.y, 0.2), easing: "cubic-bezier(.2, .9, .3, 1)" }, { transform: at(x, y, 1.15), offset: 0.36, easing: "cubic-bezier(.7, 0, .9, .5)" }, { transform: at(to.x, to.y, 0.7) }], { duration: FLY * 1000 + 40, delay: later * 1000 + i * 38, fill: "backwards" });
      go.onfinish = () => { e.remove(); say("coin", 0.34, 0, 0.9 + i * 0.07); if (i % 2 === 0) document.querySelector("#gh .gh-row.me > div")?.animate([{ scale: 1 }, { scale: 1.09 }, { scale: 1 }], 130); }; go.oncancel = () => e.remove();
    }
  }
  /** What to show when this is what you have. */
  step(has: number, dt: number): number {
    this.t += dt; let held = 0;
    for (const s of this.sums) { if (this.t > s.at) s.left = Math.max(0, s.left - (s.n * dt) / COUNT); held += s.left; }
    this.sums = this.sums.filter((s) => s.left > 0);
    // The game may tell about the money a moment later than about the parking.
    const v = this.sums.length ? Math.min(has, Math.max(this.shown, has - held)) : has; this.shown = v; return v;
  }
}
