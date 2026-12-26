import { TILES, tileAt } from "../../core/shared/hex.ts";
import { TILE, type Command, type Player } from "./schema.ts";
import type { Sim } from "./sim.ts";

export interface Brain { next: number; mx: number; my: number; aim: number; dist: number; side: number; a: boolean; b: boolean; barrier: boolean; dash: boolean }
export const newBrain = (): Brain => ({ next: 0, mx: 0, my: 0, aim: 0, dist: 5, side: 1, a: false, b: false, barrier: false, dash: false });

export function botThink(sim: Sim, id: string, p: Player, b: Brain, dt: number): Command {
  const cmd = (): Command => ({ mx: b.mx, my: b.my, aim: b.aim, dist: b.dist, a: b.a, b: b.b, barrier: b.barrier, dash: b.dash, reload: false });
  /** Ghost bots drift towards somebody and spook them now and then. */
  const haunt = (): Command => {
    let near = Infinity;
    for (const o of sim.state.players.values()) {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (!sim.active(o) || sim.sameTeam(p, o) || d >= near) continue;
      near = d;
      b.aim = Math.atan2(o.y - p.y, o.x - p.x) + (sim.rng() - 0.5);
    }
    const go = near === Infinity ? 0 : near > 1.2 ? 0.7 : -0.3;
    b.mx = Math.cos(b.aim) * go; b.my = Math.sin(b.aim) * go;
    b.a = near < sim.rules.ghostRange && sim.rng() < 0.12;
    return cmd();
  };
  b.next -= dt;
  const drifting = !sim.solidAt(p.x + p.vx * 0.1, p.y + p.vy * 0.1);
  if (b.next > 0 && !drifting) return cmd();

  const B = sim.content.bots.main;
  b.next = B.reaction * (0.7 + sim.rng() * 0.6);
  b.a = b.b = b.barrier = b.dash = false;
  b.mx = b.my = 0;
  const behaviour = sim.mode.winBy === "none" ? sim.state.botMode : "fight";
  if (p.ghost && behaviour !== "still") return haunt();
  if (behaviour === "still" || !sim.active(p)) return cmd();

  const safe = (x: number, y: number) => {
    const i = tileAt(x, y);
    return i >= 0 && sim.state.tiles[i] < TILE.FALLING;
  };

  // About to go over the edge: head for the nearest floor, dashing if possible.
  if (drifting || !safe(p.x, p.y)) {
    let best = Infinity, a = 0;
    TILES.forEach((t, i) => {
      if (sim.state.tiles[i] >= TILE.FALLING) return;
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d > 0.9 && d < best) { best = d; a = Math.atan2(t.y - p.y, t.x - p.x); }
    });
    b.mx = Math.cos(a); b.my = Math.sin(a);
    b.dash = !sim.solidAt(p.x, p.y) || Math.hypot(p.vx, p.vy) > 6;
    b.next = 0.05;
    return cmd();
  }

  let target: Player | null = null, dist = Infinity;
  for (const [oid, o] of sim.state.players) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (oid !== id && sim.active(o) && !sim.sameTeam(p, o) && d < dist) { dist = d; target = o; }
  }

  let wx = 0, wy = 0;
  if (behaviour === "fight" && target) {
    const tx = (target.x - p.x) / (dist || 1), ty = (target.y - p.y) / (dist || 1);
    if (sim.rng() < 0.15) b.side *= -1;
    const pull = Math.max(-1, Math.min(1, (dist - B.preferredRange) / 3));
    wx = tx * pull - ty * b.side * 0.8;
    wy = ty * pull + tx * b.side * 0.8;
    b.aim = Math.atan2(ty, tx) + (sim.rng() - 0.5) * 2 * B.aimError;
    b.dist = dist;
    b.a = sim.rng() < B.aggression;
    b.b = dist < 9 && sim.rng() < B.abilityRate * 0.3;
    b.dash = dist < 3.2 && safe(p.x + tx * 4, p.y + ty * 4) && sim.rng() < B.abilityRate * 0.3;
    b.barrier = dist > 3 && sim.rng() < B.abilityRate * 0.08;
    // Something in the way: bomb it if that helps, and otherwise don't waste shots on it.
    const cover = sim.cover(p.x, p.y, target.x, target.y);
    if (cover) {
      const d = Math.hypot(cover.x - p.x, cover.y - p.y), kind = sim.content.obstacles[cover.kind];
      if (kind.shotsToBreak <= 0) b.a = false;
      b.b = kind.bombsToBreak > 0 && d > 3 && d < 9 && sim.rng() < B.abilityRate * 0.3;
      if (b.b) { b.aim = Math.atan2(cover.y - p.y, cover.x - p.x); b.dist = d; }
      b.dash = false;
    }
    if (b.dash) { b.mx = tx; b.my = ty; return cmd(); }
  } else if (sim.rng() < 0.75) {
    const a = b.aim + (sim.rng() - 0.5) * 1.6;
    b.aim = a;
    wx = Math.cos(a); wy = Math.sin(a);
  }

  // Pick the direction that best matches the wish without walking off the map or into a bomb.
  let bestScore = -Infinity;
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2, cx = i === 16 ? 0 : Math.cos(a), cy = i === 16 ? 0 : Math.sin(a);
    let score = cx * wx + cy * wy + sim.rng() * 0.1;
    if (!safe(p.x + cx * 0.9, p.y + cy * 0.9)) score -= 10;
    if (!safe(p.x + cx * 2, p.y + cy * 2)) score -= 3;
    for (const o of sim.state.obstacles.values()) {
      const gap = Math.hypot(o.x - p.x - cx * 0.8, o.y - p.y - cy * 0.8) - o.r - sim.rules.playerRadius;
      if (gap < 0) score += gap * 2.5;
    }
    for (const bomb of sim.state.bombs.values()) {
      const d = Math.hypot(bomb.x - p.x - cx * 1.5, bomb.y - p.y - cy * 1.5);
      if (d < 3.5) score -= (3.5 - d) * 1.5;
    }
    if (score > bestScore) { bestScore = score; b.mx = cx; b.my = cy; }
  }
  if (behaviour === "wander" && (b.mx || b.my)) b.aim = Math.atan2(b.my, b.mx);
  return cmd();
}
