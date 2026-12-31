import { teamsIn } from "../../../core/shared/split.ts";
import { BALL_R, bodyOf, eyeOf } from "../move.ts";
import type { PaintState, Player } from "../schema.ts";
import { castRay, passes, rayHit, type Solid } from "../solids.ts";
import { TOUCH_AIM, type Content, type WeaponDef } from "../spec.ts";
import type { Looker } from "./controls.ts";
import type { Place } from "./view.ts";

/** Only these weapons can fire without a Shoot button. */
export const autoGun = (gun: WeaponDef | undefined) => gun?.kind === "bullet" && gun.look === "gun";

type Point = Pick<Place, "x" | "y" | "z">;
const clear = (walls: Solid[], from: Point, to: Point, pad = 0) =>
  !castRay(walls, from.x, from.y, from.z, to.x - from.x, to.y - from.y, to.z - from.z, pad);

/** Only an actual crosshair hit can fire. A near miss can ease the thumb toward the player for the next step. */
export function touchAim(
  state: PaintState, content: Content, me: string, pos: (id: string, p: Player) => Place,
  walls: Solid[], look: Looker, shoulder: Point | null, assistSeconds: number,
): { yaw: number; pitch: number } | null {
  const self = state.players.get(me), mode = content.modes[state.mode];
  if (!mode || state.phase !== "playing" || !self?.inGame || !self.alive || self.ride || self.blind > 0 || self.barrel > 0) return null;
  const gun = content.weapons[self.a.weapon];
  if (!autoGun(gun)) return null;
  const eye = eyeOf({ ...pos(me, self), aim: look.yaw, duck: self.duck });
  const from = shoulder ? { x: eye.x + shoulder.x, y: eye.y + shoulder.y, z: eye.z + shoulder.z } : eye;
  const teams = teamsIn(mode, state.split), radius = content.world.main.playerRadius;
  const flat = gun.range * Math.cos(look.pitch), dx = flat * Math.cos(look.yaw), dy = flat * Math.sin(look.yaw), dz = gun.range * Math.sin(look.pitch);
  const reach = assistSeconds ? TOUCH_AIM.margin / look.zoom : 0;
  let first = Infinity, shoot = false, near: Point | null = null, best = Infinity;
  for (const [id, p] of state.players) {
    if (id === me || !p.inGame || !p.alive) continue;
    const at = pos(id, p), x = at.x - from.x, y = at.y - from.y;
    const pad = reach ? Math.min(radius, Math.hypot(x, y) * reach) : 0;
    if (passes(-x, -y, dx, dy, radius + Math.abs(at.lean) + pad)) continue;
    const enemy = !(teams && self.team === p.team) && p.shield <= 0 && p.barrel <= 0 && p.mirror <= 0;
    for (const part of bodyOf({ ...at, duck: p.duck }, radius)) {
      const hit = rayHit(part, from.x, from.y, from.z, dx, dy, dz);
      if (hit && hit.t < first) {
        first = hit.t;
        shoot = enemy;
      }
      if (!enemy || !pad || first !== Infinity || !rayHit(part, from.x, from.y, from.z, dx, dy, dz, pad)) continue;
      const d = Math.hypot(part.x - from.x, part.y - from.y);
      if (!d) continue;
      // Keep the height the player chose when it already crosses the body.
      const z = Math.max(part.z0, Math.min(part.z1, from.z + d * Math.tan(look.pitch)));
      const error = Math.hypot((part.x - from.x) / d - dx / flat, (part.y - from.y) / d - dy / flat, (z - from.z) / d - dz / flat);
      if (error < best) { best = error; near = { x: part.x, y: part.y, z }; }
    }
  }
  if (first < Infinity) {
    if (!shoot) return null;
    const hit = { x: from.x + first * dx, y: from.y + first * dy, z: from.z + first * dz };
    const x = hit.x - eye.x, y = hit.y - eye.y, z = hit.z - eye.z;
    if (Math.hypot(x, y, z) <= gun.blastRadius || !clear(walls, eye, hit, BALL_R * gun.size) || (shoulder && !clear(walls, from, hit))) return null;
    return shoulder ? { yaw: Math.atan2(y, x), pitch: Math.atan2(z, Math.hypot(x, y)) } : { yaw: look.yaw, pitch: look.pitch };
  }
  if (near && clear(walls, from, near) && (!shoulder || clear(walls, eye, near))) {
    const x = near.x - from.x, y = near.y - from.y;
    const a = Math.atan2(y, x) - look.yaw, yaw = Math.atan2(Math.sin(a), Math.cos(a));
    const pitch = Math.atan2(near.z - from.z, Math.hypot(x, y)) - look.pitch;
    const k = Math.min(1, TOUCH_AIM.speed * assistSeconds / (look.zoom * Math.hypot(yaw, pitch)));
    const next = look.yaw + yaw * k;
    look.yaw = Math.atan2(Math.sin(next), Math.cos(next));
    look.pitch = Math.max(-1.5, Math.min(1.5, look.pitch + pitch * k));
  }
  return null;
}
