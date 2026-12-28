import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { Fx } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import { HELPERS } from "./streaks.ts";

type Out = Extract<Fx, { k: "out" }>;
/** Who splatted an enemy? Yourself and teammates don't count. */
function foe(f: Out, sim: PaintSim) {
  const by = sim.state.players.get(f.by), p = sim.state.players.get(f.id);
  return by && p && !sim.sameTeam(by, p) ? by : undefined;
}
/** Is this exactly the n-th time? */
function nth(n: number, memo: Memo, id: string): boolean {
  memo.set(id, (memo.get(id) ?? 0) + 1);
  return memo.get(id) === n;
}

export default defineAchievements<PaintSim, Fx>({
  thief: {
    name: "Finders keepers", about: "Take a Paint Drop that an enemy called in", spoiledBy: ["streaks.dropAt"],
    on: { pickup: (f, sim) => { const p = sim.state.players.get(f.id), from = sim.state.players.get(f.by); return p && from && !sim.sameTeam(p, from) && f.id; } },
  },
  shoulder: { name: "Excuse me", about: "Splat somebody by dashing into them", spoiledBy: ["classes.dashDamage"], on: { out: (f, sim) => !f.w && foe(f, sim) && f.by } },
  grave: { name: "Rest in paint", about: "Get 2 splats in one match while you are out yourself", on: { out: (f, sim, memo) => foe(f, sim)?.alive === false && nth(2, memo, f.by) && f.by } },
  self: { name: "Self-portrait", about: "Splat yourself", on: { out: (f) => f.by === f.id && f.id } },
  victim: {
    // Your own balloons don't count, or you could just keep shooting at your feet.
    name: "Modern art", about: "Get splatted by others 25 times in one match", spoiledBy: ["modes.koTarget"],
    on: { out: (f, _sim, memo) => f.by !== f.id && nth(25, memo, f.id) && f.id },
  },
  double: {
    name: "Buy one, get one", about: "Splat 2 people with one balloon or grenade",
    on: {
      // Everybody in a burst goes out right after its boom, before anything else can burst.
      boom: (_f, _sim, memo) => { memo.clear(); },
      out: (f, sim, memo) => sim.content.weapons[f.w]?.blastRadius > 0 && foe(f, sim) && nth(2, memo, f.by) && f.by,
    },
  },
  far: {
    // A unit is about a metre.
    name: "Postcard", about: "Splat somebody from 40 metres away or more",
    on: { out: (f, sim) => { const by = foe(f, sim); return by?.alive && !HELPERS.has(f.w) && Math.hypot(by.x - f.x, by.y - f.y) >= 40 && f.by; } },
  },
  shutdown: { name: "Party pooper", about: "End a streak of 10 or more", on: { shutdown: (f) => f.n >= 10 && f.id } },
  robot: { name: "My robot did it", about: "Get 3 splats with your Sentry in one match", spoiledBy: ["streaks.sentryAt"], on: { out: (f, sim, memo) => f.w === "sentry" && foe(f, sim) && nth(3, memo, f.by) && f.by } },
  nuke: { name: "Weather forecast", about: "Call in the nuke", spoiledBy: ["streaks.nukeAt"], on: { nuke: (f) => f.id } },
});
