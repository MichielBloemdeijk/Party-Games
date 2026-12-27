import { findPath, nodeAt, nodeSpot } from "./level.ts";
import { eyeOf, tallness } from "./move.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import { castRay, pushOut } from "./solids.ts";
import { Rewards } from "./streaks.ts";

export interface Brain {
  next: number; cmd: Command; side: number;
  /** Where it wants to look. The head turns there with limited speed. */
  aim: number; pitch: number;
  /** Wandering goal, and the last place, to notice when it is stuck. */
  goal: number; x: number; y: number; stuck: number;
  /** Since when it sees an enemy. -1 = it sees nobody. */
  since: number;
  /** Does it look around corners for now? 1 yes, -1 no, 0 not decided. */
  peeks: number;
}
export const newBrain = (): Brain => ({ next: 0, cmd: { ...IDLE }, side: 1, aim: 0, pitch: 0, goal: -1, x: 0, y: 0, stuck: 0, since: -1, peeks: 0 });

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function botThink(sim: PaintSim, id: string, p: Player, b: Brain, dt: number): Command {
  const c = b.cmd, B = sim.skillOf(p);
  b.next -= dt;
  if (b.next <= 0) {
    b.next = B.reaction * (0.7 + sim.rng() * 0.6);
    decide(sim, id, p, b);
  }
  const step = B.turnSpeed * dt, d = turn(p.aim, b.aim), up = b.pitch - p.pitch;
  const out = { ...c, aim: p.aim + Math.max(-step, Math.min(step, d)), pitch: p.pitch + Math.max(-step, Math.min(step, up)) };
  // Hold fire while still turning towards the target.
  if (Math.abs(d) > 0.15 || Math.abs(up) > 0.15) out.a = out.b = false;
  c.jump = c.dash = c.barrier = c.b = false;
  c.use = 0;
  return out;
}

function decide(sim: PaintSim, id: string, p: Player, b: Brain): void {
  const c = Object.assign(b.cmd, IDLE), B = sim.skillOf(p), f = sim.field, rng = sim.rng;
  const behaviour = sim.mode.winBy === "none" ? sim.state.botMode : "fight";
  if (behaviour === "still" || !p.alive || sim.frozen) return;

  // The nearest enemy it can see, or else the nearest one.
  const at = eyeOf(p);
  let eye = at.z;
  let target: Pick<Player, "x" | "y" | "z" | "mx" | "my" | "vx" | "vy" | "duck"> & { lean?: number } | null = null, dist = Infinity, seen = false;
  if (behaviour === "fight") for (const [oid, o] of sim.state.players) {
    if (oid === id || !o.alive || sim.sameTeam(p, o)) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y), head = o.z + tallness(o) * 0.8, sees = sim.clear(at.x, at.y, eye, o.x, o.y, head) || sim.clear(at.x, at.y, eye, o.x, o.y, o.z + 0.5) || (!!o.lean && sim.clear(at.x, at.y, eye, eyeOf(o).x, eyeOf(o).y, head));
    if (sees === seen ? d < dist : sees) { target = o; dist = d; seen = sees; }
  }

  // Behind cover, look around the corner instead of walking into the open.
  if (target && seen && p.lean) c.lean = Math.sign(p.lean);
  else if (target && !seen && dist < 45 && sim.rules.leanDistance && (b.peeks ||= rng() < B.peek ? 1 : -1) > 0) for (const side of [b.side, -b.side]) {
    const e = eyeOf({ x: p.x, y: p.y, z: p.z, duck: p.duck, aim: Math.atan2(target.y - p.y, target.x - p.x), lean: side * sim.rules.leanDistance });
    if (!sim.clear(p.x, p.y, e.z, e.x, e.y, e.z) || !sim.clear(e.x, e.y, e.z, target.x, target.y, target.z + tallness(target) * 0.8)) continue;
    Object.assign(at, e);
    eye = e.z;
    c.lean = side;
    seen = true;
    break;
  }
  if (!c.lean && !seen && rng() < 0.05) b.peeks = 0;

  // A sentry is a target too, when there is nobody to shoot.
  if (!seen && behaviour === "fight") for (const t of sim.state.turrets.values()) {
    const owner = sim.state.players.get(t.owner), d = Math.hypot(t.x - p.x, t.y - p.y);
    if (!owner || sim.sameTeam(p, owner) || d > 25 || castRay(sim.solids().filter((s) => s.x !== t.x || s.y !== t.y), p.x, p.y, eye, t.x - p.x, t.y - p.y, t.z + 0.6 - eye)) continue;
    target = { x: t.x, y: t.y, z: t.z, mx: 0, my: 0, vx: 0, vy: 0, duck: 1 };
    dist = d; seen = true;
    break;
  }

  if (!seen) b.since = -1; else if (b.since < 0) b.since = sim.time;

  const C = sim.classOf(p), gun = sim.content.weapons[C.primary], second = sim.content.weapons[C.secondary];
  const walk = (x: number, y: number) => { const l = Math.hypot(x, y); if (l > 1e-6) { c.mx = x / l; c.my = y / l; } };
  /** Follows the route to a place, jumping where needed. */
  const travel = (to: number): boolean => {
    const from = nodeAt(f, p.x, p.y, p.z), path = findPath(f, from, to);
    if (!path?.length) return false;
    const s = nodeSpot(f, path[0].to);
    walk(s.x - p.x, s.y - p.y);
    c.jump = path[0].jump;
    b.next = Math.min(b.next, 0.12);
    return true;
  };

  // Rewards: call a crate when it is quiet, use the rest in a fight.
  if (p.held && rng() < 0.1 + B.abilityRate * 0.4) c.use = p.held & 1 && !seen ? 1 : p.held & 2 && seen ? 2 : p.held & 4 && seen && dist > 9 && Math.abs(turn(p.aim, b.aim)) < 0.2 ? 3 : 0;
  // Run out of an airstrike, sideways. Asked several times before it lands, so the chance each time is small.
  for (const s of sim.state.strikes.values()) {
    if (!Rewards.inStrike(s, p.x, p.y, 1.5) || rng() > B.dodge * 0.12) continue;
    const side = -(p.x - s.x) * Math.sin(s.a) + (p.y - s.y) * Math.cos(s.a) < 0 ? -1 : 1;
    walk(-Math.sin(s.a) * side, Math.cos(s.a) * side);
    c.dash = true;
    b.next = Math.min(b.next, 0.2);
    return;
  }

  if (target && seen && gun) {
    // Aim where the target will be, and above it to make up for the drop.
    const t = dist / gun.speed, tx = target.x + (target.mx + target.vx) * t * B.lead, ty = target.y + (target.my + target.vy) * t * B.lead, ready = sim.time - b.since >= B.noticeTime;
    const low = sim.clear(at.x, at.y, eye, target.x, target.y, target.z + 0.7), tz = target.z + tallness(target) * (low ? 0.5 : 0.85) + (gun.drop * sim.rules.ballDrop * t * t) / 2;
    b.aim = Math.atan2(ty - at.y, tx - at.x) + (rng() - 0.5) * 2 * B.aimError;
    b.pitch = Math.atan2(tz - eye, Math.hypot(tx - at.x, ty - at.y)) + (rng() - 0.5) * 2 * B.aimError;
    c.a = ready && dist < gun.range * 0.95 && rng() < 0.35 + B.aggression * 0.65;
    const want = Math.min(B.preferredRange * (gun.zoom >= 2 ? 2 : 1), gun.range * 0.6), pull = Math.max(-1, Math.min(1, (dist - want) / 4)), ux = (target.x - p.x) / (dist || 1), uy = (target.y - p.y) / (dist || 1);
    if (rng() < 0.15) b.side *= -1;
    const side = b.side * 0.9 * B.dodge;
    walk(ux * pull - uy * side, uy * pull + ux * side);
    // Turn around at walls and at the edge of the field.
    const ax = p.x + c.mx * 1.2, ay = p.y + c.my * 1.2;
    if (Math.abs(ax) > f.hx - 0.5 || Math.abs(ay) > f.hy - 0.5 || sim.solids().some((s) => s.z1 > p.z + 0.5 && s.z0 < p.z + 1.4 && s.kind !== "ramp" && pushOut(s, ax, ay, 0.4))) b.side *= -1;
    if (c.lean) { c.mx *= 0.15; c.my *= 0.15; }
    c.zoom = !!c.lean || dist > 16;
    c.duck = rng() < 0.12 || (p.a.reload > 0 && rng() < 0.4);
    if (ready && second && dist > 4 && dist < 16 && rng() < B.abilityRate * 0.2) {
      c.b = true;
      b.pitch = Math.max(b.pitch, 0.05 + dist * 0.012);
    }
    c.barrier = dist > 5 && (p.a.reload > 0 || p.hp < p.maxHp * 0.5) && rng() < B.abilityRate * 0.3;
    c.dash = p.hp < p.maxHp * 0.7 && rng() < B.abilityRate * 0.2;
    c.jump = rng() < 0.05;
    b.stuck = 0;
    return;
  }

  // A crate nearby is worth a walk.
  for (const k of sim.state.crates.values()) if (!p.boost && !c.mx && !c.my && Math.hypot(k.x - p.x, k.y - p.y) < 14 && !travel(nodeAt(f, k.x, k.y, k.z)) && Math.abs(k.z - p.z) < 1) walk(k.x - p.x, k.y - p.y);

  // Nobody in sight: go and look for them, or walk around.
  if (target && !c.mx && !c.my) { if (!travel(nodeAt(f, target.x, target.y, target.z))) b.goal = -1; }
  if (!c.mx && !c.my) {
    if (b.goal < 0 || nodeAt(f, p.x, p.y, p.z) === b.goal || !travel(b.goal)) {
      const spots = f.links.flatMap((l, i) => (l.length ? [i] : []));
      b.goal = spots[Math.floor(rng() * spots.length)] ?? -1;
      if (b.goal >= 0) travel(b.goal);
    }
  }
  if (c.mx || c.my) { b.aim = Math.atan2(c.my, c.mx) + (rng() - 0.5) * 0.5; b.pitch = 0; }
  c.reload = p.a.ammo < (gun?.magazine ?? 0) * 0.4;
  b.stuck = Math.hypot(p.x - b.x, p.y - b.y) < 0.15 ? b.stuck + 1 : 0;
  b.x = p.x; b.y = p.y;
  if (b.stuck > 4) {
    const a = rng() * Math.PI * 2;
    walk(Math.cos(a), Math.sin(a));
    c.jump = true;
    b.goal = -1;
    b.stuck = 0;
    b.next = 0.4;
  }
}
