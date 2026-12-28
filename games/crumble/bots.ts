import { newHunt, thinkInRooms, type Hunt } from "./roombots.ts";
import { TILE, type Command, type Player } from "./schema.ts";
import { shoved } from "./stakes.ts";
import type { Sim } from "./sim.ts";
import { tacticsOf } from "./tactics.ts";

export interface Brain { next: number; mx: number; my: number; aim: number; dist: number; side: number; a: boolean; b: boolean; barrier: boolean; dash: boolean; reload: boolean; hunt: Hunt }
export const newBrain = (): Brain => ({ next: 0, mx: 0, my: 0, aim: 0, dist: 5, side: 1, a: false, b: false, barrier: false, dash: false, reload: false, hunt: newHunt() });

export function botThink(sim: Sim, id: string, p: Player, b: Brain, dt: number): Command {
  const cmd = (): Command => {
    let mx = b.mx, my = b.my;
    // Feet stop by themselves at the edge, like anybody's would.
    if (!b.dash && p.dashT <= 0 && sim.grid.kind === "hex" && sim.active(p) && sim.tile(sim.grid.at(p.x, p.y)) < TILE.FALLING) {
      const x = p.x + (p.mx + p.vx) * 0.12, y = p.y + (p.my + p.vy) * 0.12, i = sim.grid.at(x + mx * 0.55, y + my * 0.55);
      if (i < 0 || sim.tile(i) >= TILE.FALLING) {
        const here = sim.grid.tiles[sim.grid.at(p.x, p.y)], dx = here.x - p.x, dy = here.y - p.y, d = Math.hypot(dx, dy);
        mx = d > 0.2 ? dx / d : 0; my = d > 0.2 ? dy / d : 0;
      }
    }
    return { mx, my, aim: b.aim, dist: b.dist, a: b.a, b: b.b, barrier: b.barrier, dash: b.dash, reload: b.reload };
  };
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
  /** Heads for the tile where a dash would end, the one that is easiest to hit. */
  const leapTo = (): boolean => {
    const C = sim.classOf(p), leap = C.dashSpeed * C.dashTime; let best = 0.9;
    for (const [i, t] of sim.grid.tiles.entries()) { const d = Math.hypot(t.x - p.x, t.y - p.y), off = Math.abs(d - leap); if (sim.tile(i) < TILE.FALLING && off < best) { best = off; b.mx = (t.x - p.x) / d; b.my = (t.y - p.y) / d; } }
    return best < 0.9;
  };
  b.next -= dt;
  const drifting = !sim.solidAt(p.x + p.vx * 0.1, p.y + p.vy * 0.1);
  // Walking towards a hole is worth a second thought.
  const blind = p.dashT <= 0 && sim.grid.kind === "hex" && !sim.solidAt(p.x + p.mx * 0.14, p.y + p.my * 0.14);
  if (b.next > 0 && !drifting && !blind) return cmd();

  const B = sim.skillOf(p);
  b.next = B.reaction * (0.7 + sim.rng() * 0.6);
  b.a = b.b = b.barrier = b.dash = b.reload = false;
  b.mx = b.my = 0;
  const behaviour = sim.mode.winBy === "none" ? sim.state.botMode : "fight";
  if (p.ghost && behaviour !== "still") return haunt();
  // Pushed over the edge, a quick one dashes back.
  if (p.alive && p.fall > 0 && p.fall < sim.rules.edgeSave && p.dashCd <= 0 && behaviour !== "still" && sim.rng() < B.tactics * 0.08) {
    b.dash = leapTo(); b.next = 0;
    return cmd();
  }
  if (behaviour === "still" || !sim.active(p)) return cmd();

  if (sim.grid.kind === "square" && behaviour === "fight" && sim.active(p) && sim.solidAt(p.x, p.y)) {
    // Corners come up quickly, so look where to walk more often.
    b.next = Math.min(b.next, 0.15);
    return thinkInRooms(sim, id, p, b), cmd();
  }

  const safe = (x: number, y: number) => {
    const i = sim.grid.at(x, y);
    return i >= 0 && sim.state.tiles[i] < TILE.FALLING;
  };

  // About to go over the edge: head for the nearest floor, dashing if possible.
  if (drifting || !safe(p.x, p.y)) {
    let best = Infinity, a = 0;
    sim.grid.tiles.forEach((t, i) => {
      if (sim.state.tiles[i] >= TILE.FALLING) return;
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d > 0.9 && d < best) { best = d; a = Math.atan2(t.y - p.y, t.x - p.x); }
    });
    b.mx = Math.cos(a); b.my = Math.sin(a);
    b.dash = p.dashCd <= 0 && (!sim.solidAt(p.x, p.y) || Math.hypot(p.vx, p.vy) > 6 || best > 2.2) && leapTo();
    b.next = 0.05;
    return cmd();
  }

  const C = sim.classOf(p), T = tacticsOf(sim.content, C), gun = sim.content.weapons[C.primary], extra = sim.content.weapons[C.secondary] as typeof gun | undefined;
  /** Clever bots nearly always think of it, others now and then. */
  const smart = () => sim.rng() < B.tactics;
  /** How far the floor goes on in a direction, up to 6. */
  const floor = (x: number, y: number, dx: number, dy: number) => { let d = 0; while (d < 6 && safe(x + dx * (d + 0.6), y + dy * (d + 0.6))) d += 0.6; return d; };

  // Somebody close by, preferably an easy one to knock out.
  let target: Player | null = null, dist = Infinity, best = Infinity;
  for (const [oid, o] of sim.state.players) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (oid === id || !sim.active(o) || sim.sameTeam(p, o)) continue;
    const v = d - B.tactics * Math.min(4, o.dmg * 0.03);
    if (v < best) { best = v; dist = d; target = o; }
  }

  let wx = 0, wy = 0, tx = 0, ty = 0;
  if (behaviour === "fight" && target) {
    const t = target, R = sim.rules;
    tx = (t.x - p.x) / (dist || 1); ty = (t.y - p.y) / (dist || 1);
    /** Where the target will be. */
    const ahead = (s: number) => {
      const glide = (1 - Math.exp(-R.knockDecay * s)) / R.knockDecay;
      return { x: t.x + B.lead * (t.mx * s + t.vx * glide) - p.x, y: t.y + B.lead * (t.my * s + t.vy * glide) - p.y };
    };
    const aimAt = (at: { x: number; y: number }) => { b.aim = Math.atan2(at.y, at.x) + (sim.rng() - 0.5) * 2 * B.aimError; b.dist = Math.hypot(at.x, at.y); };

    // Circle around the target until there is a hole behind it.
    if (smart()) {
      const turn = (a: number) => floor(t.x, t.y, tx * Math.cos(a) - ty * Math.sin(a), tx * Math.sin(a) + ty * Math.cos(a));
      const left = turn(-0.6), right = turn(0.6);
      if (Math.abs(left - right) > 0.5) b.side = left < right ? 1 : -1;
    } else if (sim.rng() < 0.15) b.side *= -1;
    const want = T.range * B.keepDistance, room = floor(p.x, p.y, -tx, -ty);
    let pull = Math.max(-1, Math.min(1, (dist - want) / 3));
    // Stepping back only makes sense with enough floor behind.
    if (pull < 0 && smart()) pull *= Math.max(0, Math.min(1, (room - 3) / 3));
    wx = tx * pull - ty * b.side * 0.8;
    wy = ty * pull + tx * b.side * 0.8;
    // Whoever fights from far needs floor on all sides, so stays near the middle.
    const out = Math.hypot(p.x, p.y);
    if (out > 3 && want > 6) { const k = 0.4 * B.tactics * Math.min(1, (out - 3) / 5); wx -= (p.x / out) * k; wy -= (p.y / out) * k; }

    // Shooting, unless it is too far, or hurts or drops the bot itself.
    aimAt(ahead(dist / gun.speed));
    b.a = p.shield <= 0.3 && sim.rng() < B.aggression;
    if (b.a && smart()) {
      const back = gun.recoil * R.knockScale;
      if (dist > T.reach || (T.blast && dist < T.blast)) b.a = false;
      else if (back > 0.4 && floor(p.x, p.y, -tx, -ty) < back + 0.6) b.a = false;
    }
    const empty = gun.magazine > 0 && (p.a.reload > 0 || p.a.ammo <= 0);
    b.reload = gun.magazine > 0 && !b.a && p.a.ammo < gun.magazine * 0.5 && dist > T.reach && smart();

    // Bombs go where the target is heading, and never at their own feet.
    if (extra) {
      const lob = extra.kind === "lob", near = extra.blastRadius > 0 ? extra.blastRadius + 0.6 : 0;
      b.b = p.b.cd <= 0 && dist < Math.min(9, extra.range + 1) && (dist > near || !smart()) && sim.rng() < B.abilityRate * 0.3;
      if (b.b) aimAt(ahead(lob ? Math.min(extra.fuse, 0.6) : dist / extra.speed));
    }

    // Dashing into somebody, most of all when that sends them over the edge.
    const leap = C.dashSpeed * C.dashTime, huge = p.giant > 0, shove = ((huge ? R.giantKnock : 1) * C.dashKnock * R.knockScale * shoved(t.dmg, R.damageToKnock)) / sim.classOf(t).weight;
    const finish = floor(t.x, t.y, tx, ty) < shove, lands = [0.4, 0.7, 1, 1.3].every((k) => safe(p.x + tx * leap * k, p.y + ty * leap * k));
    b.dash = p.dashCd <= 0 && dist < leap * 0.8 + 0.4 && lands && !(t.giant > 0) && sim.rng() < B.abilityRate * (huge ? 2 : finish && smart() ? 1.2 : 0.3 * T.ram);
    let dx = tx, dy = ty;
    // A sniper would rather get away from somebody this close.
    if (T.shy && !b.dash && p.dashCd <= 0 && dist < 3.5 && sim.rng() < B.abilityRate * 0.4 && smart() && floor(p.x, p.y, -tx, -ty) > leap + 0.5) { b.dash = true; dx = -tx; dy = -ty; }

    // Barriers: to shoot through, or to hide behind while reloading.
    b.barrier = dist > 3 && sim.rng() < B.abilityRate * (T.bunker || empty ? 0.35 : 0.04);

    // Something in the way: bomb it if that helps, and otherwise don't waste shots on it.
    const cover = sim.cover(p.x, p.y, t.x, t.y);
    if (cover) {
      const d = Math.hypot(cover.x - p.x, cover.y - p.y), kind = sim.content.obstacles[cover.kind], blasts = gun.blastRadius > 0 && kind.bombsToBreak > 0 && d > T.blast;
      if (kind.shotsToBreak <= 0 && !blasts) b.a = false;
      b.b = !!extra && kind.bombsToBreak > 0 && d > 3 && d < 9 && sim.rng() < B.abilityRate * 0.3;
      if (b.b) { b.aim = Math.atan2(cover.y - p.y, cover.x - p.x); b.dist = d; }
      b.dash = false;
    }
    if (b.dash) { b.mx = dx; b.my = dy; return cmd(); }
  } else if (sim.rng() < 0.75) {
    const a = b.aim + (sim.rng() - 0.5) * 1.6;
    b.aim = a;
    wx = Math.cos(a); wy = Math.sin(a);
  }

  // A giant star is worth a walk.
  const star = sim.state;
  if (star.star !== 0 && behaviour === "fight" && p.giant <= 0) { const dx = star.starX - p.x, dy = star.starY - p.y, d = Math.hypot(dx, dy); if (d < 9 && d > 0.1) { const k = 1.5 * B.tactics * (1 - d / 14); wx += (dx / d) * k; wy += (dy / d) * k; } }
  // Giants get close, and slam where the floor will hold them. Everybody else runs.
  if (p.giant > 0) { wx = tx; wy = ty; b.b = false; b.a = dist < sim.rules.slamReach * 0.75 && sim.tile(sim.grid.at(p.x, p.y)) === TILE.SOLID; }
  else for (const o of sim.state.players.values()) {
    if (o.giant <= 0 || !sim.active(o) || sim.sameTeam(p, o)) continue;
    const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy);
    if (d < 6 && d > 0.1) { wx += (dx / d) * 2; wy += (dy / d) * 2; }
    if (o === target && gun.blastRadius <= 0) b.a = false;
  }

  const careful = B.tactics * Math.min(1.6, 0.6 + p.dmg / 100);
  // Pick the direction that best matches the wish without walking off the map or into a bomb.
  let bestScore = -Infinity;
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2, cx = i === 16 ? 0 : Math.cos(a), cy = i === 16 ? 0 : Math.sin(a);
    let score = cx * wx + cy * wy + sim.rng() * 0.1;
    if (!safe(p.x + cx * 0.9, p.y + cy * 0.9)) score -= 10;
    if (!safe(p.x + cx * 2, p.y + cy * 2)) score -= 3;
    if (sim.doomed(p.x + cx * 1.6, p.y + cy * 1.6, 3)) score -= 4;
    // Never fight with your back to the edge.
    if (tx || ty) { const back = floor(p.x + cx, p.y + cy, -tx, -ty); if (back < 4) score -= (4 - back) * 0.3 * careful; }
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
