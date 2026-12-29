import { backNow, into, loop, type Step } from "../approach.ts";
import { TRAILER, type Country } from "../country.ts";
import { boxAt, dockAt, tame, type Rig } from "../drive.ts";
import { IDLE, type Command } from "../schema.ts";

/**
 * Somebody with a keyboard, who does what the arrows say and reacts late. `late` is in steps.
 * Not a bot: it only knows what is on the screen, so it tells whether a beginner can do it.
 */
export function driver(C: Country, depot: number, late = 15, dead = 0.16): (p: Rig) => Command {
  let plan: { bay: number; way: Step[] } | null = null, at = 0, bay = -1;
  const hands: Command[] = [];
  const think = (p: Rig): Command => {
    bay = backNow(p, C, depot, bay >= 0);
    const near = (q: Step) => Math.hypot(q.x - p.x, q.y - p.y), key = (a: number, d: number) => (Math.abs(a) < d ? 0 : Math.sign(a));
    if (bay >= 0) {
      plan = null;
      const k = dockAt(p, C)!, look = into(p, C, depot, bay)[2], rear = boxAt(p, -TRAILER.back), a = look ? tame(Math.atan2(look.y - rear.y, look.x - rear.x) - p.tail - Math.PI) : tame(k.turn);
      // Right on the screen is where the tail goes.
      return { ...IDLE, gas: -1, steer: key(-a, dead) };
    }
    if (plan) { while (at < plan.way.length - 1 && near(plan.way[at + 1]) < near(plan.way[at]) + 0.5) at++; }
    if (!plan || near(plan.way[at]) > 6 || at >= plan.way.length - 1) {
      const far = C.guide(p.x, p.y, p.dir, depot, 12);
      if (far.left > 60) return { ...IDLE, gas: 1, steer: key(tame(Math.atan2(far.y - p.y, far.x - p.x) - p.dir), 0.06) };
      plan = loop(C, depot, p); at = 0;
    }
    const q = plan!.way[Math.min(plan!.way.length - 1, at + 3)];
    return { ...IDLE, gas: p.v > 11 ? -1 : p.v > 9 ? 0 : 1, steer: key(tame(Math.atan2(q.y - p.y, q.x - p.x) - p.dir), 0.07) };
  };
  return (p) => { hands.push(think(p)); return hands[Math.max(0, hands.length - 1 - late)]; };
}
