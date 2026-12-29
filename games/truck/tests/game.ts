import { rngFrom } from "../../../core/shared/random.ts";
import { Country } from "../country.ts";
import type { Rig } from "../drive.ts";
import { defaultContent } from "../library.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { TruckSim } from "../sim.ts";

export const DT = 1 / 60, content = defaultContent(), C = new Country(content.levels.pudding.map);
export const rig = (o: Partial<Rig>): Rig => ({ x: 0, y: 0, dir: 0, v: 0, u: 0, yaw: 0, steer: 0, tail: 0, tw: 0, ox: 0, oy: 0, sway: 0, swayV: 0, tank: 1, burn: false, stun: 0, slip: 0, draft: 0, tow: "", gear: "", alive: true, ...o });
/** In the middle of the straight of the main road, looking east. */
export const onMain = (o: Partial<Rig> = {}) => { const r = C.roads.find((r) => r.kind === "main")!, at = r.pts.find((q) => q.bridge)!, a = Math.atan2(at.dy, at.dx); return rig({ x: at.x, y: at.y, dir: a, tail: a, ...o }); };

/** A match with this many people, who only do what the test says. No small cars, nothing on the way, no coins, and no calm start. */
export function game(people = 2, change?: (c: ReturnType<typeof defaultContent>) => void, seed = 1) {
  const c = defaultContent(), fx: Fx[] = [];
  for (const m of Object.values(c.modes)) m.countdown = 0;
  Object.assign(c.world.main, { cars: 0, calm: 0, geese: 0, hikers: 0, cams: 0, coin: 0 });
  change?.(c);
  const sim = new TruckSim({ content: c, rng: rngFrom(seed), emit: (f) => fx.push(f) });
  sim.toLobby();
  for (let i = 0; i < people; i++) sim.addPlayer(`p${i}`, `P${i}`);
  sim.startMatch();
  const s = sim.state, p = (i: number) => s.players.get(`p${i}`)!;
  const run = (seconds: number, input: (id: string) => Partial<Command> = () => ({})) => { for (let t = 0; t < seconds - 1e-9; t += DT) { for (const id of s.players.keys()) sim.apply(id, { ...IDLE, ...input(id) }, DT); sim.tick(DT); } };
  const saw = (k: Fx["k"]) => fx.filter((f) => f.k === k);
  /** Puts somebody on the road, far away from everybody else. */
  const put = (i: number, o: Partial<Rig>) => Object.assign(p(i), onMain(), { tow: p(i).tow }, o);
  return { sim, s, p, run, fx, saw, put };
}
