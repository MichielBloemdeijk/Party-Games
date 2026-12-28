import type { Campaign } from "./campaign.ts";
import type { CampaignOrder } from "./campaign-sim.ts";
import { SIZE, distance } from "./map.ts";
import type { Board } from "./rules.ts";
import { GOALS, IDEAS, KINDS, type Goal, type Idea, type Kind } from "./spec.ts";

/** What the computer does in a round besides fleets and improvements. `purse` is what it can spend now. */
export function wishes(c: Campaign, b: Board, seat: number, purse: Record<Kind, number>, rng: () => number): CampaignOrder[] {
  const s = c.state, e = s.empires[seat], out: CampaignOrder[] = [], pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)], systems = c.owned(b, seat).length;
  if (c.has("goals") && s.turn === 1 && !e.goal) out.push({ k: "goal", goal: pick(Object.keys(GOALS) as Goal[]) });
  if (c.open("science")) {
    const new_ = (Object.keys(IDEAS) as Idea[]).filter((i) => !e.ideas.includes(i));
    if (new_.length && purse.science >= c.ideaCost(seat, systems)) out.push({ k: "learn", idea: pick(new_) });
  }
  if (c.open("wonders")) {
    const cost = c.wonderCost(b, seat), sites = c.wonderSites(b, seat);
    if (sites.length && purse.energy >= cost.energy + 12 && purse.minerals >= cost.minerals && purse.science >= cost.science) {
      // As far from everybody else as possible.
      const near = (i: number) => { let d = 99; for (let j = 0; j < SIZE; j++) if (b.owner[j] && b.owner[j] !== seat + 1) d = Math.min(d, distance(i, j)); return d; };
      out.push({ k: "raise", at: sites.reduce((x, y) => (near(y) > near(x) ? y : x)) });
    }
  }
  if (c.open("deals")) {
    const most = [...KINDS].sort((x, y) => purse[y] - purse[x])[0], least = KINDS.filter((k) => k !== "science" || c.open("science")).sort((x, y) => purse[x] - purse[y])[0];
    if (purse[most] > 45 && purse[least] < 12) out.push({ k: "trade", from: most, to: least, n: 4 });
  }
  if (c.has("pacts") && s.turn <= 2 && rng() < 0.4) {
    const others = s.empires.map((_, i) => i).filter((i) => i !== seat);
    if (others.length > 1) out.push({ k: "offer", to: pick(others), pact: true });
  }
  return out;
}
