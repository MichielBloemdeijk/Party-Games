import { HEX_FLOOR, TILE } from "../../core/shared/floor.ts";
import { hanging, knotOf, tied, type Point } from "./group.ts";
import type { Command, Player } from "./schema.ts";
import type { ElasticSim } from "./sim.ts";

/** `saveAt` is when a bot has noticed that its partner dangles. */
export interface Brain extends Command { next: number; saveAt: number }
export const newBrain = (): Brain => ({ next: 0, saveAt: 0, mx: 0, my: 0, aim: 0, yank: false });

/**
 * How bots play: get on both sides of somebody with their partner, push them outwards, and save whoever dangles.
 * In a group of three, whoever is furthest inside stays behind, so that the band makes a V around the target.
 */
export function botThink(sim: ElasticSim, id: string, p: Player, b: Brain, dt: number): Command {
  decide(sim, id, p, b, dt);
  return { mx: b.mx, my: b.my, aim: b.aim, yank: b.yank };
}

/** Does the straight way from a to b go over the hole in the middle? */
function across(hole: number, a: Point, b: Point): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
  return hole > 0 && Math.hypot(a.x + dx * k, a.y + dy * k) < hole;
}
/** How far it is to walk, around the hole. */
function walkTo(hole: number, a: Point, b: Point): number {
  const straight = Math.hypot(b.x - a.x, b.y - a.y);
  if (!across(hole, a, b)) return straight;
  const turn = Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y));
  return Math.max(straight, (turn * (Math.hypot(a.x, a.y) + Math.hypot(b.x, b.y))) / 2);
}

function decide(sim: ElasticSim, id: string, p: Player, b: Brain, dt: number): void {
  b.next -= dt;
  const safe = (x: number, y: number) => sim.safeAt(x, y), vx = p.mx + p.vx, vy = p.my + p.vy, drifting = !safe(p.x + vx * 0.15, p.y + vy * 0.15);
  // Whoever needs help, and otherwise the first who is there.
  const mates = sim.bands.mates(id).filter(([, q]) => tied(q)), low = mates.find(([, q]) => hanging(q)), saving = !!low;
  let [mate = undefined] = low ? [low] : mates;
  let q = mate?.[1];
  if (b.next > 0 && !drifting && !saving) return;

  const B = sim.content.bots.main, { mode, hole } = sim;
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

  const person = mates.some(([, m]) => !m.bot);
  // A yank ends one step from me, on their side. There has to be floor there.
  const room = (m: Player) => { const d = Math.hypot(m.x - p.x, m.y - p.y) || 1; return safe(p.x + ((m.x - p.x) / d) * 1.1, p.y + ((m.y - p.y) / d) * 1.1); };
  if (saving && q) {
    // It takes a moment to notice. A bot that plays with a person is always quick.
    b.saveAt ||= sim.time + B.reaction * (q.bot ? 2 + sim.rng() * 5 : 1.5);
    // Not to drop them again: first a step inwards, unless time runs out.
    b.yank = sim.time > b.saveAt && sim.solidAt(p.x, p.y) && (room(q) || q.hang < 1.2);
    b.next = 0.08;
    if (!drifting) { const d = Math.hypot(q.x - p.x, q.y - p.y) || 1, back = d < mode.bandLength ? 1 : 0.4; walk(((p.x - q.x) / d) * back, ((p.y - q.y) / d) * back); }
    return;
  }

  // Somebody who is close to the whole group, near the edge, and best of all busy holding their own partner.
  const three = mates.length > 1, all = [p, ...mates.map(([, m]) => m)], knot = knotOf(all);
  let t: Player | null = null, best = Infinity;
  for (const [other, o] of sim.state.players) {
    if (!sim.active(o) || o.shield > 0 || sim.sameTeam(p, o)) continue;
    const near = three ? 1.7 * walkTo(hole, knot, o) : walkTo(hole, p, o) + (q ? 0.7 * walkTo(hole, q, o) : 0);
    const v = near - 0.4 * Math.hypot(o.x, o.y) - (sim.bands.mates(other).some(([, m]) => hanging(m)) ? 7 * B.tactics : 0);
    if (v < best) { best = v; t = o; }
  }
  if (!q || !mate) return walk(-p.x * 0.1, -p.y * 0.1);

  // Yank when somebody stands between you and a partner. People don't like to be pulled around all the time, so bots do that less to them.
  const between = (m: Player) => {
    const gx = m.x - p.x, gy = m.y - p.y, gap = Math.hypot(gx, gy) || 1;
    if (gap <= 2.2) return;
    for (const o of sim.state.players.values()) {
      if (!sim.active(o) || o.shield > 0 || sim.sameTeam(p, o)) continue;
      const k = ((o.x - p.x) * gx + (o.y - p.y) * gy) / (gap * gap);
      if (k < 0.1 || k > 0.9 || Math.hypot(o.x - p.x - gx * k, o.y - p.y - gy * k) > 0.9) continue;
      if (room(m) && sim.rng() < B.yanks * (person ? 0.12 : 0.3)) b.yank = true;
    }
  };
  // Where the band pulls you, and how far it is stretched. For two that is simply the other one.
  const gx = (knot.x - p.x) * 2, gy = (knot.y - p.y) * 2, gap = Math.hypot(gx, gy) || 1;
  if (!t) return walk((gap > 3 ? gx / gap : 0) - p.x * 0.1, (gap > 3 ? gy / gap : 0) - p.y * 0.1);
  if (p.dashCd <= 0 && safe(p.x, p.y)) for (const [, m] of mates) between(m);

  // The line between the two starts on the inside of the target, and then goes outwards.
  const { x: tx, y: ty } = t, r = Math.hypot(tx, ty), mid = Math.hypot(knot.x, knot.y) || 1, ux = r > 1.5 ? tx / r : -knot.x / mid, uy = r > 1.5 ? ty / r : -knot.y / mid;
  const along = (o: Player) => (o.x - tx) * ux + (o.y - ty) * uy, side = (o: Player) => (o.y - ty) * ux - (o.x - tx) * uy;
  const anchor = three ? all.reduce((a, o) => (along(o) < along(a) || (along(o) === along(a) && o.color < a.color) ? o : a)) : null;
  let x: number, y: number, ready = false;
  if (p === anchor) {
    // Not into a hole in the middle of the level.
    let back = mode.bandLength * 0.8;
    while (back > 1 && !safe(tx - ux * (back + 0.8), ty - uy * (back + 0.8))) back -= 0.5;
    x = tx - ux * back; y = ty - uy * back;
  }
  else {
    if (three) { mate = mates.find(([, m]) => m !== anchor)!; q = mate[1]; }
    const mine = side(p), theirs = side(q), s = q.bot ? (mine === theirs ? id > mate[0] : mine > theirs) ? 1 : -1 : theirs > 0 ? -1 : 1, wide = mode.bandLength * 0.5 + 0.9;
    ready = gap > mode.bandLength && mine * theirs < 0 && (along(p) + along(q)) / 2 < 0.4;
    const deep = ready ? 2 : -1.3;
    x = tx - uy * s * wide + ux * deep; y = ty + ux * s * wide + uy * deep;
  }
  // A person decides where to go. The bot stays within reach of the band and takes the other side.
  for (const [, m] of mates) if (!m.bot) {
    const dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy), most = mode.bandLength + 1;
    if (d > most) { x = m.x + (dx / d) * most; y = m.y + (dy / d) * most; }
  }
  if (hole) {
    // Not a place over the hole, and not straight across it, but around it by the shortest side.
    const far = Math.hypot(x, y) || 1, edge = hole + 0.9;
    if (far < edge) { x *= edge / far; y *= edge / far; }
    if (across(hole, p, { x, y })) {
      const at = Math.atan2(p.y, p.x) + Math.sign(p.x * y - p.y * x || 1) * 0.5, wide = Math.max(edge + 0.4, Math.hypot(p.x, p.y));
      x = Math.cos(at) * wide; y = Math.sin(at) * wide;
    }
  }
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1, go = Math.min(1, d / 0.8);
  // Don't lean on the band while walking somewhere together.
  const lean = !ready && gap > mode.bandLength ? (person ? 0.8 : 0.5) : 0;
  walk((dx / d) * go + (gx / gap) * lean, (dy / d) * go + (gy / gap) * lean);
}
