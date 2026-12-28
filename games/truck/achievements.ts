import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { Fx } from "./schema.ts";
import type { TruckSim } from "./sim.ts";

type Paid = Extract<Fx, { k: "paid" }>;
/** The events one by one, because most of them share a type. */
type One = { [K in Exclude<Fx["k"], "paid">]: { k: K; id: string; by: string; x: number; y: number; n: number } }[Exclude<Fx["k"], "paid">] | Paid;
/** Is this exactly the n-th time? */
function nth(n: number, memo: Memo, id: string): boolean {
  memo.set(id, (memo.get(id) ?? 0) + 1);
  return memo.get(id) === n;
}
/** Parked in a bay, not dumped somewhere in the yard. */
const parked = (f: Paid) => f.grade >= 0;
const trick = (f: Paid, sim: TruckSim) => sim.content.loads[f.load]?.trick;

export default defineAchievements<TruckSim, One>({
  glove: { name: "Like a glove", about: "Park with 99 or more", on: { paid: (f) => f.grade >= 99 && f.id } },
  shhh: { name: "Do not disturb", about: "Bring a giraffe that never woke up, without a scratch", on: { paid: (f, sim) => parked(f) && trick(f, sim) === "sleeps" && f.left >= 0.99 && f.id } },
  gold: { name: "Golden boy", about: "Park the golden giraffe", on: { paid: (f, sim) => parked(f) && trick(f, sim) === "gold" && f.id } },
  heist: { name: "The neck of the woods", about: "Steal the golden giraffe", on: { steal: (f, sim) => { const p = sim.state.players.get(f.by); return !!p?.trailer && p.trailer === sim.state.gold && f.by; } } },
  alarm: { name: "Good morning!", about: "Wake 3 giraffes of others in one match", on: { wake: (_f, sim) => [...sim.state.players].filter(([, p]) => p.tale.woke >= 3).map(([id]) => id) } },
  back: {
    name: "Mine. No, mine", about: "Steal your load back from whoever took it, within 15 seconds",
    // Who was robbed by whom, and when.
    on: { steal: (f, sim, memo) => { const was = memo.get(f.by); memo.set(f.id, { by: f.by, at: sim.now }); return was?.by === f.id && sim.now - was.at < 15 && f.by; } },
  },
  bell: { name: "Saved by the bell", about: "Park in the last 3 seconds of a shift", on: { paid: (f, sim) => parked(f) && sim.state.stage === "shift" && sim.state.clock > 0 && sim.state.clock <= 3 && f.id } },
  swim: { name: "It is not a boat", about: "End up in the water 3 times in one match", on: { splash: (f, _sim, memo) => nth(3, memo, f.id) && f.id } },
  zoo: {
    name: "We deliver anything", about: "Park 5 different kinds of loads in one match",
    on: { paid: (f, _sim, memo) => { if (!parked(f)) return; const all: Set<string> = memo.get(f.id) ?? new Set(); const was = all.size; all.add(f.load); memo.set(f.id, all); return was === 4 && all.size === 5 && f.id; } },
  },
  bangs: { name: "Happy New Year", about: "Set off fireworks 5 times with one load", on: { hitch: (f, _sim, memo) => { memo.delete(f.id); }, bang: (f, _sim, memo) => nth(5, memo, f.id) && f.id } },
  goose: { name: "Honk", about: "Park with a goose in your cab", spoiledBy: ["world.gooseTime"], on: { paid: (f, sim) => parked(f) && (sim.state.players.get(f.id)?.goose ?? 0) > 0 && f.id } },
  taxi: { name: "Five stars", about: "Bring 20 hitchhikers where they want to go", goal: 20, on: { tip: (f) => f.id } },
  shave: { name: "Paint job", about: "Squeeze past others 100 times", goal: 100, on: { shave: (f) => f.id } },
  crooked: { name: "Good enough", about: "Win without one perfect parking", result: (me, all, sim) => all.players.length > 2 && me.place === 1 && (sim.state.players.get(me.id)?.loads ?? 0) > 0 && !sim.state.players.get(me.id)!.perfects },
});
