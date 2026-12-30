import type { Brain } from "../bots.ts";
import { canServe, distance, goalTable, nearTap, points, readyToServe, spout, yard } from "../cheers.ts";
import { walk, type Ground, type Step } from "../move.ts";
import { layout } from "../pub-layout.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { runOrder } from "./cheers-bot.ts";
import { Mini, type Moves } from "./mini.ts";

// tag = one choice bit per order size, tray = completed mugs, meter = beer left.
// On this flat floor vz records total percent served for ties on points.
// tap.n counts active pours. table.n is its number, table.v its order size,
// table.a the minimum reach at which a player can stand beside it.
type Pub = Ground & { C: Entry<"cheers"> };
const step: Step = (p, cmd, G, dt) => {
  const C = (G as Pub).C;
  if (p.alive && !G.frozen) p.pace = cmd.b && p.meter >= C.minimum ? C.steadyPace : 1;
  walk(p, cmd, G, dt);
};
export const cheersMoves: Moves = {
  step,
  ground: (s, c) => ({ r: s.r, ...yard(s.r), edge: "wall", C: c.cheers.main, solids: [...s.things.values()].filter((t) => t.kind === "table") }),
};

// Straight aisles between the tables. Each row is [start x, start y, end x, end y] in half-room units.
const aisles = [
  [-0.86, -0.31, 0.86, -0.31], [-0.42, -0.34, -0.42, 0.82],
  [-0.12, 0.36, 0.62, 0.36], [0.21, -0.34, 0.21, 0.84],
  [0.59, -0.34, 0.59, 0.83], [-0.87, 0.34, -0.44, 0.34],
  [-0.08, -0.34, -0.08, 0.47], [0.21, 0.72, 0.62, 0.72],
];
const pouring = (p: Player) => p.hold === "pour" || p.hold === "top";

export class Cheers extends Mini {
  private get C() { return this.sim.content.cheers.main; }
  get limit() { return this.C.time; }
  private taps: Thing[] = [];
  private get spacing() { return Math.max(1.02, 2 * this.sim.radius + 0.02); }
  private resume = new Map<Player, number>();
  private contacts = new Map<Player, Set<Player | Thing>>();

  begin(): void {
    const S = this.sim, C = this.C;
    // The tightest aisle runs 0.17 half-widths from the middle of a table.
    const clearance = (S.radius + 0.74 + 0.1) / (0.17 * 1.24);
    // Even on the smallest custom floor, a server has to leave the tap to earn points.
    const plan = layout(1), spot = spout({ x: 0, y: 0, r: S.radius }, C), fromBar = spot.y + spot.r;
    const reach = Math.max(C.serveRange, S.radius + 0.05);
    const delivery = Math.max(...plan.tables.map((t) => (fromBar + t.r + reach + 0.1) / (t.y - plan.taps[0].y)));
    // The fifth tap halves the gap between the middle taps. Allow two shoulder widths per gap.
    const extra = S.all().length > 8, counter = (extra ? 8 : 4) * this.spacing / yard(1).hx;
    const { hx, hy } = yard(this.s.r = Math.max(6.4, clearance, delivery, counter, S.fit(C.arena)));
    this.s.clock = Math.min(this.limit, S.mode.timeLimit || this.limit);
    const { taps, tables } = layout(this.s.r);
    this.taps = taps.slice(0, extra ? 5 : 4).map((t) => S.add("tap", { ...t, r: Math.max(0.58, S.radius), a: Math.PI / 2 }));
    for (const t of tables) S.add("table", { ...t, a: S.radius + 0.05 });
    for (let i = 0; i < Math.round(C.patrons); i++) {
      const [x, y, endX, endY] = aisles[i], along = this.rng();
      S.add("patron", {
        x: (x + (endX - x) * along) * hx, y: (y + (endY - y) * along) * hy, r: 0.4,
        a: Math.atan2(endY - y, endX - x) + (i % 2 ? Math.PI : 0), v: C.patronSpeed * (0.8 + this.rng() * 0.4), n: i,
      });
    }
  }

  override spot(n: number, of: number) {
    const count = this.taps.length, lane = n % count, tap = this.taps[[1, 2, 0, 3, 4][lane]];
    const sharing = Math.ceil((of - lane) / count), slot = Math.floor(n / count) - (sharing - 1) / 2;
    const { x, y } = spout(tap), d = this.spacing;
    // Three can pour side by side without spilling into the next queue.
    if (sharing === 3) return { x: x + slot * d / 2, y: y + (slot ? -0.5 : 1) * d / Math.sqrt(3), aim: -Math.PI / 2 };
    return { x: x + slot * d, y, aim: -Math.PI / 2 };
  }
  override ready(): void {
    for (const [, p] of this.sim.up()) {
      // Start with the nearer single. Spread the bigger orders around the room.
      p.tag = (p.x < 0 ? 0 : 1) | (Math.floor(this.rng() * 4) << 1);
      p.tray = 0;
    }
  }

  private stopPour(p: Player): void {
    this.resume.delete(p);
    if (p.tray) p.meter = Math.min(p.meter, p.tray);
    p.hold = readyToServe(p, this.C) ? "ready" : "";
  }
  override act(id: string, p: Player, cmd: Command): void {
    const C = this.C;
    if (cmd.a && p.stun <= 0 && p.meter < Math.floor(C.maxMugs) && nearTap(this.s, p, C)) {
      if (!pouring(p)) this.sim.do("pour", id, p.x, p.y);
      p.hold = p.tray ? "top" : "pour";
    } else {
      if (pouring(p)) this.stopPour(p);
      p.hold = readyToServe(p, C) ? (cmd.b ? "steady" : "ready") : "";
    }
  }

  /** Pour on the simulation clock, independent of the rate of incoming button presses. */
  private pour(id: string, p: Player, dt: number): void {
    const C = this.C, tap = nearTap(this.s, p, C);
    if (!tap || p.stun > 0) return this.stopPour(p);
    if (this.s.timer < (this.resume.get(p) ?? 0)) return;
    tap.n++;
    const next = Math.floor(p.meter) + 1;
    p.meter += dt * C.fill;
    if (p.meter < next - 1e-8) return;
    p.tray = p.meter = next;
    this.sim.do("full", id, p.x, p.y, 0, p.tray);
    if (p.tray >= Math.floor(C.maxMugs)) this.stopPour(p);
    else {
      p.hold = "top";
      this.resume.set(p, this.s.timer + C.grace);
    }
  }

  // The counter is shared. Nobody can shove somebody else off a busy tap.
  override apart(a: Player, b: Player): boolean {
    return super.apart(a, b) || !!(nearTap(this.s, a, this.C) && nearTap(this.s, b, this.C));
  }

  /** A pile-up spills once. The same two people must separate before they can bump again. */
  private bump(id: string, p: Player, other: Player | Thing): void {
    let touching = this.contacts.get(p);
    if (!touching) this.contacts.set(p, touching = new Set());
    if (touching.has(other)) return;
    touching.add(other);
    if (p.shield > 0) return;
    const C = this.C, dx = p.x - other.x, dy = p.y - other.y;
    if ("kind" in other) this.sim.shove(p, dx, dy, C.nudge);
    if (p.meter <= 0) return;
    if (pouring(p)) this.stopPour(p);
    const before = p.meter, size = p.tray;
    const lost = Math.min(before, p.hold === "steady" ? C.steadySpill : C.spill);
    if (lost <= 0) return;
    p.meter = Math.round((p.meter - lost) * 1e6) / 1e6;
    if (p.tray && !readyToServe(p, C)) {
      p.tray--;
      if (p.tray) p.meter = Math.min(p.meter, p.tray);
      else p.hold = "";
    }
    p.shield = C.recover;
    this.sim.do("spill", id, p.x, p.y, Math.atan2(dy, dx), Math.max(1, Math.round((before - p.meter) * 100)));
    // A spill can change the destination before the next state update reaches the screen.
    if (p.tray < size) this.sim.do("reroute", id, p.x, p.y, p.tray, p.tray ? goalTable(this.s, p)?.n ?? 0 : 0);
  }
  override touch(ida: string, a: Player, idb: string, b: Player): void {
    this.bump(ida, a, b);
    this.bump(idb, b, a);
  }

  step(dt: number): void {
    const S = this.sim, C = this.C, s = this.s, all = S.up(), { hx, hy } = yard(s.r);
    s.clock = Math.max(0, (S.law.left?.() ?? this.limit - s.timer) - dt);
    for (const [p, others] of this.contacts) for (const other of others) {
      if (distance(p, other) > S.radius + ("kind" in other ? other.r : S.radius) + 0.2) others.delete(other);
    }
    for (const [, t] of this.kind("patron")) {
      const [x, y, endX, endY] = aisles[t.n];
      const horizontal = x !== endX;
      if (horizontal) {
        t.x += Math.cos(t.a) * t.v * dt;
        if (t.x > endX * hx) { t.x = endX * hx; t.a = Math.PI; }
        if (t.x < x * hx) { t.x = x * hx; t.a = 0; }
      } else {
        t.y += Math.sin(t.a) * t.v * dt;
        if (t.y > endY * hy) { t.y = endY * hy; t.a = -Math.PI / 2; }
        if (t.y < y * hy) { t.y = y * hy; t.a = Math.PI / 2; }
      }
      for (const [id, p] of all) if (distance(t, p) < S.radius + t.r) this.bump(id, p, t);
    }
    for (const t of this.taps) t.n = 0;
    for (const [id, p] of all) {
      if (pouring(p)) this.pour(id, p, dt);
      if (!p.tray) continue;
      const table = goalTable(s, p);
      if (!table || !canServe(table, p, C)) continue;
      S.give(id, points(p.tray, C), "");
      p.vz += Math.round(Math.min(p.tray, p.meter) * 100);
      S.do("serve", id, p.x, p.y, 0, table.n);
      p.tag ^= 1 << (p.tray - 1);
      p.tray = p.meter = 0; p.hold = "";
    }
  }
  override over(): boolean { return false; }
  override again(): boolean { return false; }
  override rank(_id: string, p: Player): number[] { return [p.score, p.vz]; }
  bot(id: string, p: Player, b: Brain, skill: number): void {
    runOrder(this.sim, id, p, b, skill);
  }
}
