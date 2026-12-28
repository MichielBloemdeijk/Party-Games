import { THINGS } from "../parts.ts";
import { pieceOf, placed } from "../pieces.ts";
import { homeAt } from "../home.ts";
import { PLACES, heightOf } from "../places.ts";
import { artName } from "../art.ts";
import { calls } from "./war.ts";
import type { Order, Player, Ship, ShipState } from "../schema.ts";
import type { At, ShipView } from "./view.ts";

/** Something that you can do where you are, by looking at it. */
export interface Aim { label: string; order: Order }
const REACH = 2.4;

/** Finds what you look at. What is closest to the middle of the screen wins. */
export function findAim(state: ShipState, ship: Ship, p: Player, at: At): Aim | null {
  let best: Aim | null = null, score = 0.62;
  const c = Math.cos(at.pitch), see = [Math.cos(at.aim) * c, Math.sin(at.aim) * c, Math.sin(at.pitch)];
  const test = (x: number, y: number, z: number, label: string, order: Order, extra = 0) => {
    const l = Math.hypot(x, y, z) || 1, off = Math.acos(Math.max(-1, Math.min(1, (x * see[0] + y * see[1] + z * see[2]) / l))) * Math.min(1, 0.45 + l * 0.35) + extra;
    if (off < score) { score = off; best = { label, order }; }
  };
  if (p.on) {
    const home = homeAt(state, p.on), place = home ?? PLACES[p.on - 1], l = Math.hypot(at.x, at.y, at.z) || 1, u = [at.x / l, at.y / l, at.z / l], f = [p.fx, p.fy, p.fz], r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
    if (!place) return null;
    (home?.can ?? place.uses).forEach((q, n) => {
      const h = heightOf(place, ...q.at) + q.up, d = [q.at[0] * h - u[0] * (l + 1.42), q.at[1] * h - u[1] * (l + 1.42), q.at[2] * h - u[2] * (l + 1.42)], on = (a: number[]) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
      if (Math.acos(Math.min(1, u[0] * q.at[0] + u[1] * q.at[1] + u[2] * q.at[2])) * place.r < REACH + 0.6) test(on(f), on(r), on(u), q.label, home ? { k: "use", id: home.can[n].piece, n: home.can[n].n } : { k: "touch", n });
    });
    return best;
  }
  const px = at.x - ship.slot * 100, eye = at.z + 1.42;
  for (const [id, q] of ship.pieces) {
    if (q.out) continue;
    pieceOf(q.what).uses?.forEach((w, n) => {
      const [x, y, z] = placed(q, [w.x, w.y, w.z]);
      if (w.does === "map") {
        // The light above the table counts as something solid, so you never look through it at the chair. When it is your turn it comes before everything that you see behind it, but next to the chair you can still sit down.
        const d = [x - px, y - at.y, z - eye], l = Math.hypot(...d), along = d[0] * see[0] + d[1] * see[1] + d[2] * see[2], by = Math.sqrt(Math.max(0, l * l - along * along));
        if (l < REACH + 0.4 && along > by * 0.7 && by < (calls() ? 1.1 : 0.62)) test(d[0], d[1], d[2], w.label, { k: "use", id: Number(id), n }, -9);
        return;
      }
      if (Math.hypot(x - px, y - at.y) < REACH + q.size * 0.003) test(x - px, y - at.y, z - eye, w.label, { k: "use", id: Number(id), n });
    });
  }
  if (!p.holds) for (const [id, t] of ship.things) if (!t.by && Math.hypot(t.x - px, t.y - at.y) < REACH + 0.5) test(t.x - px, t.y - at.y, t.z - eye, `Pick up the ${THINGS[t.kind as keyof typeof THINGS]?.name ?? "thing"}`, { k: "grab", id }, 0.06);
  return best;
}
/** Who stuck the sticker that you look at? */
export function whoStuck(state: ShipState, ship: Ship, view: ShipView): string {
  const h = view.work.hit(view.camera, 0, 0, 5), l = h && view.work.local(h);
  if (!h || !l) return "";
  let name = "";
  for (const s of ship.stickers.values()) {
    if (s.to !== h.id || (s.nx * l.n.x + s.ny * l.n.z + s.nz * l.n.y) / 127 < 0.6) continue;
    if (Math.max(Math.abs(s.x / 1000 - l.at.x), Math.abs(s.y / 1000 - l.at.z), Math.abs(s.z / 1000 - l.at.y)) < s.size / 220) name = `${artName(s.art)}, stuck by ${state.names.get(ship.authors[s.by] ?? "") || "somebody"}`;
  }
  return name;
}
