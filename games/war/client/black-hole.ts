import { FINALE, canSplit, sizeOf } from "../finale.ts";
import { HOLE_ALERT } from "../spec.ts";
import type { Front } from "../schema.ts";

export interface Risk { at: number; ships: number; canSplit: boolean; exits: number[] }
export interface Warning { planets: number; fleets: Risk[] }

/** Ships already on their way can't be redirected. A fleet on an enemy planet can still leave. */
export function warning(front: Front | null, seconds: number, side: number): Warning | null {
  if (!front || front.phase !== "map" || front.pause > 0 || front.act >= front.acts || seconds < 0 || seconds > FINALE.warning) return null;
  let planets = 0;
  const fleets: Risk[] = [];
  front.nodes.forEach((v, at) => {
    if (!v.doomed || v.gone || v.home) return;
    planets++;
    const army = v.armies[side], strength = sizeOf(army);
    if (strength < 1) return;
    const exits = v.next.filter((i) => {
      const to = front.nodes[i];
      return !to.gone && !to.doomed && (!to.home || to.owner === side);
    });
    fleets.push({ at, ships: Math.round(strength), canSplit: canSplit(army), exits });
  });
  // Find the biggest fleet with a direct way out first.
  fleets.sort((a, b) => Number(!!b.exits.length) - Number(!!a.exits.length) || b.ships - a.ships);
  return planets ? { planets, fleets } : null;
}

/** One cue for the current time, even on a late join or after a skipped second. */
export class BlackHoleSound {
  private act = 0;
  private gone = 0;
  private last = Infinity;

  update(front: Front | null, seconds: number, danger: Warning | null): "alarm" | "tick" | "hole" | undefined {
    if (!front) { this.act = this.gone = 0; this.last = Infinity; return; }
    const gone = front.nodes.filter((v) => v.gone).length;
    const swallowed = this.act > 0 && gone > this.gone;
    if (front.act !== this.act) this.last = Infinity;
    this.act = front.act; this.gone = gone;
    if (swallowed) return "hole";
    if (!danger?.fleets.length || seconds <= 0) return;
    const { repeat, urgent, ticks } = HOLE_ALERT;
    const beat = seconds > repeat ? FINALE.warning : seconds > urgent ? repeat : seconds > ticks ? urgent : seconds;
    if (beat >= this.last) return;
    const first = this.last === Infinity;
    this.last = beat;
    return first || beat > ticks ? "alarm" : "tick";
  }
}

export interface Meal { planets: number; /** Of your own. */ yours: number; ships: number; /** The other side that lost the most ships, if any. */ worst: { side: number; ships: number } | null }
/** What went down with the planets between two pictures of the battle, or null when nothing did. */
export function meal(before: Front | null, after: Front | null, side: number): Meal | null {
  if (!before || !after) return null;
  const out: Meal = { planets: 0, yours: 0, ships: 0, worst: null }, lost: Record<number, number> = {};
  before.nodes.forEach((n, i) => {
    if (n.gone || !after.nodes[i]?.gone) return;
    out.planets++; if (n.owner === side && side >= 0) out.yours++;
    for (const k in n.armies) lost[k] = (lost[k] ?? 0) + sizeOf(n.armies[k]);
  });
  if (!out.planets) return null;
  // A launch from a falling planet survives unless its destination also disappears.
  for (const m of before.moves) if (after.nodes[m.to]?.gone) lost[m.side] = (lost[m.side] ?? 0) + sizeOf(m.army);
  out.ships = Math.round(lost[side] ?? 0);
  for (const k in lost) if (+k !== side && Math.round(lost[k]) > (out.worst?.ships ?? 0)) out.worst = { side: +k, ships: Math.round(lost[k]) };
  return out;
}
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** In one sentence. First what you lost, and otherwise who lost the most. */
export function mealText(m: Meal, name: (side: number) => string): string {
  if (m.yours || m.ships) return `You lost ${[m.yours && many(m.yours, "planet"), m.ships && many(m.ships, "ship")].filter(Boolean).join(" and ")}`;
  return m.worst ? `${name(m.worst.side)} lost ${many(m.worst.ships, "ship")}` : "Nobody was there";
}
