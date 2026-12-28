import { colorOf } from "../../../core/client/character.ts";
import { $ } from "../../../core/client/dom.ts";
import { inReach } from "../rules/mini.ts";
import type { Fx, PartyState, Player } from "../schema.ts";
import type { View } from "./view.ts";

const who = (names: string[]) => names.length > 1 ? `${names.length} players` : names[0];

/** A private aiming marker. Only the server can say who the push actually hit. */
export class Ghost {
  private marker = $("ghost");
  private ring = $("reach");
  private note = "";
  aimed = false;
  private left = 0;

  event(f: Extract<Fx, { k: "boo" }>, state: PartyState, me: string): void {
    if (f.id !== me) return;
    const names = f.targets.map((id) => state.players.get(id)?.name ?? "someone");
    this.note = names.length ? `You pushed ${who(names)}!` : "Missed!";
    this.left = 1.2;
  }

  update(p: Player | undefined, view: View, dt: number): string {
    this.aimed = false;
    if (!p) {
      if (!this.marker.hidden) this.marker.hidden = true;
      this.left = 0;
      return "";
    }
    const stage = view.stage!, k = stage.k, at = k.actor(k.me);
    if (!at) return "";
    this.marker.hidden = false;
    this.left -= dt;
    const [, hint, range] = stage.haunt(), { x, y } = at, enabled = k.content().world.main.ghostPush > 0;
    const center = view.toScreen(x, 0, y);
    this.marker.style.translate = `${center.x}px ${center.y}px`;
    this.marker.style.color = colorOf(p);
    this.marker.classList.toggle("charging", p.barrierCd > 0);
    this.ring.hidden = !enabled || !range;
    const targets: string[] = [];
    if (enabled && range) {
      // Project the circle on the floor, including the camera's tilt and zoom.
      const left = view.toScreen(x - range, 0, y), top = view.toScreen(x, 0, y - range), bottom = view.toScreen(x, 0, y + range);
      this.ring.style.translate = `${left.x - center.x}px ${top.y - center.y}px`;
      this.ring.style.width = `${2 * (center.x - left.x)}px`;
      this.ring.style.height = `${bottom.y - top.y}px`;
      if (p.barrierCd <= 0) for (const q of k.state().players.values()) if (inReach(at, q, range)) targets.push(q.name);
    }
    this.aimed = targets.length > 0;
    this.marker.classList.toggle("aimed", this.aimed);
    if (!enabled) return "Float around and watch";
    if (range && this.left > 0) return this.note;
    if (p.barrierCd > 0) return `Ready in ${Math.ceil(p.barrierCd)}s`;
    return targets.length ? `Push ${who(targets)}!` : hint;
  }
}
