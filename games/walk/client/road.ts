/** The road next to the bus. Only scenery: the rules know nothing about it. */
export interface World { /** How long a part is. */ part: number; /** From the middle to the edge. */ half: number; verge: number }
export const ROAD: World = { part: 90, half: 3.5, verge: 2.6 };

/** What a part of the road can look like. The settings of a level say which ones it has, and the village is always last. */
export type Kind = "road" | "hill" | "bridge" | "farm" | "crossing" | "last";
/** The signs next to the road. */
export const TITLE: Partial<Record<Kind, string>> = { hill: "The Hill", bridge: "The Rope Bridge", farm: "The Farm", crossing: "The Railway" };

const split = new Map<string, Kind[]>();
export function parts(route: string): Kind[] {
  let r = split.get(route);
  if (!r) { if (split.size > 50) split.clear(); split.set(route, (r = route.split(",") as Kind[])); }
  return r;
}
export interface Spot { kind: Kind; part: number; /** Metres into this part. */ u: number }
export function spot(route: string, W: World, x: number): Spot {
  const r = parts(route), part = Math.max(0, Math.min(r.length - 1, Math.floor(x / W.part)));
  return { kind: r[part], part, u: x - part * W.part };
}
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const HILL = 7.6;
/** Where the bridge is, as a part of the length. */
export const BRIDGE = [0.28, 0.72] as const;

/** How high the road is. */
export function height(route: string, W: World, x: number): number {
  const s = spot(route, W, x), f = s.u / W.part, roll = Math.sin(x * 0.021) * 0.7 + Math.sin(x * 0.0083 + 2) * 1.4;
  return s.kind === "hill" ? roll + HILL * (smooth((f - 0.08) / 0.5) - smooth((f - 0.62) / 0.33)) : roll;
}
/** Where the rails cross the road. */
export const rails = (part: number, W: World): number => (part + 0.53) * W.part;
