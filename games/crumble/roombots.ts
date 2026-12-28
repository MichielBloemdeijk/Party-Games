import type { Brain } from "./bots.ts";
import { circleHitsWall } from "./geometry.ts";
import { distancesTo, nextStep, reachable } from "./paths.ts";
import { TILE, type Command, type Player } from "./schema.ts";
import type { Sim } from "./sim.ts";
import { tacticsOf } from "./tactics.ts";

/** What a bot remembers between decisions when it fights in rooms. */
export interface Hunt { target: string; seen: number; x: number; y: number; lost: number; hide: number; goal: number; until: number }
export const newHunt = (): Hunt => ({ target: "", seen: 0, x: 0, y: 0, lost: 99, hide: -1, goal: -1, until: 0 });

/** Can a bot at p see and shoot somebody there? */
const sees = (sim: Sim, p: Player, x: number, y: number) => !sim.walled(p.x, p.y, x, y) && !sim.cover(p.x, p.y, x, y);

/**
 * One decision in a level with walls. Bots only shoot at what they can see, look around corners where they last saw
 * somebody, and hide to recover. The buttons in `b` have already been released.
 */
export function thinkInRooms(sim: Sim, id: string, p: Player, b: Brain): void {
  const B = sim.skillOf(p), C = sim.classOf(p), T = tacticsOf(sim.content, C), h = b.hunt, gun = sim.content.weapons[C.primary];
  const extra = sim.content.weapons[C.secondary] as typeof gun | undefined, { grid, state } = sim;
  const radius = sim.rules.playerRadius, dt = b.next, smart = () => sim.rng() < B.tactics;
  const obstacles = [...state.obstacles.values()].map((o) => ({ x: o.x, y: o.y, r: o.r, kind: o.kind }));
  const taken = new Set(obstacles.map((o) => grid.at(o.x, o.y))), blocked = (i: number) => sim.tile(i) >= TILE.FALLING || taken.has(i);
  const here = grid.at(p.x, p.y);
  /** All bots share these, because the map is the same for everybody. */
  const wayTo = (goal: number): Int16Array => { let way = sim.ways.get(goal); if (!way) sim.ways.set(goal, (way = distancesTo(grid, goal, blocked))); return way; };
  /** Walks there around walls and obstacles. */
  const walkTo = (goal: number): { x: number; y: number } => {
    if (goal < 0 || here < 0 || goal === here) return { x: 0, y: 0 };
    const way = wayTo(goal), wide = radius * 0.9;
    const clear = (i: number) => {
      const t = grid.tiles[i], dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) || 1, sx = (-dy / d) * wide, sy = (dx / d) * wide;
      return !sim.walled(p.x + sx, p.y + sy, t.x + sx, t.y + sy) && !sim.walled(p.x - sx, p.y - sy, t.x - sx, t.y - sy)
        && !obstacles.some((o) => { const k = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d))); return Math.hypot(p.x + dx * k - o.x, p.y + dy * k - o.y) < o.r + wide; });
    };
    const i = nextStep(grid, way, here, clear), to = grid.tiles[i < 0 ? goal : i], d = Math.hypot(to.x - p.x, to.y - p.y) || 1;
    return { x: (to.x - p.x) / d, y: (to.y - p.y) / d };
  };

  // Who is in view? Prefer somebody close, or nearly out.
  const enemies = [...state.players].filter(([oid, o]) => oid !== id && sim.active(o) && !sim.sameTeam(p, o));
  let target: Player | null = null, best = Infinity;
  for (const [oid, o] of enemies) {
    const v = Math.hypot(o.x - p.x, o.y - p.y) - (oid === h.target ? 2 : 0) - (o.maxHp > 0 ? B.tactics * 5 * (1 - o.hp / o.maxHp) : 0);
    if (v >= best || !sees(sim, p, o.x, o.y)) continue;
    best = v; target = o;
    if (h.target !== oid) { h.target = oid; h.seen = 0; }
  }
  const health = p.maxHp > 0 ? p.hp / p.maxHp : 1, empty = gun.magazine > 0 && (p.a.reload > 0 || p.a.ammo <= 0);
  let wx = 0, wy = 0;

  // Hurt or out of ammo: get out of sight, unless the other one is nearly out too.
  if (h.hide >= 0 && (health > 0.75 && !empty || sim.time > h.until)) h.hide = -1;
  if (h.hide < 0 && enemies.length && sim.time > h.until && health < 0.4 && smart() && !(target && target.maxHp > 0 && target.hp < p.hp)) {
    const way = wayTo(here);
    let score = 14;
    for (let n = 0; n < 40; n++) {
      const i = Math.floor(sim.rng() * grid.tiles.length), t = grid.tiles[i];
      if (blocked(i) || !reachable(way[i])) continue;
      const v = way[i] + enemies.filter(([, o]) => !sim.walled(o.x, o.y, t.x, t.y)).length * 12 - Math.min(8, ...enemies.map(([, o]) => Math.hypot(o.x - t.x, o.y - t.y)));
      if (v < score) { score = v; h.hide = i; }
    }
    h.until = sim.time + 7;
  }

  if (target) {
    const t = target, dist = Math.hypot(t.x - p.x, t.y - p.y) || 1, tx = (t.x - p.x) / dist, ty = (t.y - p.y) / dist;
    h.seen += dt; h.lost = 0; h.x = t.x; h.y = t.y;
    const aimAt = (s: number) => {
      const x = t.x + B.lead * (t.mx + t.vx * 0.5) * s - p.x, y = t.y + B.lead * (t.my + t.vy * 0.5) * s - p.y;
      b.aim = Math.atan2(y, x) + (sim.rng() - 0.5) * 2 * B.aimError; b.dist = Math.hypot(x, y);
    };
    aimAt(dist / gun.speed);
    const ready = h.seen >= B.notice;
    if (sim.rng() < 0.2) b.side *= -1;
    const pull = Math.max(-1, Math.min(1, (dist - T.range * B.keepDistance) / 3));
    wx = tx * pull - ty * b.side * 0.9; wy = ty * pull + tx * b.side * 0.9;

    b.a = ready && !empty && dist < T.reach && !(T.blast && dist < T.blast && smart()) && sim.rng() < 0.35 + B.aggression * 0.65;
    if (extra && ready && p.b.cd <= 0) {
      const lob = extra.kind === "lob", near = extra.blastRadius > 0 ? extra.blastRadius + 0.6 : 0;
      b.b = dist < Math.min(9, extra.range + 1) && dist > near && sim.rng() < B.abilityRate * 0.25;
      if (b.b) aimAt(lob ? Math.min(extra.fuse, 0.6) : dist / extra.speed);
    }
    b.barrier = dist > 3.5 && sim.rng() < B.abilityRate * (T.bunker || empty || h.hide >= 0 ? 0.35 : 0.05);
    const leap = C.dashSpeed * C.dashTime;
    if (p.dashCd <= 0 && ready && h.hide < 0 && dist < leap && sim.rng() < B.abilityRate * 0.4 * T.ram) { b.dash = true; b.mx = tx; b.my = ty; return; }
    if (p.dashCd <= 0 && T.shy && dist < 4 && sim.rng() < B.abilityRate * 0.4) { b.dash = true; wx = -tx - ty * b.side; wy = -ty + tx * b.side; }
  } else {
    h.seen = 0; h.lost += dt;
    b.reload = gun.magazine > 0 && p.a.ammo < gun.magazine * 0.6 && smart();
    // Where somebody was last seen, otherwise towards the noise of a fight somewhere.
    if (h.lost < 4 && Math.hypot(h.x - p.x, h.y - p.y) > 1.5) h.goal = grid.at(h.x, h.y);
    else if (h.goal < 0 || h.goal === here || sim.time > h.until || sim.rng() < 0.02) {
      h.lost = 99;
      const pick = enemies.map(([, o]) => ({ o, d: Math.hypot(o.x - p.x, o.y - p.y) * (0.7 + sim.rng() * 0.6) })).sort((x, y) => x.d - y.d)[0]?.o;
      h.goal = pick ? grid.at(pick.x, pick.y) : Math.floor(sim.rng() * grid.tiles.length);
      if (blocked(h.goal)) h.goal = -1;
      if (h.hide < 0) h.until = sim.time + 3;
    }
    const to = walkTo(h.goal);
    wx = to.x; wy = to.y;
    if (wx || wy) b.aim = Math.atan2(wy, wx) + (sim.rng() - 0.5) * 0.3;
    // A bomb around the corner.
    if (extra?.kind === "lob" && p.b.cd <= 0 && h.lost < 1.5 && smart() && !sim.walled(p.x, p.y, h.x, h.y) && Math.hypot(h.x - p.x, h.y - p.y) > extra.blastRadius + 0.6) {
      b.b = true; b.aim = Math.atan2(h.y - p.y, h.x - p.x); b.dist = Math.hypot(h.x - p.x, h.y - p.y);
    }
    // Something breakable blocks the only way.
    const near = obstacles.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 1.6 && sim.content.obstacles[o.kind]?.shotsToBreak > 0);
    if (near && h.goal >= 0 && !reachable(wayTo(h.goal)[here])) { b.aim = Math.atan2(near.y - p.y, near.x - p.x); b.a = true; }
  }
  if (h.hide >= 0) { const to = walkTo(h.hide); wx = to.x; wy = to.y; }

  // The direction that comes closest to the wish without bumping into anything or walking into a bomb.
  let bestScore = -Infinity;
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2, cx = i === 16 ? 0 : Math.cos(a), cy = i === 16 ? 0 : Math.sin(a);
    let score = cx * wx + cy * wy + sim.rng() * 0.05;
    const x = p.x + cx * 0.7, y = p.y + cy * 0.7, block = sim.block(x, y, radius);
    if (block) score -= block.depth * 1.5;
    const floor = grid.at(p.x + cx * 0.9, p.y + cy * 0.9);
    if (floor < 0 || sim.tile(floor) === TILE.GONE || sim.tile(floor) === TILE.FALLING) score -= 10;
    for (const o of obstacles) { const gap = Math.hypot(o.x - x, o.y - y) - o.r - radius; if (gap < 0) score += gap * 2; }
    for (const w of state.barriers.values()) { const hit = circleHitsWall(x, y, radius, w); if (hit) score -= hit.depth * 1.5; }
    for (const bomb of state.bombs.values()) { const d = Math.hypot(bomb.x - x, bomb.y - y); if (d < 3.5 && !sim.walled(bomb.x, bomb.y, x, y)) score -= (3.5 - d) * 0.9 * B.tactics; }
    if (score > bestScore) { bestScore = score; b.mx = cx; b.my = cy; }
  }
}
