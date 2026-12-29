import { Ground, doorAt } from "./ground.ts";
import { beamGap } from "./guards.ts";
import { defaultContent } from "./library.ts";
import { DOOR, OUTSIDE, free, nodeOf, type Place, type Sizes, type Spot } from "./place.ts";
import { SPEC } from "./spec.ts";

/** Place each crew's master key before the map is packed, while the initial loot positions are known. */
export function keySpots(place: Place, sizes?: (kind: string) => Sizes | undefined): Spot[] {
  const ground = new Ground(place), keys: Spot[] = [];
  ground.update((i) => place.doors[i].kind === DOOR.OPEN ? 0 : 100, () => false);
  const doors = place.doors.map(doorAt), candidates: Spot[] = [];
  const stock = sizes ? undefined : defaultContent().loot;
  const loot = place.items.map((item) => {
    const size = sizes?.(item.kind) ?? stock?.[item.kind];
    const radius = Math.hypot(size?.long ?? SPEC.loot.long.max, size?.wide ?? SPEC.loot.wide.max) / 2;
    return { ...item, clearance: Math.max(1.4, radius + 0.7) };
  });
  // Only free interior nodes work for both the stand and a path to its centre.
  for (const room of place.rooms) {
    if (room.vault) continue;
    for (let y = room.y + 1; y < room.y + room.h; y++) for (let x = room.x + 1; x < room.x + room.w; x++) {
      if (!free(place, x, y)) continue;
      const gap = (p: Spot) => Math.hypot(x - p.x, y - p.y);
      if (doors.some((d) => gap(d) < 1.4) || gap(place.phone) < 1.6 || gap(place.fuse) < 1.6) continue;
      if (place.lasers.some((l) => beamGap(l, x, y) < 1) || loot.some((l) => gap(l) < l.clearance)) continue;
      candidates.push({ x, y });
    }
  }
  for (const [i, car] of place.cars.entries()) {
    const start = ground.dock(i), flow = ground.way(start);
    const clear = (p: Spot) => keys.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= 3);
    let best: Spot | undefined, score = Infinity;
    for (const p of candidates) {
      const steps = flow[nodeOf(place, p)];
      if (steps > 18 || !clear(p)) continue;
      // The first pickup is straight ahead. Put the key a couple of steps to one side.
      const across = Math.abs(car.side % 2 ? p.y - car.y : p.x - car.x);
      let cost = Math.abs(steps - 9) + Math.abs(across - 2);
      if (cost >= score) continue;
      if (!ground.sees(start.x, start.y, p.x, p.y)) cost += 2;
      if (place.rounds.some(([g]) => g && Math.hypot(g.x - p.x, g.y - p.y) < 2)) cost += 3;
      if (cost < score) { score = cost; best = p; }
    }
    // On tiny custom maps, a room can be full. Use the pavement between the facade and streetlamps.
    if (!best) for (let n = 0; n < flow.length; n++) {
      if (flow[n] > 18 || Math.abs(flow[n] - 9) >= score) continue;
      const x = n % place.w, y = Math.floor(n / place.w);
      if (Math.min(x, place.w - x, y, place.h - y) !== OUTSIDE - 1 || !clear({ x, y })) continue;
      if (doors.some((d) => Math.hypot(d.x - x, d.y - y) < 2.4) || place.cars.some((_, j) => ground.gap(j, x, y) < 3.5)) continue;
      best = { x, y }; score = Math.abs(flow[n] - 9);
    }
    keys.push(best ?? { x: -1, y: -1 });
  }
  return keys;
}
