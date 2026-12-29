import { collide } from "./move.ts";
import { free, nodeOf, type Place, type Spot } from "./place.ts";
import { CHASE, DIZZY, Guard, LOOK, WALK, type Player } from "./schema.ts";
import type { HeistSim } from "./sim.ts";

interface Mind { route: Spot[]; at: number; to: Spot | null; wait: number; lost: number; target: string; dizzy: number; tough: number; rest: number; hurry: boolean }
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** Half of the angle that a camera sees. */
export const CAMERA_WIDE = 0.34;
/** Reach of the guard's light, both on the floor and when spotting a thief. */
export const guardSight = (rules: { guardSight: number }, state: { dark: number; stage: string }): number =>
  rules.guardSight * (state.dark > 0 ? 0.42 : 1) * (state.stage === "alarm" ? 1.15 : 1);
/** Is this beam on? The pages use the same clock. */
export const laserOn = (l: { phase: number }, now: number, R: { laserOn: number; laserOff: number }): boolean => (now + l.phase) % Math.max(0.1, R.laserOn + R.laserOff) < R.laserOn;
/** How far a spot is from a beam. */
export const beamGap = (l: { x: number; y: number; x2: number; y2: number }, x: number, y: number): number => Math.hypot(x - Math.max(l.x, Math.min(l.x2, x)), y - Math.max(l.y, Math.min(l.y2, y)));
/** Which way a camera looks. */
export const cameraAim = (c: { a: number; phase: number }, now: number): number => c.a + Math.sin(now * 0.7 + c.phase) * 0.62;

/**
 * Guards walk around, look into the direction in which they walk, and go to whatever they hear. They never leave the building.
 * Every one of them can be outrun with empty hands, lured away with a whistle, and pushed over.
 */
export class Guards {
  private sim: HeistSim;
  private minds: Mind[] = [];
  private eyes: number[] = [];
  private zapped = new Map<string, number>();
  constructor(sim: HeistSim) { this.sim = sim; }

  reset(place: Place): void {
    this.sim.state.guards.clear();
    this.minds = []; this.zapped.clear(); this.eyes = place.cameras.map(() => 0);
    for (const route of place.rounds) this.add(route[0], route);
  }
  private add(at: Spot, route: Spot[]): Mind {
    const g = new Guard(), m: Mind = { route, at: 0, to: null, wait: 0, lost: 0, target: "", dizzy: 0, tough: 0, rest: 0, hurry: false };
    g.x = at.x; g.y = at.y; g.a = this.sim.rng() * 6;
    this.sim.state.guards.push(g); this.minds.push(m);
    return m;
  }
  /** The one who slept on the sofa. */
  wake(x: number, y: number): void {
    if (this.minds.length >= 10) return;
    const at = this.sim.ground.near(x, y), m = this.add(at, [...(this.minds[0]?.route ?? [{ x, y }])]);
    m.dizzy = 1.6; this.sim.state.guards[this.minds.length - 1].mood = DIZZY;
  }
  alarm(): void { this.minds.forEach((m) => { m.rest = 0; m.hurry = true; }); }

  hear(x: number, y: number, far: number): void {
    this.minds.forEach((m, i) => {
      const g = this.sim.state.guards[i];
      if (g.mood === CHASE || g.mood === DIZZY || m.rest > 0 || Math.hypot(g.x - x, g.y - y) > far) return;
      this.send(i, { x, y });
    });
  }
  private send(i: number, to: Spot): void {
    const g = this.sim.state.guards[i], m = this.minds[i];
    if (g.mood !== LOOK) this.sim.fx("spot", String(i), g.x, g.y, 0);
    g.mood = LOOK; m.to = { x: to.x, y: to.y }; m.wait = 1.6; m.lost = 0; m.target = "";
  }
  /** A whistle pulls guards away, also from somebody they are running after. */
  whistle(p: Player, far: number): void {
    this.minds.forEach((m, i) => {
      const g = this.sim.state.guards[i];
      if (g.mood === DIZZY || Math.hypot(g.x - p.x, g.y - p.y) > far) return;
      m.rest = 0;
      this.send(i, p);
    });
  }
  /** Somebody phones: the two closest guards run to another crew. Returns which one. */
  call(by: Player): number {
    const s = this.sim.state, all = this.sim.people().filter(([, q]) => q.team !== by.team && q.cuffs <= 0 && this.sim.ground.inside(q.x, q.y)).sort((a, b) => s.cars[b[1].team - 1].total - s.cars[a[1].team - 1].total);
    const to: Spot = all[0]?.[1] ?? this.sim.ground.place.fuse;
    this.minds.map((_, i) => i).filter((i) => s.guards[i].mood !== DIZZY).sort((a, b) => Math.hypot(s.guards[a].x - to.x, s.guards[a].y - to.y) - Math.hypot(s.guards[b].x - to.x, s.guards[b].y - to.y)).slice(0, 2).forEach((i) => { this.send(i, to); this.minds[i].hurry = true; });
    return all[0]?.[1].team ?? 0;
  }
  /** Something hits a guard. */
  bonk(x: number, y: number, far: number): boolean {
    for (const [i, m] of this.minds.entries()) {
      const g = this.sim.state.guards[i];
      if (g.mood === DIZZY || m.tough > 0 || Math.hypot(g.x - x, g.y - y) > far) continue;
      g.mood = DIZZY; g.sure = 0; m.dizzy = this.sim.rules.dizzy; m.target = "";
      this.sim.fx("hit", String(i), g.x, g.y, 1);
      return true;
    }
    return false;
  }

  /** Can this guard see him now? */
  sees(g: Guard, p: Player): boolean {
    const s = this.sim.state, R = this.sim.rules, d = Math.hypot(p.x - g.x, p.y - g.y), far = guardSight(R, s);
    if (p.cuffs > 0 || p.safe > 0 || p.seat || d > far || !this.sim.ground.inside(p.x, p.y)) return false;
    return (d < 1 || Math.abs(turn(g.a, Math.atan2(p.y - g.y, p.x - g.x))) < R.guardWide) && this.sim.ground.sees(g.x, g.y, p.x, p.y);
  }

  step(dt: number): void {
    const sim = this.sim, s = sim.state, R = sim.rules, people = sim.people();
    this.minds.forEach((m, i) => {
      const g = s.guards[i];
      m.tough = Math.max(0, m.tough - dt); m.rest = Math.max(0, m.rest - dt);
      if (g.mood === DIZZY) { if ((m.dizzy -= dt) <= 0) { g.mood = WALK; m.tough = 2.5; m.to = null; } return; }
      let seen: [string, Player] | null = null, near = Infinity;
      if (m.rest <= 0) for (const e of people) { const d = Math.hypot(e[1].x - g.x, e[1].y - g.y) - (e[0] === m.target ? 1 : 0); if (d < near && this.sees(g, e[1])) { near = d; seen = e; } }
      if (g.mood !== CHASE) {
        g.sure = Math.max(0, Math.min(1, g.sure + (seen ? dt / Math.max(0.01, R.notice) * (near < 2.5 ? 2 : 1) : -dt * 0.8)));
        if (seen) g.a += turn(g.a, Math.atan2(seen[1].y - g.y, seen[1].x - g.x)) * Math.min(1, dt * 6);
        if (seen && g.sure >= 1) { g.mood = CHASE; m.target = seen[0]; m.lost = 0; sim.fx("spot", String(i), g.x, g.y, 1); }
      }
      let to: Spot | null = null, speed = R.guardSpeed;
      if (g.mood === CHASE) {
        const p = s.players.get(m.target);
        if (seen) { m.target = seen[0]; m.lost = 0; m.to = { x: seen[1].x, y: seen[1].y }; } else m.lost += dt;
        // For a moment he still knows where you went.
        if (p && m.lost < 0.7 && sim.ground.inside(p.x, p.y)) m.to = { x: p.x, y: p.y };
        const q = seen?.[1];
        if (q && Math.hypot(q.x - g.x, q.y - g.y) < 0.8) { sim.cuff(seen![0], q); g.mood = WALK; g.sure = 0; m.rest = 2.6; m.to = null; m.wait = 1; return; }
        if (m.lost > 2.4 || !p || !p.inGame) { g.mood = LOOK; m.wait = 1.5; g.sure = 0.4; }
        to = m.to; speed = R.chaseSpeed;
      } else if (g.mood === LOOK) {
        to = m.to; speed = m.hurry ? R.chaseSpeed : R.guardSpeed * 1.5;
        if (!to || Math.hypot(to.x - g.x, to.y - g.y) < 1.1 || (m.lost += dt) > 12) { to = null; g.a += Math.sin(sim.now * 3 + i) * dt * 2.6; if ((m.wait -= dt) <= 0) { g.mood = WALK; m.to = null; m.hurry = sim.stage === "alarm"; } }
      } else if (m.wait > 0) { m.wait -= dt; g.a += Math.sin(sim.now * 1.7 + i) * dt * 1.4; } else {
        const next = m.route[m.at % m.route.length];
        if (next && Math.hypot(next.x - g.x, next.y - g.y) < 0.8) { m.at++; m.wait = 0.6 + sim.rng() * 1.4; } else to = next ?? null;
        if (m.hurry) speed *= 1.5;
      }
      if (to) this.walk(g, to, speed, dt);
    });
    this.cameras(dt, people);
  }
  private walk(g: Guard, to: Spot, speed: number, dt: number): void {
    const sim = this.sim, G = sim.ground, P = G.place;
    let dir: Spot;
    const d = Math.hypot(to.x - g.x, to.y - g.y);
    if (d < 0.1) return;
    if (d < 3 && G.sees(g.x, g.y, to.x, to.y) && G.clear((g.x + to.x) / 2, (g.y + to.y) / 2, 0.3)) dir = { x: (to.x - g.x) / d, y: (to.y - g.y) / d };
    else {
      const n = nodeOf(P, to), at = free(P, n % P.w, Math.floor(n / P.w)) ? to : G.near(to.x, to.y), flow = G.way(at, true);
      dir = G.head(flow, g);
      if (!dir.x && !dir.y) dir = { x: (to.x - g.x) / d, y: (to.y - g.y) / d };
    }
    g.a += turn(g.a, Math.atan2(dir.y, dir.x)) * Math.min(1, dt * 8);
    const at = { x: g.x + dir.x * speed * dt, y: g.y + dir.y * speed * dt };
    // Guards have a key for every door.
    collide(at, (x, y) => G.at(x, y) > 0 && !G.door(x, y), 0.33);
    // They stay inside.
    if (!G.inside(at.x, at.y)) { this.minds[[...sim.state.guards].indexOf(g)].to = null; return; }
    g.x = at.x; g.y = at.y;
  }
  private cameras(dt: number, people: [string, Player][]): void {
    const sim = this.sim, s = sim.state, R = sim.rules;
    if (s.dark > 0 || sim.stage !== "quiet") return;
    sim.ground.place.lasers.forEach((l, i) => {
      if (!laserOn(l, sim.now, R)) return;
      for (const [id, p] of people) {
        if (p.cuffs > 0 || p.safe > 0 || beamGap(l, p.x, p.y) > 0.24 || (this.zapped.get(id) ?? -9) > sim.now - 1.6) continue;
        this.zapped.set(id, sim.now);
        sim.fx("laser", String(i), p.x, p.y);
        s.heat = Math.min(1, s.heat + 9 / sim.loudest);
        this.hear(p.x, p.y, R.laserNoise * R.noise);
      }
    });
    sim.ground.place.cameras.forEach((c, i) => {
      const a = cameraAim(c, sim.now), hit = people.find(([, p]) => { const d = Math.hypot(p.x - c.x, p.y - c.y); return d < R.cameraSight && p.cuffs <= 0 && p.safe <= 0 && (d < 0.6 || Math.abs(turn(a, Math.atan2(p.y - c.y, p.x - c.x))) < CAMERA_WIDE) && sim.ground.sees(c.x, c.y, p.x, p.y); });
      this.eyes[i] = Math.max(0, this.eyes[i] + (hit ? dt : -dt * 0.7));
      if (!hit || this.eyes[i] < R.cameraTime) return;
      this.eyes[i] = -2.5;
      const p = hit[1];
      sim.fx("camera", String(i), p.x, p.y);
      s.heat = Math.min(1, s.heat + 10 / sim.loudest);
      // The closest guard comes to look.
      const near = this.minds.map((_, k) => k).filter((k) => s.guards[k].mood === WALK).sort((x, y) => Math.hypot(s.guards[x].x - p.x, s.guards[x].y - p.y) - Math.hypot(s.guards[y].x - p.x, s.guards[y].y - p.y))[0];
      if (near !== undefined) this.send(near, p);
    });
  }
}
