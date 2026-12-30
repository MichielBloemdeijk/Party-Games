import { go, type Brain } from "../bots.ts";
import { distance, goalTable, nearTap, points, serveReach, spout } from "../cheers.ts";
import { detour, type Spot } from "../pub-route.ts";
import type { Player, Thing } from "../schema.ts";
import type { PartySim } from "../sim.ts";

function walkTo(sim: PartySim, p: Player, b: Brain, to: Spot, speed = 1): void {
  const next = detour(p, to, sim.state, sim.radius) ?? to;
  go(b, p, next.x, next.y, speed);
}

/** Pick once per trip. Compare the points per second including the walk to the bar and the time to pour. */
function choose(sim: PartySim, p: Player, skill: number): number {
  const s = sim.state, C = sim.content.cheers.main;
  let best = -Infinity, order = 1;
  for (let size = 1; size <= C.maxMugs; size++) {
    const table = goalTable(s, p, size);
    if (!table) continue;
    let walk = Infinity;
    for (const tap of s.things.values()) if (tap.kind === "tap") {
      const spot = spout(tap, C);
      walk = Math.min(walk, Math.max(0, distance(p, spot) - spot.r) + distance(spot, table));
    }
    const seconds = Math.max(0, walk - serveReach(table, C)) / sim.W.speed + (size - p.meter) / C.fill + (size - 1) * C.grace + 0.6;
    // Leave time to finish the last order. Less experienced players judge distances less accurately.
    const value = seconds > s.clock ? -seconds : points(size, C) / seconds * (1 + (sim.rng() - 0.5) * (1 - 0.7 * skill));
    if (value > best) { best = value; order = size; }
  }
  return order;
}

/** See who is about to cross our path. */
function traffic(sim: PartySim, p: Player, b: Brain): boolean {
  const look = 0.43, x = p.x + b.mx * sim.W.speed * look, y = p.y + b.my * sim.W.speed * look;
  for (const t of sim.state.things.values()) if (t.kind === "patron") {
    if (Math.hypot(x - t.x - Math.cos(t.a) * t.v * look, y - t.y - Math.sin(t.a) * t.v * look) < 1.55) return true;
  }
  for (const q of sim.state.players.values()) if (q !== p && q.alive && q.inGame) {
    if (Math.hypot(x - q.x - q.mx * look, y - q.y - q.my * look) < 1.65) return true;
  }
  return false;
}

export function runOrder(sim: PartySim, _id: string, p: Player, b: Brain, skill: number): void {
  const s = sim.state, C = sim.content.cheers.main, tap = nearTap(s, p, C);
  if (!p.tray || (tap && p.hold === "top" && p.tray < b.mood)) {
    if (!b.mood) b.mood = choose(sim, p, skill);
    const table = goalTable(s, p, b.mood);
    if (!table) return;
    b.a = true;
    // At a shared tap, stay put while pouring. Otherwise aim for a tap on the way to the table.
    let target: Thing | undefined = tap, best = Infinity;
    if (!tap) for (const t of s.things.values()) if (t.kind === "tap") {
      const spot = spout(t), cost = distance(p, spot) + distance(spot, table) * skill;
      if (cost < best) { best = cost; target = t; }
    }
    if (target) {
      const spot = spout(target, C), d = distance(p, spot);
      if (d > spot.r * 0.65) walkTo(sim, p, b, spot, Math.min(1, d / 2.8));
    }
    return;
  }
  // A spill can reduce the order. Always serve the table matching what is left.
  b.mood = 0;
  const table = goalTable(s, p);
  if (table) walkTo(sim, p, b, table);
  b.b = skill >= 0.5 && p.shield < 0.25 && traffic(sim, p, b);
}
