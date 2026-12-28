import type { PartyState } from "../schema.ts";

/** Show one launch direction. Other rivals in reach will still get hit. */
export function magnetTarget(s: PartyState, me: string, range: number): string | undefined {
  const p = s.players.get(me);
  if (s.phase !== "playing" || !p?.alive || !p.inGame || p.shield > 0 || p.barrierCd < 1 || p.meter > 0) return;
  let target: string | undefined;
  for (const [id, q] of s.players) {
    if (!q.inGame || !q.alive || q.tag === p.tag || q.shield > 0) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d > range || !d) continue;
    range = d;
    target = id;
  }
  return target;
}
