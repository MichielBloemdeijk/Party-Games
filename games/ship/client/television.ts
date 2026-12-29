import { Vector3, type PerspectiveCamera } from "three";
import { courseOf, pointAt } from "../course.ts";
import type { Pilot } from "../derbySchema.ts";
import type { Fx, Player, ShipState } from "../schema.ts";
import type { CameraShip } from "./derby.ts";

/** Hang Out only shows the outside of an active owner's ship, including when a guest is at its helm. */
export function onScreen(p: Player, id: string, s: ShipState): boolean {
  return s.derby ? s.pilots.has(id) : p.inGame && !p.calm && !!s.ships.get(id)?.rooms.size;
}

const moving = (p: Pilot) => !p.done && (p.burn || Math.hypot(p.vx, p.vy) > 2);

/** Leave parked pilots in the pin list. In auto, favour the action and stay for the finish animation. */
export function eligible(_: Player, id: string, s: ShipState): boolean {
  const p = s.pilots.get(id);
  if (!p || s.phase !== "playing") return true;
  if (p.done) return s.derby === "race" && s.timer - p.done < 2.6;
  if (moving(p)) return true;
  for (const q of s.pilots.values()) if (moving(q)) return false;
  return true;
}

export function subject(f: Fx, s: ShipState): string | undefined {
  if (!s.derby) {
    if (f.k !== "knock" && f.k !== "landed" && f.k !== "left" && f.k !== "thump") return;
    const owner = s.players.get(f.ship);
    return owner && onScreen(owner, f.ship, s) ? f.ship : undefined;
  }
  switch (f.k) {
    case "flushed": case "item": case "pipe": case "tow": case "sling": case "ring": case "ram": return f.id;
    case "crash": return f.hard > 16 ? f.a : undefined;
    case "bare": case "off": return f.by || f.id;
  }
}

export function label(_: Player, id: string, s: ShipState): string {
  if (!s.derby) {
    const ship = s.ships.get(id);
    return ship?.burn ? "Flying" : ship?.at ? "Landed" : "In orbit";
  }
  const p = s.pilots.get(id);
  if (!p) return "";
  if (s.derby === "scrap") return String(s.phase === "results" ? p.points : p.hits);
  if (p.done) {
    const tenths = Math.round(p.done * 10);
    return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
  }
  return `${Math.max(0, Math.floor(p.far * 100 / courseOf(s.course).long))}%`;
}

/** Follow the actual model, including its trip in the glove. Look into bends and frame both ships in a duel. */
export class ChaseCamera {
  focus = "";
  private at = new Vector3();
  private reach = 0;
  private pan = 0;
  private clock = 0;

  frame(s: ShipState, ships: ReadonlyMap<string, CameraShip>, camera: PerspectiveCamera, dt: number, aspect: number, still: boolean): Vector3 {
    const id = this.focus, p = s.pilots.get(id), ship = ships.get(id);
    if (!ship || !p) return this.at;
    for (const [other, q] of ships) {
      const ring = q.circle.material;
      if (!Array.isArray(ring)) ring.opacity = other === id ? 0.96 : 0.38;
    }
    const { x, y, z } = ship.obj.position, race = s.derby === "race" ? courseOf(s.course) : null;
    const heading = race ? pointAt(race, p.far + 30).a : 0;
    let dx = 0, dz = 0, separation = 0;
    if (race) {
      // As they finish, stay on the bowl until the whole ship goes under.
      if (p.done) { dx = race.toilet.x - x; dz = race.toilet.y - z; }
      else { dx = Math.sin(heading) * 7 + p.vx * 0.13; dz = Math.cos(heading) * 7 + p.vy * 0.13; }
    } else {
      let nearest = 46;
      for (const [other, q] of ships) {
        if (other === id || s.pilots.get(other)?.pest) continue;
        const a = q.obj.position, d = Math.hypot(a.x - x, a.z - z);
        if (d >= nearest) continue;
        nearest = d;
        const k = Math.min(0.45, (46 - d) / 26);
        dx = (a.x - x) * k; dz = (a.z - z) * k; separation = d * k;
      }
    }
    const cut = !this.reach || Math.hypot(x - this.at.x, z - this.at.z) > this.reach * 0.52;
    const k = cut ? 1 : 1 - Math.exp(-dt * 10), zoom = cut ? 1 : 1 - Math.exp(-dt * 2.2);
    this.at.x += (x + dx - this.at.x) * k;
    this.at.y += (y * 0.45 - this.at.y) * k;
    this.at.z += (z + dz - this.at.z) * k;
    this.clock += dt;
    const sweep = still ? 0 : Math.sin(this.clock * 0.24) * (race ? 0.37 : 0.68);
    const angle = heading + sweep - this.pan;
    this.pan += Math.atan2(Math.sin(angle), Math.cos(angle)) * zoom;
    const pitch = still ? 1.03 : (race ? 0.77 : 0.94) + 0.1 * Math.sin(this.clock * 0.33);
    const far = Math.max(ship.reach * 5, race ? 67 + Math.min(22, Math.hypot(p.vx, p.vy) * 0.33) : 64 + separation * 1.8);
    this.reach += (far - this.reach) * zoom;
    const d = this.reach / Math.min(1, aspect ** 0.54), ground = Math.cos(pitch) * d;
    camera.aspect = aspect; camera.fov = aspect < 1 ? 51 : 42;
    camera.position.set(this.at.x - Math.sin(this.pan) * ground, this.at.y + Math.sin(pitch) * d, this.at.z - Math.cos(this.pan) * ground);
    camera.lookAt(this.at); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    return this.at;
  }
}
