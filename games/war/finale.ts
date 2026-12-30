import * as shared from "../../core/shared/finale.ts";
import type { Campaign } from "./campaign.ts";
import { buildMap, homeAt } from "./map.ts";
import { SHIELD } from "./spec.ts";

export { FINALE, UNITS, UNIT_IDS, armyOf, sizeOf, type Army, type FinaleState, type Move, type Node, type Unit } from "../../core/shared/finale.ts";

/** Half an army rounds down separately for each type of ship. */
export const canSplit = (army: shared.Army): boolean => shared.UNIT_IDS.some((u) => army[u] >= 2);

/** At the start nobody can attack a planet of somebody else. */
export const shielded = (s: { shield?: number }, to: shared.Node, side: number): boolean => !!s.shield && !to.home && to.owner >= 0 && to.owner !== side;

/** Once only the inner ring remains, the hole can split it into separate arcs.
 * Bridge the shortest gaps first. Leaving the widest gap open keeps the number of new lanes minimal. */
function joinArcs({ nodes, sides }: shared.FinaleState): void {
  if (nodes.length !== 3 * sides || nodes.slice(0, sides).some((n) => !n.gone)) return;
  const ring = nodes.flatMap((n, i) => n.gone || n.home ? [] : [i]);
  const gaps: { from: number; to: number; span: number }[] = [];
  for (const [k, from] of ring.entries()) {
    const prev = ring.at(k - 1)!, to = ring[(k + 1) % ring.length], links = nodes[from].next;
    // Leave custom shortcuts and one-way lanes alone.
    if (links.some((j) => !nodes[j].home && j !== prev && j !== to) || links.includes(to) !== nodes[to].next.includes(from)) return;
    if (!links.includes(to)) gaps.push({ from, to, span: (to - from + sides) % sides });
  }
  if (gaps.length < 2 || gaps.some((gap) => gap.span === 1)) return;
  // Only the standard galaxy has its planets numbered around each ring. Its geometry is independent of the deal.
  if (!buildMap(sides, () => 0).every((p, i) => p.x === nodes[i].x && p.y === nodes[i].y)) return;
  for (const { from, to } of gaps.sort((a, b) => a.span - b.span).slice(0, -1)) {
    nodes[from].next.push(to);
    nodes[to].next.push(from);
  }
}

/** The last battle, on the map of the war. */
export class Finale extends shared.Finale {
  /** `shield`: seconds in which nobody can attack a planet that belongs to somebody. */
  declare readonly state: shared.FinaleState & { shield?: number };

  /** Free planets first. And whoever has no planet left can land anywhere, not only next to their ship. */
  override send(side: number, from: number, to: number, share = 1): boolean {
    const { nodes } = this.state, a = nodes[from], b = nodes[to];
    if (!a || !b || shielded(this.state, b, side)) return false;
    if (!a.home || a.owner !== side || b.home || a.next.includes(to) || this.held(side)) return super.send(side, from, to, share);
    a.next.push(to);
    const sent = super.send(side, from, to, share);
    a.next.pop();
    return sent;
  }

  override tick(dt: number): void {
    const s = this.state, { act, left, phase } = s, before = [...s.moves];
    super.tick(dt);
    if (phase === "map" && s.phase === "game") joinArcs(s);
    if (s.shield) { s.shield -= dt; if (s.shield <= 0) delete s.shield; }
    // An act that ends early was no warning. Whoever was on the way to a planet that is gone now turns around.
    if (left - dt <= 0 || (s.phase === "map" && s.act === act)) return;
    for (const m of before) if (m.at < 1 && s.nodes[m.to].gone) {
      const back = s.nodes[m.from].gone ? s.nodes.find((n) => n.home && n.owner === m.side) : s.nodes[m.from];
      if (!back) continue;
      const at = back.armies[m.side] ??= shared.armyOf();
      for (const u of shared.UNIT_IDS) at[u] += m.army[u];
    }
  }

  /** Read the result before the scoreboard rounds crowns and fleet strength. */
  tiebreak(): "ships" | "draw" | "fraction" | undefined {
    const { winner, crowns } = this.state;
    if (winner < 0 || this.state.swept) return;
    const second = Math.max(...crowns.filter((_, i) => i !== winner));
    const leaders = shared.crownLeaders(crowns);
    if (leaders.length === 1) return Math.round(10 * second) === Math.round(10 * crowns[winner]) ? "fraction" : undefined;
    if (this.state.draw) return "draw";
    if (leaders.every((i) => i === winner || this.units(i) < this.units(winner))) return "ships";
    // A saved battle from before the draw can have equal fleets and crowns.
  }

  static from(rng: () => number, war: Campaign, seconds = shared.FINALE.seconds): Finale {
    const { planets, sides, rules } = war.state;
    const f = new Finale(rng, shared.Finale.state(planets, sides.map((s, i) => ({ ...homeAt(s.seat, sides.length), fleets: war.strength(i) })), rules.acts, seconds)).begin();
    f.state.shield = SHIELD;
    return f;
  }
}

/** A stranded general cannot wait for an even bigger fleet once the home ship stops building. */
export function command(f: Finale, side: number, rng: () => number, dt: number, sharp: number): void {
  const s = f.state;
  if (s.phase !== "map") return;
  const from = s.nodes.findIndex((v) => v.home && v.owner === side);
  const home = s.nodes[from], army = home?.armies[side];
  if (!army || shared.sizeOf(army) < shared.FINALE.full || f.held(side)) return shared.command(f, side, rng, dt, sharp);
  // Try the lightest defence we can reach in time, including ongoing fights.
  const speed = Math.min(...shared.UNIT_IDS.filter((u) => army[u] > 0).map((u) => shared.UNITS[u].speed));
  let best = -1, least = Infinity;
  for (const i of home.next) {
    const v = s.nodes[i];
    if (v.gone || v.home) continue;
    const time = Math.max(0.5, Math.hypot(home.x - v.x, home.y - v.y)) / speed;
    if ((v.doomed || s.act === s.acts) && time >= s.left) continue;
    let defence = 0;
    for (const [k, group] of Object.entries(v.armies)) if (+k !== side) {
      defence += shared.sizeOf(group) * (v.building === "fort" && +k === v.owner ? shared.FINALE.fort : 1);
    }
    if (defence < least) { best = i; least = defence; }
  }
  if (best >= 0) f.send(side, from, best);
}
