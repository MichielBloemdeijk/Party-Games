import { el } from "../../../core/client/dom.ts";
import { C } from "../parts.ts";
import { ROOF } from "../pieces.ts";
import type { Player, Ship, ShipState } from "../schema.ts";
import type { Orbit, ShipView } from "./view.ts";

// Who sees the giant glove from where. Whoever moved the room looks at the ship from outside until it is down, or until a tap.
// Everybody else stays where they are and gets turned towards it, unless they are looking around themselves.

/** From below the ship to the cuff of the glove at its highest, in metres. */
const TALL = 11.5;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class LiftShow {
  private cover = el("div", { id: "lift", hidden: true }, el("p", {}, "Tap to skip"));
  private arrow = el("div", { id: "look", hidden: true }, el("i", {}, "➤"), el("span"));
  /** Seconds since you moved a room, or -1 when you did not. */
  private mine = -1;
  private seen = false;
  private yaw = 0;
  private from: { x: number; y: number; tx: number; ty: number } | null = null;
  /** Which lift this is about, how long it is there, and where we made you look. */
  private lift = 0;
  private time = 0;
  private last = { yaw: 0, pitch: 0 };
  private own = false;
  private view: ShipView;
  private look: { yaw: number; pitch: number };
  private ride: () => void;
  /** `ride` closes the plan, for whoever is in the room themselves. */
  constructor(view: ShipView, look: { yaw: number; pitch: number }, ride: () => void) {
    this.view = view; this.look = look; this.ride = ride;
    document.body.append(this.cover, this.arrow);
    this.cover.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.stop(); });
    addEventListener("keydown", (e) => { if (this.cover.hidden) return; e.stopPropagation(); e.preventDefault(); this.stop(); }, true);
  }
  /** You just moved a room. The plan steps aside until it is down. */
  watch(): void { this.mine = 0; this.seen = false; this.from = null; }
  private stop(): void { this.mine = -1; this.cover.hidden = true; document.body.classList.remove("lifting"); }
  /** Where the camera has to be, or null for where you are. */
  update(state: ShipState, me: string, self: Player, ship: Ship, dt: number, free: boolean, busy: boolean): Orbit | null {
    const up = ship.lift ? ship.rooms.get(String(ship.lift)) : undefined, sling = this.view.near.sling, x = self.x / C - (ship.slot * 100) / C, inside = !!up && !self.on && Math.round(x) === up.x && Math.round(self.y / C) === up.y;
    if (this.mine >= 0) {
      this.mine += dt;
      if (inside && self.ship === me && !this.seen) this.ride();
      if (up && self.ship === me && !inside) {
        if (!this.seen) { const b = Math.atan2(ship.liftY - up.y, ship.liftX - up.x), at = sling.at; this.seen = true; this.from = { x: up.x, y: up.y, tx: ship.liftX, ty: ship.liftY }; this.yaw = this.side(ship, b, at ? [at.dx, at.dy] : [0, 0]); }
      } else if (busy || inside || self.ship !== me || (!this.seen && this.mine > 1)) this.stop();
      // A moment longer, so that you see it stand.
      else if (this.seen && !up && (this.time += dt) > 0.7) this.stop();
    }
    const out = this.mine >= 0 && this.seen && !!this.from;
    if (this.cover.hidden === out) { this.cover.hidden = !out; document.body.classList.toggle("lifting", out); }
    if (out) { if (up) this.time = 0; this.arrow.hidden = true; this.lift = ship.lift; this.own = true; return this.frame(ship, dt); }
    this.guide(state, ship, self, inside, dt, free || busy);
    return null;
  }
  /** Across the way it goes, and if possible from where the open side is seen. */
  private side(ship: Ship, along: number, open: number[]): number {
    const [a, b] = [along + Math.PI / 2 - 0.45, along - Math.PI / 2 + 0.45], look = (y: number) => Math.cos(y) * open[0] + Math.sin(y) * open[1];
    return look(a) >= look(b) ? a : b;
  }
  private frame(ship: Ship, dt: number): Orbit {
    const f = this.from!, at = this.view.near.sling.at, cam = this.view.camera, half = Math.tan((cam.fov * Math.PI) / 360), wide = cam.aspect * half;
    this.yaw += dt * 0.07;
    // Both squares and most of the ship, and the glove at its highest. The glove hangs nearer to you than the middle, so there is room for that too.
    let left = 0;
    for (const [x, y] of [...[...ship.rooms.values()].map((r) => [r.x, r.y]), [f.x, f.y], [f.tx, f.ty]]) left = Math.max(left, Math.abs(-Math.sin(this.yaw) * (x - (f.x + f.tx) / 2) + Math.cos(this.yaw) * (y - (f.y + f.ty) / 2)) * C);
    const trip = Math.hypot(f.tx - f.x, f.ty - f.y) * C / 2 + 3.2, far = Math.max((TALL * 0.55) / half, Math.min(left + 2.4, trip + 2) / wide, 11) + 1.8;
    return { yaw: this.yaw, pitch: 0.3, far, x: ((f.x + f.tx) / 2) * C, y: ((f.y + f.ty) / 2) * C, z: ROOF * 0.5 + 2.6 + (at?.up ?? 0) * 0.25 };
  }
  /** Turns you gently towards the room in the air, and shows an arrow when it is not in front of you. */
  private guide(state: ShipState, ship: Ship, self: Player, inside: boolean, dt: number, free: boolean): void {
    const at = this.view.near.sling.at;
    if (ship.lift !== this.lift) { this.lift = ship.lift; this.time = 0; this.own = false; this.last = { ...this.look }; }
    if (!ship.lift || !at || self.on || free) { this.arrow.hidden = true; return; }
    this.time += dt;
    // As soon as you look around yourself, you are left alone.
    if (Math.abs(turn(this.look.yaw - this.last.yaw)) + Math.abs(this.look.pitch - this.last.pitch) > 0.002) this.own = true;
    const px = self.x - ship.slot * 100, py = self.y, dx = at.x - px, dy = at.y - py, yaw = inside ? Math.atan2(at.dy, at.dx) : Math.atan2(dy, dx), pitch = inside ? -0.12 - 0.18 * Math.min(1, at.up / 2) : Math.min(0.75, Math.atan2(at.up + 0.8, Math.max(1, Math.hypot(dx, dy))));
    if (!this.own && !self.seat) { const k = Math.min(1, dt * (inside ? 9 : 6)) * Math.min(1, this.time * 3); this.look.yaw += turn(yaw - this.look.yaw) * k; this.look.pitch += (pitch - this.look.pitch) * k; }
    this.last = { ...this.look };
    const off = turn(yaw - this.look.yaw), hide = inside || Math.abs(off) < 0.6;
    if (this.arrow.hidden !== hide) this.arrow.hidden = hide;
    if (hide) return;
    this.arrow.className = off > 0 ? "right" : "";
    const text = `${state.players.get(this.view.near.owner)?.name ?? "Somebody"} moves a room`, span = this.arrow.lastElementChild!;
    if (span.textContent !== text) span.textContent = text;
  }
}
