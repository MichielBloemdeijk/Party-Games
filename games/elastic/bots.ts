import { HEX_FLOOR, TILE } from "../../core/shared/floor.ts";
import { hanging, tied } from "./group.ts";
import type { Command, Player } from "./schema.ts";
import type { ElasticSim } from "./sim.ts";

/** `saveAt` is when a bot has noticed that its partner dangles. */
export interface Brain extends Command { next: number; saveAt: number }
export const newBrain = (): Brain => ({ next: 0, saveAt: 0, mx: 0, my: 0, aim: 0, yank: false });

/** How bots play: get on both sides of somebody with their partner, push them outwards, and save whoever dangles. */
export function botThink(sim: ElasticSim, id: string, p: Player, b: Brain, dt: number): Command {
  decide(sim, id, p, b, dt);
  return { mx: b.mx, my: b.my, aim: b.aim, yank: b.yank };
}

function decide(sim: ElasticSim, id: string, p: Player, b: Brain, dt: number): void {
  b.next -= dt;
  const safe = (x: number, y: number) => sim.safeAt(x, y), vx = p.mx + p.vx, vy = p.my + p.vy, drifting = !safe(p.x + vx * 0.15, p.y + vy * 0.15);
  // In a larger group: whoever needs help, and otherwise the first who is there.
  const mates = sim.bands.mates(id), mate = mates.find(([, q]) => hanging(q)) ?? mates.find(([, q]) => tied(q)), q = mate?.[1], saving = !!q && hanging(q);
  if (b.next > 0 && !drifting && !saving) return;

  const B = sim.content.bots.main, { mode } = sim;
  b.next = B.reaction * (0.6 + sim.rng() * 0.5);
  b.yank = false;
  b.mx = b.my = 0;
  if (!saving) b.saveAt = 0;
  if (!sim.active(p) || p.yankT > 0) return;

  /** Walks where it wants to go, but never off the floor. */
  const walk = (wx: number, wy: number) => {
    let best = -Infinity;
    const out = Math.hypot(p.x, p.y) || 1;
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2, cx = i === 16 ? 0 : Math.cos(a), cy = i === 16 ? 0 : Math.sin(a);
      let score = cx * wx + cy * wy + sim.rng() * 0.05;
      if (!safe(p.x + cx * 0.8 + p.vx * 0.12, p.y + cy * 0.8 + p.vy * 0.12)) score -= 10;
      if (!safe(p.x + cx * 1.8, p.y + cy * 1.8)) score -= 1.2 * B.tactics;
      if (!safe(p.x + (p.x / out) * 1.5, p.y + (p.y / out) * 1.5)) score -= (cx * p.x + cy * p.y) / out;
      if (score > best) { best = score; b.mx = cx; b.my = cy; }
    }
    if (b.mx || b.my) b.aim = Math.atan2(b.my, b.mx);
  };

  if (drifting || !safe(p.x, p.y)) {
    let near = Infinity;
    HEX_FLOOR.tiles.forEach((t, i) => {
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (sim.state.tiles[i] < TILE.FALLING && d > 0.6 && d < near) { near = d; b.aim = Math.atan2(t.y - p.y, t.x - p.x); }
    });
    b.mx = Math.cos(b.aim); b.my = Math.sin(b.aim);
    b.next = 0.05;
    if (!saving) return;
  }

  if (saving) {
    // It takes a moment to notice. A bot that plays with a person is always quick.
    b.saveAt ||= sim.time + B.reaction * (q.bot ? 2 + sim.rng() * 5 : 1.5);
    b.yank = sim.time > b.saveAt && sim.solidAt(p.x, p.y);
    b.next = 0.08;
    if (!drifting) { const d = Math.hypot(q.x - p.x, q.y - p.y) || 1, back = d < mode.bandLength ? 1 : 0.4; walk(((p.x - q.x) / d) * back, ((p.y - q.y) / d) * back); }
    return;
  }

  // Somebody who is close to both, near the edge, and best of all busy holding their own partner.
  let t: Player | null = null, best = Infinity;
  for (const [other, o] of sim.state.players) {
    if (!sim.active(o) || o.shield > 0 || sim.sameTeam(p, o)) continue;
    const v = Math.hypot(o.x - p.x, o.y - p.y) + (q ? 0.7 * Math.hypot(o.x - q.x, o.y - q.y) : 0) - 0.4 * Math.hypot(o.x, o.y) - (sim.bands.mates(other).some(([, m]) => hanging(m)) ? 7 * B.tactics : 0);
    if (v < best) { best = v; t = o; }
  }
  if (!q) return walk(-p.x * 0.1, -p.y * 0.1);
  const gx = q.x - p.x, gy = q.y - p.y, gap = Math.hypot(gx, gy) || 1;
  if (!t) return walk((gap > 3 ? gx / gap : 0) - p.x * 0.1, (gap > 3 ? gy / gap : 0) - p.y * 0.1);

  // Yank when somebody stands between the two. People don't like to be pulled around all the time, so bots do that less to them.
  if (p.dashCd <= 0 && gap > 2.2 && safe(p.x, p.y)) {
    for (const o of sim.state.players.values()) {
      if (!sim.active(o) || o.shield > 0 || sim.sameTeam(p, o)) continue;
      const k = ((o.x - p.x) * gx + (o.y - p.y) * gy) / (gap * gap);
      if (k < 0.1 || k > 0.9 || Math.hypot(o.x - p.x - gx * k, o.y - p.y - gy * k) > 0.9) continue;
      if (sim.rng() < B.yanks * (q.bot ? 0.3 : 0.12)) b.yank = true;
    }
  }

  // The line between the two starts on the inside of the target, and then goes outwards.
  const r = Math.hypot(t.x, t.y), mid = Math.hypot(p.x + q.x, p.y + q.y) || 1, ux = r > 1.5 ? t.x / r : -(p.x + q.x) / mid, uy = r > 1.5 ? t.y / r : -(p.y + q.y) / mid;
  const along = (o: Player) => (o.x - t.x) * ux + (o.y - t.y) * uy, side = (o: Player) => (o.y - t.y) * ux - (o.x - t.x) * uy;
  const mine = side(p), theirs = side(q), s = q.bot ? (mine === theirs ? id > mate[0] : mine > theirs) ? 1 : -1 : theirs > 0 ? -1 : 1;
  const wide = mode.bandLength * 0.5 + 0.9, ready = gap > mode.bandLength && mine * theirs < 0 && (along(p) + along(q)) / 2 < 0.4, deep = ready ? 2 : -1.3;
  let x = t.x - uy * s * wide + ux * deep, y = t.y + ux * s * wide + uy * deep;
  // A person decides where to go. The bot stays within reach of the band and takes the other side.
  if (!q.bot) {
    const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy), most = mode.bandLength + 1;
    if (d > most) { x = q.x + (dx / d) * most; y = q.y + (dy / d) * most; }
  }
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1, go = Math.min(1, d / 0.8);
  // Don't lean on the band while walking somewhere together.
  const lean = !ready && gap > mode.bandLength ? (q.bot ? 0.5 : 0.8) : 0;
  walk((dx / d) * go + (gx / gap) * lean, (dy / d) * go + (gy / gap) * lean);
}
