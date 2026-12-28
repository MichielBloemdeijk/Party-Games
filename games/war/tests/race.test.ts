import * as THREE from "three";
import { expect, it } from "vitest";
import { RACE, Race, type Raced } from "../client/race.ts";

const places = Array.from({ length: 14 }, (_, i) => ({ x: Math.cos(i) * (12 + i * 3), z: Math.sin(i) * (12 + i * 3) }));
/** Flies from gate to gate in straight lines. */
function lap(race: Race, id: string, from: number, speed: number, tell: (e: Raced) => void, gates: number = RACE.gates): number {
  let T = from; const p = new THREE.Vector3(), at = (k: number, off: number) => { const g = race.gates[k % RACE.gates]; return new THREE.Vector3(g.p.x + g.x * off, g.p.y, g.p.z + g.z * off); };
  for (let k = 0; k <= gates; k++) { const a = at(k, -2), b = at(k, 2); if (k) { const d = at(k - 1, 2).distanceTo(a); T += d / speed; } race.fly(id, p.copy(a), T, tell); T += 4 / speed; race.fly(id, p.copy(b), T, tell); }
  return T;
}
it("lays the same course for everybody, with room around every gate", () => {
  const a = new Race(), b = new Race(); a.lay(places); b.lay([...places]);
  expect(a.gates.map((g) => g.p.toArray())).toEqual(b.gates.map((g) => g.p.toArray()));
  for (const g of a.gates) for (const o of places) expect(Math.hypot(o.x - g.p.x, o.z - g.p.z)).toBeGreaterThan(4);
});
it("counts a lap through all gates, and knows who is in front", () => {
  const race = new Race(), all: Raced[] = []; race.lay(places);
  lap(race, "slow", 10, 15, (e) => all.push(e), 3); lap(race, "fast", 11, 40, (e) => all.push(e), 5);
  expect(race.order("slow")).toEqual(["fast", "slow"]);
  lap(race, "one", 100, 30, (e) => all.push(e)); const end = all.filter((e) => e.k === "lap");
  expect(end).toHaveLength(1); expect(end[0].id).toBe("one"); expect(end[0].best).toBe(true); expect(end[0].time).toBeGreaterThan(3);
});
it("stops by itself when somebody flies away", () => {
  const race = new Race(), all: Raced[] = []; race.lay(places); const T = lap(race, "one", 0, 30, (e) => all.push(e), 2);
  race.fly("one", new THREE.Vector3(90, 2, 0), T + RACE.lost + 1, (e) => all.push(e)); expect(all.at(-1)!.k).toBe("lost"); expect(race.order("one")).toEqual([]);
});
