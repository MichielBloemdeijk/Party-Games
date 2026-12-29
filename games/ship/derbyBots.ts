import { NARROW, beside, lidOpen, pointAt, within } from "./course.ts";
import type { Derby, Fly } from "./derby.ts";
import { ON, type Pilot } from "./derbySchema.ts";
import { Race, type Item } from "./race.ts";
import { Scrap } from "./scrap.ts";

/** How a bot flies. `skill` goes from 0 to 1, and even the best one makes mistakes. */
export interface Mind { skill: number; side: number; think: number; x: number; y: number; wait: number; cut: number; way: number; to: string; flee: number; stuck: number; wobble: number }
export const newMind = (rng: () => number): Mind => ({ skill: 0.15 + rng() * 0.85, side: (rng() - 0.5) * 20, think: 0, x: 0, y: 1, wait: 1 + rng() * 2, cut: 0, way: 0, to: "", flee: 0, stuck: 0, wobble: rng() * 9 });

const THINK = 0.1, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Decides ten times a second where to fly, like a person who holds a stick. */
export function flyBot(d: Derby, id: string, p: Pilot, f: Fly, dt: number): void {
  const m = f.mind!;
  if ((m.think -= dt) > 0) return;
  m.think += THINK;
  const [x, y] = d.rules instanceof Race ? race(d, d.rules, id, p, f, m) : d.rules instanceof Scrap ? scrap(d, id, p, f, m) : [0, 0];
  // Hands shake a bit, and more so with paper over your eyes.
  const l = Math.hypot(x, y), blind = p.on & ON.paper ? 0.75 : 0, shake = Math.sin(d.time * 1.7 + m.wobble) * ((1 - m.skill) * 0.3 + blind), a = Math.atan2(x, y) + shake, much = l < 0.01 ? 0 : Math.min(1, l) * (0.9 + 0.1 * m.skill);
  f.x = Math.sin(a) * much; f.y = Math.cos(a) * much;
}

function race(d: Derby, r: Race, id: string, p: Pilot, f: Fly, m: Mind): [number, number] {
  const c = r.course, run = r.runs.get(id), { rng } = d.host, fast = Math.hypot(p.vx, p.vy);
  if (!run || p.done) return [0, 0];
  if (p.has && (m.wait -= THINK) < 0) { if (useful(d, id, p, p.has as Item)) f.act = true; m.wait = 0.4 + rng() * 2.6; }
  // The same place for a moment means that something is in the way.
  m.stuck = fast < 4 && d.time > 2 ? m.stuck + THINK : Math.max(0, m.stuck - THINK);
  let at = p.far + 24 + fast * 0.62, side = m.side;
  if (run.cut) {
    const w = within(run.cut, p.x, p.y), l = w.along + 26;
    return aim(p, run.cut.x + Math.sin(run.cut.a) * l, run.cut.y + Math.cos(run.cut.a) * l);
  }
  for (const [i, q] of c.cuts.entries()) {
    const to = q.from - p.far;
    if (to < -60 || to > 150) continue;
    // Once for every shortcut: is it worth it?
    if (!(m.cut & (1 << i))) { m.cut |= 1 << i; if (rng() < (q.kind === "narrow" ? (f.reach < NARROW + 1 ? 0.75 : 0.15) : 0.7) * (0.35 + 0.65 * m.skill)) m.way |= 1 << i; }
    if (!(m.way & (1 << i))) continue;
    const dist = Math.hypot(q.x - p.x, q.y - p.y);
    // The lid is closed when they get there, so rather go round.
    if (q.kind === "pipe" && dist < 45 && !lidOpen(d.time + dist / Math.max(12, fast)) && !lidOpen(d.time + 1 + dist / Math.max(12, fast))) { m.way &= ~(1 << i); continue; }
    if (dist < 95) { const l = dist > 30 ? -12 : 14; return aim(p, q.x + Math.sin(q.a) * l, q.y + Math.cos(q.a) * l); }
  }
  if (rng() < 0.03) m.side = (rng() - 0.5) * 30;
  if (m.stuck > 1) { m.side = -Math.sign(m.side || 1) * (6 + rng() * 18); m.stuck = -0.6; }
  if (m.stuck < 0) return [Math.sin(p.a + 2.4), Math.cos(p.a + 2.4)];
  if (!p.has) {
    const b = [...d.state.loose.values()].filter((q) => q.kind === "box" && !q.off).map((q) => ({ q, l: Math.hypot(q.x - p.x, q.y - p.y), a: Math.abs(turn(Math.atan2(q.x - p.x, q.y - p.y) - p.a)) })).filter((q) => q.l < 85 && q.a < 0.7).sort((a, b) => a.l + a.a * 60 - b.l - b.a * 60)[0];
    if (b) return around(d, r, p, f, m, b.q.x, b.q.y);
  }
  const g = c.rings[run.mark];
  if (g && g.at - p.far > 8 && g.at - p.far < 75 && Math.sin(m.wobble * 7 + g.at) < m.skill * 1.6 - 0.7) return around(d, r, p, f, m, g.x, g.y);
  if (at > c.long - 60) { at = c.long; side = 0; }
  const [x, y] = beside(c, Math.min(at, c.long), side * Math.min(1, (c.long - at) / 60));
  return around(d, r, p, f, m, x, y);
}
const aim = (p: Pilot, x: number, y: number): [number, number] => { const dx = x - p.x, dy = y - p.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
/** Flies to a point and steers past what lies on the way. */
function around(d: Derby, r: Race, p: Pilot, f: Fly, m: Mind, x: number, y: number): [number, number] {
  let [dx, dy] = aim(p, x, y);
  const see = 26 + 26 * m.skill, wide = f.reach * 0.75 + 2.5;
  let close = see, bend = 0;
  const look = (ox: number, oy: number, rad: number) => {
    const ex = ox - p.x, ey = oy - p.y, along = ex * dx + ey * dy, off = ex * dy - ey * dx, gap = rad + wide - Math.abs(off);
    if (along < -2 || along - rad > close || gap <= 0) return;
    close = Math.max(0, along - rad); bend = (off > 0 ? -1 : 1) * Math.min(1.1, (gap / Math.max(8, along)) * 1.25);
  };
  for (const o of r.course.rocks) if (Math.abs(o.x - p.x) < see + o.r && Math.abs(o.y - p.y) < see + o.r) look(o.x, o.y, o.r);
  for (const o of d.state.loose.values()) if (o.kind === "paper" && Math.abs(o.x - p.x) < see && Math.abs(o.y - p.y) < see && Math.sin(m.wobble * 3 + o.x) < m.skill * 1.4 - 0.4) look(o.x, o.y, 3);
  if (bend) { const a = Math.atan2(dx, dy) + bend; dx = Math.sin(a); dy = Math.cos(a); }
  return [dx, dy];
}
function useful(d: Derby, id: string, p: Pilot, what: Item): boolean {
  const near = (test: (q: Pilot, l: number) => boolean) => [...d.state.pilots].some(([k, q]) => k !== id && !q.done && test(q, Math.hypot(q.x - p.x, q.y - p.y)));
  if (what === "horn") return near((_, l) => l < 38);
  if (what === "paper") return near((q, l) => q.far < p.far && l < 90);
  if (what === "sheep" || what === "plunger" || what === "swap" || what === "flush") return p.place > 1;
  return true;
}
/** Where to throw or fly: straight at somebody, a bit in front of where they are now. */
function scrap(d: Derby, id: string, p: Pilot, f: Fly, m: Mind): [number, number] {
  const { rng } = d.host, all = [...d.state.pilots].filter(([k, q]) => k !== id && !q.pest), yard = d.state.yard, r = Math.hypot(p.x, p.y);
  let q = d.state.pilots.get(m.to);
  if (!q || q.pest || m.to === id || rng() < 0.02) {
    // Somebody close, and rather one that is nearly gone. A bit of luck keeps them from all choosing the same one.
    const best = all.map(([k, o]) => {
      // Three lost rooms may be a scratch on one ship and almost the end of another.
      const damage = (o.lost.length + o.worn / 100) / Math.max(1, d.flies.get(k)!.first);
      return { k, v: Math.hypot(o.x - p.x, o.y - p.y) + rng() * 45 - damage * 18 };
    }).sort((a, b) => a.v - b.v)[0];
    m.to = best?.k ?? ""; q = d.state.pilots.get(m.to);
  }
  if (p.pest) {
    if (!p.has) {
      const t = [...d.state.loose.values()].filter((o) => !o.by && Math.hypot(o.x, o.y) < yard - 3).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (t) return aim(p, t.x, t.y);
    }
    if (!q) return [0, 0];
    const l = Math.hypot(q.x - p.x, q.y - p.y), to = aim(p, q.x, q.y);
    if (p.has && l < 34 && p.rest === 0 && Math.abs(turn(Math.atan2(to[0], to[1]) - p.a)) < 0.6 && rng() < 0.12 + 0.2 * m.skill) f.act = true;
    return p.has && l < 14 ? [-to[0], -to[1]] : to;
  }
  m.flee = Math.max(0, m.flee - THINK);
  // Away from the press first.
  if (r > yard - f.reach - 5) return aim(p, 0, 0);
  if (!q) return aim(p, 0, 0);
  const l = Math.hypot(q.x - p.x, q.y - p.y), lead = Math.min(1, l / 40) * m.skill, tx = q.x + q.vx * lead, ty = q.y + q.vy * lead, to = aim(p, tx, ty), off = Math.abs(turn(Math.atan2(to[0], to[1]) - p.a));
  // After a hit you need room for the next one. Good pilots turn around at once.
  if (f.ago < 0.15 && m.flee <= 0) m.flee = (0.7 + rng() * 1.1) * (1 - m.skill);
  if (m.flee > 0 && l < 32) { const a = Math.atan2(-to[0], -to[1]) + Math.sin(m.wobble + d.time * 0.5) * 0.9; return dodge(d, p, f, Math.sin(a), Math.cos(a)); }
  // The nose is armour, so good pilots go around it when they are close, and come from the side.
  const hx = Math.sin(q.a), hy = Math.cos(q.a), ex = p.x - q.x, ey = p.y - q.y, front = (ex * hx + ey * hy) / (l || 1);
  if (front > 0.45 && l < 26 && Math.sin(m.wobble * 5) < m.skill * 1.8 - 0.8) {
    const side = Math.sign(ex * hy - ey * hx) || 1;
    return dodge(d, p, f, ...aim(p, tx + (hy * 20 * side - hx * 8), ty - (hx * 20 * side + hy * 8)));
  }
  if (p.rest === 0 && l < 36 && off < 0.3 + 0.3 * m.skill && rng() < 0.15 + 0.85 * m.skill) f.act = true;
  return dodge(d, p, f, to[0], to[1]);
}
function dodge(d: Derby, p: Pilot, f: Fly, x: number, y: number): [number, number] {
  for (const o of d.rules!.rocks("", p, f)) {
    const ex = o.x - p.x, ey = o.y - p.y, along = ex * x + ey * y, off = ex * y - ey * x, gap = o.r + f.reach * 0.8 + 1 - Math.abs(off);
    if (along < 0 || along > 24 + o.r || gap <= 0) continue;
    const a = Math.atan2(x, y) + (off > 0 ? -1 : 1) * Math.min(1, gap / Math.max(6, along)) * 1.2;
    return [Math.sin(a), Math.cos(a)];
  }
  return [x, y];
}
