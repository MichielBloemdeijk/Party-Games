import { hint } from "../../../../core/client/pad.ts";
import { el, setText } from "../../../../core/client/dom.ts";
import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { face } from "../../../../core/client/portraits.ts";
import { toyDistance } from "../../items.ts";
import { TOY_WARNING, type Content } from "../../spec.ts";
import type { Player, RaceState } from "../../schema.ts";
import type { Seen } from "../seen.ts";
import { icon } from "./icons.ts";

// What you cannot see, because the camera looks forward: cars that are about to come past, and the Toy Car that comes for you.

/** Whoever is this close behind you shows their face at the edge, and it is clear below NEAR. */
const FAR = 20, NEAR = 7;

export class Behind {
  readonly root = el("div", { className: "race-behind" });
  private arrows = [0, 1].map(() => el("i", { className: "tail" })); private faces = ["", ""];
  private what = el("b"); private how = el("span"); private alarm = el("div", { className: "alarm" }, icon("toy"), el("div", {}, this.what, this.how));
  /** How close it is: 0 far, 1 here. For the sounds. */
  danger = 0;
  constructor() { this.root.append(...this.arrows, this.alarm); }

  update(s: RaceState, content: Content, list: readonly Seen[], own: Pick<Player, "power" | "item" | "bag"> | undefined, on: boolean, touch: boolean): void {
    const o = list.find((q) => q.mine); let n = 0; this.danger = 0;
    let toy = Infinity;
    if (o && on) {
      const c = Math.cos(o.aim), sn = Math.sin(o.aim);
      // The nearest ones, and they stay on their own side.
      for (const q of list.length > 3 ? [...list].sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)) : list) {
        if (q.mine || n >= this.arrows.length || Math.abs(q.z - o.z) > 4 || q.p.back > 0) continue;
        const dx = q.x - o.x, dy = q.y - o.y, back = -(dx * c + dy * sn), side = dy * c - dx * sn;
        if (back < 3.5 || back > FAR || Math.abs(side) > 9) continue;
        const e = this.arrows[n], key = q.id + q.p.skin + q.p.color; if (this.faces[n] !== key) { this.faces[n] = key; e.replaceChildren(face(colorOf(q.p), skinOf(content, q.p))); } n++; const k = Math.min(1, (FAR - back) / (FAR - NEAR));
        e.style.setProperty("--c", colorOf(q.p)); e.style.opacity = (0.45 + 0.55 * k).toFixed(2); e.style.translate = `calc(-50% + ${(Math.max(-6, Math.min(6, side)) * 5).toFixed(1)}vmin) 0`; e.style.scale = (0.55 + 0.6 * k).toFixed(2);
      }
      toy = toyDistance(s, o.id, o);
    }
    this.arrows.forEach((e, i) => { if (e.hidden !== i >= n) e.hidden = i >= n; });
    const come = toy < TOY_WARNING && !!own; this.alarm.classList.toggle("on", come);
    if (!come) return;
    this.danger = 1 - toy / TOY_WARNING;
    this.alarm.style.setProperty("--beat", `${(0.16 + 0.5 * (toy / TOY_WARNING)).toFixed(2)}s`);
    setText(this.what, "Toy Car behind you!");
    const drop = content.modes[s.mode]?.double ? "Drop both cones!" : "Drop your cone!";
    setText(this.how, own!.bag > 0 ? "Airbag blocks one hit" : own!.item === "bag" ? "Use your Airbag!" : own!.item === "cone" ? drop : own!.power > 25 ? (touch ? "Boost to buy time" : `${hint("Shift")} to buy time`) : "Drift to recharge!");
  }
}
