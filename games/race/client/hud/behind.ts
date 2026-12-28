import { el, setText } from "../../../../core/client/dom.ts";
import { colorOf } from "../../../../core/client/character.ts";
import type { Player, RaceState } from "../../schema.ts";
import type { Seen } from "../seen.ts";
import { icon } from "./icons.ts";

// What you cannot see, because the camera looks forward: cars that are about to come past, and the Toy Car that comes for you.

/** Cars this close behind you get an arrow, and it is clear below NEAR. */
const FAR = 20, NEAR = 7;
/** A Toy Car this many metres behind you is news. */
const TOY = 90;

export class Behind {
  readonly root = el("div", { className: "race-behind" });
  private arrows = [0, 1, 2].map(() => el("i", { className: "tail", innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l11 17H1z" fill="currentColor" stroke="#0b1030" stroke-width="3" stroke-linejoin="round"/></svg>' }));
  private what = el("b"); private how = el("span"); private alarm = el("div", { className: "alarm" }, icon("toy"), el("div", {}, this.what, this.how));
  /** How close it is: 0 far, 1 here. For the sounds. */
  danger = 0;
  constructor() { this.root.append(...this.arrows, this.alarm); }

  update(s: RaceState, list: readonly Seen[], own: Pick<Player, "power" | "item" | "bag"> | undefined, on: boolean, touch: boolean): void {
    const o = list.find((q) => q.mine); let n = 0; this.danger = 0;
    let toy = Infinity;
    if (o && on) {
      const c = Math.cos(o.aim), sn = Math.sin(o.aim);
      for (const q of list) {
        if (q.mine || n >= this.arrows.length || Math.abs(q.z - o.z) > 4 || q.p.back > 0) continue;
        const dx = q.x - o.x, dy = q.y - o.y, back = -(dx * c + dy * sn), side = dy * c - dx * sn;
        if (back < 3.5 || back > FAR || Math.abs(side) > 9) continue;
        const e = this.arrows[n++], k = Math.min(1, (FAR - back) / (FAR - NEAR));
        e.style.color = colorOf(q.p); e.style.opacity = (0.35 + 0.65 * k).toFixed(2); e.style.translate = `calc(-50% + ${(Math.max(-6, Math.min(6, side)) * 5).toFixed(1)}vmin) 0`; e.style.scale = (0.55 + 0.6 * k).toFixed(2);
      }
      for (const t of s.things.values()) if (t.kind === "toy" && t.target === o.id) toy = Math.min(toy, Math.hypot(t.x - o.x, t.y - o.y));
    }
    this.arrows.forEach((e, i) => { if (e.hidden !== i >= n) e.hidden = i >= n; });
    const come = toy < TOY && !!own; this.alarm.classList.toggle("on", come);
    if (!come) return;
    this.danger = 1 - toy / TOY;
    this.alarm.style.setProperty("--beat", `${(0.16 + 0.5 * (toy / TOY)).toFixed(2)}s`);
    setText(this.what, "Toy Car behind you!");
    setText(this.how, own!.bag > 0 ? "Your Airbag takes it" : own!.item === "bag" ? "Use your Airbag!" : own!.item === "cone" ? "Drop your cone!" : own!.power > 25 ? (touch ? "Boost to lose it" : "Shift: boost to lose it") : "Steer away at the last moment");
  }
}
